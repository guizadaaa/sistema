-- ============================================================================
-- Migration 20261217000002: adicionar ou alterar a Data de embarque depois da
-- criação (alterar_data_embarque), com histórico e auditoria.
-- Quem pode: adm/adm_master, gerente da filial do caso, vendedor dono.
-- ============================================================================

set role postgres;

\ir ../migrations/20261216000004_credipax_embarque_contrato_novo.sql
\ir ../migrations/20261217000002_alterar_data_embarque.sql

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

-- Executa o SQL como o usuário dado e devolve a mensagem de erro (null = sucesso).
create or replace function public._t56(p_usuario uuid, p_sql text)
returns text
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', p_usuario::text, true);
  execute 'set local role authenticated';
  execute p_sql;
  execute 'reset role';
  return null;
exception when others then
  execute 'reset role';
  return sqlerrm;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000006', 'adm@teste.com', '{"nome_completo":"Adm","perfil":"adm"}')
on conflict (id) do nothing;

\set vendedorA '''00000000-0000-0000-0000-000000000001'''
\set vendedorB '''00000000-0000-0000-0000-000000000002'''
\set gerente1710 '''00000000-0000-0000-0000-000000000003'''
\set gerente1714 '''00000000-0000-0000-0000-000000000005'''
\set adm '''00000000-0000-0000-0000-000000000006'''
\set ANTIGO '''56000000-0000-0000-0000-000000000001'''
\set NOVO '''56000000-0000-0000-0000-000000000002'''
\set CREDIPAX '''56000000-0000-0000-0000-000000000003'''

begin;

-- Casos da Vendedor A (1710): ANTIGO (sem data de embarque, como os casos
-- criados antes da 20261216000004), NOVO (com data) e um CREDIPAX.
select public._test_assert('casos criados',
  public._t56(:vendedorA, $sql$
    insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, criado_por, contrato_numero, cliente_nome, cliente_cpf, data_embarque) values
      ('56000000-0000-0000-0000-000000000001', 'alteracao_data', 'pedido_cliente', 'antigo',
       '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '17100000005601', 'Cliente Antigo', '11144477735', null),
      ('56000000-0000-0000-0000-000000000002', 'alteracao_data', 'pedido_cliente', 'novo',
       '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '17100000005602', 'Cliente Novo', '11144477735', '2027-01-20');
    insert into public.casos (id, tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf)
    values ('56000000-0000-0000-0000-000000000003', 'credipax', '00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001', 'Cliente Credipax', '11144477735');
  $sql$) is null);

-- ----------------------------------------------------------------------------
-- 1. adm adiciona no caso antigo; a data aparece para quem vê o caso
-- ----------------------------------------------------------------------------

select public._test_assert('adm adiciona a data no caso antigo',
  public._t56(:adm, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000001', '2027-02-10') $sql$) is null);

create temp table _l56 (data_embarque date) on commit drop;
grant insert on _l56 to authenticated;
select public._t56(:gerente1710, $sql$
  insert into _l56 select data_embarque from public.casos where id = '56000000-0000-0000-0000-000000000001'
$sql$);
select public._test_assert('a data aparece no caso (o que a lista e o detalhe leem)',
  (select data_embarque = '2027-02-10' from _l56));

select public._test_assert('histórico: adicionada (de nulo → data), quem e quando',
  (select count(*) = 1 from public.casos_embarque_historico
   where caso_id = :ANTIGO and de is null and para = '2027-02-10'
     and alterado_por = '00000000-0000-0000-0000-000000000006' and alterado_em is not null));

select public._test_assert('auditoria: update em casos com de → para e quem',
  exists (select 1 from public.auditoria
    where tabela = 'casos' and registro_id = :ANTIGO and acao = 'update'
      and dados_antigos ->> 'data_embarque' is null and dados_novos ->> 'data_embarque' = '2027-02-10'
      and realizado_por = '00000000-0000-0000-0000-000000000006'));

-- ----------------------------------------------------------------------------
-- 2. Quem pode
-- ----------------------------------------------------------------------------

select public._test_assert('gerente da filial altera — executa',
  public._t56(:gerente1710, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000002', '2027-01-25') $sql$) is null);
select public._test_assert('gerente da filial altera',
  (select data_embarque = '2027-01-25' from public.casos where id = :NOVO));

select public._test_assert('gerente de outra filial é recusado',
  public._t56(:gerente1714, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000002', '2027-03-01') $sql$)
  = 'Só o adm, o gerente da filial ou o vendedor dono do caso alteram a data de embarque.');

select public._test_assert('vendedor dono altera o próprio caso — executa',
  public._t56(:vendedorA, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000002', '2027-01-28') $sql$) is null);
select public._test_assert('vendedor dono altera o próprio caso',
  (select data_embarque = '2027-01-28' from public.casos where id = :NOVO));

select public._test_assert('outro vendedor (mesma filial) é recusado',
  public._t56(:vendedorB, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000002', '2027-03-01') $sql$)
  = 'Só o adm, o gerente da filial ou o vendedor dono do caso alteram a data de embarque.');

select public._test_assert('recusas não mudaram a data',
  (select data_embarque = '2027-01-28' from public.casos where id = :NOVO));

select public._test_assert('histórico do NOVO: gerente (20 → 25) e vendedor (25 → 28)',
  (select count(*) = 2 from public.casos_embarque_historico where caso_id = :NOVO)
  and exists (select 1 from public.casos_embarque_historico where caso_id = :NOVO
              and de = '2027-01-20' and para = '2027-01-25' and alterado_por = '00000000-0000-0000-0000-000000000003')
  and exists (select 1 from public.casos_embarque_historico where caso_id = :NOVO
              and de = '2027-01-25' and para = '2027-01-28' and alterado_por = '00000000-0000-0000-0000-000000000001'));

select public._test_assert('mesma data: executa sem erro',
  public._t56(:vendedorA, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000002', '2027-01-28') $sql$) is null);
select public._test_assert('mesma data: não registra nada de novo',
  (select count(*) = 2 from public.casos_embarque_historico where caso_id = :NOVO));

select public._test_assert('data nula é recusada',
  public._t56(:adm, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000002', null) $sql$)
  = 'Informe a data de embarque.');

-- A regra vale também para UPDATE direto (não só pela função).
select public._test_assert('UPDATE direto: outro vendedor não altera (RLS: nenhuma linha)',
  public._t56(:vendedorB, $sql$
    do $d$ declare n int; begin
      update public.casos set data_embarque = '2027-04-01' where id = '56000000-0000-0000-0000-000000000002';
      get diagnostics n = row_count;
      if n > 0 then raise exception 'alterou'; end if;
    end $d$
  $sql$) is null);
select public._test_assert('UPDATE direto do outro vendedor não mudou a data',
  (select data_embarque = '2027-01-28' from public.casos where id = :NOVO));
select public._test_assert('UPDATE direto: vendedor dono não apaga a data',
  public._t56(:vendedorA, $sql$
    update public.casos set data_embarque = null where id = '56000000-0000-0000-0000-000000000002'
  $sql$) = 'Só o adm, o gerente da filial ou o vendedor dono do caso alteram a data de embarque.');
select public._test_assert('UPDATE direto: vendedor dono não muda a data junto com outro campo',
  public._t56(:vendedorA, $sql$
    update public.casos set data_embarque = '2027-04-01', cliente_nome = 'Outro' where id = '56000000-0000-0000-0000-000000000002'
  $sql$) = 'Alteração não permitida para este perfil neste caso.');
select public._test_assert('o vendedor continua sem alterar o prazo de vigência',
  public._t56(:vendedorA, $sql$
    update public.casos set prazo_vigencia = '2027-04-01' where id = '56000000-0000-0000-0000-000000000002'
  $sql$) like 'Só o gerente da filial ou o adm alteram o prazo%');

-- ----------------------------------------------------------------------------
-- 3. CREDIPAX não tem data de embarque
-- ----------------------------------------------------------------------------

select public._test_assert('CREDIPAX: adm é recusado',
  public._t56(:adm, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000003', '2027-02-10') $sql$)
  = 'CREDIPAX não tem data de embarque.');
select public._test_assert('CREDIPAX: vendedor dono é recusado',
  public._t56(:vendedorA, $sql$ select public.alterar_data_embarque('56000000-0000-0000-0000-000000000003', '2027-02-10') $sql$)
  = 'CREDIPAX não tem data de embarque.');
select public._test_assert('CREDIPAX: UPDATE direto do dono também (CHECK)',
  public._t56(:vendedorA, $sql$
    update public.casos set data_embarque = '2027-02-10' where id = '56000000-0000-0000-0000-000000000003'
  $sql$) like '%casos_credipax_sem_prazo_embarque%');
select public._test_assert('CREDIPAX continua sem data e sem histórico',
  (select data_embarque is null from public.casos where id = :CREDIPAX)
  and not exists (select 1 from public.casos_embarque_historico where caso_id = :CREDIPAX));

-- ----------------------------------------------------------------------------
-- 4. Leitura do histórico segue a visibilidade do caso; nomes na tela
-- ----------------------------------------------------------------------------

create temp table _v56 (n bigint) on commit drop;
grant insert on _v56 to authenticated;
select public._t56(:vendedorB, $sql$ insert into _v56 select count(*) from public.casos_embarque_historico where caso_id = '56000000-0000-0000-0000-000000000002' $sql$);
select public._test_assert('vendedor que não vê o caso não vê o histórico', (select n = 0 from _v56));
truncate _v56;
select public._t56(:gerente1710, $sql$ insert into _v56 select count(*) from public.casos_embarque_historico where caso_id = '56000000-0000-0000-0000-000000000002' $sql$);
select public._test_assert('gerente da filial vê o histórico', (select n = 2 from _v56));

select public._test_assert('ninguém grava histórico direto',
  public._t56(:adm, $sql$
    insert into public.casos_embarque_historico (caso_id, de, para) values ('56000000-0000-0000-0000-000000000002', null, '2027-01-01')
  $sql$) like 'permission denied%');

create temp table _n56 (id uuid) on commit drop;
grant insert on _n56 to authenticated;
select public._t56(:vendedorA, $sql$ insert into _n56 select id from public.nomes_usuarios_casos(array['56000000-0000-0000-0000-000000000001']::uuid[]) $sql$);
select public._test_assert('nomes do caso incluem o adm que adicionou a data',
  exists (select 1 from _n56 where id = '00000000-0000-0000-0000-000000000006'));

select public._test_assert('anon não chama alterar_data_embarque',
  not has_function_privilege('anon', 'public.alterar_data_embarque(uuid, date)', 'execute'));

rollback;

-- ----------------------------------------------------------------------------
-- Idempotência
-- ----------------------------------------------------------------------------

\ir ../migrations/20261217000002_alterar_data_embarque.sql
select public._test_assert('reaplicar a migration é idempotente',
  to_regprocedure('public.alterar_data_embarque(uuid, date)') is not null
  and to_regclass('public.casos_embarque_historico') is not null);

drop function public._t56(uuid, text);
drop function public._test_assert(text, boolean);

select 'todos os asserts de alterar a data de embarque passaram' as status;
