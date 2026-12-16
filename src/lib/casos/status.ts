import type { StatusCaso } from "@/lib/supabase/types";

// Fonte única da ordem/lista de status — usada por Acompanhar Casos (filtro),
// Dashboard e Painel de Gestão (métricas por status).
export const STATUS_ORDEM: readonly StatusCaso[] = [
  "inicial",
  "recepcionado",
  "em_andamento_interno",
  "pendente_fornecedor",
  "pendente_cliente",
  "reavaliacao",
  "ouvidoria",
  "resolvido",
];

/** Status entre os quais o caso circula livremente depois de Recepcionado. */
export const STATUS_LIVRES: readonly StatusCaso[] = [
  "em_andamento_interno",
  "pendente_fornecedor",
  "pendente_cliente",
  "reavaliacao",
];

/** Únicos destinos que o vendedor dono pode escolher (no banco: validar_transicao_status). */
export const STATUS_DESTINO_VENDEDOR: readonly StatusCaso[] = [
  "em_andamento_interno",
  "pendente_fornecedor",
  "pendente_cliente",
];

/** Tempo "com a loja" na linha de tempo por situação. */
export const STATUS_COM_A_LOJA: readonly StatusCaso[] = ["recepcionado", "em_andamento_interno", "reavaliacao"];

/** Status que esperam alguém de fora (fornecedor ou cliente). */
export const STATUS_ESPERANDO_TERCEIRO: readonly StatusCaso[] = ["pendente_fornecedor", "pendente_cliente"];

function semAtual(atual: StatusCaso): StatusCaso[] {
  return STATUS_LIVRES.filter((s) => s !== atual);
}

/**
 * Próximos status válidos a partir do atual. Espelha a trigger
 * validar_transicao_status (20261216000005), que é quem impõe a regra no
 * banco — esta tabela só decide o que a tela oferece. A reabertura de
 * Resolvido (só adm, no banco) não aparece aqui: não há botão para isso.
 * Ouvidoria continua saindo só de Em andamento interno, e só para o adm.
 */
const PROXIMOS_STATUS: Record<StatusCaso, StatusCaso[]> = {
  inicial: ["recepcionado"],
  recepcionado: [...STATUS_LIVRES],
  em_andamento_interno: [...semAtual("em_andamento_interno"), "ouvidoria", "resolvido"],
  pendente_fornecedor: [...semAtual("pendente_fornecedor"), "resolvido"],
  pendente_cliente: [...semAtual("pendente_cliente"), "resolvido"],
  reavaliacao: [...semAtual("reavaliacao"), "resolvido"],
  ouvidoria: ["resolvido"],
  resolvido: [],
};

/**
 * @param ehAdmin adm/adm_master (únicos que levam a Ouvidoria)
 * @param gerencia true para quem gerencia o caso (adm ou gerente da filial);
 *   false para o vendedor dono, que só alterna entre andamento e pendentes.
 */
export function proximosStatusValidos(statusAtual: StatusCaso, ehAdmin: boolean, gerencia = true): StatusCaso[] {
  let opcoes = PROXIMOS_STATUS[statusAtual];
  if (!ehAdmin) opcoes = opcoes.filter((s) => s !== "ouvidoria");
  if (!ehAdmin && !gerencia) opcoes = opcoes.filter((s) => STATUS_DESTINO_VENDEDOR.includes(s));
  return opcoes;
}
