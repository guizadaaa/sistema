import "server-only";

import { dataDaBusca } from "@/lib/casos/busca-data";
import { carregarNomesUsuariosCasos } from "@/lib/casos/nomes";
import { hojeLocalIso } from "@/lib/casos/prazo";
import { carregarResolvidoEm } from "@/lib/casos/resolucao";
import { STATUS_ORDEM } from "@/lib/casos/status";
import { createClient } from "@/lib/supabase/server";
import { somenteDigitos } from "@/lib/validation/cpf";
import { grauDoFiltro, type PrioridadeFiltro } from "@/lib/casos/prioridade";
import type { FilialCvc, GrauPrioridade, StatusCaso, SubtipoRecadastro, TipoCaso } from "@/lib/supabase/types";

export type FiltrosCasos = {
  status?: StatusCaso;
  tipo?: TipoCaso;
  /** Busca universal — cliente, contrato (principal, adicional, de origem ou novo), recibo recadastrado, protocolo, CPF ou data de embarque (dd/mm/aaaa). */
  busca?: string;
  filial?: FilialCvc;
  /** Dono do caso (vendedor_dono). A RLS de casos continua decidindo o que aparece. */
  vendedor?: string;
  /** Data de abertura (criado_em), formato yyyy-mm-dd, inclusive nas duas pontas. */
  dataInicio?: string;
  dataFim?: string;
  /**
   * Alterna entre casos reais (padrão, caso_teste = false) e SOMENTE casos
   * de teste (caso_teste = true) — nunca os dois juntos. Só tem efeito de
   * verdade pra adm_master (RLS nega a linha de teste pra qualquer outro
   * perfil de qualquer jeito). Fica em quem chama (a página) garantir que
   * só passa `true` quando o usuário é adm_master.
   */
  mostrarTeste?: boolean;
  /**
   * Só não resolvidos, pela régua da coluna "Prazo de vigência":
   * "vencido" = prazo antes de hoje; "vence5" = de hoje a hoje+5.
   */
  prazo?: "vencido" | "vence5";
  /** Só não resolvidos (aberto=1). */
  aberto?: boolean;
  /** Grau de prioridade (ou "sem": casos sem grau). */
  prioridade?: PrioridadeFiltro;
  /**
   * "parado": tempo na etapa atual (mais parado primeiro);
   * "prioridade": Urgente → Sem grau, mais parado primeiro dentro do grau.
   */
  ordem?: OrdemCasos;
};

export type OrdemCasos = "parado" | "prioridade";

export type CasoListado = {
  id: string;
  protocolo: number;
  tipo_caso: TipoCaso;
  cliente_nome: string;
  status_atual: StatusCaso;
  /** null: CREDIPAX (sem prazo) ou ainda não recepcionado (aguardando prazo). */
  prazo_vigencia: string | null;
  data_embarque: string | null;
  /** null só no CREDIPAX. */
  contrato_numero: string | null;
  contrato_novo: string | null;
  filial: FilialCvc;
  criado_em: string;
  vendedor_dono: string;
  donoNome: string;
  caso_teste: boolean;
  contrato_origem: string | null;
  subtipo_recadastro: SubtipoRecadastro | null;
  prioridade: GrauPrioridade | null;
  /** Só preenchido para status Resolvido — data em que entrou em Resolvido (ver carregarResolvidoEm). */
  resolvidoEm: string | null;
};

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * ids de casos cujo contrato adicional (tabela filha, não dá pra filtrar
 * via a mesma query de `casos`) bate com o termo — RLS de
 * casos_contratos_adicionais espelha a de casos, então só volta caso_id que
 * este usuário já pode ver.
 */
async function idsCasosPorContratoAdicional(supabase: SupabaseClient, termo: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("casos_contratos_adicionais")
    .select("caso_id")
    .ilike("contrato_numero", `%${termo}%`);
  if (error) throw error;
  return [...new Set((data ?? []).map((c) => c.caso_id))];
}

/**
 * ids de casos cujo contrato (principal, adicional ou de origem) bate com o termo
 * (já só dígitos). Reaproveitado pelo filtro dedicado "Contrato" e pela
 * busca geral.
 */
async function idsCasosPorContrato(supabase: SupabaseClient, termoDigitos: string): Promise<string[]> {
  const ids = new Set<string>();

  const { data: porPrincipal, error: porPrincipalError } = await supabase
    .from("casos")
    .select("id")
    .ilike("contrato_numero", `%${termoDigitos}%`);
  if (porPrincipalError) throw porPrincipalError;
  for (const c of porPrincipal ?? []) ids.add(c.id);

  for (const id of await idsCasosPorContratoAdicional(supabase, termoDigitos)) ids.add(id);

  // Contrato de origem (só casos de cancelamento) — coluna do próprio caso,
  // mesma RLS.
  const { data: porOrigem, error: porOrigemError } = await supabase
    .from("casos")
    .select("id")
    .ilike("contrato_origem", `%${termoDigitos}%`);
  if (porOrigemError) throw porOrigemError;
  for (const c of porOrigem ?? []) ids.add(c.id);

  // Novo contrato (só Cancelamento) — mesma RLS.
  const { data: porNovo, error: porNovoError } = await supabase
    .from("casos")
    .select("id")
    .ilike("contrato_novo", `%${termoDigitos}%`);
  if (porNovoError) throw porNovoError;
  for (const c of porNovo ?? []) ids.add(c.id);

  return [...ids];
}

/**
 * ids de casos que batem com a busca geral (cliente, contrato, recibo recadastrado, protocolo ou
 * CPF). Implementado como várias queries de coluna única (nunca `.or()` com
 * o termo bruto interpolado) — cada `.ilike()`/`.eq()` do supabase-js escapa
 * o valor sozinho; a fragilidade só existia na sintaxe combinada de `.or()`,
 * que tratava vírgula/parênteses no termo digitado como separador/agrupador
 * de condições (bug B1 da auditoria de 22/07: um nome de cliente com
 * parênteses quebrava a query).
 */
async function idsCasosPorBusca(supabase: SupabaseClient, termoBruto: string): Promise<string[]> {
  const termo = termoBruto.trim();
  if (!termo) return [];

  const ids = new Set<string>();

  const { data: porNome, error: porNomeError } = await supabase
    .from("casos")
    .select("id")
    .ilike("cliente_nome", `%${termo}%`);
  if (porNomeError) throw porNomeError;
  for (const c of porNome ?? []) ids.add(c.id);

  for (const id of await idsCasosPorContrato(supabase, termo)) ids.add(id);

  // Recibos recadastrados (casos de Recadastro) — mesma RLS do caso pai,
  // então só volta caso_id que este usuário já enxerga.
  const { data: porRecibo, error: porReciboError } = await supabase
    .from("casos_recibos_recadastrados")
    .select("caso_id")
    .ilike("recibo_numero", `%${termo}%`);
  if (porReciboError) throw porReciboError;
  for (const r of porRecibo ?? []) ids.add(r.caso_id);

  if (/^\d+$/.test(termo)) {
    const { data: porProtocolo, error: porProtocoloError } = await supabase
      .from("casos")
      .select("id")
      .eq("protocolo", Number(termo));
    if (porProtocoloError) throw porProtocoloError;
    for (const c of porProtocolo ?? []) ids.add(c.id);
  }

  // CPF é sempre match exato dos 11 dígitos (mesmo critério do filtro
  // dedicado de CPF) — um termo com qualquer outra quantidade de dígitos
  // (contrato tem 14, protocolo é curto) nunca colide com isto.
  const termoDigitos = somenteDigitos(termo);
  if (termoDigitos.length === 11) {
    const { data: porCpf, error: porCpfError } = await supabase
      .from("casos")
      .select("id")
      .eq("cliente_cpf", termoDigitos);
    if (porCpfError) throw porCpfError;
    for (const c of porCpf ?? []) ids.add(c.id);
  }

  // Data de embarque digitada como dd/mm/aaaa (ou aaaa-mm-dd): match exato.
  const dataEmbarque = dataDaBusca(termo);
  if (dataEmbarque) {
    const { data: porEmbarque, error: porEmbarqueError } = await supabase
      .from("casos")
      .select("id")
      .eq("data_embarque", dataEmbarque);
    if (porEmbarqueError) throw porEmbarqueError;
    for (const c of porEmbarque ?? []) ids.add(c.id);
  }

  return [...ids];
}

/** Casos por página em Acompanhar Casos. */
export const CASOS_POR_PAGINA = 50;

export type PaginaCasos = {
  casos: CasoListado[];
  /** Total de casos com os filtros (todas as páginas). */
  total: number;
  pagina: number;
  porPagina: number;
};

/** Filtros da tela -> argumentos comuns das funções do banco (lista e barra). */
function argumentosFiltros(filtros: FiltrosCasos, ids: string[] | null) {
  return {
    p_tipo: filtros.tipo ?? null,
    p_filial: filtros.filial ?? null,
    p_vendedor: filtros.vendedor ?? null,
    p_data_inicio: filtros.dataInicio && DATA_FORMATO.test(filtros.dataInicio) ? filtros.dataInicio : null,
    p_data_fim: filtros.dataFim && DATA_FORMATO.test(filtros.dataFim) ? filtros.dataFim : null,
    p_teste: Boolean(filtros.mostrarTeste),
    p_ids: ids,
    p_prazo: filtros.prazo ?? (filtros.aberto ? "aberto" : null),
    p_hoje: hojeLocalIso(),
    p_prioridade: filtros.prioridade ? (grauDoFiltro(filtros.prioridade) ?? 0) : null,
  };
}

/**
 * Uma página de Acompanhar Casos, ordenada e paginada no banco
 * (casos_lista_pagina — mesma visibilidade da RLS de casos). Ordem padrão
 * (sem `ordem`): não resolvidos primeiro, por prioridade (Urgente → Sem
 * grau), prazo de vigência mais próximo/vencido e tempo parado na etapa;
 * depois os resolvidos, do mais recente. `ordem` = "parado" | "prioridade"
 * substitui a padrão. Depois só busca as linhas dos ids da página (RLS
 * normal) e devolve na mesma ordem.
 */
export async function listarCasos(filtros: FiltrosCasos, pagina = 1): Promise<PaginaCasos> {
  const supabase = await createClient();
  const vazio: PaginaCasos = { casos: [], total: 0, pagina, porPagina: CASOS_POR_PAGINA };

  let ids: string[] | null = null;
  if (filtros.busca?.trim()) {
    ids = await idsCasosPorBusca(supabase, filtros.busca);
    if (ids.length === 0) return vazio;
  }

  const { data: pagina_, error: paginaError } = await supabase.rpc("casos_lista_pagina", {
    ...argumentosFiltros(filtros, ids),
    p_status: filtros.status ?? null,
    p_ordem: filtros.ordem ?? null,
    p_limite: CASOS_POR_PAGINA,
    p_offset: (Math.max(1, pagina) - 1) * CASOS_POR_PAGINA,
  });
  if (paginaError) throw paginaError;
  const idsPagina = (pagina_ ?? []).map((l) => l.id);
  const total = Number(pagina_?.[0]?.total ?? 0);
  if (idsPagina.length === 0) return vazio;

  const { data: linhas, error } = await supabase
    .from("casos")
    .select(
      "id, protocolo, tipo_caso, cliente_nome, status_atual, prazo_vigencia, data_embarque, filial, criado_em, vendedor_dono, contrato_numero, contrato_novo, contrato_origem, subtipo_recadastro, caso_teste, prioridade"
    )
    .in("id", idsPagina);
  if (error) throw error;
  const porId = new Map((linhas ?? []).map((c) => [c.id, c]));
  const casos = idsPagina.flatMap((id) => {
    const c = porId.get(id);
    return c ? [c] : [];
  });

  const nomesPorId = await carregarNomesUsuariosCasos(supabase, idsPagina);
  const resolvidoEm = await carregarResolvidoEm(
    supabase,
    casos.filter((c) => c.status_atual === "resolvido").map((c) => c.id)
  );

  return {
    casos: casos.map((c) => ({
      ...c,
      donoNome: nomesPorId.get(c.vendedor_dono) ?? "—",
      resolvidoEm: c.status_atual === "resolvido" ? (resolvidoEm.get(c.id) ?? null) : null,
    })),
    total,
    pagina,
    porPagina: CASOS_POR_PAGINA,
  };
}

export type ContagemStatus = {
  porStatus: Record<StatusCaso, number>;
  total: number;
  /** Não resolvidos com prazo já passado. */
  vencidos: number;
  /** Não resolvidos que vencem de hoje até daqui a 5 dias. */
  vencemEm5: number;
};

/**
 * Barra "Casos por status": count por status no banco (casos_contagem_barra,
 * mesma visibilidade da lista) com os filtros da lista MENOS o
 * Status, que a barra ignora de propósito (escolher "Inicial" não zera os
 * outros). A busca usa a mesma resolução de ids da lista.
 */
export async function contarCasosPorStatus(filtros: FiltrosCasos): Promise<ContagemStatus> {
  const supabase = await createClient();
  const vazio: ContagemStatus = {
    porStatus: Object.fromEntries(STATUS_ORDEM.map((s) => [s, 0])) as Record<StatusCaso, number>,
    total: 0,
    vencidos: 0,
    vencemEm5: 0,
  };

  let ids: string[] | null = null;
  if (filtros.busca?.trim()) {
    ids = await idsCasosPorBusca(supabase, filtros.busca);
    if (ids.length === 0) return vazio;
  }

  const { data, error } = await supabase.rpc("casos_contagem_barra", argumentosFiltros(filtros, ids));
  if (error) throw error;

  for (const linha of data ?? []) {
    vazio.porStatus[linha.status] = Number(linha.total);
    vazio.total += Number(linha.total);
    vazio.vencidos += Number(linha.vencidos);
    vazio.vencemEm5 += Number(linha.vencem_5);
  }
  return vazio;
}
