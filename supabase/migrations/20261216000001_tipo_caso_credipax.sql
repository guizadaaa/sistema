-- ============================================================================
-- Tipo de caso CREDIPAX.
--
-- Sozinha: um valor novo de enum não pode ser usado na mesma transação em
-- que é criado. As colunas, checks e regras do CREDIPAX ficam em
-- 20261216000004.
-- ============================================================================

alter type public.tipo_caso add value if not exists 'credipax';
