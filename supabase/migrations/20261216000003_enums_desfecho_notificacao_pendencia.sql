-- ============================================================================
-- Valores novos de enum usados em 20261216000005 (pendências):
--   - desfechos "Cliente recusou a proposta" e "Cliente não respondeu";
--   - notificação de lembrete de pendência (sino).
--
-- Separados do resto pelo mesmo motivo de 20261216000001/2.
-- ============================================================================

alter type public.tipo_desfecho add value if not exists 'cliente_recusou';
alter type public.tipo_desfecho add value if not exists 'cliente_nao_respondeu';

alter type public.tipo_notificacao add value if not exists 'pendencia_lembrete';
