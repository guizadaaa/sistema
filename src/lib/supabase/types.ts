// Tipos gerados manualmente a partir de supabase/migrations/*.sql.
// Quando o projeto Supabase estiver criado, prefira regenerar com:
//   npx supabase gen types typescript --project-id <id> > src/lib/supabase/types.ts

export type PerfilUsuario = "vendedor" | "gerente" | "adm" | "adm_master";
export type FilialCvc = "1710" | "1714" | "1730";
export type TelefoneCliente = { numero: string; tipo?: string; contato?: string };
/** Vendedor da venda (calculado na consulta): atual = usuário ativo vinculado; ex = o resto; site = vendas pela internet. */
export type CategoriaVendedor = "atual" | "ex" | "site";
export type FornecedorReserva = {
  categoria?: string | null;
  receptivo?: string | null;
  cidade?: string | null;
  servico?: string | null;
  data_inicial?: string | null;
  data_final?: string | null;
  acordo?: string | null;
};
export type TipoCaso =
  | "alteracao_data"
  | "cancelamento"
  | "recadastro_sem_reserva"
  | "inadimplencia"
  // Sem contrato, prazo e embarque; anexo obrigatório (20261216000004).
  | "credipax";
export type SubtipoRecadastro = "troca_passageiro" | "inclusao_passageiro" | "troca_fornecedor" | "inclusao_servicos";
export type MotivoCaso = "pedido_cliente" | "erro_vendedor" | "fornecedor";
export type StatusCaso =
  | "inicial"
  | "recepcionado"
  | "em_andamento_interno"
  // Pendências (20261216000005): contam como em aberto.
  | "pendente_fornecedor"
  | "pendente_cliente"
  | "reavaliacao"
  | "resolvido"
  | "ouvidoria";
export type TipoDesfecho =
  | "reembolso"
  | "remarcacao"
  | "carta_credito"
  | "recadastro"
  // Saída do Pendente cliente (20261216000005), sem campos adicionais.
  | "cliente_recusou"
  | "cliente_nao_respondeu";
/** Resultado ao sair do Pendente cliente (20261216000005). */
export type ResultadoPendenciaCliente = "aceitou" | "recusou" | "contraproposta" | "nao_respondeu";
export type TipoPendencia = "fornecedor" | "cliente";
export type SubtipoReembolso = "integral" | "parcial" | "sem_reembolso";
export type OrigemReembolsoIntegral = "fornecedor" | "saude";
export type SubtipoRemarcacao = "sem_custo" | "com_custo";
export type OrigemRemarcacaoComCusto = "saude" | "outro";
export type QuemPagaMulta = "cliente" | "vendedor";
export type TipoDocumentoAnexo =
  | "carta_cancelamento"
  | "atestado_saude"
  | "certidao_obito"
  // Prints/arquivos dos sistemas (20261128000002) — nunca contam como documento exigido.
  | "fastzap"
  | "orbium"
  | "systur"
  | "atlas"
  | "outro"
  // Imagem colada na Descrição ao criar o caso — mostrada abaixo da
  // Descrição, fora da lista de Anexos (20261006000001).
  | "imagem_descricao";
export type AcaoAuditoria = "insert" | "update" | "delete" | "download_signed_url";
export type TipoNotificacao =
  | "prazo_vencendo"
  | "caso_novo"
  | "delegacao_expirando"
  | "vendas_importadas"
  | "prioridade_alta"
  | "erro_servidor"
  | "pendencia_lembrete";

/** Grau de prioridade do caso: 1 Baixa, 2 Média, 3 Alta, 4 Urgente (20261130000002). */
export type GrauPrioridade = 1 | 2 | 3 | 4;
export type StatusAvisoImportacao = "confirmado" | "pendente" | "substituido";
export type TipoMaterialApoio = "pdf" | "imagem" | "docx" | "xlsx" | "link";

export interface Database {
  public: {
    Tables: {
      usuarios: {
        Row: {
          id: string;
          nome_completo: string;
          email: string;
          perfil: PerfilUsuario;
          filial: FilialCvc | null;
          ativo: boolean;
          criado_em: string;
        };
        // Nunca inserido pelo client — criado só via trigger on auth.users.
        Insert: Partial<{
          id: string;
          nome_completo: string;
          email: string;
          perfil: PerfilUsuario;
          filial: FilialCvc | null;
          ativo: boolean;
        }>;
        Update: Partial<{
          nome_completo: string;
          email: string;
          perfil: PerfilUsuario;
          filial: FilialCvc | null;
          ativo: boolean;
        }>;
        Relationships: [];
      };
      casos: {
        Row: {
          id: string;
          protocolo: number;
          tipo_caso: TipoCaso;
          motivo: MotivoCaso | null;
          descricao: string | null;
          filial: FilialCvc;
          vendedor_dono: string;
          vendedor_original_nome: string;
          criado_por: string;
          /** Nulo até recepcionar; sempre nulo no CREDIPAX (20261216000004). */
          prazo_vigencia: string | null;
          status_atual: StatusCaso;
          criado_em: string;
          /** Nulo só no CREDIPAX (20261216000004). */
          contrato_numero: string | null;
          cliente_nome: string;
          cliente_cpf: string;
          parcelas_em_aberto: number | null;
          data_cancelamento: string | null;
          caso_teste: boolean;
          /** Só cancelamento/inadimplência (20261006000007). */
          contrato_origem: string | null;
          /** Só Recadastro; obrigatório na criação, NULL nos casos antigos (20261006000008). */
          subtipo_recadastro: SubtipoRecadastro | null;
          /** Grau de prioridade; NULL = "Sem grau" (casos antigos) (20261130000002). */
          prioridade: GrauPrioridade | null;
          /** Data de embarque (criação; adm, gerente da filial ou vendedor dono alteram depois — 20261217000002); nula nos casos antigos sem data e no CREDIPAX. */
          data_embarque: string | null;
          /** Só Cancelamento: o novo contrato (opcional) (20261216000004). */
          contrato_novo: string | null;
        };
        Insert: {
          tipo_caso: TipoCaso;
          motivo?: MotivoCaso | null;
          descricao?: string | null;
          vendedor_dono: string;
          criado_por: string;
          prazo_vigencia?: string | null;
          contrato_numero?: string | null;
          cliente_nome: string;
          cliente_cpf: string;
          parcelas_em_aberto?: number | null;
          data_cancelamento?: string | null;
          contrato_origem?: string | null;
          subtipo_recadastro?: SubtipoRecadastro | null;
          prioridade?: GrauPrioridade | null;
          data_embarque?: string | null;
          contrato_novo?: string | null;
          /** Só CREDIPAX com dono sem loja (adm/adm_master); nos demais, set_caso_defaults define. */
          filial?: FilialCvc | null;
        };
        Update: Partial<{
          prazo_vigencia: string;
          vendedor_dono: string;
          caso_teste: boolean;
        }>;
        Relationships: [];
      };
      status_historico: {
        Row: {
          id: string;
          caso_id: string;
          status: StatusCaso;
          entrou_em: string;
          alterado_por: string;
          via_delegacao: boolean;
        };
        Insert: {
          caso_id: string;
          status: StatusCaso;
        };
        // Append-only: nunca faça .update() nesta tabela mesmo que o tipo
        // permita — mantido como Partial<Row> só para não quebrar a
        // inferência de tipos genéricos do supabase-js (never causa
        // problemas de inferência em cadeias de tipo mais complexas).
        Update: Partial<{
          status: StatusCaso;
        }>;
        Relationships: [];
      };
      desfechos: {
        Row: {
          id: string;
          caso_id: string;
          tipo: TipoDesfecho;
          subtipo_reembolso: SubtipoReembolso | null;
          origem_reembolso_integral: OrigemReembolsoIntegral | null;
          banco_codigo: string | null;
          banco_nome_completo: string | null;
          banco_agencia: string | null;
          banco_conta: string | null;
          banco_cpf: string | null;
          valor: number | null;
          subtipo_remarcacao: SubtipoRemarcacao | null;
          origem_remarcacao_com_custo: OrigemRemarcacaoComCusto | null;
          valor_taxas: number | null;
          valor_diferenca_tarifaria: number | null;
          criado_por: string;
          criado_em: string;
          // Correção com histórico (20260722000001) — nunca escritas por
          // UPDATE direto do client, só pelas RPCs registrar_correcao_desfecho
          // / cancelar_desfecho (ver Functions abaixo).
          substituido_por: string | null;
          substituido_em: string | null;
          cancelado_em: string | null;
        };
        Insert: Partial<{
          subtipo_reembolso: SubtipoReembolso | null;
          origem_reembolso_integral: OrigemReembolsoIntegral | null;
          banco_codigo: string | null;
          banco_nome_completo: string | null;
          banco_agencia: string | null;
          banco_conta: string | null;
          banco_cpf: string | null;
          valor: number | null;
          subtipo_remarcacao: SubtipoRemarcacao | null;
          origem_remarcacao_com_custo: OrigemRemarcacaoComCusto | null;
          valor_taxas: number | null;
          valor_diferenca_tarifaria: number | null;
        }> & {
          caso_id: string;
          tipo: TipoDesfecho;
        };
        // Imutável após criação — ver nota em status_historico.Update sobre
        // por que isso é Partial<Row> em vez de never. Na prática nunca
        // chamada pelo client: a correção/cancelamento passam pelas RPCs.
        Update: Partial<{
          tipo: TipoDesfecho;
        }>;
        Relationships: [];
      };
      implicacoes: {
        Row: {
          id: string;
          caso_id: string;
          multa_contratual_valor: number;
          multa_fornecedor_valor: number;
          quem_paga: QuemPagaMulta;
          reducao_markup: boolean;
          reducao_comissao: boolean;
          reducao_comissao_valor: number | null;
          utilizacao_cortesia: boolean;
          utilizacao_cortesia_valor: number | null;
          criado_por: string;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: Partial<{
          multa_contratual_valor: number;
          multa_fornecedor_valor: number;
          reducao_markup: boolean;
          reducao_comissao: boolean;
          reducao_comissao_valor: number | null;
          utilizacao_cortesia: boolean;
          utilizacao_cortesia_valor: number | null;
        }> & {
          caso_id: string;
          quem_paga: QuemPagaMulta;
        };
        Update: Partial<{
          multa_contratual_valor: number;
          multa_fornecedor_valor: number;
          quem_paga: QuemPagaMulta;
          reducao_markup: boolean;
          reducao_comissao: boolean;
          reducao_comissao_valor: number | null;
          utilizacao_cortesia: boolean;
          utilizacao_cortesia_valor: number | null;
        }>;
        Relationships: [];
      };
      anexos: {
        Row: {
          id: string;
          caso_id: string;
          tipo_documento: TipoDocumentoAnexo;
          storage_path: string;
          nome_arquivo: string;
          enviado_por: string;
          enviado_em: string;
          /** Comentário opcional, até 300 caracteres (20261130000002). */
          comentario: string | null;
        };
        Insert: {
          caso_id: string;
          tipo_documento: TipoDocumentoAnexo;
          storage_path: string;
          nome_arquivo: string;
          comentario?: string | null;
        };
        // Só o comentário é editável (grant de coluna, 20261130000002).
        Update: Partial<{
          comentario: string | null;
        }>;
        Relationships: [];
      };
      delegacoes: {
        Row: {
          id: string;
          adm_id: string;
          gerente_id: string;
          inicio: string;
          fim: string | null;
          ativa: boolean;
          criado_em: string;
        };
        Insert: {
          adm_id: string;
          gerente_id: string;
          inicio?: string;
          fim?: string | null;
        };
        Update: Partial<{
          gerente_id: string;
          inicio: string;
          fim: string | null;
          ativa: boolean;
        }>;
        Relationships: [];
      };
      casos_contratos_adicionais: {
        Row: {
          id: string;
          caso_id: string;
          contrato_numero: string;
          criado_por: string;
          criado_em: string;
        };
        Insert: {
          caso_id: string;
          contrato_numero: string;
        };
        // Sem UPDATE previsto — ver nota em status_historico.Update.
        Update: Partial<{
          contrato_numero: string;
        }>;
        Relationships: [];
      };
      erros_servidor: {
        Row: {
          id: string;
          quando: string;
          rota: string;
          metodo: string;
          mensagem: string;
          digest: string | null;
          usuario_id: string | null;
        };
        // Só registrar_erro_servidor (service_role) grava.
        Insert: never;
        Update: never;
        Relationships: [];
      };
      casos_prioridade_historico: {
        Row: {
          id: string;
          caso_id: string;
          de: GrauPrioridade | null;
          para: GrauPrioridade | null;
          alterado_por: string;
          alterado_em: string;
        };
        // Só escrito por trigger de casos.
        Insert: never;
        Update: never;
        Relationships: [];
      };
      casos_prazo_historico: {
        Row: {
          id: string;
          caso_id: string;
          de: string | null;
          para: string | null;
          alterado_por: string | null;
          alterado_em: string;
        };
        // Só escrito por trigger de casos (20261216000004).
        Insert: never;
        Update: never;
        Relationships: [];
      };
      casos_embarque_historico: {
        Row: {
          id: string;
          caso_id: string;
          de: string | null;
          para: string | null;
          alterado_por: string | null;
          alterado_em: string;
        };
        // Só escrito por trigger de casos (20261217000002).
        Insert: never;
        Update: never;
        Relationships: [];
      };
      casos_pendencias: {
        Row: {
          id: string;
          caso_id: string;
          tipo: TipoPendencia;
          fornecedor: string | null;
          protocolo_fornecedor: string | null;
          /** Obsoleta (20261217000001): nula nas pendências novas; não é exibida. */
          retorno_previsto: string | null;
          proposta: string | null;
          proposta_enviada_em: string | null;
          resultado: ResultadoPendenciaCliente | null;
          inicio: string;
          fim: string | null;
          criado_por: string;
          encerrado_por: string | null;
        };
        // Só escrito por mudar_status_caso e triggers (20261216000005).
        Insert: never;
        Update: never;
        Relationships: [];
      };
      casos_complementos: {
        Row: {
          id: string;
          caso_id: string;
          texto: string;
          criado_por: string;
          criado_em: string;
        };
        Insert: {
          caso_id: string;
          texto: string;
        };
        // Sem UPDATE previsto — histórico imutável, ver nota em status_historico.Update.
        Update: Partial<{
          texto: string;
        }>;
        Relationships: [];
      };
      casos_recibos_recadastrados: {
        Row: {
          id: string;
          caso_id: string;
          recibo_numero: string;
          criado_por: string;
          criado_em: string;
        };
        Insert: {
          caso_id: string;
          recibo_numero: string;
        };
        // Sem UPDATE/DELETE — mesmo racional de casos_contratos_adicionais.
        Update: Partial<{
          recibo_numero: string;
        }>;
        Relationships: [];
      };
      materiais_apoio: {
        Row: {
          id: string;
          titulo: string;
          tipo: TipoMaterialApoio;
          // storage_path/nome_arquivo só pra arquivo, url só pra link
          // (constraint materiais_apoio_tipo_coerente).
          storage_path: string | null;
          nome_arquivo: string | null;
          url: string | null;
          categoria_id: string | null;
          enviado_por: string;
          enviado_em: string;
          atualizado_por: string | null;
          atualizado_em: string | null;
        };
        Insert: {
          titulo: string;
          tipo: TipoMaterialApoio;
          storage_path?: string | null;
          nome_arquivo?: string | null;
          url?: string | null;
          categoria_id?: string | null;
        };
        // atualizado_por/_em são preenchidos pelo trigger materiais_apoio_set_atualizado.
        Update: Partial<{
          titulo: string;
          tipo: TipoMaterialApoio;
          storage_path: string | null;
          nome_arquivo: string | null;
          url: string | null;
          categoria_id: string | null;
        }>;
        Relationships: [];
      };
      materiais_apoio_categorias: {
        Row: {
          id: string;
          nome: string;
          criado_em: string;
        };
        Insert: {
          nome: string;
        };
        Update: Partial<{
          nome: string;
        }>;
        Relationships: [];
      };
      vendas_importadas: {
        Row: {
          id: string;
          filial: FilialCvc;
          venda_numero: number;
          vendedor_nome_planilha: string;
          data_venda: string;
          pagante: string;
          produto: string;
          valor_total: number;
          importado_por: string;
          importado_em: string;
          atualizado_em: string;
        };
        Insert: {
          filial: FilialCvc;
          venda_numero: number;
          vendedor_nome_planilha: string;
          data_venda: string;
          pagante: string;
          produto: string;
          valor_total: number;
        };
        // Upsert (on conflict (filial, venda_numero)) só atualiza o conteúdo —
        // importado_por/importado_em/atualizado_em são geridos pelos triggers.
        Update: Partial<{
          vendedor_nome_planilha: string;
          data_venda: string;
          pagante: string;
          produto: string;
          valor_total: number;
        }>;
        Relationships: [];
      };
      vendedores_mapeamento: {
        Row: {
          id: string;
          nome_planilha: string;
          filial: FilialCvc;
          usuario_id: string | null;
          vigente_desde: string | null;
          vigente_ate: string | null;
          criado_por: string;
          criado_em: string;
        };
        Insert: {
          nome_planilha: string;
          filial: FilialCvc;
          usuario_id?: string | null;
          vigente_desde?: string | null;
          vigente_ate?: string | null;
        };
        // Sem UPDATE previsto — histórico imutável, ver nota em status_historico.Update.
        Update: never;
        Relationships: [];
      };
      linkly_links: {
        Row: {
          id: string;
          workspace_secret: string;
          linkly_link_id: string;
          short_url: string;
          tipo: "vendedor" | "vitrine";
          filial: FilialCvc;
          criado_por: string;
          criado_em: string;
        };
        Insert: {
          workspace_secret: string;
          linkly_link_id: string;
          short_url: string;
          tipo: "vendedor" | "vitrine";
          filial: FilialCvc;
        };
        Update: Partial<{
          workspace_secret: string;
          linkly_link_id: string;
          short_url: string;
          tipo: "vendedor" | "vitrine";
          filial: FilialCvc;
        }>;
        Relationships: [];
      };
      linkly_cliques_snapshots: {
        Row: {
          link_id: string;
          data: string;
          total: number;
          criado_em: string;
          /** 'sync' (sincronização) ou 'base_manual' (linkly_definir_base_mes). */
          origem: "sync" | "base_manual";
        };
        // Sem leitura/escrita por authenticated — só service_role e funções.
        Insert: {
          link_id: string;
          data: string;
          total: number;
          origem?: "sync" | "base_manual";
        };
        Update: Partial<{
          total: number;
        }>;
        Relationships: [];
      };
      linkly_cliques_totais: {
        Row: {
          link_id: string;
          total_cliques: number;
          atualizado_em: string;
        };
        // Só a sincronização (service_role) escreve aqui — sem grant nenhum
        // pra authenticated.
        Insert: never;
        Update: never;
        Relationships: [];
      };
      linkly_vendedor_mapeamento: {
        Row: {
          id: string;
          link_id: string;
          usuario_id: string;
          cliques_totais_no_inicio: number;
          vigente_desde: string;
          vigente_ate: string | null;
          criado_por: string;
          criado_em: string;
        };
        // Sem INSERT/UPDATE direto — único caminho de escrita é a RPC
        // atribuir_vendedor_link() (ver bloco Functions).
        Insert: never;
        Update: never;
        Relationships: [];
      };
      auditoria: {
        Row: {
          id: string;
          tabela: string;
          registro_id: string;
          acao: AcaoAuditoria;
          dados_antigos: Record<string, unknown> | null;
          dados_novos: Record<string, unknown> | null;
          realizado_por: string;
          realizado_em: string;
        };
        // Nunca inserido pelo client comum — só via triggers, log_anexo_signed_url,
        // ou createAdminClient() (service role) em ações administrativas sem
        // trigger de tabela correspondente, como o reset de MFA de outro usuário.
        Insert: Partial<{
          tabela: string;
          registro_id: string;
          acao: AcaoAuditoria;
          dados_antigos: Record<string, unknown> | null;
          dados_novos: Record<string, unknown> | null;
          realizado_por: string;
        }>;
        Update: Partial<{
          tabela: string;
        }>;
        Relationships: [];
      };
      notificacoes: {
        Row: {
          id: string;
          destinatario_id: string;
          tipo: TipoNotificacao;
          mensagem: string;
          caso_id: string | null;
          marco_dias: number | null;
          /** Só em vendas_importadas: a importação que gerou o aviso. */
          importacao_id: string | null;
          /** Só em pendencia_lembrete: a pendência que gerou o aviso. */
          pendencia_id: string | null;
          lida_em: string | null;
          criado_em: string;
        };
        // Nunca inserido pelo client — só via trigger (casos_notificar_novo) ou
        // pelas funções periódicas (notificar_prazos_vencendo/
        // notificar_delegacoes_expirando), ambas SECURITY DEFINER.
        Insert: never;
        // authenticated só pode alterar a própria notificação, e só lida_em
        // (enforce_notificacoes_update_permissions barra o resto).
        Update: Partial<{
          lida_em: string | null;
        }>;
        Relationships: [];
      };
      // Uma linha por importação de vendas bem-sucedida (20261112000002).
      // Só notificar_vendas_importadas grava.
      feriados: {
        Row: {
          id: string;
          data: string;
          nome: string;
          abrangencia: "nacional" | "estadual_PR" | "municipal";
          filial: FilialCvc | null;
          facultativo: boolean;
          criado_em: string;
        };
        Insert: {
          data: string;
          nome: string;
          abrangencia: "nacional" | "estadual_PR" | "municipal";
          filial?: FilialCvc | null;
          facultativo?: boolean;
        };
        Update: Partial<{
          data: string;
          nome: string;
          abrangencia: "nacional" | "estadual_PR" | "municipal";
          filial: FilialCvc | null;
          facultativo: boolean;
        }>;
        Relationships: [];
      };
      vendas_importacoes: {
        Row: {
          id: string;
          filial: FilialCvc;
          ate: string;
          importado_por: string;
          importado_em: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      // ----------------------------------------------------------------------
      // Aura Conferência (20261023000001/2). Escrita nas tabelas de dados só
      // pela API (service_role, via conferencia_*).
      // ----------------------------------------------------------------------
      systur_vendedor_mapeamento: {
        Row: {
          id: string;
          nome_systur: string;
          loja: FilialCvc;
          usuario_id: string | null;
          login_systur: string | null;
          ativo: boolean;
          vinculo_origem: "automatico" | "manual" | null;
          vinculo_automatico_bloqueado: boolean;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: never;
        // Admin só altera vínculo e login (grant por coluna). "ativo" sem uso
        // desde 20261118000002 (sempre true) — remover depois.
        Update: { usuario_id?: string | null; login_systur?: string | null };
        Relationships: [];
      };
      clientes: {
        Row: {
          id: string;
          pessoa_id_systur: string | null;
          nome: string;
          nome_normalizado: string | null;
          cpf: string | null;
          telefones: TelefoneCliente[];
          loja_principal: FilialCvc | null;
          vendedor_usuario_id: string | null;
          primeira_compra: string | null;
          ultima_compra: string | null;
          total_comprado: number;
          proxima_viagem: string | null;
          qtd_viagens: number;
          revisar: boolean;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cliente_excursoes: {
        Row: {
          reserva: string;
          roteiro: string | null;
          excursao: string | null;
          categoria_codigo: number | null;
          loja: FilialCvc;
          recibos: string[];
          vendedor_nome_systur: string | null;
          vendedor_usuario_id: string | null;
          cliente_id: string | null;
          contratantes: { pessoa_id?: string; nome?: string }[];
          destino: string | null;
          descricao: string | null;
          data_viagem: string | null;
          data_retorno: string | null;
          data_confirmacao: string | null;
          voucher_status: string | null;
          reserva_site: boolean | null;
          status_voos: string | null;
          alteracoes: unknown;
          avisos: unknown;
          pendencias: unknown;
          servicos: unknown;
          apolices: unknown;
          retrato_voos: unknown;
          avisar_cliente: boolean;
          aviso: unknown;
          cliente_avisado_em: string | null;
          cliente_avisado_por: string | null;
          conferido_em: string | null;
          atualizado_por: string | null;
          login_systur: string | null;
          tipo_produto: string | null;
          descricao_roteiro: string | null;
          destino_pais: string | null;
          destino_estado: string | null;
          destino_cidade: string | null;
          origem_cidade: string | null;
          tem_voo: boolean | null;
          fornecedores: FornecedorReserva[] | null;
          tipos_servico: string[] | null;
          valor_total: number | null;
          coletado_em: string | null;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      // Base de clientes (20261113000001): reserva × contratante. Escrita só
      // pelo gatilho de cliente_excursoes (service_role).
      cliente_compras: {
        Row: {
          id: string;
          reserva: string;
          cliente_id: string;
          pessoa_id_systur: string;
          nome: string | null;
          recibo: string | null;
          valor: number | null;
          taxa_embarque: number | null;
          taxa_du: number | null;
          taxa_remessa: number | null;
          taxa_iof: number | null;
          passageiros: string[];
          loja: FilialCvc;
          data_confirmacao: string | null;
          data_viagem: string | null;
          data_retorno: string | null;
          destino_cidade: string | null;
          tipos_servico: string[];
          atualizado_em: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      base_coleta_janelas: {
        Row: {
          id: string;
          loja: FilialCvc;
          de: string;
          ate: string;
          reservas: number;
          coletado_por: string | null;
          coletado_em: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cliente_filtros_salvos: {
        Row: { id: string; usuario_id: string; nome: string; filtros: Record<string, string>; criado_em: string };
        Insert: { nome: string; filtros: Record<string, string> };
        Update: never;
        Relationships: [];
      };
      cliente_voo_eventos: {
        Row: {
          id: string;
          reserva: string;
          quando: string;
          alteracoes: unknown;
          significativa: boolean;
          retrato_antes: unknown;
          retrato_depois: unknown;
          registrado_por: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      recibos: {
        Row: {
          recibo: string;
          numero: string | null;
          loja: FilialCvc;
          data_venda: string | null;
          valor: number | null;
          cliente_nome: string | null;
          cliente_id: string | null;
          vendedor_usuario_id: string | null;
          pdf_path: string | null;
          pdf_enviado_em: string | null;
          pdf_enviado_por: string | null;
          atualizado_por: string | null;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: never;
        // Só a rota do PDF (service_role).
        Update: { pdf_path?: string | null; pdf_enviado_em?: string | null; pdf_enviado_por?: string | null };
        Relationships: [];
      };
      mensagem_modelos: {
        Row: { id: string; chave: string; titulo: string; texto: string; ativo: boolean; criado_em: string; atualizado_em: string };
        Insert: { chave: string; titulo: string; texto?: string; ativo?: boolean };
        Update: { titulo?: string; texto?: string; ativo?: boolean };
        Relationships: [];
      };
      conferencia_config: {
        Row: { id: boolean; versao_atual: string | null; logins_gravacao: string[]; atualizado_em: string };
        Insert: never;
        Update: { versao_atual?: string | null; logins_gravacao?: string[] };
        Relationships: [];
      };
      usuario_transferencias: {
        Row: {
          id: string;
          usuario_id: string;
          loja_de: FilialCvc;
          loja_para: FilialCvc;
          feito_por: string;
          feito_em: string;
          observacao: string | null;
        };
        // Escrita só por transferir_usuario_loja().
        Insert: never;
        Update: never;
        Relationships: [];
      };
      conferencia_reportes: {
        Row: { id: string; usuario_id: string; criado_em: string; texto: string; diagnostico: unknown };
        // Só a rota /api/conferencia/reporte (service_role).
        Insert: { usuario_id: string; texto: string; diagnostico?: unknown };
        Update: never;
        Relationships: [];
      };
      vitrine_categorias: {
        Row: { id: string; filial: FilialCvc; nome: string; ordem: number; ativo: boolean; criado_em: string };
        Insert: { filial: FilialCvc; nome: string; ordem?: number; ativo?: boolean };
        Update: { nome?: string; ativo?: boolean; ordem?: number };
        Relationships: [];
      };
      vitrine_arquivos: {
        Row: {
          id: string;
          filial: FilialCvc;
          categoria_id: string;
          titulo: string;
          pdf_path: string;
          paginas: number;
          capa_pagina: number | null;
          enviado_por: string | null;
          enviado_em: string;
        };
        // Escrita por vitrine_salvar_envio().
        Insert: never;
        // pdf_path: só a migração de nomes (service role).
        Update: { titulo?: string; categoria_id?: string; pdf_path?: string };
        Relationships: [];
      };
      vitrine_ofertas: {
        Row: {
          id: string;
          filial: FilialCvc;
          categoria_id: string;
          arquivo_id: string;
          pagina: number | null;
          titulo: string;
          imagem_path: string;
          /** Miniatura do card; null nas ofertas antigas (usa imagem_path). */
          miniatura_path: string | null;
          /** Tamanho da miniatura (px), gravado no envio; null nas antigas. */
          imagem_largura: number | null;
          imagem_altura: number | null;
          link: string | null;
          validade: string | null;
          ordem: number;
          ativo: boolean;
          criado_por: string | null;
          criado_em: string;
          atualizado_em: string;
        };
        // Criação por vitrine_salvar_envio(); exclusão por vitrine_excluir_oferta().
        Insert: never;
        // imagem_path: só a migração de nomes (service role).
        Update: {
          titulo?: string;
          link?: string | null;
          validade?: string | null;
          ativo?: boolean;
          categoria_id?: string;
          imagem_path?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      status_historico_com_duracao: {
        Row: {
          id: string;
          caso_id: string;
          status: StatusCaso;
          entrou_em: string;
          alterado_por: string;
          via_delegacao: boolean;
          duracao: string;
        };
        Relationships: [];
      };
      // Única via de leitura de desfechos: SELECT na tabela crua é revogado
      // de authenticated (ver 20260717000002_desfechos_mascara_bancaria.sql).
      // Campos banco_* vêm null quando o viewer não é dono do caso nem admin.
      desfechos_visivel: {
        Row: {
          id: string;
          caso_id: string;
          tipo: TipoDesfecho;
          subtipo_reembolso: SubtipoReembolso | null;
          origem_reembolso_integral: OrigemReembolsoIntegral | null;
          banco_codigo: string | null;
          banco_nome_completo: string | null;
          banco_agencia: string | null;
          banco_conta: string | null;
          banco_cpf: string | null;
          valor: number | null;
          subtipo_remarcacao: SubtipoRemarcacao | null;
          valor_taxas: number | null;
          valor_diferenca_tarifaria: number | null;
          criado_por: string;
          criado_em: string;
          origem_remarcacao_com_custo: OrigemRemarcacaoComCusto | null;
          substituido_por: string | null;
          substituido_em: string | null;
          cancelado_em: string | null;
        };
        Relationships: [];
      };
      vendas_com_vendedor: {
        Row: {
          id: string;
          filial: FilialCvc;
          venda_numero: number;
          vendedor_nome_planilha: string;
          data_venda: string;
          pagante: string;
          produto: string;
          valor_total: number;
          importado_por: string;
          importado_em: string;
          atualizado_em: string;
          mapeamento_id: string | null;
          usuario_id: string | null;
        };
        Relationships: [];
      };
      linkly_cliques_por_periodo: {
        Row: {
          mapeamento_id: string;
          link_id: string;
          filial: FilialCvc;
          short_url: string;
          usuario_id: string;
          vigente_desde: string;
          vigente_ate: string | null;
          cliques_totais_no_inicio: number;
          cliques_totais_no_fim: number;
          cliques_periodo: number;
          cliques_atualizado_em: string;
        };
        Relationships: [];
      };
      linkly_cliques_vitrine: {
        Row: {
          link_id: string;
          short_url: string;
          total_cliques: number;
          atualizado_em: string;
          filial: FilialCvc;
        };
        Relationships: [];
      };
    };
    Functions: {
      vendas_referencia_lojas: {
        Args: Record<string, never>;
        Returns: { loja: FilialCvc; ate: string | null; importado_em: string | null }[];
      };
      vendas_resumo_periodos: {
        Args: { p_periodos: { filial: string; de: string; ate: string }[] };
        Returns: { usuario_id: string; filial: FilialCvc; quantidade: number; total: number }[];
      };
      systur_mapeamento_grupos: {
        Args: { p_loja?: FilialCvc | null };
        Returns: {
          id: string;
          nome_systur: string;
          loja: FilialCvc;
          usuario_id: string | null;
          login_systur: string | null;
          usuario_nome: string | null;
          grupo: "atual" | "sem_vinculo" | "site";
          parece_ativo: boolean;
          vinculo_origem: "automatico" | "manual" | null;
          vinculo_automatico_bloqueado: boolean;
        }[];
      };
      systur_sugestoes_usuarios: {
        Args: { p_loja?: FilialCvc | null };
        Returns: {
          mapeamento_id: string;
          usuario_id: string;
          criterio: "nome_igual" | "nome_sobrenome" | "parecido";
          posicao: number;
          forte: boolean;
        }[];
      };
      systur_vincular_sugestoes_fortes: {
        Args: { p_ids: string[] };
        Returns: number;
      };
      vendedores_filtro_casos_lojas: {
        Args: Record<string, never>;
        Returns: { id: string; nome_completo: string; filial: FilialCvc | null; ativo: boolean; filiais_casos: FilialCvc[] }[];
      };
      dashboard_casos_contagem: {
        Args: { p_hoje?: string | null };
        Returns: { filial: FilialCvc; vendedor_dono: string; status: StatusCaso; total: number; vencidos: number; vencem_5: number }[];
      };
      casos_tempo_etapa: {
        Args: { p_ids?: string[] | null; p_limite?: number | null };
        Returns: { id: string; protocolo: number; cliente_nome: string; status_atual: StatusCaso; filial: FilialCvc; entrou_em: string }[];
      };
      casos_contagem_barra: {
        Args: {
          p_tipo?: TipoCaso | null;
          p_filial?: FilialCvc | null;
          p_vendedor?: string | null;
          p_data_inicio?: string | null;
          p_data_fim?: string | null;
          p_teste?: boolean;
          p_ids?: string[] | null;
          p_prazo?: string | null;
          p_hoje?: string | null;
          /** 1..4 = o grau; 0 = sem grau; null = todas. */
          p_prioridade?: number | null;
        };
        Returns: { status: StatusCaso; total: number; vencidos: number; vencem_5: number }[];
      };
      registrar_erro_servidor: {
        Args: { p_rota: string; p_metodo: string; p_mensagem: string; p_digest?: string | null; p_usuario_id?: string | null };
        Returns: string;
      };
      uso_armazenamento: {
        Args: Record<string, never>;
        Returns: { banco_bytes: number; arquivos_bytes: number }[];
      };
      casos_lista_pagina: {
        Args: {
          p_status?: StatusCaso | null;
          p_tipo?: TipoCaso | null;
          p_filial?: FilialCvc | null;
          p_vendedor?: string | null;
          p_data_inicio?: string | null;
          p_data_fim?: string | null;
          p_teste?: boolean;
          p_ids?: string[] | null;
          p_prazo?: string | null;
          p_hoje?: string | null;
          p_prioridade?: number | null;
          /** null = ordem padrão | "parado" | "prioridade". */
          p_ordem?: string | null;
          p_limite?: number;
          p_offset?: number;
        };
        Returns: { id: string; total: number }[];
      };
      casos_em_aberto_inicio: {
        Args: { p_limite?: number };
        Returns: {
          lista: "grau" | "parado";
          id: string;
          protocolo: number;
          cliente_nome: string;
          status_atual: StatusCaso;
          filial: FilialCvc;
          prioridade: GrauPrioridade | null;
          entrou_em: string;
          total_grau: number;
        }[];
      };
      alterar_prioridade_caso: {
        Args: { p_caso_id: string; p_prioridade: number };
        Returns: undefined;
      };
      alterar_prazo_vigencia: {
        Args: { p_caso_id: string; p_prazo: string };
        Returns: undefined;
      };
      alterar_data_embarque: {
        Args: { p_caso_id: string; p_data: string };
        Returns: undefined;
      };
      desfazer_caso_credipax_sem_anexo: {
        Args: { p_caso_id: string };
        Returns: boolean;
      };
      mudar_status_caso: {
        Args: {
          p_caso_id: string;
          p_status: StatusCaso;
          p_prazo?: string | null;
          p_fornecedor?: string | null;
          p_protocolo_fornecedor?: string | null;
          /** Ignorado pelo banco desde 20261217000001 (remover depois). */
          p_retorno_previsto?: string | null;
          p_proposta?: string | null;
          p_proposta_enviada_em?: string | null;
          p_resultado?: ResultadoPendenciaCliente | null;
        };
        Returns: undefined;
      };
      vendas_calendario_historico: {
        Args: { p_de: string; p_ate: string };
        Returns: {
          filial: FilialCvc;
          primeira_importacao: string | null;
          inicio_registro: string | null;
          dias_reconstruidos: string[];
        }[];
      };
      vendas_importacoes_calendario: {
        Args: { p_de: string; p_ate: string };
        Returns: {
          id: string;
          filial: FilialCvc;
          dia: string;
          importado_em: string;
          ate: string;
          importado_por_nome: string;
        }[];
      };
      notificar_vendas_importadas: {
        Args: { p_filial: FilialCvc; p_ate: string };
        Returns: number;
      };
      listar_vendas_importacoes: {
        Args: { p_por_filial?: number };
        Returns: {
          id: string;
          filial: FilialCvc;
          ate: string;
          importado_por_nome: string;
          importado_em: string;
          destinatarios: { nome: string; status: StatusAvisoImportacao; confirmado_em: string | null }[];
        }[];
      };
      vitrine_salvar_envio: {
        Args: {
          p_arquivo_id: string;
          p_filial: FilialCvc;
          p_categoria_id: string;
          p_titulo: string;
          p_paginas: number;
          p_capa_pagina: number | null;
          /** "{categoria} - {titulo}.pdf" — nome do arquivo na pasta {filial}/{arquivo_id}/. */
          p_pdf_nome: string;
          p_ofertas: {
            pagina: number | null;
            titulo: string;
            link: string | null;
            validade: string | null;
            imagem: string;
            miniatura?: string;
            largura?: number;
            altura?: number;
          }[];
          p_copiar_para?: FilialCvc[];
        };
        Returns: string;
      };
      vitrine_excluir_oferta: {
        Args: { p_oferta_id: string };
        Returns: { remover: string[]; prefixo: string | null };
      };
      vitrine_mover: {
        Args: { p_tabela: "categoria" | "oferta"; p_id: string; p_direcao: -1 | 1 };
        Returns: undefined;
      };
      transferir_usuario_loja: {
        Args: { p_usuario_id: string; p_loja_para: FilialCvc; p_observacao?: string | null };
        Returns: string;
      };
      usuario_transferencias_historico: {
        Args: { p_usuario: string };
        Returns: {
          id: string;
          loja_de: FilialCvc;
          loja_para: FilialCvc;
          feito_em: string;
          feito_por_nome: string;
          observacao: string | null;
        }[];
      };
      pode_ver_venda: {
        Args: { p_loja: FilialCvc; p_vendedor: string | null };
        Returns: boolean;
      };
      // Aura Conferência — gravação só service_role (rotas /api/conferencia).
      conferencia_sync: {
        Args: { p_usuario: string; p_payload: unknown };
        Returns: {
          recebidas: number;
          novas: number;
          atualizadas: number;
          eventos_voo: number;
          vendedores_sem_vinculo: string[];
        };
      };
      conferencia_base: {
        Args: { p_usuario: string; p_payload: unknown };
        Returns: {
          recebidas: number;
          novas: number;
          atualizadas: number;
          clientes_novos: number;
          vendedores_sem_vinculo: string[];
        };
      };
      clientes_gravar_tipos_servico: {
        Args: { p_itens: { reserva: string; tipos: string[] }[]; p_so_vazios?: boolean };
        Returns: number;
      };
      base_clientes_buscar: {
        Args: { p_filtros: Record<string, string>; p_limite?: number; p_offset?: number };
        Returns: {
          cliente_id: string;
          nome: string;
          telefones: TelefoneCliente[];
          lojas: string[];
          qtd_viagens: number;
          /** Soma dos valores conhecidos; null quando nenhuma compra visível tem valor coletado. */
          total_comprado: number | null;
          ultima_compra: string | null;
          proxima_viagem: string | null;
          tipos: string[];
          compra_reserva: string;
          compra_destino: string | null;
          compra_embarque: string | null;
          compra_retorno: string | null;
          compra_valor: number | null;
          compra_vendedor: string | null;
          compra_vendedor_categoria: CategoriaVendedor;
          compra_loja: FilialCvc;
          compra_tipos: string[];
          total_clientes: number;
          soma_valores: number;
          /** Compras visíveis do cliente ainda sem valor (> 0 = total parcial). */
          compras_sem_valor: number;
          /** Alguma compra que casou no filtro está sem valor. */
          soma_parcial: boolean;
          produtos: number[];
          compra_produto: number | null;
        }[];
      };
      base_clientes_compras: {
        Args: { p_cliente: string };
        Returns: {
          reserva: string;
          tipo_produto: string | null;
          descricao: string | null;
          destino_cidade: string | null;
          destino_estado: string | null;
          destino_pais: string | null;
          data_confirmacao: string | null;
          data_viagem: string | null;
          data_retorno: string | null;
          tipos_servico: string[];
          valor: number | null;
          recibo: string | null;
          vendedor: string | null;
          vendedor_categoria: CategoriaVendedor;
          loja: FilialCvc;
          passageiros: string[];
        }[];
      };
      base_clientes_vendedores_opcoes: {
        Args: Record<string, never>;
        Returns: { categoria: "atual" | "ex"; valor: string; rotulo: string; loja: FilialCvc | null }[];
      };
      systur_nomes_parecem_ativos: {
        Args: Record<string, never>;
        Returns: { mapeamento_id: string; nome_systur: string; loja: FilialCvc; usuario_id: string; usuario_nome: string }[];
      };
      base_cobertura_meses: {
        Args: Record<string, never>;
        Returns: { loja: FilialCvc; mes: string; coberto: boolean; reservas: number }[];
      };
      base_cobertura_resumo: {
        Args: Record<string, never>;
        Returns: { loja: FilialCvc; saida_de: string; saida_ate: string; reservas: number; ultima_coleta: string }[];
      };
      base_clientes_destinos: {
        Args: { p_termo: string; p_limite?: number };
        Returns: { destino: string; compras: number }[];
      };
      conferencia_recibos: {
        Args: { p_usuario: string; p_payload: unknown };
        Returns: { recebidos: number; novos: number; atualizados: number };
      };
      conferencia_marcar_cliente_avisado: {
        Args: { p_usuario: string; p_reserva: string };
        Returns: boolean;
      };
      usuario_pode_ver_conferencia: {
        Args: { p_usuario: string; p_loja: FilialCvc; p_vendedor: string | null };
        Returns: boolean;
      };
      systur_sugestoes_vinculo: {
        Args: Record<string, never>;
        Returns: { mapeamento_id: string; usuario_id: string; origem: "usuario" | "linkly" }[];
      };
      linkly_cliques_mes: {
        Args: { p_mes: string };
        Returns: {
          mapeamento_id: string;
          link_id: string;
          filial: FilialCvc;
          short_url: string;
          usuario_id: string;
          inicio: string;
          fim: string;
          cliques: number;
          base_parcial: boolean;
          contagem_desde: string | null;
        }[];
      };
      linkly_cliques_vitrine_mes: {
        Args: { p_mes: string };
        Returns: {
          link_id: string;
          filial: FilialCvc;
          short_url: string;
          cliques: number;
          base_parcial: boolean;
          contagem_desde: string | null;
        }[];
      };
      linkly_meses_com_registro: {
        Args: Record<string, never>;
        Returns: { mes: string }[];
      };
      linkly_definir_base_mes: {
        Args: { p_link_id: string; p_mes: string; p_cliques_no_mes: number };
        Returns: number;
      };
      obter_linkly_api_key: {
        Args: { p_nome_secret: string };
        Returns: string | null;
      };
      linkly_ultima_sincronizacao: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      vendedores_filtro_casos: {
        Args: { p_filial?: FilialCvc | null };
        Returns: { id: string; nome_completo: string }[];
      };
      nomes_usuarios_casos: {
        Args: { p_caso_ids: string[] };
        Returns: { id: string; nome_completo: string }[];
      };
      atribuir_vendedor_link: {
        Args: { p_link_id: string; p_usuario_id: string; p_vigente_desde?: string };
        Returns: string;
      };
      log_anexo_signed_url: {
        Args: { p_anexo_id: string };
        Returns: void;
      };
      registrar_correcao_desfecho: {
        Args: {
          p_desfecho_anterior_id: string;
          p_tipo: TipoDesfecho;
          p_subtipo_reembolso: SubtipoReembolso | null;
          p_origem_reembolso_integral: OrigemReembolsoIntegral | null;
          p_banco_codigo: string | null;
          p_banco_nome_completo: string | null;
          p_banco_agencia: string | null;
          p_banco_conta: string | null;
          p_banco_cpf: string | null;
          p_valor: number | null;
          p_subtipo_remarcacao: SubtipoRemarcacao | null;
          p_origem_remarcacao_com_custo: OrigemRemarcacaoComCusto | null;
          p_valor_taxas: number | null;
          p_valor_diferenca_tarifaria: number | null;
        };
        Returns: string;
      };
      cancelar_desfecho: {
        Args: { p_desfecho_id: string };
        Returns: void;
      };
      // Chamadas periodicamente (pg_cron ainda não agendado — ver
      // 20260723000003_notificacoes.sql), não pelo app; tipadas por
      // completude/consistência com as demais funções deste bloco.
      notificar_prazos_vencendo: {
        Args: { p_dias_antecedencia?: number };
        Returns: number;
      };
      notificar_delegacoes_expirando: {
        Args: { p_dias_antecedencia?: number };
        Returns: number;
      };
    };
  };
}
