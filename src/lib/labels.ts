import type {
  AcaoAuditoria,
  ResultadoPendenciaCliente,
  FilialCvc,
  MotivoCaso,
  OrigemRemarcacaoComCusto,
  PerfilUsuario,
  QuemPagaMulta,
  StatusCaso,
  SubtipoRecadastro,
  SubtipoReembolso,
  SubtipoRemarcacao,
  TipoCaso,
  TipoDesfecho,
  TipoDocumentoAnexo,
  TipoNotificacao,
} from "@/lib/supabase/types";
import { NOME_LOJA } from "@/lib/lojas";

export const PERFIL_LABELS: Record<PerfilUsuario, string> = {
  vendedor: "Vendedor",
  gerente: "Gerente",
  adm: "Adm",
  adm_master: "Adm Master",
};

export const FILIAL_LABELS: Record<FilialCvc, string> = NOME_LOJA;

export const TIPO_CASO_LABELS: Record<TipoCaso, string> = {
  alteracao_data: "Alteração de data",
  cancelamento: "Cancelamento",
  recadastro_sem_reserva: "Recadastro",
  inadimplencia: "Cancelamento por inadimplência",
  credipax: "CREDIPAX",
};

// Subtipo do tipo de caso Recadastro (tipo_caso = recadastro_sem_reserva).
// Não confundir com o desfecho "recadastro" (tipo_desfecho).
export const SUBTIPO_RECADASTRO_LABELS: Record<SubtipoRecadastro, string> = {
  troca_passageiro: "Troca de passageiro",
  inclusao_passageiro: "Inclusão de passageiro",
  troca_fornecedor: "Troca de fornecedor",
  inclusao_servicos: "Inclusão de serviços",
};

export const MOTIVO_LABELS: Record<MotivoCaso, string> = {
  pedido_cliente: "Pedido do cliente",
  erro_vendedor: "Erro do vendedor",
  fornecedor: "Fornecedor",
};

export const ANEXO_TIPO_LABELS: Record<TipoDocumentoAnexo, string> = {
  carta_cancelamento: "Carta de cancelamento",
  atestado_saude: "Atestado de saúde",
  certidao_obito: "Certidão de óbito",
  fastzap: "FastZap",
  orbium: "Orbium",
  systur: "Systur",
  atlas: "Atlas",
  outro: "Outro",
  imagem_descricao: "Imagem da descrição",
};

export const STATUS_LABELS: Record<StatusCaso, string> = {
  inicial: "Inicial",
  recepcionado: "Recepcionado",
  em_andamento_interno: "Em andamento interno",
  pendente_fornecedor: "Pendente fornecedor",
  pendente_cliente: "Pendente cliente",
  reavaliacao: "Reavaliação",
  resolvido: "Resolvido",
  ouvidoria: "Ouvidoria",
};

/**
 * Nome curto do status onde não cabe o completo (celular, cabeçalho da
 * tabela em tela média): o badge nunca quebra linha. O nome completo vai
 * no `title`.
 */
export const STATUS_LABELS_CURTOS: Record<StatusCaso, string> = {
  ...STATUS_LABELS,
  em_andamento_interno: "Em andamento",
  pendente_fornecedor: "Pend. fornecedor",
  pendente_cliente: "Pend. cliente",
};

export const TIPO_DESFECHO_LABELS: Record<TipoDesfecho, string> = {
  reembolso: "Reembolso",
  remarcacao: "Remarcação",
  carta_credito: "Carta de crédito",
  recadastro: "Recadastro",
  cliente_recusou: "Cliente recusou a proposta",
  cliente_nao_respondeu: "Cliente não respondeu",
};

/** Resultado da proposta ao sair do Pendente cliente. */
export const RESULTADO_PENDENCIA_LABELS: Record<ResultadoPendenciaCliente, string> = {
  aceitou: "Aceitou",
  recusou: "Recusou",
  contraproposta: "Fez contraproposta",
  nao_respondeu: "Não respondeu",
};

/** Texto do histórico na saída do Pendente cliente ("Cliente recusou"). */
export const RESULTADO_PENDENCIA_HISTORICO: Record<ResultadoPendenciaCliente, string> = {
  aceitou: "Cliente aceitou",
  recusou: "Cliente recusou",
  contraproposta: "Cliente fez contraproposta",
  nao_respondeu: "Cliente não respondeu",
};

export const SUBTIPO_REEMBOLSO_LABELS: Record<SubtipoReembolso, string> = {
  integral: "Integral",
  parcial: "Parcial",
  sem_reembolso: "Sem reembolso",
};

export const SUBTIPO_REMARCACAO_LABELS: Record<SubtipoRemarcacao, string> = {
  sem_custo: "Sem custo (fornecedor)",
  com_custo: "Com custo (voluntário)",
};

// Só se aplica a subtipo_remarcacao = 'com_custo' — mesmo papel de
// origem_reembolso_integral (fornecedor/saúde): motivo = 'saude' é o único
// que aciona a exigência automática de atestado_saude (ver
// anexoObrigatorioFaltando em validation/desfecho.ts).
export const ORIGEM_REMARCACAO_COM_CUSTO_LABELS: Record<OrigemRemarcacaoComCusto, string> = {
  saude: "Saúde",
  outro: "Outro motivo",
};

export const QUEM_PAGA_LABELS: Record<QuemPagaMulta, string> = {
  cliente: "Cliente",
  vendedor: "Vendedor",
};

export const ACAO_AUDITORIA_LABELS: Record<AcaoAuditoria, string> = {
  insert: "Criação",
  update: "Alteração",
  delete: "Exclusão",
  download_signed_url: "Download de anexo",
};

// Nomes das tabelas que os triggers de auditoria realmente gravam (ver
// log_auditoria em 20260717000001_auditoria.sql) — tg_table_name entrega o
// nome cru da tabela, aqui só a versão amigável pra exibição.
export const TABELA_AUDITORIA_LABELS: Record<string, string> = {
  usuarios: "Usuários",
  implicacoes: "Implicações financeiras",
  desfechos: "Desfechos",
  anexos: "Anexos",
  casos: "Casos",
  casos_pendencias: "Pendências",
};

export const TIPO_NOTIFICACAO_LABELS: Record<TipoNotificacao, string> = {
  prazo_vencendo: "Prazo vencendo",
  caso_novo: "Caso novo",
  delegacao_expirando: "Delegação expirando",
  vendas_importadas: "Vendas atualizadas",
  prioridade_alta: "Prioridade alta",
  erro_servidor: "Erro no servidor",
  pendencia_lembrete: "Lembrete de pendência",
};
