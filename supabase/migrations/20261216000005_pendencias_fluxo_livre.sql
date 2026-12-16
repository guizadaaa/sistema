-- ============================================================================
-- Pendente fornecedor / Pendente cliente, fluxo livre e Prazo ao recepcionar.
--
-- Status (enum em 20261216000002), ordem de exibição: Inicial, Recepcionado,
-- Em andamento interno, Pendente fornecedor, Pendente cliente, Reavaliação,
-- Ouvidoria, Resolvido. Os dois pendentes contam como "em aberto" em todo
-- lugar (tudo que filtra por status_atual <> 'resolvido' já os inclui).
--
-- Transições (validar_transicao_status):
--   - entrada fixa: Inicial → Recepcionado (gerente da filial ou adm), com
--     Prazo de vigência obrigatório (menos no CREDIPAX, que não tem prazo);
--   - depois de Recepcionado, livre e em qualquer direção entre Em andamento
--     interno, Pendente fornecedor, Pendente cliente e Reavaliação;
--   - Resolvido a partir de qualquer um desses quatro (comentário
--     obrigatório, como antes — impede_resolvido_sem_comentario);
--   - Ouvidoria como antes: só adm, a partir de Em andamento interno, e de
--     lá só para Resolvido;
--   - reabrir Resolvido: só adm, como antes.
--   - vendedor dono: só alterna entre Em andamento interno, Pendente
--     fornecedor e Pendente cliente nos casos dele (não recepciona, não vai
--     para Reavaliação/Ouvidoria e não resolve).
--
-- Pendências (casos_pendencias): uma linha por entrada num pendente, nunca
-- sobrescrita. Dados obrigatórios na entrada (fornecedor + data prevista
-- de retorno; ou proposta + data de envio) e o resultado ao sair do
-- Pendente cliente para Em andamento interno ou Resolvido. A tela usa
-- mudar_status_caso(), que grava pendência + status numa transação só; o
-- trigger recusa um status pendente sem a pendência correspondente (vale
-- também para quem inserir direto em status_historico).
--
-- Lembretes no sino (notificar_pendencias, pg_cron diário): dono do caso e
-- gerentes da filial; uma vez por pendência e marco; recomeçam do zero a
-- cada nova entrada (são por pendência).
--
-- Idempotente.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Rótulos (mensagens de erro do banco)
-- ----------------------------------------------------------------------------

create or replace function public.rotulo_status_caso(p_status status_caso)
returns text
language sql immutable
as $$
  select case p_status
    when 'inicial' then 'Inicial'
    when 'recepcionado' then 'Recepcionado'
    when 'em_andamento_interno' then 'Em andamento interno'
    when 'pendente_fornecedor' then 'Pendente fornecedor'
    when 'pendente_cliente' then 'Pendente cliente'
    when 'reavaliacao' then 'Reavaliação'
    when 'ouvidoria' then 'Ouvidoria'
    when 'resolvido' then 'Resolvido'
  end;
$$;

-- ----------------------------------------------------------------------------
-- Pendências
-- ----------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'resultado_pendencia_cliente') then
    create type public.resultado_pendencia_cliente as enum ('aceitou', 'recusou', 'contraproposta', 'nao_respondeu');
  end if;
end;
$$;

create table if not exists public.casos_pendencias (
  id uuid primary key default gen_random_uuid(),
  caso_id uuid not null references public.casos (id) on delete cascade,
  -- 'fornecedor' | 'cliente' (= status pendente_<tipo>)
  tipo text not null,
  -- Pendente fornecedor
  fornecedor text,
  protocolo_fornecedor text,
  retorno_previsto date,
  -- Pendente cliente
  proposta text,
  proposta_enviada_em date,
  resultado public.resultado_pendencia_cliente,
  inicio timestamptz not null default now(),
  fim timestamptz,
  criado_por uuid not null references public.usuarios (id),
  encerrado_por uuid references public.usuarios (id),

  constraint casos_pendencias_tipo check (tipo in ('fornecedor', 'cliente')),
  constraint casos_pendencias_dados_por_tipo check (
    case tipo
      when 'fornecedor' then
        fornecedor is not null and length(btrim(fornecedor)) between 1 and 100
        and retorno_previsto is not null
        and (protocolo_fornecedor is null or length(protocolo_fornecedor) <= 100)
        and proposta is null and proposta_enviada_em is null and resultado is null
      when 'cliente' then
        proposta is not null and length(btrim(proposta)) between 1 and 500
        and proposta_enviada_em is not null
        and fornecedor is null and protocolo_fornecedor is null and retorno_previsto is null
    end
  ),
  constraint casos_pendencias_fim check (fim is null or fim >= inicio)
);

-- No máximo uma pendência aberta por caso.
create unique index if not exists casos_pendencias_uma_aberta on public.casos_pendencias (caso_id) where fim is null;
create index if not exists casos_pendencias_caso_idx on public.casos_pendencias (caso_id, inicio);

comment on table public.casos_pendencias is
  'Uma linha por entrada em Pendente fornecedor/cliente (nunca sobrescrita): dados pedidos na entrada, início, fim, resultado (Pendente cliente) e quem. Escrita só por mudar_status_caso e pelos triggers de status_historico.';

alter table public.casos_pendencias enable row level security;

drop policy if exists casos_pendencias_select on public.casos_pendencias;
create policy casos_pendencias_select
  on public.casos_pendencias for select to authenticated
  using (public.auth_pode_ver_caso(casos_pendencias.caso_id));

revoke all on public.casos_pendencias from anon, authenticated;
grant select on public.casos_pendencias to authenticated;
grant select, insert, update, delete on public.casos_pendencias to service_role;

drop trigger if exists casos_pendencias_log_auditoria on public.casos_pendencias;
create trigger casos_pendencias_log_auditoria
  after insert or update on public.casos_pendencias
  for each row execute function public.log_auditoria();

-- ----------------------------------------------------------------------------
-- Transições
-- ----------------------------------------------------------------------------

create or replace function public.validar_transicao_status()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_atual status_caso;
  v_tipo tipo_caso;
  v_prazo date;
  v_livres constant status_caso[] := array['em_andamento_interno', 'pendente_fornecedor', 'pendente_cliente', 'reavaliacao']::status_caso[];
  v_permitidos status_caso[];
begin
  if new.status = 'inicial' then
    if exists (select 1 from public.status_historico where caso_id = new.caso_id) then
      raise exception 'O status Inicial só é registrado na criação do caso.';
    end if;
    return new;
  end if;

  -- Sem permissão neste caso: a RLS recusa logo em seguida, sem detalhes.
  if not public.auth_pode_avancar_status(new.caso_id) then
    return new;
  end if;

  -- Trava a linha do caso: duas transições simultâneas não partem do mesmo status.
  select status_atual, tipo_caso, prazo_vigencia into v_atual, v_tipo, v_prazo
  from public.casos where id = new.caso_id for update;

  if new.status = v_atual then
    raise exception 'O caso já está em %.', public.rotulo_status_caso(v_atual);
  end if;

  if new.status = 'ouvidoria' and not public.auth_is_admin() then
    raise exception 'Somente o adm pode mover um caso para Ouvidoria.';
  end if;

  if not public.auth_is_admin() and public.auth_perfil() = 'vendedor'
    and new.status not in ('em_andamento_interno', 'pendente_fornecedor', 'pendente_cliente')
  then
    raise exception 'O vendedor só alterna entre Em andamento interno, Pendente fornecedor e Pendente cliente. Recepcionar, Reavaliação e Resolvido ficam com o gerente da filial ou o adm.';
  end if;

  v_permitidos := case
    when v_atual = 'inicial' then array['recepcionado']::status_caso[]
    when v_atual = 'recepcionado' then v_livres
    when v_atual = 'em_andamento_interno' then
      array_remove(v_livres, v_atual) || array['ouvidoria', 'resolvido']::status_caso[]
    when v_atual = any (v_livres) then array_remove(v_livres, v_atual) || array['resolvido']::status_caso[]
    when v_atual = 'ouvidoria' then array['resolvido']::status_caso[]
    when v_atual = 'resolvido' then
      case when public.auth_is_admin()
        then array['em_andamento_interno', 'reavaliacao']::status_caso[]
        else array[]::status_caso[]
      end
  end;

  if not (new.status = any (v_permitidos)) then
    if v_atual = 'resolvido' then
      raise exception 'Caso Resolvido não pode mudar de status. Somente o adm pode reabri-lo, para Em andamento interno ou Reavaliação.';
    end if;
    raise exception 'Transição de status inválida: de % não é possível ir para %.',
      public.rotulo_status_caso(v_atual), public.rotulo_status_caso(new.status);
  end if;

  if new.status = 'recepcionado' and v_tipo <> 'credipax' and v_prazo is null then
    raise exception 'Informe o prazo de vigência para recepcionar o caso.';
  end if;

  if new.status = 'pendente_fornecedor' and not exists (
    select 1 from public.casos_pendencias p
    where p.caso_id = new.caso_id and p.tipo = 'fornecedor' and p.fim is null and p.inicio = now()
  ) then
    raise exception 'Informe o fornecedor e a data prevista de retorno para colocar o caso em Pendente fornecedor.';
  end if;

  if new.status = 'pendente_cliente' and not exists (
    select 1 from public.casos_pendencias p
    where p.caso_id = new.caso_id and p.tipo = 'cliente' and p.fim is null and p.inicio = now()
  ) then
    raise exception 'Informe a proposta oferecida ao cliente para colocar o caso em Pendente cliente.';
  end if;

  if v_atual = 'pendente_cliente' and new.status in ('em_andamento_interno', 'resolvido') and not exists (
    select 1 from (
      select p.resultado from public.casos_pendencias p
      where p.caso_id = new.caso_id and p.tipo = 'cliente'
      order by p.inicio desc limit 1
    ) ultima
    where ultima.resultado is not null
  ) then
    raise exception 'Informe o resultado da proposta ao cliente (aceitou, recusou, fez contraproposta ou não respondeu).';
  end if;

  return new;
end;
$$;

comment on function public.validar_transicao_status() is
  'BEFORE INSERT em status_historico: entrada fixa (Inicial → Recepcionado, com prazo), fluxo livre entre Em andamento interno, Pendente fornecedor, Pendente cliente e Reavaliação, Ouvidoria só adm; vendedor só alterna entre andamento e os pendentes; dados da pendência e resultado do Pendente cliente obrigatórios (ver 20261216000005).';

-- Ao mudar de status: fecha a pendência aberta que não corresponde mais ao
-- status (fim = entrada do novo status) e liga a nova pendência à sua linha
-- de status_historico.
create or replace function public.sincronizar_pendencias_status()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.casos_pendencias p
  set fim = new.entrou_em, encerrado_por = coalesce(p.encerrado_por, new.alterado_por)
  where p.caso_id = new.caso_id
    and p.fim is null
    and new.status::text <> 'pendente_' || p.tipo;
  return new;
end;
$$;

drop trigger if exists status_historico_sincroniza_pendencias on public.status_historico;
create trigger status_historico_sincroniza_pendencias
  after insert on public.status_historico
  for each row execute function public.sincronizar_pendencias_status();

-- ----------------------------------------------------------------------------
-- mudar_status_caso: status + prazo (ao recepcionar) + pendência numa
-- transação só. Mesmas regras de quem pode da policy status_historico_insert.
-- ----------------------------------------------------------------------------

drop function if exists public.mudar_status_caso(uuid, status_caso, date, text, text, date, text, date, public.resultado_pendencia_cliente);

create function public.mudar_status_caso(
  p_caso_id uuid,
  p_status status_caso,
  -- Recepcionado (obrigatório, menos no CREDIPAX)
  p_prazo date default null,
  -- Pendente fornecedor
  p_fornecedor text default null,
  p_protocolo_fornecedor text default null,
  p_retorno_previsto date default null,
  -- Pendente cliente
  p_proposta text default null,
  p_proposta_enviada_em date default null,
  -- Saída do Pendente cliente
  p_resultado public.resultado_pendencia_cliente default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_atual status_caso;
  v_tipo tipo_caso;
  v_eu uuid := auth.uid();
begin
  if p_status is null or p_status = 'inicial' then
    raise exception 'Status inválido.' using errcode = '22023';
  end if;
  if not public.auth_pode_avancar_status(p_caso_id) then
    raise exception 'Você não pode mudar o status deste caso.' using errcode = '42501';
  end if;
  if p_status = 'ouvidoria' and not public.auth_is_admin() then
    raise exception 'Somente o adm pode mover um caso para Ouvidoria.' using errcode = '42501';
  end if;

  select status_atual, tipo_caso into v_atual, v_tipo from public.casos where id = p_caso_id for update;

  if p_status = 'recepcionado' and v_tipo <> 'credipax' then
    if not public.auth_is_admin() and public.auth_perfil() = 'vendedor' then
      raise exception 'Só o gerente da filial ou o adm recepcionam o caso.' using errcode = '42501';
    end if;
    if p_prazo is null then
      raise exception 'Informe o prazo de vigência para recepcionar o caso.' using errcode = '22023';
    end if;
    update public.casos set prazo_vigencia = p_prazo
    where id = p_caso_id and prazo_vigencia is distinct from p_prazo;
  end if;

  -- Saída do Pendente cliente: guarda o resultado (obrigatório para
  -- Em andamento interno e Resolvido — o trigger confere).
  if v_atual = 'pendente_cliente' and p_status <> 'pendente_cliente' then
    update public.casos_pendencias
    set resultado = coalesce(p_resultado, resultado), fim = now(), encerrado_por = v_eu
    where caso_id = p_caso_id and tipo = 'cliente' and fim is null;
  end if;

  if p_status in ('pendente_fornecedor', 'pendente_cliente') and p_status <> v_atual then
    -- Fecha a pendência anterior (ex.: de Pendente fornecedor direto para Pendente cliente).
    update public.casos_pendencias
    set fim = now(), encerrado_por = v_eu
    where caso_id = p_caso_id and fim is null;

    if p_status = 'pendente_fornecedor' then
      if nullif(btrim(coalesce(p_fornecedor, '')), '') is null then
        raise exception 'Informe o fornecedor.' using errcode = '22023';
      end if;
      if p_retorno_previsto is null then
        raise exception 'Informe a data prevista de retorno do fornecedor.' using errcode = '22023';
      end if;
      insert into public.casos_pendencias (caso_id, tipo, fornecedor, protocolo_fornecedor, retorno_previsto, criado_por)
      values (p_caso_id, 'fornecedor', btrim(p_fornecedor), nullif(btrim(coalesce(p_protocolo_fornecedor, '')), ''),
        p_retorno_previsto, v_eu);
    else
      if nullif(btrim(coalesce(p_proposta, '')), '') is null then
        raise exception 'Informe a proposta oferecida ao cliente.' using errcode = '22023';
      end if;
      if length(btrim(p_proposta)) > 500 then
        raise exception 'A proposta pode ter no máximo 500 caracteres.' using errcode = '22023';
      end if;
      insert into public.casos_pendencias (caso_id, tipo, proposta, proposta_enviada_em, criado_por)
      values (p_caso_id, 'cliente', btrim(p_proposta),
        coalesce(p_proposta_enviada_em, (now() at time zone 'America/Sao_Paulo')::date), v_eu);
    end if;
  end if;

  insert into public.status_historico (caso_id, status, alterado_por)
  values (p_caso_id, p_status, v_eu);
end;
$$;

comment on function public.mudar_status_caso(uuid, status_caso, date, text, text, date, text, date, public.resultado_pendencia_cliente) is
  'Muda o status do caso numa transação: prazo ao recepcionar, dados da pendência ao entrar em Pendente fornecedor/cliente e resultado ao sair do Pendente cliente. Quem pode: o mesmo de status_historico_insert; as transições são validadas por validar_transicao_status.';

revoke all on function public.mudar_status_caso(uuid, status_caso, date, text, text, date, text, date, public.resultado_pendencia_cliente) from public, anon;
grant execute on function public.mudar_status_caso(uuid, status_caso, date, text, text, date, text, date, public.resultado_pendencia_cliente) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Desfechos "Cliente recusou a proposta" e "Cliente não respondeu"
-- (sem campos adicionais, como o de Recadastro)
-- ----------------------------------------------------------------------------

alter table public.desfechos drop constraint if exists desfechos_campos_por_tipo;
alter table public.desfechos add constraint desfechos_campos_por_tipo check (
    case tipo
      when 'reembolso' then
        subtipo_reembolso is not null
        and subtipo_remarcacao is null and valor_taxas is null and valor_diferenca_tarifaria is null
        and origem_remarcacao_com_custo is null
        and (
          (subtipo_reembolso in ('integral', 'parcial')
            and banco_nome_completo is not null and banco_agencia is not null
            and banco_conta is not null and banco_cpf is not null and valor is not null)
          or (subtipo_reembolso = 'sem_reembolso')
        )
        and (
          (subtipo_reembolso = 'integral' and origem_reembolso_integral is not null)
          or (subtipo_reembolso <> 'integral' and origem_reembolso_integral is null)
        )
      when 'remarcacao' then
        subtipo_remarcacao is not null
        and subtipo_reembolso is null and origem_reembolso_integral is null
        and banco_nome_completo is null and banco_agencia is null and banco_conta is null
        and banco_cpf is null and valor is null
        and (
          (subtipo_remarcacao = 'com_custo' and valor_taxas is not null and valor_diferenca_tarifaria is not null
            and origem_remarcacao_com_custo is not null)
          or (subtipo_remarcacao = 'sem_custo' and valor_taxas is null and valor_diferenca_tarifaria is null
            and origem_remarcacao_com_custo is null)
        )
      when 'carta_credito' then
        valor is not null
        and subtipo_reembolso is null and origem_reembolso_integral is null
        and subtipo_remarcacao is null and valor_taxas is null and valor_diferenca_tarifaria is null
        and banco_nome_completo is null and banco_agencia is null and banco_conta is null and banco_cpf is null
        and origem_remarcacao_com_custo is null
      when 'recadastro' then
        subtipo_reembolso is null and origem_reembolso_integral is null
        and subtipo_remarcacao is null and origem_remarcacao_com_custo is null
        and banco_nome_completo is null and banco_agencia is null and banco_conta is null and banco_cpf is null
        and valor is null and valor_taxas is null and valor_diferenca_tarifaria is null
      when 'cliente_recusou' then
        subtipo_reembolso is null and origem_reembolso_integral is null
        and subtipo_remarcacao is null and origem_remarcacao_com_custo is null
        and banco_nome_completo is null and banco_agencia is null and banco_conta is null and banco_cpf is null
        and valor is null and valor_taxas is null and valor_diferenca_tarifaria is null
      when 'cliente_nao_respondeu' then
        subtipo_reembolso is null and origem_reembolso_integral is null
        and subtipo_remarcacao is null and origem_remarcacao_com_custo is null
        and banco_nome_completo is null and banco_agencia is null and banco_conta is null and banco_cpf is null
        and valor is null and valor_taxas is null and valor_diferenca_tarifaria is null
    end
);

-- ----------------------------------------------------------------------------
-- Lembretes das pendências (sino)
-- ----------------------------------------------------------------------------

-- Dias do Pendente cliente em que o sino avisa (o último pergunta se é para
-- encerrar como "Cliente não respondeu"). Mesmo valor em
-- src/lib/casos/pendencias.ts (LEMBRETES_PENDENTE_CLIENTE_DIAS).
create or replace function public.pendencia_cliente_marcos()
returns integer[]
language sql immutable
as $$ select array[3, 7, 15] $$;

alter table public.notificacoes
  add column if not exists pendencia_id uuid references public.casos_pendencias (id) on delete cascade;

create index if not exists notificacoes_pendencia_idx on public.notificacoes (pendencia_id) where pendencia_id is not null;

create or replace function public.enforce_notificacoes_update_permissions()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (
    old.destinatario_id, old.tipo, old.mensagem, old.caso_id, old.marco_dias, old.importacao_id, old.pendencia_id, old.criado_em
  ) is distinct from (
    new.destinatario_id, new.tipo, new.mensagem, new.caso_id, new.marco_dias, new.importacao_id, new.pendencia_id, new.criado_em
  ) then
    raise exception 'Só o campo lida_em pode ser alterado em notificacoes.';
  end if;
  return new;
end;
$$;

create or replace function public.notificar_pendencias(p_hoje date default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v_marcos integer[] := public.pendencia_cliente_marcos();
  v_ultimo integer := (select max(m) from unnest(public.pendencia_cliente_marcos()) m);
  v_count integer;
begin
  with avisos as (
    -- Fornecedor: na data prevista de retorno (ou depois, se o cron falhou), uma vez.
    select p.id as pendencia_id, c.id as caso_id, c.vendedor_dono, c.filial, 0 as marco,
      format('Cobrar o fornecedor (%s) do caso #%s', p.fornecedor, c.protocolo) as mensagem
    from public.casos_pendencias p
    join public.casos c on c.id = p.caso_id
    where p.tipo = 'fornecedor' and p.fim is null and c.status_atual = 'pendente_fornecedor'
      and not c.caso_teste and p.retorno_previsto <= v_hoje
    union all
    -- Cliente: no marco atual (3, 7, 15 dias). Marcos que o cron perdeu não são repetidos.
    select p.id, c.id, c.vendedor_dono, c.filial, m.marco,
      case when m.marco = v_ultimo
        then format('Caso #%s sem resposta do cliente há %s dias. Encerrar como ''Cliente não respondeu''?', c.protocolo, m.marco)
        else format('Cliente do caso #%s ainda não respondeu', c.protocolo)
      end
    from public.casos_pendencias p
    join public.casos c on c.id = p.caso_id
    cross join lateral (
      select max(x) as marco from unnest(v_marcos) x
      where x <= v_hoje - (p.inicio at time zone 'America/Sao_Paulo')::date
    ) m
    where p.tipo = 'cliente' and p.fim is null and c.status_atual = 'pendente_cliente'
      and not c.caso_teste and m.marco is not null
  )
  insert into public.notificacoes (destinatario_id, tipo, mensagem, caso_id, marco_dias, pendencia_id)
  select u.id, 'pendencia_lembrete', a.mensagem, a.caso_id, a.marco, a.pendencia_id
  from avisos a
  join public.usuarios u on u.ativo and (u.id = a.vendedor_dono or (u.perfil = 'gerente' and u.filial = a.filial))
  where not exists (
    select 1 from public.notificacoes n
    where n.pendencia_id = a.pendencia_id and n.marco_dias = a.marco and n.destinatario_id = u.id
  );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.notificar_pendencias(date) is
  'Lembretes das pendências no sino (dono do caso + gerentes da filial): Pendente fornecedor na data prevista de retorno; Pendente cliente a 3, 7 e 15 dias (pendencia_cliente_marcos). Uma vez por pendência, marco e destinatário; recomeçam a cada nova entrada. Agendada no pg_cron (diária).';

revoke all on function public.notificar_pendencias(date) from public, anon, authenticated;
grant execute on function public.notificar_pendencias(date) to service_role;

-- Agenda no pg_cron (Supabase). No Postgres dos testes a extensão não
-- existe, e a função é chamada direto.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- 11:10 UTC = 08:10 em São Paulo.
    perform cron.schedule('notificar-pendencias', '10 11 * * *', 'select public.notificar_pendencias()');
  end if;
end;
$$;

-- Nomes na tela do caso: inclui quem alterou o prazo de vigência e quem
-- abriu/encerrou pendências (um gerente que só mexeu no prazo aparecia "—").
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
