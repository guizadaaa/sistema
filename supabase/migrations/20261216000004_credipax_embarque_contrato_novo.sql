-- ============================================================================
-- CREDIPAX, Data de embarque, Prazo de vigência ao recepcionar e "Novo
-- contrato" do Cancelamento.
--
-- 1. CREDIPAX (enum em 20261216000001)
--    - sem contrato: contrato_numero é nulo SÓ no CREDIPAX (e obrigatório nos
--      demais tipos, como sempre);
--    - sem motivo, descrição, prazo e data de embarque (gravados nulos);
--    - filial: a loja do dono; dono sem loja (adm/adm_master) => a filial
--      escolhida no formulário (set_caso_defaults);
--    - anexo obrigatório: validado no servidor antes de criar; se nenhum
--      anexo for gravado, o servidor desfaz a criação com
--      desfazer_caso_credipax_sem_anexo() (o Storage não participa de uma
--      transação do banco, então não há como criar caso + arquivo num
--      commit só).
-- 2. Data de embarque (data_embarque): informada na criação; obrigatória na
--    validação da criação (fora do CREDIPAX), sem CHECK para não quebrar os
--    casos antigos, que não têm esse dado.
-- 3. Prazo de vigência: deixa de ser obrigatório na criação (nulo até
--    recepcionar). Quem recepciona informa o prazo (regra no banco em
--    20261216000005). Depois, gerente da filial e adm alteram com
--    alterar_prazo_vigencia(); o vendedor não altera mais. Toda mudança vai
--    para casos_prazo_historico (de → para, quem, quando) e para a auditoria
--    (casos_log_auditoria, que já registra todo UPDATE em casos).
-- 4. Cancelamento: contrato_novo (14 números, só no tipo Cancelamento, não
--    define filial, diferente do contrato original). Casos antigos com
--    contrato_origem ficam como estão.
--
-- Regras de acesso de leitura: iguais às dos outros tipos (nada muda em
-- auth_pode_ver_caso / RLS de casos).
--
-- Idempotente.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Colunas e checks
-- ----------------------------------------------------------------------------

alter table public.casos add column if not exists data_embarque date;
alter table public.casos add column if not exists contrato_novo text;

comment on column public.casos.data_embarque is
  'Data de embarque informada na criação (obrigatória fora do CREDIPAX, na validação da criação). Nula nos casos antigos e no CREDIPAX.';
comment on column public.casos.contrato_novo is
  'Só no Cancelamento: o novo contrato (opcional, 14 números). Não define filial.';
comment on column public.casos.prazo_vigencia is
  'Nulo até o caso ser recepcionado (quem recepciona informa). Depois, só gerente da filial e adm alteram (alterar_prazo_vigencia). CREDIPAX: sempre nulo.';

alter table public.casos alter column contrato_numero drop not null;
alter table public.casos alter column prazo_vigencia drop not null;

alter table public.casos drop constraint if exists casos_contrato_numero_por_tipo;
alter table public.casos add constraint casos_contrato_numero_por_tipo check (
  (tipo_caso = 'credipax') = (contrato_numero is null)
);

alter table public.casos drop constraint if exists casos_credipax_sem_prazo_embarque;
alter table public.casos add constraint casos_credipax_sem_prazo_embarque check (
  tipo_caso <> 'credipax' or (prazo_vigencia is null and data_embarque is null)
);

alter table public.casos drop constraint if exists casos_contrato_novo_formato;
alter table public.casos add constraint casos_contrato_novo_formato check (
  contrato_novo is null or contrato_novo ~ '^\d{14}$'
);

alter table public.casos drop constraint if exists casos_contrato_novo_por_tipo;
alter table public.casos add constraint casos_contrato_novo_por_tipo check (
  contrato_novo is null or tipo_caso = 'cancelamento'
);

alter table public.casos drop constraint if exists casos_contrato_novo_diferente;
alter table public.casos add constraint casos_contrato_novo_diferente check (
  contrato_novo is null or contrato_novo is distinct from contrato_numero
);

create index if not exists casos_contrato_novo_idx on public.casos (contrato_novo) where contrato_novo is not null;

-- Motivo e descrição já eram exigidos por tipo aqui; o CREDIPAX entra sem
-- nenhum dos campos (todos nulos).
alter table public.casos drop constraint if exists casos_campos_por_tipo;
alter table public.casos add constraint casos_campos_por_tipo check (
  case tipo_caso
    when 'alteracao_data' then motivo is not null and descricao is not null
      and parcelas_em_aberto is null and data_cancelamento is null
    when 'cancelamento' then motivo is not null and descricao is not null
      and parcelas_em_aberto is null and data_cancelamento is null
    when 'recadastro_sem_reserva' then motivo is null and descricao is not null
      and parcelas_em_aberto is null and data_cancelamento is null
    when 'inadimplencia' then motivo is null
      and parcelas_em_aberto is not null and data_cancelamento is not null
    when 'credipax' then motivo is null and descricao is null
      and parcelas_em_aberto is null and data_cancelamento is null
  end
);

-- ----------------------------------------------------------------------------
-- Filial: CREDIPAX não tem contrato para derivar a loja
-- ----------------------------------------------------------------------------

create or replace function public.set_caso_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_filial filial_cvc;
  v_nome text;
  v_prefixo text;
begin
  select filial, nome_completo into v_filial, v_nome
  from public.usuarios where id = new.vendedor_dono;

  if v_filial is not null then
    new.filial := v_filial;
  elsif tg_op = 'UPDATE' then
    new.filial := old.filial;
  elsif new.tipo_caso = 'credipax' then
    -- Dono sem loja (adm/adm_master): vale a filial escolhida no formulário.
    if new.filial is null then
      raise exception 'Escolha a filial do caso: o dono do caso não tem loja definida.';
    end if;
  else
    v_prefixo := left(coalesce(new.contrato_numero, ''), 4);

    if v_prefixo not in ('1710', '1714', '1730') then
      raise exception
        'Não foi possível determinar a filial do caso: o dono (%) não tem filial definida e o contrato "%" não começa com um código de filial válido (1710, 1714 ou 1730).',
        new.vendedor_dono, new.contrato_numero;
    end if;

    new.filial := v_prefixo::filial_cvc;
  end if;

  if tg_op = 'INSERT' then
    new.vendedor_original_nome := v_nome;
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Quem altera o quê em casos (fora do admin)
--   - prazo_vigencia: só o gerente da filial (auth_gerencia_caso), nunca
--     para nulo e nunca no CREDIPAX. Antes era o vendedor dono.
--   - data_embarque e contrato_novo: fixos depois da criação (como os
--     outros dados do caso).
-- ----------------------------------------------------------------------------

create or replace function public.enforce_casos_update_permissions()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_outros_campos_iguais boolean;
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
    and new.data_embarque is not distinct from old.data_embarque
    and new.contrato_novo is not distinct from old.contrato_novo
  );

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

  raise exception 'Alteração não permitida para este perfil neste caso.';
end;
$$;

-- ----------------------------------------------------------------------------
-- Histórico do prazo de vigência
-- ----------------------------------------------------------------------------

create table if not exists public.casos_prazo_historico (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references public.casos (id) on delete cascade,
  de date,
  para date,
  alterado_por uuid references public.usuarios (id),
  alterado_em timestamptz not null default now()
);

create index if not exists casos_prazo_historico_caso_idx on public.casos_prazo_historico (caso_id, alterado_em);

comment on table public.casos_prazo_historico is
  'Toda mudança do prazo de vigência depois da criação (definição ao recepcionar e alterações do gerente/adm). Só escrita por trigger de casos; leitura com a visibilidade do caso.';

alter table public.casos_prazo_historico enable row level security;

drop policy if exists casos_prazo_historico_select on public.casos_prazo_historico;
create policy casos_prazo_historico_select
  on public.casos_prazo_historico for select to authenticated
  using (public.auth_pode_ver_caso(casos_prazo_historico.caso_id));

revoke all on public.casos_prazo_historico from anon, authenticated;
grant select on public.casos_prazo_historico to authenticated;
grant select, insert, update, delete on public.casos_prazo_historico to service_role;

create or replace function public.registrar_prazo_caso()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.prazo_vigencia is not distinct from old.prazo_vigencia then
    return new;
  end if;
  insert into public.casos_prazo_historico (caso_id, de, para, alterado_por)
  values (new.id, old.prazo_vigencia, new.prazo_vigencia, auth.uid());
  return new;
end;
$$;

drop trigger if exists casos_registrar_prazo on public.casos;
create trigger casos_registrar_prazo
  after update of prazo_vigencia on public.casos
  for each row execute function public.registrar_prazo_caso();

-- ----------------------------------------------------------------------------
-- Alterar o prazo depois de definido (gerente da filial ou adm)
-- ----------------------------------------------------------------------------

create or replace function public.alterar_prazo_vigencia(p_caso_id uuid, p_prazo date)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_tipo tipo_caso;
begin
  if p_prazo is null then
    raise exception 'Informe o prazo de vigência.' using errcode = '22023';
  end if;
  if not public.auth_gerencia_caso(p_caso_id) then
    raise exception 'Só o gerente da filial ou o adm alteram o prazo de vigência.' using errcode = '42501';
  end if;
  select tipo_caso into v_tipo from public.casos where id = p_caso_id;
  if v_tipo = 'credipax' then
    raise exception 'CREDIPAX não tem prazo de vigência.' using errcode = '22023';
  end if;
  update public.casos set prazo_vigencia = p_prazo
  where id = p_caso_id and prazo_vigencia is distinct from p_prazo;
end;
$$;

comment on function public.alterar_prazo_vigencia(uuid, date) is
  'Altera o prazo de vigência: só admin ou gerente da filial do caso. Histórico (casos_prazo_historico) e auditoria vêm dos triggers de casos.';

revoke all on function public.alterar_prazo_vigencia(uuid, date) from public, anon;
grant execute on function public.alterar_prazo_vigencia(uuid, date) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- CREDIPAX sem anexo não fica criado
--
-- O servidor valida os arquivos antes de criar o caso e, se mesmo assim
-- nenhum anexo for gravado (falha no Storage), chama esta função: apaga o
-- caso recém-criado (e o que veio junto por cascade: status Inicial,
-- histórico de prioridade, notificações de caso novo). Só o próprio
-- criador, só CREDIPAX, só sem anexo e só nos primeiros 15 minutos — não
-- serve para apagar nenhum outro caso.
-- ----------------------------------------------------------------------------

create or replace function public.desfazer_caso_credipax_sem_anexo(p_caso_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (
    select 1 from public.casos c
    where c.id = p_caso_id
      and c.tipo_caso = 'credipax'
      and c.criado_por = auth.uid()
      and c.criado_em > now() - interval '15 minutes'
  ) or exists (select 1 from public.anexos a where a.caso_id = p_caso_id) then
    return false;
  end if;

  delete from public.notificacoes where caso_id = p_caso_id;
  delete from public.casos where id = p_caso_id;
  return true;
end;
$$;

comment on function public.desfazer_caso_credipax_sem_anexo(uuid) is
  'Desfaz a criação de um CREDIPAX que ficou sem anexo (falha no envio). Só o criador, só nos primeiros 15 minutos e só se não houver nenhum anexo.';

revoke all on function public.desfazer_caso_credipax_sem_anexo(uuid) from public, anon;
grant execute on function public.desfazer_caso_credipax_sem_anexo(uuid) to authenticated, service_role;
