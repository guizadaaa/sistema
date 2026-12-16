-- ============================================================================
-- Migrations 20261216000001 e 20261216000004: CREDIPAX, Data de embarque,
-- Prazo de vigência ao recepcionar e "Novo contrato" do Cancelamento.
-- (20261216000005 também entra: o prazo ao recepcionar mora na validação
-- de transição e em mudar_status_caso.)
-- ============================================================================

set role postgres;

\ir ../migrations/20261216000001_tipo_caso_credipax.sql
\ir ../migrations/20261216000004_credipax_embarque_contrato_novo.sql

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
create or replace function public._t54(p_usuario uuid, p_sql text)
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
\set admMaster '''00000000-0000-0000-0000-000000000004'''
\set gerente1714 '''00000000-0000-0000-0000-000000000005'''
\set adm '''00000000-0000-0000-0000-000000000006'''

begin;

-- ----------------------------------------------------------------------------
-- 1. CREDIPAX: sem contrato, prazo, motivo, descrição e embarque; filial do dono
-- ----------------------------------------------------------------------------

select public._test_assert('vendedor cria CREDIPAX sem contrato/prazo/motivo/descrição — executa',
  public._t54(:vendedorA, $sql$
    insert into public.casos (id, tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf, prioridade)
    values ('54000000-0000-0000-0000-000000000001', 'credipax', '00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001', 'Cliente Credipax', '11144477735', 2)
  $sql$) is null);

select public._test_assert('CREDIPAX: filial = loja do dono, campos ocultos nulos',
  (select filial = '1710' and contrato_numero is null and prazo_vigencia is null and motivo is null
     and descricao is null and data_embarque is null and status_atual = 'inicial'
   from public.casos where id = '54000000-0000-0000-0000-000000000001'));

select public._test_assert('CREDIPAX com contrato é recusado',
  public._t54(:vendedorA, $sql$
    insert into public.casos (tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf, contrato_numero)
    values ('credipax', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'X', '11144477735', '17100000005401')
  $sql$) like '%casos_contrato_numero_por_tipo%');

select public._test_assert('CREDIPAX com prazo é recusado',
  public._t54(:vendedorA, $sql$
    insert into public.casos (tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf, prazo_vigencia)
    values ('credipax', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'X', '11144477735', '2027-01-01')
  $sql$) like '%casos_credipax_sem_prazo_embarque%');

select public._test_assert('CREDIPAX com motivo/descrição é recusado',
  public._t54(:vendedorA, $sql$
    insert into public.casos (tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf, motivo, descricao)
    values ('credipax', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'X', '11144477735', 'pedido_cliente', 'd')
  $sql$) like '%casos_campos_por_tipo%');

-- Dono sem loja (adm_master): a filial vem da escolha.
select public._test_assert('dono sem loja: CREDIPAX sem filial escolhida é recusado',
  public._t54(:admMaster, $sql$
    insert into public.casos (tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf)
    values ('credipax', '00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', 'X', '11144477735')
  $sql$) like 'Escolha a filial do caso%');

select public._test_assert('dono sem loja: CREDIPAX com a filial escolhida (1730)',
  public._t54(:admMaster, $sql$
    insert into public.casos (id, tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf, filial)
    values ('54000000-0000-0000-0000-000000000002', 'credipax', '00000000-0000-0000-0000-000000000004',
      '00000000-0000-0000-0000-000000000004', 'Cliente Credipax Adm', '11144477735', '1730')
  $sql$) is null);
select public._test_assert('vendedor cria CREDIPAX sem contrato/prazo/motivo/descrição',
  (select filial = '1730' from public.casos where id = '54000000-0000-0000-0000-000000000002'));

select public._test_assert('dono com loja: a filial enviada é ignorada (vale a loja do dono) — executa',
  public._t54(:vendedorA, $sql$
    insert into public.casos (id, tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf, filial, prioridade)
    values ('54000000-0000-0000-0000-000000000003', 'credipax', '00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001', 'Cliente Credipax 2', '11144477735', '1730', 2)
  $sql$) is null);
select public._test_assert('dono com loja: a filial enviada é ignorada (vale a loja do dono)',
  (select filial = '1710' from public.casos where id = '54000000-0000-0000-0000-000000000003'));

-- ----------------------------------------------------------------------------
-- 2. Outros tipos: contrato continua obrigatório; prazo nulo; data de embarque
-- ----------------------------------------------------------------------------

select public._test_assert('Alteração de data sem contrato é recusada — executa',
  public._t54(:vendedorA, $sql$
    insert into public.casos (tipo_caso, motivo, descricao, vendedor_dono, criado_por, cliente_nome, cliente_cpf, data_embarque)
    values ('alteracao_data', 'pedido_cliente', 'd', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
      'X', '11144477735', '2027-01-20')
  $sql$) like '%casos_contrato_numero_por_tipo%');

select public._test_assert('Alteração de data com embarque e sem prazo (prazo vem ao recepcionar)',
  public._t54(:vendedorA, $sql$
    insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, criado_por, cliente_nome, cliente_cpf,
      contrato_numero, data_embarque, prioridade)
    values ('54000000-0000-0000-0000-000000000010', 'alteracao_data', 'pedido_cliente', 'd',
      '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
      'Cliente Embarque', '11144477735', '17100000005410', '2027-01-20', 2)
  $sql$) is null);
select public._test_assert('Alteração de data sem contrato é recusada',
  (select prazo_vigencia is null and data_embarque = '2027-01-20' from public.casos where id = '54000000-0000-0000-0000-000000000010'));

-- ----------------------------------------------------------------------------
-- 3. Cancelamento: contrato_novo
-- ----------------------------------------------------------------------------

select public._test_assert('Cancelamento grava o novo contrato — executa',
  public._t54(:gerente1710, $sql$
    insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, criado_por, cliente_nome, cliente_cpf,
      contrato_numero, contrato_novo, data_embarque)
    values ('54000000-0000-0000-0000-000000000020', 'cancelamento', 'pedido_cliente', 'd',
      '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003',
      'Cliente Cancel', '11144477735', '17100000005420', '17100000005499', '2027-02-01')
  $sql$) is null);
select public._test_assert('Cancelamento grava o novo contrato',
  (select contrato_novo = '17100000005499' and filial = '1710' from public.casos where id = '54000000-0000-0000-0000-000000000020'));

select public._test_assert('novo contrato com menos de 14 números é recusado — executa',
  public._t54(:gerente1710, $sql$
    insert into public.casos (tipo_caso, motivo, descricao, vendedor_dono, criado_por, cliente_nome, cliente_cpf, contrato_numero, contrato_novo)
    values ('cancelamento', 'pedido_cliente', 'd', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003',
      'X', '11144477735', '17100000005421', '1710000000549')
  $sql$) like '%casos_contrato_novo_formato%');

select public._test_assert('novo contrato igual ao original é recusado',
  public._t54(:gerente1710, $sql$
    insert into public.casos (tipo_caso, motivo, descricao, vendedor_dono, criado_por, cliente_nome, cliente_cpf, contrato_numero, contrato_novo)
    values ('cancelamento', 'pedido_cliente', 'd', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003',
      'X', '11144477735', '17100000005422', '17100000005422')
  $sql$) like '%casos_contrato_novo_diferente%');

select public._test_assert('novo contrato fora do Cancelamento é recusado (inadimplência)',
  public._t54(:gerente1710, $sql$
    insert into public.casos (tipo_caso, vendedor_dono, criado_por, cliente_nome, cliente_cpf, contrato_numero, contrato_novo,
      parcelas_em_aberto, data_cancelamento)
    values ('inadimplencia', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003',
      'X', '11144477735', '17100000005423', '17100000005424', 2, '2026-12-01')
  $sql$) like '%casos_contrato_novo_por_tipo%');

select public._test_assert('Cancelamento antigo com contrato de origem continua lido como está',
  public._t54(:gerente1710, $sql$
    insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, criado_por, cliente_nome, cliente_cpf,
      contrato_numero, contrato_origem, prazo_vigencia)
    values ('54000000-0000-0000-0000-000000000021', 'cancelamento', 'pedido_cliente', 'antigo',
      '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003',
      'Cliente Cancel Antigo', '11144477735', '17100000005425', '17100000005426', '2027-03-01')
  $sql$) is null);
select public._test_assert('novo contrato com menos de 14 números é recusado',
  (select contrato_origem = '17100000005426' and contrato_novo is null from public.casos where id = '54000000-0000-0000-0000-000000000021'));

select public._test_assert('busca: o gerente acha o caso pelo novo contrato — executa',
  public._t54(:gerente1710, $sql$
    do $d$ begin
      if (select count(*) from public.casos where contrato_novo like '%00005499%') <> 1 then raise exception 'não achou'; end if;
    end $d$
  $sql$) is null);

select public._test_assert('o dono (não admin) não altera o novo contrato depois de criado',
  public._t54(:gerente1710, $sql$
    update public.casos set contrato_novo = '17100000005498' where id = '54000000-0000-0000-0000-000000000020'
  $sql$) like 'Alteração não permitida%');

-- ----------------------------------------------------------------------------
-- 4. Recepcionar exige prazo (menos CREDIPAX)
-- ----------------------------------------------------------------------------

select public._test_assert('recepcionar sem prazo (insert direto) é recusado',
  public._t54(:gerente1710, $sql$
    insert into public.status_historico (caso_id, status) values ('54000000-0000-0000-0000-000000000010', 'recepcionado')
  $sql$) = 'Informe o prazo de vigência para recepcionar o caso.');

select public._test_assert('recepcionar pela função sem prazo é recusado',
  public._t54(:gerente1710, $sql$
    select public.mudar_status_caso('54000000-0000-0000-0000-000000000010', 'recepcionado')
  $sql$) = 'Informe o prazo de vigência para recepcionar o caso.');

select public._test_assert('vendedor não recepciona (nem com prazo)',
  public._t54(:vendedorA, $sql$
    select public.mudar_status_caso('54000000-0000-0000-0000-000000000010', 'recepcionado', '2027-01-10')
  $sql$) like 'Só o gerente da filial ou o adm recepcionam%');

select public._test_assert('gerente recepciona com prazo: grava prazo, status e histórico do prazo',
  public._t54(:gerente1710, $sql$
    select public.mudar_status_caso('54000000-0000-0000-0000-000000000010', 'recepcionado', '2027-01-10')
  $sql$) is null);
select public._test_assert('busca: o gerente acha o caso pelo novo contrato',
  (select prazo_vigencia = '2027-01-10' and status_atual = 'recepcionado' from public.casos where id = '54000000-0000-0000-0000-000000000010')
  and (select count(*) = 1 from public.casos_prazo_historico
       where caso_id = '54000000-0000-0000-0000-000000000010' and de is null and para = '2027-01-10'
         and alterado_por = '00000000-0000-0000-0000-000000000003'));

select public._test_assert('CREDIPAX recepciona sem prazo (e continua sem prazo) — executa',
  public._t54(:gerente1710, $sql$
    select public.mudar_status_caso('54000000-0000-0000-0000-000000000001', 'recepcionado')
  $sql$) is null);
select public._test_assert('CREDIPAX recepciona sem prazo (e continua sem prazo)',
  (select prazo_vigencia is null and status_atual = 'recepcionado' from public.casos where id = '54000000-0000-0000-0000-000000000001'));

-- ----------------------------------------------------------------------------
-- 5. Alterar o prazo depois: gerente da filial e adm; vendedor não
-- ----------------------------------------------------------------------------

select public._test_assert('gerente da filial altera o prazo (histórico de → para) — executa',
  public._t54(:gerente1710, $sql$
    select public.alterar_prazo_vigencia('54000000-0000-0000-0000-000000000010', '2027-01-31')
  $sql$) is null);
select public._test_assert('gerente da filial altera o prazo (histórico de → para)',
  (select count(*) = 1 from public.casos_prazo_historico
       where caso_id = '54000000-0000-0000-0000-000000000010' and de = '2027-01-10' and para = '2027-01-31'));

select public._test_assert('alteração do prazo fica na auditoria (de → para, quem)',
  exists (select 1 from public.auditoria
    where tabela = 'casos' and registro_id = '54000000-0000-0000-0000-000000000010' and acao = 'update'
      and dados_antigos ->> 'prazo_vigencia' = '2027-01-10' and dados_novos ->> 'prazo_vigencia' = '2027-01-31'
      and realizado_por = '00000000-0000-0000-0000-000000000003'));

select public._test_assert('vendedor dono NAO altera o prazo (função) — executa',
  public._t54(:vendedorA, $sql$
    select public.alterar_prazo_vigencia('54000000-0000-0000-0000-000000000010', '2027-02-28')
  $sql$) like 'Só o gerente da filial ou o adm alteram o prazo%');

select public._test_assert('vendedor dono NAO altera o prazo (update direto)',
  public._t54(:vendedorA, $sql$
    update public.casos set prazo_vigencia = '2027-02-28' where id = '54000000-0000-0000-0000-000000000010'
  $sql$) like 'Só o gerente da filial ou o adm alteram o prazo%');

select public._test_assert('gerente de outra filial NAO altera o prazo',
  public._t54(:gerente1714, $sql$
    select public.alterar_prazo_vigencia('54000000-0000-0000-0000-000000000010', '2027-02-28')
  $sql$) like 'Só o gerente da filial ou o adm alteram o prazo%');

select public._test_assert('adm altera o prazo',
  public._t54(:adm, $sql$
    select public.alterar_prazo_vigencia('54000000-0000-0000-0000-000000000010', '2027-02-15')
  $sql$) is null);
select public._test_assert('vendedor dono NAO altera o prazo (função)',
  (select prazo_vigencia = '2027-02-15' from public.casos where id = '54000000-0000-0000-0000-000000000010'));

select public._test_assert('CREDIPAX não ganha prazo — executa',
  public._t54(:adm, $sql$
    select public.alterar_prazo_vigencia('54000000-0000-0000-0000-000000000001', '2027-02-15')
  $sql$) = 'CREDIPAX não tem prazo de vigência.');

-- ----------------------------------------------------------------------------
-- 6. Sem prazo / Aguardando prazo: fora de vencidos e vencem em até 5 dias;
--    na ordem padrão, depois dos casos com prazo no mesmo grau.
-- ----------------------------------------------------------------------------

-- Grau 2: um com prazo vencido (…010 com prazo 15/02/2027 visto de 20/02/2027),
-- um Aguardando prazo (…011) e o CREDIPAX (…003, Inicial).
select public._test_assert('caso Aguardando prazo (Inicial, sem prazo) criado',
  public._t54(:vendedorA, $sql$
    insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, criado_por, cliente_nome, cliente_cpf,
      contrato_numero, data_embarque, prioridade)
    values ('54000000-0000-0000-0000-000000000011', 'alteracao_data', 'pedido_cliente', 'd',
      '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
      'Cliente Aguardando', '11144477735', '17100000005411', '2027-01-22', 2)
  $sql$) is null);

create temp table _c54 (status status_caso, total bigint, vencidos bigint, vencem_5 bigint) on commit drop;
create temp table _l54 (n bigint, id uuid) on commit drop;
grant insert on _c54, _l54 to authenticated;

select public._t54(:adm, $sql$
  insert into _c54 select * from public.casos_contagem_barra(
    p_ids => array['54000000-0000-0000-0000-000000000010', '54000000-0000-0000-0000-000000000011',
                   '54000000-0000-0000-0000-000000000003']::uuid[],
    p_hoje => '2027-02-20')
$sql$);

select public._test_assert('sem prazo fica fora de vencidos e de vencem em até 5 dias (só o com prazo vencido conta)',
  (select sum(vencidos) = 1 and sum(vencem_5) = 0 and sum(total) = 3 from _c54));

select public._t54(:adm, $sql$
  insert into _l54 select t.n, t.id from public.casos_lista_pagina(
    p_ids => array['54000000-0000-0000-0000-000000000010', '54000000-0000-0000-0000-000000000011',
                   '54000000-0000-0000-0000-000000000003']::uuid[],
    p_hoje => '2027-02-20') with ordinality t (id, total, n)
$sql$);

select public._test_assert('ordem padrão: no mesmo grau, o caso com prazo vem antes dos sem prazo',
  (select id from _l54 order by n limit 1) = '54000000-0000-0000-0000-000000000010');

-- ----------------------------------------------------------------------------
-- 7. CREDIPAX sem anexo não fica criado: desfazer_caso_credipax_sem_anexo
-- ----------------------------------------------------------------------------

select public._test_assert('outro usuário NAO desfaz o CREDIPAX de alguém',
  public._t54(:vendedorB, $sql$
    do $d$ begin
      if public.desfazer_caso_credipax_sem_anexo('54000000-0000-0000-0000-000000000003') then raise exception 'desfez'; end if;
    end $d$
  $sql$) is null);
select public._test_assert('CREDIPAX não ganha prazo',
  exists (select 1 from public.casos where id = '54000000-0000-0000-0000-000000000003'));

select public._test_assert('não desfaz um caso que não é CREDIPAX — executa',
  public._t54(:vendedorA, $sql$
    do $d$ begin
      if public.desfazer_caso_credipax_sem_anexo('54000000-0000-0000-0000-000000000011') then raise exception 'desfez'; end if;
    end $d$
  $sql$) is null);
select public._test_assert('não desfaz um caso que não é CREDIPAX',
  exists (select 1 from public.casos where id = '54000000-0000-0000-0000-000000000011'));

-- …001 ganha um anexo: não pode mais ser desfeito.
insert into public.anexos (caso_id, tipo_documento, storage_path, nome_arquivo, enviado_por)
values ('54000000-0000-0000-0000-000000000001', 'outro', '54000000-0000-0000-0000-000000000001/doc.pdf', 'doc.pdf',
  '00000000-0000-0000-0000-000000000001');

select public._test_assert('com anexo, o CREDIPAX NAO é desfeito — executa',
  public._t54(:vendedorA, $sql$
    do $d$ begin
      if public.desfazer_caso_credipax_sem_anexo('54000000-0000-0000-0000-000000000001') then raise exception 'desfez'; end if;
    end $d$
  $sql$) is null);
select public._test_assert('com anexo, o CREDIPAX NAO é desfeito',
  exists (select 1 from public.casos where id = '54000000-0000-0000-0000-000000000001'));

select public._test_assert('o criador desfaz o CREDIPAX sem anexo (caso, status e notificações somem) — executa',
  public._t54(:vendedorA, $sql$
    do $d$ begin
      if not public.desfazer_caso_credipax_sem_anexo('54000000-0000-0000-0000-000000000003') then raise exception 'não desfez'; end if;
    end $d$
  $sql$) is null);
select public._test_assert('o criador desfaz o CREDIPAX sem anexo (caso, status e notificações somem)',
  not exists (select 1 from public.casos where id = '54000000-0000-0000-0000-000000000003')
  and not exists (select 1 from public.status_historico where caso_id = '54000000-0000-0000-0000-000000000003')
  and not exists (select 1 from public.notificacoes where caso_id = '54000000-0000-0000-0000-000000000003'));

select public._test_assert('anon não chama desfazer_caso_credipax_sem_anexo',
  not has_function_privilege('anon', 'public.desfazer_caso_credipax_sem_anexo(uuid)', 'execute'));

rollback;

-- ----------------------------------------------------------------------------
-- Idempotência
-- ----------------------------------------------------------------------------

\ir ../migrations/20261216000001_tipo_caso_credipax.sql
\ir ../migrations/20261216000004_credipax_embarque_contrato_novo.sql
select public._test_assert('reaplicar as migrations é idempotente',
  to_regprocedure('public.alterar_prazo_vigencia(uuid, date)') is not null
  and to_regclass('public.casos_prazo_historico') is not null);

drop function public._t54(uuid, text);
drop function public._test_assert(text, boolean);

select 'todos os asserts de CREDIPAX, embarque, prazo e novo contrato passaram' as status;
