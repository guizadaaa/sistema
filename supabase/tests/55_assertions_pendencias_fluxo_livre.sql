-- ============================================================================
-- Migrations 20261216000002/3/5: Pendente fornecedor / Pendente cliente,
-- fluxo livre, dados da pendência, lembretes no sino e desfechos novos.
-- 20261217000001: Pendente fornecedor sem data prevista de retorno (só o
-- fornecedor é obrigatório) e sem o lembrete "Cobrar o fornecedor".
-- ============================================================================

set role postgres;

\ir ../migrations/20261216000002_status_pendentes.sql
\ir ../migrations/20261216000003_enums_desfecho_notificacao_pendencia.sql
\ir ../migrations/20261216000005_pendencias_fluxo_livre.sql
\ir ../migrations/20261217000001_pendente_fornecedor_sem_retorno.sql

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
create or replace function public._t55(p_usuario uuid, p_sql text)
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

-- Simula o tempo passando: recua o início da pendência aberta do caso
-- (sem os triggers de auditoria — não é uma ação de usuário).
create or replace function public._t55_atrasar(p_caso uuid, p_intervalo interval)
returns void
language plpgsql
as $$
begin
  set local session_replication_role = replica;
  update public.casos_pendencias set inicio = inicio - p_intervalo where caso_id = p_caso and fim is null;
  set local session_replication_role = origin;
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
\set P '''55000000-0000-0000-0000-000000000001'''
\set Q '''55000000-0000-0000-0000-000000000002'''
\set F '''55000000-0000-0000-0000-000000000003'''

-- Casos da Vendedor A (1710): P (fluxo), Q (lembretes do cliente), F (lembrete do fornecedor).
-- B (Vendedor B, 1710) para o negativo do vendedor.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
set role authenticated;
insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, criado_por, contrato_numero, cliente_nome, cliente_cpf, data_embarque, prioridade) values
  ('55000000-0000-0000-0000-000000000001', 'alteracao_data', 'pedido_cliente', 'pendências P',
   '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '17100000005501', 'Cliente P', '11144477735', '2027-01-20', 3),
  ('55000000-0000-0000-0000-000000000002', 'alteracao_data', 'pedido_cliente', 'pendências Q',
   '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '17100000005502', 'Cliente Q', '11144477735', '2027-01-20', 2),
  ('55000000-0000-0000-0000-000000000003', 'alteracao_data', 'pedido_cliente', 'pendências F',
   '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '17100000005503', 'Cliente F', '11144477735', '2027-01-20', 2);
insert into public.casos_complementos (caso_id, texto) values
  ('55000000-0000-0000-0000-000000000001', 'comentário P');
reset role;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
set role authenticated;
insert into public.casos (id, tipo_caso, motivo, descricao, vendedor_dono, criado_por, contrato_numero, cliente_nome, cliente_cpf, data_embarque) values
  ('55000000-0000-0000-0000-00000000000b', 'alteracao_data', 'pedido_cliente', 'pendências B',
   '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '17100000005504', 'Cliente B55', '11144477735', '2027-01-20');
reset role;
reset request.jwt.claim.sub;

-- ----------------------------------------------------------------------------
-- 1. Entrada continua fixa
-- ----------------------------------------------------------------------------

select public._test_assert('Inicial -> Em andamento interno continua recusado (entrada é Inicial -> Recepcionado)',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'em_andamento_interno')$$)
  like 'Transição de status inválida: de Inicial%');

select public._test_assert('Inicial -> Pendente fornecedor recusado',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor',
    p_fornecedor => 'Azul')$$)
  like 'Transição de status inválida: de Inicial%');

select public._test_assert('nenhuma pendência ficou gravada pela tentativa recusada',
  not exists (select 1 from public.casos_pendencias where caso_id = :P));

select public._test_assert('P: gerente recepciona com prazo',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'recepcionado', '2027-01-15')$$) is null);

-- ----------------------------------------------------------------------------
-- 2. Dados obrigatórios na entrada dos pendentes
-- ----------------------------------------------------------------------------

select public._test_assert('Pendente fornecedor sem fornecedor é recusado',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor')$$)
  = 'Informe o fornecedor.');

select public._test_assert('Pendente fornecedor com fornecedor em branco é recusado',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor',
    p_fornecedor => '   ')$$) = 'Informe o fornecedor.');

select public._test_assert('Pendente fornecedor direto em status_historico (sem pendência) é recusado',
  public._t55(:gerente1710, $$insert into public.status_historico (caso_id, status) values ('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor')$$)
  = 'Informe o fornecedor para colocar o caso em Pendente fornecedor.');

select public._test_assert('Pendente cliente sem proposta é recusado',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_cliente')$$)
  = 'Informe a proposta oferecida ao cliente.');

select public._test_assert('Pendente cliente com proposta acima de 500 caracteres é recusado',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_cliente',
    p_proposta => repeat('x', 501))$$) = 'A proposta pode ter no máximo 500 caracteres.');

-- ----------------------------------------------------------------------------
-- 3. Fluxo livre, em qualquer ordem e repetido (gerente)
-- ----------------------------------------------------------------------------

select public._test_assert('Recepcionado -> Pendente fornecedor (Azul)',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor',
    p_fornecedor => '  Azul ', p_protocolo_fornecedor => 'AZ-123')$$) is null);
select public._test_assert('Pendente fornecedor -> Em andamento interno',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'em_andamento_interno')$$) is null);
select public._test_assert('Em andamento interno -> Pendente cliente (proposta)',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_cliente',
    p_proposta => 'Remarcação para março sem multa', p_proposta_enviada_em => '2026-12-10')$$) is null);
select public._test_assert('Pendente cliente -> Em andamento interno SEM resultado é recusado',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'em_andamento_interno')$$)
  like 'Informe o resultado da proposta ao cliente%');
select public._test_assert('Pendente cliente -> Pendente fornecedor (sem resultado: não é obrigatório)',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor',
    p_fornecedor => 'Hotel X')$$) is null);
select public._test_assert('Pendente fornecedor -> Reavaliação',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'reavaliacao')$$) is null);
select public._test_assert('Reavaliação -> Pendente cliente',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_cliente',
    p_proposta => 'Crédito integral')$$) is null);
select public._test_assert('Pendente cliente -> Em andamento interno com resultado (recusou)',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'em_andamento_interno',
    p_resultado => 'recusou')$$) is null);
select public._test_assert('Em andamento interno -> Pendente fornecedor de novo (Azul; chamada antiga com p_retorno_previsto é aceita e a data ignorada)',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor',
    p_fornecedor => 'Azul', p_retorno_previsto => '2027-01-10')$$) is null);

select public._test_assert('uma linha por entrada, sem sobrescrever (3 fornecedor, 2 cliente), só a última aberta',
  (select count(*) filter (where tipo = 'fornecedor') = 3 and count(*) filter (where tipo = 'cliente') = 2
     and count(*) filter (where fim is null) = 1
   from public.casos_pendencias where caso_id = :P)
  and (select tipo = 'fornecedor' and fornecedor = 'Azul' and retorno_previsto is null
       from public.casos_pendencias where caso_id = :P and fim is null));

select public._test_assert('dados gravados: fornecedor aparado + protocolo; proposta + data de envio (padrão hoje); resultado',
  exists (select 1 from public.casos_pendencias where caso_id = :P and fornecedor = 'Azul' and protocolo_fornecedor = 'AZ-123'
            and retorno_previsto is null and fim is not null and criado_por = '00000000-0000-0000-0000-000000000003')
  and exists (select 1 from public.casos_pendencias where caso_id = :P and proposta = 'Remarcação para março sem multa'
            and proposta_enviada_em = '2026-12-10' and resultado is null and fim is not null)
  and exists (select 1 from public.casos_pendencias where caso_id = :P and proposta = 'Crédito integral'
            and proposta_enviada_em = (now() at time zone 'America/Sao_Paulo')::date and resultado = 'recusou'
            and encerrado_por = '00000000-0000-0000-0000-000000000003'));

select public._test_assert('histórico de status com o vai e volta (10 entradas: Inicial + Recepcionado + 8)',
  (select count(*) = 10 from public.status_historico where caso_id = :P));

-- ----------------------------------------------------------------------------
-- 4. Ouvidoria continua só adm (a partir de Em andamento interno)
-- ----------------------------------------------------------------------------

select public._test_assert('gerente NAO move para Ouvidoria',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'ouvidoria')$$)
  = 'Somente o adm pode mover um caso para Ouvidoria.');
select public._test_assert('adm: Pendente fornecedor -> Ouvidoria continua recusado (só a partir de Em andamento interno)',
  public._t55(:adm, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'ouvidoria')$$)
  like 'Transição de status inválida%');

-- ----------------------------------------------------------------------------
-- 5. Vendedor dono: alterna andamento/pendentes nos casos dele; não resolve
-- ----------------------------------------------------------------------------

select public._test_assert('vendedor: Pendente fornecedor -> Em andamento interno no próprio caso',
  public._t55(:vendedorA, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'em_andamento_interno')$$) is null);
select public._test_assert('vendedor: Em andamento interno -> Pendente cliente no próprio caso',
  public._t55(:vendedorA, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_cliente',
    p_proposta => 'Carta de crédito')$$) is null);
select public._test_assert('vendedor: Pendente cliente -> Pendente fornecedor no próprio caso',
  public._t55(:vendedorA, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'pendente_fornecedor',
    p_fornecedor => 'CVC')$$) is null);
select public._test_assert('vendedor NAO resolve (mesmo com comentário)',
  public._t55(:vendedorA, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'resolvido')$$)
  like 'O vendedor só alterna%');
select public._test_assert('vendedor NAO vai para Reavaliação',
  public._t55(:vendedorA, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'reavaliacao')$$)
  like 'O vendedor só alterna%');
select public._test_assert('vendedor NAO mexe no caso de colega',
  public._t55(:vendedorA, $$select public.mudar_status_caso('55000000-0000-0000-0000-00000000000b', 'em_andamento_interno')$$)
  = 'Você não pode mudar o status deste caso.');
select public._test_assert('gerente de outra filial NAO mexe',
  public._t55(:gerente1714, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'em_andamento_interno')$$)
  = 'Você não pode mudar o status deste caso.');

-- ----------------------------------------------------------------------------
-- 6. Resolvido a partir de um pendente (gerente), com comentário
-- ----------------------------------------------------------------------------

select public._test_assert('Pendente fornecedor -> Resolvido (gerente)',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000001', 'resolvido')$$) is null);
select public._test_assert('ao resolver, nenhuma pendência fica aberta',
  not exists (select 1 from public.casos_pendencias where caso_id = :P and fim is null));

select public._test_assert('desfechos novos: Cliente recusou a proposta e Cliente não respondeu (sem campos)',
  public._t55(:adm, $$insert into public.desfechos (caso_id, tipo) values ('55000000-0000-0000-0000-000000000001', 'cliente_recusou')$$) is null
  and public._t55(:adm, $$insert into public.desfechos (caso_id, tipo) values ('55000000-0000-0000-0000-000000000001', 'cliente_nao_respondeu')$$) is null);
select public._test_assert('desfecho novo com valor é recusado',
  public._t55(:adm, $$insert into public.desfechos (caso_id, tipo, valor) values ('55000000-0000-0000-0000-000000000001', 'cliente_recusou', 10)$$)
  like '%desfechos_campos_por_tipo%');

-- ----------------------------------------------------------------------------
-- 7. Pendentes contam como em aberto
-- ----------------------------------------------------------------------------

select public._test_assert('Q: recepcionado e em Pendente cliente; F: em Pendente fornecedor',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000002', 'recepcionado', '2027-02-01')$$) is null
  and public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000002', 'pendente_cliente',
        p_proposta => 'Remarcação sem multa')$$) is null
  and public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000003', 'recepcionado', '2027-02-01')$$) is null
  and public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000003', 'pendente_fornecedor',
        p_fornecedor => 'Azul')$$) is null);

create temp table _c55 (status status_caso, total bigint, vencidos bigint, vencem_5 bigint);
create temp table _t55e (id uuid);
grant insert on _c55, _t55e to authenticated;
select public._t55(:gerente1710, $$
  insert into _c55 select * from public.casos_contagem_barra(
    p_ids => array['55000000-0000-0000-0000-000000000002', '55000000-0000-0000-0000-000000000003']::uuid[], p_prazo => 'aberto')
$$);
select public._test_assert('barra: os dois pendentes contam no filtro "em aberto", cada um no seu status',
  (select sum(total) = 2 from _c55)
  and (select total = 1 from _c55 where status = 'pendente_cliente')
  and (select total = 1 from _c55 where status = 'pendente_fornecedor'));
select public._t55(:gerente1710, $$insert into _t55e select id from public.casos_tempo_etapa()$$);
select public._test_assert('Casos em aberto (tempo parado) inclui os pendentes',
  (select count(*) = 2 from _t55e where id in ('55000000-0000-0000-0000-000000000002', '55000000-0000-0000-0000-000000000003')));

-- ----------------------------------------------------------------------------
-- 8. Lembretes no sino
-- ----------------------------------------------------------------------------

-- Ninguém além do servidor chama.
select public._test_assert('authenticated NAO chama notificar_pendencias',
  not has_function_privilege('authenticated', 'public.notificar_pendencias(date)', 'execute'));

select public._test_assert('pendente cliente há 0 dias e fornecedor aberto: nada a avisar',
  public.notificar_pendencias() = 0);

-- Destinatários: a dona (Vendedor A) e os gerentes ativos da 1710 (outros
-- testes podem ter criado mais de um).
select count(*) as dest from public.usuarios
where ativo and (id = '00000000-0000-0000-0000-000000000001' or (perfil = 'gerente' and filial = '1710')) \gset

-- Q: a pendência começou há 3 dias.
select public._t55_atrasar(:Q, '3 days');
select public._test_assert('3 dias: avisa a dona e os gerentes da filial', public.notificar_pendencias() = :dest);
select public._test_assert('mensagem de 3 dias',
  (select count(*) = :dest from public.notificacoes
   where caso_id = :Q and tipo = 'pendencia_lembrete' and marco_dias = 3
     and mensagem = format('Cliente do caso #%s ainda não respondeu', (select protocolo from public.casos where id = :Q))
     and exists (select 1 from public.notificacoes n2 where n2.caso_id = :Q and n2.marco_dias = 3
                 and n2.destinatario_id = '00000000-0000-0000-0000-000000000001')
     and exists (select 1 from public.notificacoes n3 where n3.caso_id = :Q and n3.marco_dias = 3
                 and n3.destinatario_id = '00000000-0000-0000-0000-000000000003')));
select public._test_assert('3 dias de novo: não duplica', public.notificar_pendencias() = 0);

select public._t55_atrasar(:Q, '4 days');
select public._test_assert('7 dias: avisa de novo (uma vez)', public.notificar_pendencias() = :dest and public.notificar_pendencias() = 0);

select public._t55_atrasar(:Q, '8 days');
select public._test_assert('15 dias: pergunta se encerra como "Cliente não respondeu"', public.notificar_pendencias() = :dest);
select public._test_assert('mensagem de 15 dias',
  (select count(*) = :dest from public.notificacoes
   where caso_id = :Q and marco_dias = 15
     and mensagem = format('Caso #%s sem resposta do cliente há 15 dias. Encerrar como ''Cliente não respondeu''?',
                           (select protocolo from public.casos where id = :Q))));
select public._t55_atrasar(:Q, '10 days');
select public._test_assert('depois dos 15 dias: nada mais para o cliente (25 dias)', public.notificar_pendencias() = 0);

-- Nova entrada no Pendente cliente: os lembretes recomeçam do zero.
select public._test_assert('Q: sai (não respondeu) e entra de novo no Pendente cliente',
  public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000002', 'em_andamento_interno',
        p_resultado => 'nao_respondeu')$$) is null
  and public._t55(:gerente1710, $$select public.mudar_status_caso('55000000-0000-0000-0000-000000000002', 'pendente_cliente',
        p_proposta => 'Nova proposta')$$) is null);
select public._t55_atrasar(:Q, '3 days');
select public._test_assert('nova entrada: o aviso de 3 dias volta a disparar', public.notificar_pendencias() = :dest);

-- F: Pendente fornecedor não tem mais lembrete por data ("Cobrar o fornecedor").
select public._t55_atrasar(:F, '30 days');
select public._test_assert('fornecedor aberto há 30 dias: nenhum lembrete', public.notificar_pendencias() = 0);
-- 60 dias à frente (o Pendente cliente de Q ganha o aviso de 15 dias; F nada).
select public.notificar_pendencias((now() at time zone 'America/Sao_Paulo')::date + 60);
select public._test_assert('nenhum "Cobrar o fornecedor" gerado',
  not exists (select 1 from public.notificacoes where caso_id = :F and tipo = 'pendencia_lembrete')
  and not exists (select 1 from public.notificacoes where mensagem like 'Cobrar o fornecedor%'));
select public._test_assert('pendência de fornecedor gravada sem retorno_previsto (o banco aceita)',
  exists (select 1 from public.casos_pendencias where caso_id = :F and tipo = 'fornecedor' and fim is null and retorno_previsto is null));

select public._test_assert('caso resolvido / fora do pendente não gera lembrete',
  not exists (select 1 from public.notificacoes where caso_id = :P and tipo = 'pendencia_lembrete'));

-- ----------------------------------------------------------------------------
-- 9. Leitura das pendências segue a visibilidade do caso
-- ----------------------------------------------------------------------------

create temp table _v55 (n bigint);
grant insert on _v55 to authenticated;
select public._t55(:vendedorB, $$insert into _v55 select count(*) from public.casos_pendencias where caso_id = '55000000-0000-0000-0000-000000000001'$$);
select public._test_assert('vendedor de outro caso não vê as pendências', (select n = 0 from _v55));
select public._test_assert('ninguém grava pendência direto (só a função)',
  public._t55(:vendedorA, $$insert into public.casos_pendencias (caso_id, tipo, proposta, proposta_enviada_em, criado_por)
    values ('55000000-0000-0000-0000-000000000001', 'cliente', 'x', current_date, '00000000-0000-0000-0000-000000000001')$$)
  like 'permission denied%');

-- ----------------------------------------------------------------------------
-- Idempotência
-- ----------------------------------------------------------------------------

\ir ../migrations/20261216000002_status_pendentes.sql
\ir ../migrations/20261216000003_enums_desfecho_notificacao_pendencia.sql
\ir ../migrations/20261216000005_pendencias_fluxo_livre.sql
\ir ../migrations/20261217000001_pendente_fornecedor_sem_retorno.sql
select public._test_assert('reaplicar as migrations é idempotente',
  to_regprocedure('public.mudar_status_caso(uuid, status_caso, date, text, text, date, text, date, resultado_pendencia_cliente)') is not null
  and to_regclass('public.casos_pendencias') is not null);

drop function public._t55(uuid, text);
drop function public._t55_atrasar(uuid, interval);
drop function public._test_assert(text, boolean);

select 'todos os asserts de pendências e fluxo livre passaram' as status;
