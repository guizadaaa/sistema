-- ============================================================================
-- Migration 20261201000001: casos_lista_pagina (ordem padrão de Acompanhar
-- Casos, ordenada e paginada no banco).
-- ============================================================================

set role postgres;

\ir ../migrations/20261201000001_casos_lista_ordem_padrao.sql

create or replace function public._test_assert(p_rotulo text, p_condicao boolean)
returns void
language plpgsql
as $$
begin
  if not coalesce(p_condicao, false) then
    raise exception 'FALHOU: %', p_rotulo;
  end if;
  raise notice 'ok: %', p_rotulo;
end;
$$;

begin;

-- Casos da Vendedor A (1710) e um da 1714 (gerente 1714 como dono), com
-- status, grau, prazo e "etapa desde" controlados.
set local session_replication_role = replica;
insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, vendedor_original_nome, criado_por, prazo_vigencia,
  contrato_numero, cliente_nome, cliente_cpf, filial, status_atual, prioridade, criado_em)
select id::uuid, 'alteracao_data', 'pedido_cliente', 'teste 51', dono::uuid, 'x', dono::uuid, current_date + prazo,
  '17105100000' || lpad(n::text, 3, '0'), 'Cliente 51-' || nome, '11144477735', filial::filial_cvc, status::status_caso, grau, now() - interval '200 days'
from (values
  -- n, nome, grau, prazo (dias), status, filial, dono
  (1, 'urgente-futuro',      4,   10, 'inicial',      '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001'),
  (2, 'urgente-vencido',     4,   -3, 'recepcionado', '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000002'),
  (3, 'alta',                3,  -30, 'inicial',      '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000003'),
  (4, 'baixa',               1,    1, 'inicial',      '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000004'),
  (5, 'sem-grau',            null, -50, 'inicial',    '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000005'),
  (6, 'media-prazo5-parado', 2,    5, 'inicial',      '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000006'),
  (7, 'media-prazo5-recente',2,    5, 'inicial',      '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000007'),
  (8, 'resolvido-antigo',    4,  -10, 'resolvido',    '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000008'),
  (9, 'resolvido-recente',   1,   20, 'resolvido',    '1710', '00000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000009'),
  (10, 'outra-loja-urgente', 4,    0, 'inicial',      '1714', '00000000-0000-0000-0000-000000000005', '51000000-0000-0000-0000-000000000010')
) v (n, nome, grau, prazo, status, filial, dono, id);

insert into public.status_historico (caso_id, status, entrou_em, alterado_por)
select id::uuid, status::status_caso, now() - (dias || ' days')::interval, '00000000-0000-0000-0000-000000000001'
from (values
  ('51000000-0000-0000-0000-000000000006', 'inicial', 40),   -- mais parado
  ('51000000-0000-0000-0000-000000000007', 'inicial', 2),
  ('51000000-0000-0000-0000-000000000008', 'resolvido', 30), -- resolvido há 30 dias
  ('51000000-0000-0000-0000-000000000009', 'resolvido', 1)   -- resolvido ontem
) v (id, status, dias);
set local session_replication_role = origin;

create temp table _l51 (quem text, rotulo text, n bigint, nome text, total bigint) on commit drop;
grant insert on _l51 to authenticated;

create or replace function pg_temp.ler(p_quem text, p_rotulo text, p_args jsonb) returns void language plpgsql as $$
begin
  insert into _l51
  select p_quem, p_rotulo, t.n, c.cliente_nome, t.total
  from public.casos_lista_pagina(
      p_filial => (p_args ->> 'filial')::filial_cvc,
      p_status => (p_args ->> 'status')::status_caso,
      p_ordem => p_args ->> 'ordem',
      p_ids => (select array_agg(id) from public.casos where cliente_nome like 'Cliente 51-%'),
      p_limite => coalesce((p_args ->> 'limite')::int, 50),
      p_offset => coalesce((p_args ->> 'offset')::int, 0),
      p_hoje => current_date
    ) with ordinality t (id, total, n)
  join public.casos c on c.id = t.id;
end;
$$;
grant execute on function pg_temp.ler(text, text, jsonb) to authenticated;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.ler('adm', 'padrao', '{}');
select pg_temp.ler('adm', 'pagina1', '{"limite": 4}');
select pg_temp.ler('adm', 'pagina2', '{"limite": 4, "offset": 4}');
select pg_temp.ler('adm', 'pagina3', '{"limite": 4, "offset": 8}');
select pg_temp.ler('adm', '1714', '{"filial": "1714"}');
select pg_temp.ler('adm', '1710', '{"filial": "1710"}');
select pg_temp.ler('adm', 'resolvidos', '{"status": "resolvido"}');
select pg_temp.ler('adm', 'parado', '{"ordem": "parado"}');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.ler('vendedor A', 'padrao', '{}');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select pg_temp.ler('gerente 1714', 'padrao', '{}');
reset role;

create or replace function pg_temp.nomes(p_quem text, p_rotulo text) returns text[] language sql as $$
  select array_agg(replace(nome, 'Cliente 51-', '') order by n) from _l51 where quem = p_quem and rotulo = p_rotulo
$$;

select public._test_assert('padrão: não resolvidos por grau (Urgente → Sem grau), prazo vencido antes, mais parado antes; resolvidos do mais recente',
  pg_temp.nomes('adm', 'padrao') = array[
    'urgente-vencido', 'outra-loja-urgente', 'urgente-futuro',
    'alta',
    'media-prazo5-parado', 'media-prazo5-recente',
    'baixa',
    'sem-grau',
    'resolvido-recente', 'resolvido-antigo']);
select public._test_assert('mesmo grau: prazo vencido antes do futuro; prazo igual: o parado há mais tempo antes',
  array_position(pg_temp.nomes('adm', 'padrao'), 'urgente-vencido') < array_position(pg_temp.nomes('adm', 'padrao'), 'urgente-futuro')
  and array_position(pg_temp.nomes('adm', 'padrao'), 'media-prazo5-parado') < array_position(pg_temp.nomes('adm', 'padrao'), 'media-prazo5-recente'));
select public._test_assert('páginas: 1 + 2 + 3 = a lista inteira, na mesma ordem; total igual em todas',
  pg_temp.nomes('adm', 'pagina1') || pg_temp.nomes('adm', 'pagina2') || pg_temp.nomes('adm', 'pagina3') = pg_temp.nomes('adm', 'padrao')
  and (select bool_and(total = 10) from _l51 where quem = 'adm' and rotulo like 'pagina%'));
select public._test_assert('filtro de filial mantém a ordem',
  pg_temp.nomes('adm', '1714') = array['outra-loja-urgente']
  and pg_temp.nomes('adm', '1710') = array_remove(pg_temp.nomes('adm', 'padrao'), 'outra-loja-urgente'));
select public._test_assert('Status = Resolvido: só resolvidos, do mais recente',
  pg_temp.nomes('adm', 'resolvidos') = array['resolvido-recente', 'resolvido-antigo']);
select public._test_assert('ordem=parado substitui a padrão (mais tempo na etapa primeiro, resolvidos misturados)',
  (pg_temp.nomes('adm', 'parado'))[1:2] <> (pg_temp.nomes('adm', 'padrao'))[1:2]
  and array_position(pg_temp.nomes('adm', 'parado'), 'media-prazo5-parado') < array_position(pg_temp.nomes('adm', 'parado'), 'resolvido-antigo')
  and array_position(pg_temp.nomes('adm', 'parado'), 'resolvido-antigo') < array_position(pg_temp.nomes('adm', 'parado'), 'media-prazo5-recente'));
select public._test_assert('visibilidade: vendedor só os dele; gerente 1714 só a 1714',
  pg_temp.nomes('vendedor A', 'padrao') = array_remove(pg_temp.nomes('adm', 'padrao'), 'outra-loja-urgente')
  and pg_temp.nomes('gerente 1714', 'padrao') = array['outra-loja-urgente']);

rollback;

do $$
begin
  perform set_config('role', 'anon', true);
  perform public.casos_lista_pagina();
  raise exception 'FALHOU: anon executou';
exception when insufficient_privilege then
  raise notice 'ok: anon não executa';
end;
$$;

\ir ../migrations/20261201000001_casos_lista_ordem_padrao.sql
select public._test_assert('reaplicar a migration é idempotente',
  to_regprocedure('public.casos_lista_pagina(status_caso, tipo_caso, filial_cvc, uuid, date, date, boolean, uuid[], text, date, smallint, text, integer, integer)') is not null);

drop function public._test_assert(text, boolean);

select 'todos os asserts da ordem padrão de Acompanhar Casos passaram' as status;
