import { z } from "zod";

import { cpfValido, somenteDigitos } from "./cpf";
import type { FilialCvc, GrauPrioridade, MotivoCaso, PerfilUsuario, SubtipoRecadastro, TipoCaso } from "@/lib/supabase/types";
import { LOJAS } from "@/lib/lojas";

export const TIPOS_CASO: readonly TipoCaso[] = [
  "alteracao_data",
  "cancelamento",
  "recadastro_sem_reserva",
  "inadimplencia",
  // Sempre por último no select.
  "credipax",
];

// Cancelamento é restrito a gerente/adm/adm_master — mesma regra reforçada na
// policy casos_insert (RLS, supabase/migrations/20260721000001). Esta função
// só espelha a regra para a UI e a validação do server action; o banco é
// quem de fato impede a criação, nunca confiar só nisto aqui.
const PERFIS_QUE_CRIAM_CANCELAMENTO: readonly PerfilUsuario[] = ["gerente", "adm", "adm_master"];

export function tiposCasoPermitidos(perfil: PerfilUsuario): readonly TipoCaso[] {
  if (PERFIS_QUE_CRIAM_CANCELAMENTO.includes(perfil)) return TIPOS_CASO;
  return TIPOS_CASO.filter((t) => t !== "cancelamento");
}

export const MOTIVOS_CASO: readonly MotivoCaso[] = ["pedido_cliente", "erro_vendedor", "fornecedor"];

export const SUBTIPOS_RECADASTRO: readonly SubtipoRecadastro[] = [
  "troca_passageiro",
  "inclusao_passageiro",
  "troca_fornecedor",
  "inclusao_servicos",
];

// Regra única de número de 14 dígitos (casos_contrato_numero_formato) —
// usada no contrato principal, nos contratos adicionais
// (casos_contratos_adicionais_formato) e nos recibos recadastrados
// (casos_recibos_recadastrados_formato). Só o rótulo da mensagem muda.
function numero14DigitosSchema(rotulo: string) {
  return z
    .string()
    .transform(somenteDigitos)
    .refine((v) => v.length === 14, `${rotulo} deve ter exatamente 14 números`);
}

const contratoNumeroSchema = numero14DigitosSchema("Contrato");

export const contratoAdicionalSchema = contratoNumeroSchema;
export const reciboRecadastradoSchema = numero14DigitosSchema("Recibo");

/** Campo vazio no form chega como "" — vira undefined (não informado). */
function opcional<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), schema.optional());
}

// Opcional, só em inadimplência na criação (casos_contrato_origem_por_tipo
// ainda aceita cancelamento pelos casos antigos).
const contratoOrigemSchema = opcional(numero14DigitosSchema("Contrato de origem"));

// Opcional, só em Cancelamento (casos_contrato_novo_por_tipo). Não define a filial.
const contratoNovoSchema = opcional(numero14DigitosSchema("Novo contrato"));

export const MENSAGEM_CONTRATO_NOVO_IGUAL = "O novo contrato não pode ser igual ao original";

const dataSchema = (mensagemVazio: string) =>
  z
    .string({ message: mensagemVazio })
    .min(1, mensagemVazio)
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)), "Data inválida");

/** Tipos de caso de cancelamento — os únicos que aceitam "Contrato de origem". */
export const TIPOS_CASO_CANCELAMENTO: readonly TipoCaso[] = ["cancelamento", "inadimplencia"];

// Comuns a todos os tipos, inclusive CREDIPAX.
const camposBase = {
  vendedorDono: z.string().uuid("Selecione o dono do caso"),
  clienteNome: z.string().trim().min(1, "Informe o nome completo do contratante"),
  clienteCpf: z
    .string()
    .transform(somenteDigitos)
    .refine((v) => v.length === 11, "CPF deve ter 11 dígitos")
    .refine(cpfValido, "CPF inválido"),
  // Obrigatória na criação (nada pré-selecionado na tela). No banco é
  // nullable só pelos casos antigos ("Sem grau") — 20261130000002.
  prioridade: z
    .enum(["1", "2", "3", "4"], { message: "Escolha a prioridade do caso" })
    .transform((v) => Number(v) as GrauPrioridade),
};

// Todos menos CREDIPAX. O prazo de vigência não é mais pedido na criação:
// vem ao recepcionar (gerente/adm). A data de embarque aceita qualquer data,
// inclusive passada.
const camposComuns = {
  ...camposBase,
  contratoNumero: contratoNumeroSchema,
  dataEmbarque: dataSchema("Informe a data de embarque"),
};

// As quatro variantes espelham exatamente a constraint casos_campos_por_tipo
// (supabase/migrations/20260716000001_schema.sql): motivo+descricao exigidos
// em alteração de data/cancelamento, só descricao (+ subtipo, ver abaixo) em recadastro, e
// parcelas_em_aberto+data_cancelamento (sem motivo/descricao) em
// inadimplência. Mesma regra nos dois lados — client (UX) e o insert no
// server action (defesa em profundidade) — para nunca divergir da constraint.
const alteracaoDataOuCancelamento = z.object({
  ...camposComuns,
  tipoCaso: z.enum(["alteracao_data", "cancelamento"]),
  motivo: z.enum(MOTIVOS_CASO as [MotivoCaso, ...MotivoCaso[]], {
    message: "Selecione o motivo",
  }),
  descricao: z.string().trim().min(1, "Descrição obrigatória"),
});

// subtipoRecadastro: obrigatório aqui, na criação — mesma regra da trigger
// casos_exige_subtipo_recadastro (20261006000008). Não está em
// casos_campos_por_tipo de propósito: lá invalidaria os Recadastro antigos
// (sem subtipo), que continuam válidos e editáveis.
const recadastroSemReserva = z.object({
  ...camposComuns,
  tipoCaso: z.literal("recadastro_sem_reserva"),
  subtipoRecadastro: z.enum(SUBTIPOS_RECADASTRO as [SubtipoRecadastro, ...SubtipoRecadastro[]], {
    message: "Selecione o subtipo do Recadastro",
  }),
  descricao: z.string().trim().min(1, "Descrição obrigatória"),
});

const inadimplencia = z.object({
  ...camposComuns,
  tipoCaso: z.literal("inadimplencia"),
  parcelasEmAberto: z.coerce.number().int("Deve ser um número inteiro").positive("Deve ser maior que zero"),
  dataCancelamento: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Data inválida"),
  contratoOrigem: contratoOrigemSchema,
});

// CREDIPAX: só contratante, dono, prioridade e anexo (o anexo é conferido
// no server action, antes do insert). Sem contrato, prazo, embarque,
// motivo ou descrição (casos_campos_por_tipo / casos_contrato_numero_por_tipo).
// Filial: a do dono; só quando o dono não tem loja (adm) vem do formulário —
// set_caso_defaults recusa se faltar.
const credipax = z.object({
  ...camposBase,
  tipoCaso: z.literal("credipax"),
  filial: opcional(z.enum(LOJAS, { message: "Escolha a filial" })),
});

const cancelamento = alteracaoDataOuCancelamento
  .extend({ tipoCaso: z.literal("cancelamento"), contratoNovo: contratoNovoSchema })
  .refine((d) => !d.contratoNovo || d.contratoNovo !== d.contratoNumero, {
    message: MENSAGEM_CONTRATO_NOVO_IGUAL,
    path: ["contratoNovo"],
  });

export const casoSchema = z.discriminatedUnion("tipoCaso", [
  alteracaoDataOuCancelamento.extend({ tipoCaso: z.literal("alteracao_data") }),
  cancelamento,
  recadastroSemReserva,
  inadimplencia,
  credipax,
]);

export type CasoFormValues = z.infer<typeof casoSchema>;

/** Comentário opcional de cada anexo (anexos_comentario_tamanho). */
export const ANEXO_COMENTARIO_MAXIMO = 300;

/** Comentário do anexo: texto aparado; vazio vira null; acima do limite é recusado. */
export const comentarioAnexoSchema = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => v.length <= ANEXO_COMENTARIO_MAXIMO, `Comentário com no máximo ${ANEXO_COMENTARIO_MAXIMO} caracteres`)
  .transform((v) => (v === "" ? null : v));

/** Ordem do select de categoria do anexo — "outro" sempre por último (e é o padrão). */
export const ANEXO_TIPOS_DOCUMENTO = [
  "carta_cancelamento",
  "atestado_saude",
  "certidao_obito",
  // Prints/arquivos tirados dos sistemas (20261128000002).
  "fastzap",
  "orbium",
  "systur",
  "atlas",
  "outro",
] as const;

// image/webp: imagens são comprimidas no navegador antes do envio
// (lib/comprimir-imagem.ts) e costumam virar WebP.
// text/html: página salva (ex.: tela de erro do Systur). É limpa no
// servidor antes de gravar e só abre em visualizador isolado (sandbox) —
// ver lib/casos/sanitizar-html-anexo.ts e casos/[id]/anexos/[anexoId].
export const ANEXO_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/html"] as const;
/** Extensões aceitas como HTML (navegador pode mandar MIME vazio ou application/octet-stream). */
export const ANEXO_EXTENSOES_HTML = [".html", ".htm"] as const;
/** accept do input de anexo. */
export const ANEXO_ACCEPT = [...ANEXO_MIME_TYPES, ...ANEXO_EXTENSOES_HTML].join(",");
export const ANEXO_FORMATOS_TEXTO = "PDF, JPG, PNG, WebP ou HTML";
/** Imagens que podem ser coladas (Ctrl+V) como anexo — os tipos de imagem de ANEXO_MIME_TYPES. */
export const ANEXO_IMAGEM_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Cache-Control dos arquivos no bucket "anexos": 1 ano (o path é único por envio, com randomUUID). */
export const ANEXO_CACHE_CONTROL_S = "31536000";
export const ANEXO_TAMANHO_MAXIMO_BYTES = 10 * 1024 * 1024; // 10 MB — mesmo limite do bucket

/** Imagens coladas na Descrição: só os formatos de imagem já aceitos em anexos, mesmo limite de tamanho. */
export const DESCRICAO_IMAGEM_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const DESCRICAO_IMAGENS_MAXIMO = 5;

export const FILIAIS: readonly FilialCvc[] = LOJAS;
