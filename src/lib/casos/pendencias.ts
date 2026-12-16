import { duracaoEmDiasFracionarios } from "@/lib/casos/duracao";
import { STATUS_COM_A_LOJA } from "@/lib/casos/status";
import type { ResultadoPendenciaCliente, StatusCaso, TipoCaso, TipoDesfecho } from "@/lib/supabase/types";

/**
 * Dias, desde a entrada em Pendente cliente, em que o dono e os gerentes da
 * filial recebem lembrete no sino. Espelha public.pendencia_cliente_marcos()
 * (20261216000005), que é quem dispara de fato; o último marco pergunta se
 * é para encerrar como "Cliente não respondeu".
 */
export const LEMBRETES_PENDENTE_CLIENTE_DIAS = [3, 7, 15] as const;

/** Limite da proposta ao cliente (mesmo check de casos_pendencias). */
export const PROPOSTA_MAX = 500;
/** Limite do nome do fornecedor (mesmo check de casos_pendencias). */
export const FORNECEDOR_MAX = 100;

export type TempoPorSituacao = { loja: number; fornecedor: number; cliente: number };

/**
 * Dias (fracionários) somados por situação a partir do histórico de status:
 * Loja = Recepcionado + Em andamento interno + Reavaliação; Fornecedor e
 * Cliente = os pendentes. Inicial, Ouvidoria e Resolvido não entram.
 */
export function tempoPorSituacao(historico: readonly { status: StatusCaso; duracao: string }[]): TempoPorSituacao {
  const tempo: TempoPorSituacao = { loja: 0, fornecedor: 0, cliente: 0 };
  for (const h of historico) {
    const dias = duracaoEmDiasFracionarios(h.duracao);
    if (STATUS_COM_A_LOJA.includes(h.status)) tempo.loja += dias;
    else if (h.status === "pendente_fornecedor") tempo.fornecedor += dias;
    else if (h.status === "pendente_cliente") tempo.cliente += dias;
  }
  return tempo;
}

function dias(n: number): string {
  const inteiro = Math.floor(n);
  return `${inteiro} dia${inteiro === 1 ? "" : "s"}`;
}

/** "Loja: 6 dias · Fornecedor: 12 dias · Cliente: 9 dias". */
export function descricaoTempoPorSituacao(tempo: TempoPorSituacao): string {
  return `Loja: ${dias(tempo.loja)} · Fornecedor: ${dias(tempo.fornecedor)} · Cliente: ${dias(tempo.cliente)}`;
}

/** Desfecho sugerido ao resolver saindo de Pendente cliente. */
export function desfechoSugerido(resultado: ResultadoPendenciaCliente | null | undefined): TipoDesfecho | null {
  if (resultado === "recusou") return "cliente_recusou";
  if (resultado === "nao_respondeu") return "cliente_nao_respondeu";
  return null;
}

export type DadosExigidos = {
  /** Prazo de vigência (recepcionar; CREDIPAX não tem). */
  prazo: boolean;
  /** Fornecedor + data prevista de retorno (entrar em Pendente fornecedor). */
  fornecedor: boolean;
  /** Proposta + data de envio (entrar em Pendente cliente). */
  proposta: boolean;
  /** Resultado da proposta (sair de Pendente cliente para Em andamento interno ou Resolvido). */
  resultado: boolean;
};

/** O que a mudança de status pede antes de confirmar — mesma regra de validar_transicao_status. */
export function dadosExigidos(atual: StatusCaso, destino: StatusCaso, tipoCaso: TipoCaso): DadosExigidos {
  return {
    prazo: destino === "recepcionado" && tipoCaso !== "credipax",
    fornecedor: destino === "pendente_fornecedor",
    proposta: destino === "pendente_cliente",
    resultado: atual === "pendente_cliente" && (destino === "em_andamento_interno" || destino === "resolvido"),
  };
}

export function exigeDialogo(d: DadosExigidos): boolean {
  return d.prazo || d.fornecedor || d.proposta || d.resultado;
}
