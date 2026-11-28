-- ============================================================================
-- Migration 20261201000004: uso_armazenamento (Painel do adm_master).
-- ============================================================================

set role postgres;

\ir ../migrations/20261201000004_uso_armazenamento.sql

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

-- O mock não tem a coluna metadata do Storage real (lá vem com "size").
alter table storage.objects add column if not exists metadata jsonb;
update storage.objects set metadata = null;
insert into storage.objects (bucket_id, name, metadata) values
  ('anexos', '53/a.pdf', '{"size": 1000}'),
  ('anexos', '53/b.pdf', '{"size": 2500}');

create temp table _u53 (banco bigint, arquivos bigint) on commit drop;
grant insert on _u53 to authenticated;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
insert into _u53 select * from public.uso_armazenamento();
reset role;

select public._test_assert('adm_master: tamanho do banco e soma dos arquivos',
  (select banco between pg_database_size(current_database()) - 10485760 and pg_database_size(current_database()) + 10485760
     and arquivos = 3500 from _u53));

rollback;

do $$
declare
  v_perfil text;
begin
  foreach v_perfil in array array['00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001'] loop
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claim.sub', v_perfil, true);
      perform public.uso_armazenamento();
      raise exception 'FALHOU: % leu o uso', v_perfil;
    exception when insufficient_privilege then
      raise notice 'ok: % recusado (gerente/vendedor)', v_perfil;
    end;
  end loop;
  begin
    perform set_config('role', 'anon', true);
    perform public.uso_armazenamento();
    raise exception 'FALHOU: anon leu o uso';
  exception when insufficient_privilege then
    raise notice 'ok: anon recusado';
  end;
end;
$$;

\ir ../migrations/20261201000004_uso_armazenamento.sql
select public._test_assert('reaplicar a migration é idempotente', to_regprocedure('public.uso_armazenamento()') is not null);

drop function public._test_assert(text, boolean);

select 'todos os asserts do uso do Supabase passaram' as status;
