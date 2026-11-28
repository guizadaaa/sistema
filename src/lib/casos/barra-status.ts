// Barra "Casos por status" de Acompanhar Casos. Puro: a página monta e os
// testes verificam.

import { STATUS_ORDEM } from "@/lib/casos/status";
import type { PrioridadeFiltro } from "@/lib/casos/prioridade";
import type { FilialCvc, StatusCaso, TipoCaso } from "@/lib/supabase/types";

export type FiltrosTelaCasos = {
  status?: StatusCaso;
  tipo?: TipoCaso;
  filial?: FilialCvc;
  vendedor?: string;
  busca?: string;
  dataInicio?: string;
  dataFim?: string;
  mostrarTeste?: boolean;
  /** "vencido": não resolvidos com prazo passado; "vence5": não resolvidos que vencem de hoje a hoje+5. */
  prazo?: PrazoFiltro;
  /** Só não resolvidos (aberto=1). */
  aberto?: boolean;
  /** Grau de prioridade (prioridade=urgente|alta|media|baixa|sem). */
  prioridade?: PrioridadeFiltro;
  /**
   * Sem ordem: a ordem padrão (não resolvidos primeiro, por prioridade, prazo
   * e tempo parado; depois os resolvidos). "parado": mais tempo na etapa
   * atual primeiro; "prioridade": Urgente → Sem grau, depois o mais parado.
   */
  ordem?: OrdemFiltro;
  /** Página da lista (1 = primeira; não vai para a URL). */
  pagina?: number;
};

export function lerPagina(valor: unknown): number {
  const n = typeof valor === "string" && /^\d{1,5}$/.test(valor) ? Number(valor) : 1;
  return n >= 1 ? n : 1;
}

export type OrdemFiltro = "parado" | "prioridade";

export function lerOrdemFiltro(valor: unknown): OrdemFiltro | undefined {
  return valor === "parado" || valor === "prioridade" ? valor : undefined;
}

export type PrazoFiltro = "vencido" | "vence5";

export function lerPrazoFiltro(valor: unknown): PrazoFiltro | undefined {
  return valor === "vencido" || valor === "vence5" ? valor : undefined;
}

/**
 * URL da lista com os filtros atuais e a mudança pedida (undefined remove o
 * filtro). Qualquer mudança que não seja só de página volta para a página 1.
 */
export function urlCasos(filtros: FiltrosTelaCasos, mudanca: Partial<FiltrosTelaCasos> = {}): string {
  const soPagina = Object.keys(mudanca).every((k) => k === "pagina");
  const f = { ...filtros, ...mudanca, pagina: soPagina ? (mudanca.pagina ?? filtros.pagina) : undefined };
  const q = new URLSearchParams();
  if (f.busca) q.set("busca", f.busca);
  if (f.status) q.set("status", f.status);
  if (f.tipo) q.set("tipo", f.tipo);
  if (f.filial) q.set("filial", f.filial);
  if (f.vendedor) q.set("vendedor", f.vendedor);
  if (f.dataInicio) q.set("dataInicio", f.dataInicio);
  if (f.dataFim) q.set("dataFim", f.dataFim);
  if (f.mostrarTeste) q.set("mostrarTeste", "1");
  if (f.prazo) q.set("prazo", f.prazo);
  if (f.prioridade) q.set("prioridade", f.prioridade);
  if (f.aberto) q.set("aberto", "1");
  if (f.ordem) q.set("ordem", f.ordem);
  if (f.pagina && f.pagina > 1) q.set("pagina", String(f.pagina));
  const s = q.toString();
  return s ? `/casos?${s}` : "/casos";
}

export type Segmento = { status: StatusCaso; quantidade: number; percentual: number };

/** Um pedaço por status, sempre na ordem da lista (zerados inclusive); % arredondado. */
export function segmentosStatus(porStatus: Record<StatusCaso, number>): Segmento[] {
  const total = STATUS_ORDEM.reduce((soma, s) => soma + (porStatus[s] ?? 0), 0);
  return STATUS_ORDEM.map((status) => {
    const quantidade = porStatus[status] ?? 0;
    return { status, quantidade, percentual: total ? Math.round((quantidade / total) * 100) : 0 };
  });
}

/** Clicar na etiqueta: aplica o status; clicar de novo no já selecionado volta para "Todos". */
export function statusAoClicar(atual: StatusCaso | undefined, clicado: StatusCaso): StatusCaso | undefined {
  return atual === clicado ? undefined : clicado;
}

export function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}
