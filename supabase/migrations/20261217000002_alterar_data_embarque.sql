-- ============================================================================
-- Adicionar ou alterar a Data de embarque depois da criação.
--
-- Casos antigos (sem data) e casos com data errada: alterar_data_embarque()
-- grava a data nova. Quem pode (auth_pode_alterar_embarque):
--   - adm/adm_master;
--   - gerente da filial do caso (auth_gerencia_caso);
--   - o vendedor dono do caso (quem informa o embarque na criação).
-- CREDIPAX não tem data de embarque: a função recusa (e o CHECK
-- casos_credipax_sem_prazo_embarque também). Nunca para nula.
--
-- A regra vale também para UPDATE direto em casos
-- (enforce_casos_update_permissions: data_embarque sozinha, com a mesma
-- regra). Toda mudança vai para casos_embarque_historico (de → para, quem,
-- quando) e para a auditoria (casos_log_auditoria já registra todo UPDATE
-- em casos).
--
-- Regras de acesso de leitura: nada muda.
--
-- Idempotente.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Quem pode
-- ----------------------------------------------------------------------------

create or replace function public.auth_pode_alterar_embarque(p_caso_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.auth_gerencia_caso(p_caso_id)
    or (
      public.auth_perfil() = 'vendedor'
      and public.auth_pode_ver_caso(p_caso_id)
      and exists (select 1 from public.casos c where c.id = p_caso_id and c.vendedor_dono = auth.uid())
    );
$$;

comment on function public.auth_pode_alterar_embarque(uuid) is
  'Admin, gerente da filial do caso (auth_gerencia_caso) ou vendedor dono do caso: quem adiciona/altera a data de embarque depois da criação.';

revoke all on function public.auth_pode_alterar_embarque(uuid) from public, anon;
grant execute on function public.auth_pode_alterar_embarque(uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Quem altera o quê em casos (mesma função de 20261216000004 + data_embarque)
-- ----------------------------------------------------------------------------

create or replace function public.enforce_casos_update_permissions()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_outros_campos_iguais boolean;
  v_iguais_exceto_embarque boolean;
begin
  if new.caso_teste is distinct from old.caso_teste and not public.auth_is_adm_master() then
    raise exception 'Alteração não permitida para este perfil neste caso.';
  end if;

  if public.auth_is_admin() then
    return new;
  end if;

  v_outros_campos_iguais := (
    new.tipo_caso is not distinct from old.tipo_caso
    and new.motivo is not distinct from old.motivo
    and new.descricao is not distinct from old.descricao
    and new.filial is not distinct from old.filial
    and new.vendedor_dono is not distinct from old.vendedor_dono
    and new.vendedor_original_nome is not distinct from old.vendedor_original_nome
    and new.criado_por is not distinct from old.criado_por
    and new.contrato_numero is not distinct from old.contrato_numero
    and new.cliente_nome is not distinct from old.cliente_nome
    and new.cliente_cpf is not distinct from old.cliente_cpf
    and new.parcelas_em_aberto is not distinct from old.parcelas_em_aberto
    and new.data_cancelamento is not distinct from old.data_cancelamento
    and new.contrato_origem is not distinct from old.contrato_origem
    and new.subtipo_recadastro is not distinct from old.subtipo_recadastro
    and new.contrato_novo is not distinct from old.contrato_novo
  );
  v_iguais_exceto_embarque := v_outros_campos_iguais;
  v_outros_campos_iguais := v_outros_campos_iguais
    and new.data_embarque is not distinct from old.data_embarque;

  if new.prioridade is distinct from old.prioridade then
    if v_outros_campos_iguais
      and new.status_atual is not distinct from old.status_atual
      and new.prazo_vigencia is not distinct from old.prazo_vigencia
      and new.prioridade is not null
      and public.auth_gerencia_caso(new.id)
    then
      return new;
    end if;
    raise exception 'Só o gerente da filial ou o adm alteram a prioridade do caso.';
  end if;

  if v_outros_campos_iguais
    and new.status_atual is distinct from old.status_atual
    and new.prazo_vigencia is not distinct from old.prazo_vigencia
    and (
      public.auth_can_drive_flow()
      -- Vendedor: só como efeito do insert em status_historico (sync_caso_status).
      or (pg_trigger_depth() > 1 and public.auth_pode_avancar_status(new.id))
    )
  then
    return new;
  end if;

  if v_outros_campos_iguais
    and new.prazo_vigencia is distinct from old.prazo_vigencia
    and new.status_atual is not distinct from old.status_atual
  then
    if new.prazo_vigencia is not null and public.auth_gerencia_caso(new.id) then
      return new;
    end if;
    raise exception 'Só o gerente da filial ou o adm alteram o prazo de vigência.';
  end if;

  -- Data de embarque sozinha: gerente da filial ou vendedor dono (o adm já
  -- saiu acima), nunca para nula (o CHECK casos_credipax_sem_prazo_embarque
  -- recusa no CREDIPAX).
  if v_iguais_exceto_embarque
    and new.data_embarque is distinct from old.data_embarque
    and new.status_atual is not distinct from old.status_atual
    and new.prazo_vigencia is not distinct from old.prazo_vigencia
    and new.prioridade is not distinct from old.prioridade
  then
    if new.data_embarque is not null and public.auth_pode_alterar_embarque(new.id) then
      return new;
    end if;
    raise exception 'Só o adm, o gerente da filial ou o vendedor dono do caso alteram a data de embarque.';
  end if;

  raise exception 'Alteração não permitida para este perfil neste caso.';
end;
$$;

-- ----------------------------------------------------------------------------
-- Histórico da data de embarque
-- ----------------------------------------------------------------------------

create table if not exists public.casos_embarque_historico (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references public.casos (id) on delete cascade,
  de date,
  para date,
  alterado_por uuid references public.usuarios (id),
  alterado_em timestamptz not null default now()
);

create index if not exists casos_embarque_historico_caso_idx on public.casos_embarque_historico (caso_id, alterado_em);

comment on table public.casos_embarque_historico is
  'Toda mudança da data de embarque depois da criação (adm, gerente da filial ou vendedor dono). Só escrita por trigger de casos; leitura com a visibilidade do caso.';

alter table public.casos_embarque_historico enable row level security;

drop policy if exists casos_embarque_historico_select on public.casos_embarque_historico;
create policy casos_embarque_historico_select
  on public.casos_embarque_historico for select to authenticated
  using (public.auth_pode_ver_caso(casos_embarque_historico.caso_id));

revoke all on public.casos_embarque_historico from anon, authenticated;
grant select on public.casos_embarque_historico to authenticated;
grant select, insert, update, delete on public.casos_embarque_historico to service_role;

create or replace function public.registrar_embarque_caso()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.data_embarque is not distinct from old.data_embarque then
    return new;
  end if;
  insert into public.casos_embarque_historico (caso_id, de, para, alterado_por)
  values (new.id, old.data_embarque, new.data_embarque, auth.uid());
  return new;
end;
$$;

drop trigger if exists casos_registrar_embarque on public.casos;
create trigger casos_registrar_embarque
  after update of data_embarque on public.casos
  for each row execute function public.registrar_embarque_caso();

-- ----------------------------------------------------------------------------
-- alterar_data_embarque
-- ----------------------------------------------------------------------------

create or replace function public.alterar_data_embarque(p_caso_id uuid, p_data date)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_tipo tipo_caso;
begin
  if p_data is null then
    raise exception 'Informe a data de embarque.' using errcode = '22023';
  end if;
  if not public.auth_pode_alterar_embarque(p_caso_id) then
    raise exception 'Só o adm, o gerente da filial ou o vendedor dono do caso alteram a data de embarque.' using errcode = '42501';
  end if;
  select tipo_caso into v_tipo from public.casos where id = p_caso_id for update;
  if v_tipo = 'credipax' then
    raise exception 'CREDIPAX não tem data de embarque.' using errcode = '22023';
  end if;
  update public.casos set data_embarque = p_data
  where id = p_caso_id and data_embarque is distinct from p_data;
end;
$$;

comment on function public.alterar_data_embarque(uuid, date) is
  'Adiciona ou altera a data de embarque: adm, gerente da filial do caso ou vendedor dono (auth_pode_alterar_embarque). Recusa CREDIPAX e data nula. Histórico (casos_embarque_historico) e auditoria vêm dos triggers de casos.';

revoke all on function public.alterar_data_embarque(uuid, date) from public, anon;
grant execute on function public.alterar_data_embarque(uuid, date) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Nomes na tela do caso: inclui quem alterou a data de embarque
-- ----------------------------------------------------------------------------

create or replace function public.nomes_usuarios_casos(p_caso_ids uuid[])
returns table (id uuid, nome_completo text)
language sql stable security definer set search_path = public
as $$
  with casos_visiveis as (
    select c.id, c.criado_por, c.vendedor_dono
    from public.casos c
    where c.id = any (p_caso_ids)
      and public.auth_pode_ver_caso(c.id)
  ),
  participantes as (
    select cv.criado_por as usuario_id from casos_visiveis cv
    union
    select cv.vendedor_dono from casos_visiveis cv
    union
    select sh.alterado_por
    from public.status_historico sh
    join casos_visiveis cv on cv.id = sh.caso_id
    union
    select cc.criado_por
    from public.casos_complementos cc
    join casos_visiveis cv on cv.id = cc.caso_id
    union
    select ph.alterado_por
    from public.casos_prioridade_historico ph
    join casos_visiveis cv on cv.id = ph.caso_id
    union
    select pz.alterado_por
    from public.casos_prazo_historico pz
    join casos_visiveis cv on cv.id = pz.caso_id
    union
    select eh.alterado_por
    from public.casos_embarque_historico eh
    join casos_visiveis cv on cv.id = eh.caso_id
    union
    select pe.criado_por
    from public.casos_pendencias pe
    join casos_visiveis cv on cv.id = pe.caso_id
    union
    select pe.encerrado_por
    from public.casos_pendencias pe
    join casos_visiveis cv on cv.id = pe.caso_id
  )
  select u.id, u.nome_completo
  from public.usuarios u
  join participantes p on p.usuario_id = u.id;
$$;
