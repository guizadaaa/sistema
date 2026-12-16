-- ============================================================================
-- Status "Pendente fornecedor" e "Pendente cliente".
--
-- Sozinha (valor novo de enum não pode ser usado na mesma transação). Na
-- ordem do enum, logo depois de "Em andamento interno" — é a ordem de
-- exibição (barra, tabela, filtros). O fluxo livre e os dados de cada
-- pendência ficam em 20261216000005.
-- ============================================================================

alter type public.status_caso add value if not exists 'pendente_fornecedor' after 'em_andamento_interno';
alter type public.status_caso add value if not exists 'pendente_cliente' after 'pendente_fornecedor';
