-- ============================================================================
-- Migrations 20261201000002/3: erros_servidor + aviso no sino do adm_master.
-- ============================================================================

set role postgres;

\ir ../migrations/20261201000002_tipo_notificacao_erro_servidor.sql
\ir ../migrations/20261201000003_erros_servidor.sql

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

-- Um registro velho (31 dias) para a retenção.
insert into public.erros_servidor (quando, rota, metodo, mensagem) values (now() - interval '31 days', '/velho', 'GET', 'antigo');

-- O servidor (service_role) grava 3 erros em /clientes e 1 em /casos.
set local role service_role;
select public.registrar_erro_servidor('/clientes', 'GET', 'Falha 1', 'dig-1', '00000000-0000-0000-0000-000000000001');
select public.registrar_erro_servidor('/clientes', 'POST', 'Falha 2', 'dig-2', null);
select public.registrar_erro_servidor('/clientes', 'GET', 'Falha 3', 'dig-3', '99999999-9999-9999-9999-999999999999');
select public.registrar_erro_servidor('/casos', 'GET', 'Falha casos', 'dig-4', null);
-- A mesma requisição chega de novo (render do RSC e do HTML): não duplica.
select public.registrar_erro_servidor('/casos', 'GET', 'Falha casos', 'dig-4', null);
reset role;

select public._test_assert('mesmo digest na mesma rota em 1 minuto conta uma vez',
  (select count(*) = 1 from public.erros_servidor where digest = 'dig-4'));

select public._test_assert('erro forçado grava rota, método, mensagem, digest e usuário (inexistente vira null)',
  (select count(*) = 3 from public.erros_servidor where rota = '/clientes')
  and (select usuario_id = '00000000-0000-0000-0000-000000000001' and metodo = 'GET' and mensagem = 'Falha 1'
       from public.erros_servidor where digest = 'dig-1')
  and (select usuario_id is null from public.erros_servidor where digest = 'dig-3'));
select public._test_assert('avisa o adm_master uma vez por rota na hora (3 erros em /clientes = 1 aviso)',
  (select count(*) from public.notificacoes where tipo = 'erro_servidor' and starts_with(mensagem, 'Erro em /clientes ('))
    = (select count(*) from public.usuarios where ativo and perfil = 'adm_master')
  and exists (select 1 from public.notificacoes where tipo = 'erro_servidor'
              and destinatario_id = '00000000-0000-0000-0000-000000000004' and mensagem = 'Erro em /clientes (1× na última hora)')
  and exists (select 1 from public.notificacoes where tipo = 'erro_servidor'
              and destinatario_id = '00000000-0000-0000-0000-000000000004' and mensagem = 'Erro em /casos (1× na última hora)'));
select public._test_assert('só adm_master recebe o aviso',
  not exists (select 1 from public.notificacoes n join public.usuarios u on u.id = n.destinatario_id
              where n.tipo = 'erro_servidor' and u.perfil <> 'adm_master'));
select public._test_assert('retenção: registros com mais de 30 dias apagados na gravação',
  not exists (select 1 from public.erros_servidor where rota = '/velho'));

-- Passada 1 hora (aviso antigo), o próximo erro avisa de novo, com a contagem da hora.
set local session_replication_role = replica;
update public.notificacoes set criado_em = now() - interval '61 minutes' where tipo = 'erro_servidor' and starts_with(mensagem, 'Erro em /clientes (');
set local session_replication_role = origin;
update public.erros_servidor set quando = now() - interval '61 minutes' where digest in ('dig-1', 'dig-2');
set local role service_role;
select public.registrar_erro_servidor('/clientes', 'GET', 'Falha 5', 'dig-5', null);
reset role;
select public._test_assert('depois de 1 hora avisa de novo: "Erro em /clientes (2× na última hora)"',
  exists (select 1 from public.notificacoes where tipo = 'erro_servidor'
          and destinatario_id = '00000000-0000-0000-0000-000000000004' and mensagem = 'Erro em /clientes (2× na última hora)'));

-- Leitura: só adm_master; gravação: ninguém além do servidor.
create temp table _e52 (quem text, n bigint) on commit drop;
grant insert on _e52 to authenticated;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
insert into _e52 select 'adm_master', count(*) from public.erros_servidor;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into _e52 select 'gerente', count(*) from public.erros_servidor;
reset role;
select public._test_assert('RLS: adm_master lê; gerente não vê nada',
  (select n from _e52 where quem = 'adm_master') = (select count(*) from public.erros_servidor)
  and (select n from _e52 where quem = 'gerente') = 0);

rollback;

do $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', true);
  perform public.registrar_erro_servidor('/x', 'GET', 'x', null, null);
  raise exception 'FALHOU: authenticated gravou erro';
exception when insufficient_privilege then
  raise notice 'ok: authenticated (nem adm_master) não chama registrar_erro_servidor';
end;
$$;

do $$
begin
  perform set_config('role', 'authenticated', true);
  insert into public.erros_servidor (rota, metodo, mensagem) values ('/x', 'GET', 'x');
  raise exception 'FALHOU: authenticated inseriu direto';
exception when insufficient_privilege then
  raise notice 'ok: authenticated não insere direto';
end;
$$;

\ir ../migrations/20261201000003_erros_servidor.sql
select public._test_assert('reaplicar a migration é idempotente', to_regclass('public.erros_servidor') is not null);

drop function public._test_assert(text, boolean);

select 'todos os asserts de erros do servidor passaram' as status;
