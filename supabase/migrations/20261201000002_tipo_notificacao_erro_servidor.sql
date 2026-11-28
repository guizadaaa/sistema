-- Novo tipo de notificação: "Erro em /clientes (3× na última hora)" para o
-- adm_master. Sozinho nesta migration: um valor novo de enum não pode ser
-- usado na mesma transação em que foi criado (a função que o usa vem na
-- próxima).
alter type public.tipo_notificacao add value if not exists 'erro_servidor';
