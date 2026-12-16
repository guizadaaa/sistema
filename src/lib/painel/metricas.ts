import "server-only";

import { duracaoEmDiasFracionarios } from "@/lib/casos/duracao";
import { diasAteVencimento, situacaoPrazoVigencia } from "@/lib/casos/prazo";
import { carregarResolvidoEm } from "@/lib/casos/resolucao";
import { STATUS_ORDEM } from "@/lib/casos/status";
import { TIPOS_CASO } from "@/lib/validation/caso";
import { createClient } from "@/lib/supabase/server";
import type { FilialCvc, QuemPagaMulta, StatusCaso, TipoCaso } from "@/lib/supabase/types";

export { STATUS_ORDEM };

export type TipoMaisComumPorFilial = {
  filial: FilialCvc;
  tipo: TipoCaso;
  quantidade: number;
};

export type TipoMaisComumPorVendedor = {
  vendedorId: string;
  vendedorNome: string;
  tipo: TipoCaso;
  totalCasos: number;
};

/**
 * Dias corridos (fracionários) desde a criação do caso até a PRIMEIRA vez
 * que ele alcançou aquele status — null quando nenhum caso do grupo chegou
 * lá ainda. "inicial" fica sempre null (tempo até o próprio início é 0,
 * não é uma métrica útil de exibir).
 */
export type TempoMedioPorStatus = Record<StatusCaso, number | null>;

export type TempoMedioPorStatusPorFilial = { filial: FilialCvc; porStatus: TempoMedioPorStatus };
export type TempoMedioPorStatusPorVendedor = { vendedorId: string; vendedorNome: string; porStatus: TempoMedioPorStatus };

export type CasoAtencaoPrazo = {
  id: string;
  protocolo: number;
  clienteNome: string;
  vendedorNome: string;
  prazoVigencia: string;
  situacao: "vencido" | "vencendo";
  statusAtual: StatusCaso;
  /** Só para Resolvido — o badge de prazo compara com a resolução, não com hoje. */
  resolvidoEm: string | null;
};

/**
 * Resumo mínimo dos casos de teste — nunca somado/misturado em MetricasPainel
 * acima. Só é populado quando filtros.mostrarTeste está ativo (Adm Master);
 * ver carregarMetricasPainel.
 */
export type MetricasTeste = {
  total: number;
  porStatus: Record<StatusCaso, number>;
  prazoVencidos: number;
  prazoVencendo: number;
};

export type MetricasPainel = {
  total: number;
  porStatus: Record<StatusCaso, number>;
  porTipo: Record<TipoCaso, number>;
  /** Só populado quando filtros.mostrarTeste está ativo — nunca incluído em nenhum campo acima. */
  metricasTeste: MetricasTeste | null;
  /** Só populado quando há mais de uma filial nos dados (perfil admin). */
  tipoMaisComumPorFilial: TipoMaisComumPorFilial[];
  tipoMaisComumPorVendedor: TipoMaisComumPorVendedor[];
  prazoVencidos: number;
  prazoVencendo: number;
  /** Vencidos primeiro (mais atrasado primeiro), depois vencendo (mais próximo primeiro). */
  casosAtencaoPrazo: CasoAtencaoPrazo[];
  tempoMedioPorStatus: TempoMedioPorStatus;
  /** Só populado quando há mais de uma filial nos dados (perfil admin). */
  tempoMedioPorStatusPorFilial: TempoMedioPorStatusPorFilial[];
  tempoMedioPorStatusPorVendedor: TempoMedioPorStatusPorVendedor[];
  multaTotal: number;
  multaPorQuemPaga: Record<QuemPagaMulta, number>;
  /** Natureza diferente de multa contratual — nunca somada junto (confirmado com o cliente). */
  taxasRemarcacao: { taxas: number; diferencaTarifaria: number };
};

export type FiltrosPainel = {
  filial?: FilialCvc;
  vendedorId?: string;
  /** Data de abertura (criado_em), formato yyyy-mm-dd, inclusive nas duas pontas. */
  dataInicio?: string;
  dataFim?: string;
  /** Exclusivo Adm Master — inclui um resumo à parte de casos_teste=true (nunca misturado nas métricas reais). */
  mostrarTeste?: boolean;
};

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;

export type VendedorOpcao = { id: string; nome: string };

/**
 * Opções pro filtro de vendedor — RLS de usuarios (usuarios_select_admin /
 * usuarios_select_filial_gerente) já restringe a lista à filial de quem
 * consulta quando é gerente; passar filial explicitamente só importa pro
 * admin, que enxerga todas.
 */
export async function listarVendedoresParaFiltro(filial?: FilialCvc): Promise<VendedorOpcao[]> {
  const supabase = await createClient();

  let query = supabase.from("usuarios").select("id, nome_completo").eq("perfil", "vendedor").order("nome_completo");
  if (filial) query = query.eq("filial", filial);

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? []).map((u) => ({ id: u.id, nome: u.nome_completo }));
}

type CasoParaMetricas = {
  status_atual: StatusCaso;
  tipo_caso: TipoCaso;
  filial: FilialCvc;
  vendedor_dono: string;
};

/** Tipo com maior contagem dentro de um grupo já separado por chave (filial ou vendedor). */
function tipoMaisComum(casosDoGrupo: CasoParaMetricas[]): { tipo: TipoCaso; quantidade: number } {
  const contagem = Object.fromEntries(TIPOS_CASO.map((t) => [t, 0])) as Record<TipoCaso, number>;
  for (const c of casosDoGrupo) contagem[c.tipo_caso] += 1;

  return TIPOS_CASO.reduce(
    (melhor, tipo) => (contagem[tipo] > melhor.quantidade ? { tipo, quantidade: contagem[tipo] } : melhor),
    { tipo: TIPOS_CASO[0], quantidade: -1 }
  );
}

type EtapaHistorico = { caso_id: string; status: StatusCaso; duracao: string };

/**
 * Para cada caso, tempo acumulado (em dias) até a primeira vez que ele
 * alcançou cada status — reaproveita a `duracao` já calculada por
 * status_historico_com_duracao (tempo em CADA etapa) em vez de recalcular
 * diferenças de timestamp: a soma telescópica das durações de todas as
 * etapas anteriores a X é, por construção, exatamente o tempo decorrido até
 * alcançar X (duracao[etapa] = entrou_em[próxima etapa] − entrou_em[etapa]).
 *
 * `historico` precisa estar ordenado por caso_id, entrou_em (a query abaixo
 * já garante isso) — a função não reordena.
 */
function calcularTempoAteStatusPorCaso(historico: EtapaHistorico[]): Map<string, Partial<Record<StatusCaso, number>>> {
  const tempoAtePorCaso = new Map<string, Partial<Record<StatusCaso, number>>>();
  const cumulativoPorCaso = new Map<string, number>();

  for (const etapa of historico) {
    const cumulativo = cumulativoPorCaso.get(etapa.caso_id) ?? 0;
    const tempoAte = tempoAtePorCaso.get(etapa.caso_id) ?? {};

    if (!(etapa.status in tempoAte)) {
      tempoAte[etapa.status] = cumulativo;
      tempoAtePorCaso.set(etapa.caso_id, tempoAte);
    }

    cumulativoPorCaso.set(etapa.caso_id, cumulativo + duracaoEmDiasFracionarios(etapa.duracao));
  }

  return tempoAtePorCaso;
}

/** Média (em dias) por status, sobre um grupo de caso_ids — null se nenhum caso do grupo chegou lá. */
function mediaTempoPorStatus(
  casoIds: string[],
  tempoAtePorCaso: Map<string, Partial<Record<StatusCaso, number>>>
): TempoMedioPorStatus {
  const resultado = {} as TempoMedioPorStatus;

  for (const status of STATUS_ORDEM) {
    if (status === "inicial") {
      resultado[status] = null;
      continue;
    }

    const valores = casoIds
      .map((id) => tempoAtePorCaso.get(id)?.[status])
      .filter((v): v is number => v !== undefined);

    resultado[status] = valores.length > 0 ? valores.reduce((soma, v) => soma + v, 0) / valores.length : null;
  }

  return resultado;
}

/**
 * Mesma base de dados do Dashboard (Acompanhar Casos) — a RLS já decide o
 * escopo por perfil (vendedor: próprios; gerente: filial; admin: tudo), o
 * Painel de Gestão só agrega o que ela libera. Filtros (filial/vendedor) são
 * só um recorte dentro do que a RLS já libera — nunca uma forma de ver mais
 * do que o perfil já pode. Sem SQL de agregação: no volume desta operação
 * (uma franquia, 3 filiais) uma soma em memória sobre as linhas já
 * filtradas é simples e rápida o suficiente — ver decisão registrada na
 * conversa que introduziu o Painel de Gestão.
 */
export async function carregarMetricasPainel(filtros: FiltrosPainel = {}): Promise<MetricasPainel> {
  const supabase = await createClient();

  let query = supabase
    .from("casos")
    .select("id, protocolo, cliente_nome, status_atual, tipo_caso, filial, vendedor_dono, prazo_vigencia, criado_em")
    .eq("caso_teste", false);
  if (filtros.filial) query = query.eq("filial", filtros.filial);
  if (filtros.vendedorId) query = query.eq("vendedor_dono", filtros.vendedorId);
  if (filtros.dataInicio && DATA_FORMATO.test(filtros.dataInicio)) {
    query = query.gte("criado_em", `${filtros.dataInicio}T00:00:00`);
  }
  if (filtros.dataFim && DATA_FORMATO.test(filtros.dataFim)) {
    query = query.lte("criado_em", `${filtros.dataFim}T23:59:59.999`);
  }

  const { data: casos, error } = await query;
  if (error) throw error;

  const lista = casos ?? [];

  const porStatus = Object.fromEntries(STATUS_ORDEM.map((s) => [s, 0])) as Record<StatusCaso, number>;
  const porTipo = Object.fromEntries(TIPOS_CASO.map((t) => [t, 0])) as Record<TipoCaso, number>;
  for (const c of lista) {
    porStatus[c.status_atual] += 1;
    porTipo[c.tipo_caso] += 1;
  }

  const filiaisPresentes = [...new Set(lista.map((c) => c.filial))];
  const tipoMaisComumPorFilial: TipoMaisComumPorFilial[] =
    filiaisPresentes.length > 1
      ? filiaisPresentes.map((filial) => {
          const { tipo, quantidade } = tipoMaisComum(lista.filter((c) => c.filial === filial));
          return { filial, tipo, quantidade };
        })
      : [];

  const vendedorIds = [...new Set(lista.map((c) => c.vendedor_dono))];
  let nomesPorVendedor = new Map<string, string>();
  if (vendedorIds.length > 0) {
    const { data: vendedores, error: vendedoresError } = await supabase
      .from("usuarios")
      .select("id, nome_completo")
      .in("id", vendedorIds);
    if (vendedoresError) throw vendedoresError;
    nomesPorVendedor = new Map((vendedores ?? []).map((v) => [v.id, v.nome_completo]));
  }

  const tipoMaisComumPorVendedor: TipoMaisComumPorVendedor[] = vendedorIds
    .map((vendedorId) => {
      const casosDoVendedor = lista.filter((c) => c.vendedor_dono === vendedorId);
      const { tipo } = tipoMaisComum(casosDoVendedor);
      return {
        vendedorId,
        vendedorNome: nomesPorVendedor.get(vendedorId) ?? "—",
        tipo,
        totalCasos: casosDoVendedor.length,
      };
    })
    .sort((a, b) => b.totalCasos - a.totalCasos);

  let prazoVencidos = 0;
  let prazoVencendo = 0;
  const casosAtencaoPrazo: (CasoAtencaoPrazo & { diasAteVencimento: number })[] = [];
  for (const c of lista) {
    // Sem prazo (CREDIPAX ou aguardando recebimento) nunca é vencido nem vencendo.
    if (!c.prazo_vigencia) continue;
    const situacao = situacaoPrazoVigencia(c.prazo_vigencia);
    if (situacao === "vencido") prazoVencidos += 1;
    if (situacao === "vencendo") prazoVencendo += 1;
    if (situacao === "vencido" || situacao === "vencendo") {
      casosAtencaoPrazo.push({
        id: c.id,
        protocolo: c.protocolo,
        clienteNome: c.cliente_nome,
        vendedorNome: nomesPorVendedor.get(c.vendedor_dono) ?? "—",
        prazoVigencia: c.prazo_vigencia,
        situacao,
        statusAtual: c.status_atual,
        resolvidoEm: null,
        diasAteVencimento: diasAteVencimento(c.prazo_vigencia),
      });
    }
  }
  casosAtencaoPrazo.sort((a, b) => a.diasAteVencimento - b.diasAteVencimento);
  const resolvidoEmAtencao = await carregarResolvidoEm(
    supabase,
    casosAtencaoPrazo.filter((c) => c.statusAtual === "resolvido").map((c) => c.id)
  );
  for (const c of casosAtencaoPrazo) {
    if (c.statusAtual === "resolvido") c.resolvidoEm = resolvidoEmAtencao.get(c.id) ?? null;
  }

  // implicacoes/desfechos não têm filial/vendedor_dono — o recorte por
  // filtro passa pelos ids de `lista` (já filtrada acima), não por uma
  // condição própria nessas tabelas. RLS delas espelha a de casos de
  // qualquer forma, então mesmo sem filtro nunca vaza mais que `lista`.
  const casoIds = lista.map((c) => c.id);

  let tempoMedioPorStatus = mediaTempoPorStatus([], new Map());
  let tempoMedioPorStatusPorFilial: TempoMedioPorStatusPorFilial[] = [];
  let tempoMedioPorStatusPorVendedor: TempoMedioPorStatusPorVendedor[] = [];

  if (casoIds.length > 0) {
    const { data: historico, error: historicoError } = await supabase
      .from("status_historico_com_duracao")
      .select("caso_id, status, duracao")
      .in("caso_id", casoIds)
      .order("caso_id", { ascending: true })
      .order("entrou_em", { ascending: true });
    if (historicoError) throw historicoError;

    const tempoAtePorCaso = calcularTempoAteStatusPorCaso(historico ?? []);

    tempoMedioPorStatus = mediaTempoPorStatus(casoIds, tempoAtePorCaso);

    tempoMedioPorStatusPorFilial =
      filiaisPresentes.length > 1
        ? filiaisPresentes.map((filial) => ({
            filial,
            porStatus: mediaTempoPorStatus(
              lista.filter((c) => c.filial === filial).map((c) => c.id),
              tempoAtePorCaso
            ),
          }))
        : [];

    tempoMedioPorStatusPorVendedor = vendedorIds
      .map((vendedorId) => ({
        vendedorId,
        vendedorNome: nomesPorVendedor.get(vendedorId) ?? "—",
        porStatus: mediaTempoPorStatus(
          lista.filter((c) => c.vendedor_dono === vendedorId).map((c) => c.id),
          tempoAtePorCaso
        ),
      }))
      .sort((a, b) => a.vendedorNome.localeCompare(b.vendedorNome, "pt-BR"));
  }

  let multaTotal = 0;
  const multaPorQuemPaga: Record<QuemPagaMulta, number> = { cliente: 0, vendedor: 0 };
  const taxasRemarcacao = { taxas: 0, diferencaTarifaria: 0 };

  if (casoIds.length > 0) {
    const { data: implicacoes, error: implicacoesError } = await supabase
      .from("implicacoes")
      .select("multa_contratual_valor, multa_fornecedor_valor, quem_paga")
      .in("caso_id", casoIds);
    if (implicacoesError) throw implicacoesError;

    for (const i of implicacoes ?? []) {
      const valor = i.multa_contratual_valor + i.multa_fornecedor_valor;
      multaTotal += valor;
      multaPorQuemPaga[i.quem_paga] += valor;
    }

    // Só desfechos ativos (não substituídos/cancelados) — correção com
    // histórico (20260722000001) significa que um caso pode ter várias
    // linhas de remarcação ao longo do tempo; somar todas contaria valor
    // já corrigido.
    const { data: remarcacoes, error: remarcacoesError } = await supabase
      .from("desfechos_visivel")
      .select("valor_taxas, valor_diferenca_tarifaria, substituido_por, cancelado_em")
      .eq("tipo", "remarcacao")
      .in("caso_id", casoIds);
    if (remarcacoesError) throw remarcacoesError;

    for (const r of remarcacoes ?? []) {
      // Boolean(...), não "!== null": mesma lição do bug de "Invalid Date"
      // em desfechos-secao.tsx — se a coluna não existir na linha (schema
      // desatualizado), ela vem undefined, e undefined !== null é true em JS.
      if (Boolean(r.substituido_por) || Boolean(r.cancelado_em)) continue;
      taxasRemarcacao.taxas += r.valor_taxas ?? 0;
      taxasRemarcacao.diferencaTarifaria += r.valor_diferenca_tarifaria ?? 0;
    }
  }

  // Resumo à parte de casos_teste=true — mesmo recorte (filial/vendedor/
  // período), mas nunca somado a `lista`/`porStatus`/etc. acima: exclusivo
  // Adm Master, e só quando o toggle "Mostrar casos de teste" está ativo.
  let metricasTeste: MetricasTeste | null = null;
  if (filtros.mostrarTeste) {
    let queryTeste = supabase
      .from("casos")
      .select("id, status_atual, prazo_vigencia")
      .eq("caso_teste", true);
    if (filtros.filial) queryTeste = queryTeste.eq("filial", filtros.filial);
    if (filtros.vendedorId) queryTeste = queryTeste.eq("vendedor_dono", filtros.vendedorId);
    if (filtros.dataInicio && DATA_FORMATO.test(filtros.dataInicio)) {
      queryTeste = queryTeste.gte("criado_em", `${filtros.dataInicio}T00:00:00`);
    }
    if (filtros.dataFim && DATA_FORMATO.test(filtros.dataFim)) {
      queryTeste = queryTeste.lte("criado_em", `${filtros.dataFim}T23:59:59.999`);
    }

    const { data: casosTeste, error: casosTesteError } = await queryTeste;
    if (casosTesteError) throw casosTesteError;

    const porStatusTeste = Object.fromEntries(STATUS_ORDEM.map((s) => [s, 0])) as Record<StatusCaso, number>;
    let prazoVencidosTeste = 0;
    let prazoVencendoTeste = 0;
    for (const c of casosTeste ?? []) {
      porStatusTeste[c.status_atual] += 1;
      const situacaoTeste = situacaoPrazoVigencia(c.prazo_vigencia);
      if (situacaoTeste === "vencido") prazoVencidosTeste += 1;
      if (situacaoTeste === "vencendo") prazoVencendoTeste += 1;
    }

    metricasTeste = {
      total: (casosTeste ?? []).length,
      porStatus: porStatusTeste,
      prazoVencidos: prazoVencidosTeste,
      prazoVencendo: prazoVencendoTeste,
    };
  }

  return {
    total: lista.length,
    porStatus,
    porTipo,
    metricasTeste,
    tipoMaisComumPorFilial,
    tipoMaisComumPorVendedor,
    prazoVencidos,
    prazoVencendo,
    casosAtencaoPrazo: casosAtencaoPrazo.map(({ diasAteVencimento: _d, ...resto }) => resto),
    tempoMedioPorStatus,
    tempoMedioPorStatusPorFilial,
    tempoMedioPorStatusPorVendedor,
    multaTotal,
    multaPorQuemPaga,
    taxasRemarcacao,
  };
}
