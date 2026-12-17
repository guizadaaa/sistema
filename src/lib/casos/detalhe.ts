import "server-only";

import { carregarNomesUsuariosCasos } from "@/lib/casos/nomes";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import { CacheUrlsAssinadas } from "@/lib/vitrine/cache-urls";

type CasoRow = Database["public"]["Tables"]["casos"]["Row"];
type AnexoRow = Database["public"]["Tables"]["anexos"]["Row"];
type ContratoAdicionalRow = Database["public"]["Tables"]["casos_contratos_adicionais"]["Row"];
type ReciboRecadastradoRow = Database["public"]["Tables"]["casos_recibos_recadastrados"]["Row"];
type ComplementoRow = Database["public"]["Tables"]["casos_complementos"]["Row"];
type StatusHistoricoComDuracaoRow = Database["public"]["Views"]["status_historico_com_duracao"]["Row"];
export type DesfechoVisivelRow = Database["public"]["Views"]["desfechos_visivel"]["Row"];
type ImplicacaoRow = Database["public"]["Tables"]["implicacoes"]["Row"];
type PrioridadeHistoricoRow = Database["public"]["Tables"]["casos_prioridade_historico"]["Row"];
type PrazoHistoricoRow = Database["public"]["Tables"]["casos_prazo_historico"]["Row"];
type EmbarqueHistoricoRow = Database["public"]["Tables"]["casos_embarque_historico"]["Row"];
export type PendenciaRow = Database["public"]["Tables"]["casos_pendencias"]["Row"];

export type PrazoHistoricoComNome = PrazoHistoricoRow & { alteradoPorNome: string };
export type EmbarqueHistoricoComNome = EmbarqueHistoricoRow & { alteradoPorNome: string };
export type PendenciaComNome = PendenciaRow & { criadoPorNome: string; encerradoPorNome: string | null };

export type PrioridadeHistoricoComNome = PrioridadeHistoricoRow & { alteradoPorNome: string };

export type HistoricoComNome = StatusHistoricoComDuracaoRow & { alteradoPorNome: string };
export type ComplementoComNome = ComplementoRow & { criadoPorNome: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ImagemDescricao = { id: string; nome: string; url: string };

export type DetalheCaso = {
  caso: CasoRow;
  /** Imagens coladas na Descrição ao criar o caso (anexos tipo imagem_descricao), com signed URL curta. */
  imagensDescricao: ImagemDescricao[];
  donoNome: string;
  criadoPorNome: string;
  historico: HistoricoComNome[];
  /** Definição e mudanças do grau de prioridade, da mais antiga à mais recente. */
  historicoPrioridade: PrioridadeHistoricoComNome[];
  /** Definição e mudanças do prazo de vigência (de → para, quem, quando). */
  historicoPrazo: PrazoHistoricoComNome[];
  /** Data de embarque adicionada/alterada depois da criação (de → para, quem, quando). */
  historicoEmbarque: EmbarqueHistoricoComNome[];
  /** Entradas em Pendente fornecedor/cliente, da mais antiga à mais recente. */
  pendencias: PendenciaComNome[];
  anexos: AnexoRow[];
  contratosAdicionais: ContratoAdicionalRow[];
  /** Só em casos de Recadastro (vazio nos demais tipos). */
  recibosRecadastrados: ReciboRecadastradoRow[];
  complementos: ComplementoComNome[];
  desfechos: DesfechoVisivelRow[];
  implicacao: ImplicacaoRow | null;
};

/**
 * Retorna null quando o caso não existe OU quando o usuário atual não tem
 * RLS para vê-lo — os dois casos são indistinguíveis de propósito (RLS
 * simplesmente filtra a linha), e a página trata ambos como 404 em vez de
 * vazar se o id existe para quem não deveria saber disso (evita IDOR por
 * enumeração de ids).
 */
export async function buscarDetalheCaso(id: string): Promise<DetalheCaso | null> {
  // Id que nem é UUID (ex.: /casos/999999): "não encontrado", não erro de banco.
  if (!UUID.test(id)) return null;
  const supabase = await createClient();

  const { data: caso, error: casoError } = await supabase.from("casos").select("*").eq("id", id).maybeSingle();

  if (casoError) throw casoError;
  if (!caso) return null;

  const [
    { data: historico, error: historicoError },
    { data: anexos, error: anexosError },
    { data: contratosAdicionais, error: contratosAdicionaisError },
    { data: recibosRecadastrados, error: recibosRecadastradosError },
    { data: complementos, error: complementosError },
    { data: desfechos, error: desfechosError },
    { data: implicacao, error: implicacaoError },
    { data: historicoPrioridade, error: historicoPrioridadeError },
    { data: historicoPrazo, error: historicoPrazoError },
    { data: historicoEmbarque, error: historicoEmbarqueError },
    { data: pendencias, error: pendenciasError },
  ] = await Promise.all([
    supabase
      .from("status_historico_com_duracao")
      .select("*")
      .eq("caso_id", id)
      .order("entrou_em", { ascending: true }),
    supabase.from("anexos").select("*").eq("caso_id", id).order("enviado_em", { ascending: false }),
    supabase
      .from("casos_contratos_adicionais")
      .select("*")
      .eq("caso_id", id)
      .order("criado_em", { ascending: true }),
    supabase
      .from("casos_recibos_recadastrados")
      .select("*")
      .eq("caso_id", id)
      .order("criado_em", { ascending: true }),
    supabase.from("casos_complementos").select("*").eq("caso_id", id).order("criado_em", { ascending: true }),
    supabase.from("desfechos_visivel").select("*").eq("caso_id", id).order("criado_em", { ascending: false }),
    supabase.from("implicacoes").select("*").eq("caso_id", id).maybeSingle(),
    supabase.from("casos_prioridade_historico").select("*").eq("caso_id", id).order("alterado_em", { ascending: true }),
    supabase.from("casos_prazo_historico").select("*").eq("caso_id", id).order("alterado_em", { ascending: true }),
    supabase.from("casos_embarque_historico").select("*").eq("caso_id", id).order("alterado_em", { ascending: true }),
    supabase.from("casos_pendencias").select("*").eq("caso_id", id).order("inicio", { ascending: true }),
  ]);

  if (historicoError) throw historicoError;
  if (anexosError) throw anexosError;
  if (contratosAdicionaisError) throw contratosAdicionaisError;
  if (recibosRecadastradosError) throw recibosRecadastradosError;
  if (complementosError) throw complementosError;
  if (desfechosError) throw desfechosError;
  if (implicacaoError) throw implicacaoError;
  if (historicoPrioridadeError) throw historicoPrioridadeError;
  if (historicoPrazoError) throw historicoPrazoError;
  if (historicoEmbarqueError) throw historicoEmbarqueError;
  if (pendenciasError) throw pendenciasError;

  const nomesPorId = await carregarNomesUsuariosCasos(supabase, [caso.id]);

  // imagem_descricao é anexo só por herança de RLS/Storage/retenção — na tela
  // vai abaixo da Descrição, nunca na lista de Anexos. Purgada por retenção
  // (storage_path nulo) simplesmente some.
  const todosAnexos = anexos ?? [];
  const anexosDocumentos = todosAnexos.filter((a) => a.tipo_documento !== "imagem_descricao");
  const imagensDescricao = await gerarUrlsImagensDescricao(
    supabase,
    todosAnexos.filter((a) => a.tipo_documento === "imagem_descricao" && a.storage_path)
  );

  return {
    caso,
    imagensDescricao,
    donoNome: nomesPorId.get(caso.vendedor_dono) ?? "—",
    criadoPorNome: nomesPorId.get(caso.criado_por) ?? "—",
    historico: (historico ?? []).map((h) => ({ ...h, alteradoPorNome: nomesPorId.get(h.alterado_por) ?? "—" })),
    historicoPrioridade: (historicoPrioridade ?? []).map((h) => ({ ...h, alteradoPorNome: nomesPorId.get(h.alterado_por) ?? "—" })),
    historicoPrazo: (historicoPrazo ?? []).map((h) => ({
      ...h,
      alteradoPorNome: h.alterado_por ? (nomesPorId.get(h.alterado_por) ?? "—") : "Sistema",
    })),
    historicoEmbarque: (historicoEmbarque ?? []).map((h) => ({
      ...h,
      alteradoPorNome: h.alterado_por ? (nomesPorId.get(h.alterado_por) ?? "—") : "Sistema",
    })),
    pendencias: (pendencias ?? []).map((p) => ({
      ...p,
      criadoPorNome: nomesPorId.get(p.criado_por) ?? "—",
      encerradoPorNome: p.encerrado_por ? (nomesPorId.get(p.encerrado_por) ?? "—") : null,
    })),
    anexos: anexosDocumentos,
    contratosAdicionais: contratosAdicionais ?? [],
    recibosRecadastrados: recibosRecadastrados ?? [],
    complementos: (complementos ?? []).map((c) => ({ ...c, criadoPorNome: nomesPorId.get(c.criado_por) ?? "—" })),
    desfechos: desfechos ?? [],
    implicacao: implicacao ?? null,
  };
}

// URLs estáveis das imagens da descrição: sem isso, cada carregamento gerava
// um token novo e o navegador baixava as imagens de novo. Documento de
// cliente: validade menor que a da Vitrine — 24 h, reaproveitada enquanto
// faltar mais de 2 h. Só para caminhos que o select com RLS devolveu (o
// "Baixar" dos documentos continua com URL de 60 s sob demanda).
const cacheUrlsImagensDescricao = new CacheUrlsAssinadas({ validadeS: 24 * 60 * 60, folgaMinimaS: 2 * 60 * 60 });

async function gerarUrlsImagensDescricao(
  supabase: Awaited<ReturnType<typeof createClient>>,
  imagens: AnexoRow[]
): Promise<ImagemDescricao[]> {
  if (imagens.length === 0) return [];

  const caminhos = imagens.map((i) => i.storage_path as string);
  let urlPorCaminho: Map<string, string>;
  try {
    urlPorCaminho = await cacheUrlsImagensDescricao.obter(caminhos, async (faltando, validadeS) => {
      const { data, error } = await supabase.storage.from("anexos").createSignedUrls(faltando, validadeS);
      if (error) throw error;
      return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
    });
  } catch (error) {
    // Imagem é complemento visual — falha aqui não derruba a tela do caso.
    console.error("Erro ao gerar signed URLs das imagens da descrição:", error);
    return [];
  }

  return imagens.flatMap((i) => {
    const url = urlPorCaminho.get(i.storage_path as string);
    return url ? [{ id: i.id, nome: i.nome_arquivo ?? "imagem", url }] : [];
  });
}
