-- ============================================================================
-- Pendente fornecedor sem "Data prevista de retorno".
--
-- Ao entrar em Pendente fornecedor, só o fornecedor é obrigatório (o
-- protocolo do fornecedor continua opcional). Muda:
--   - casos_pendencias_dados_por_tipo: o tipo fornecedor deixa de exigir
--     retorno_previsto. A coluna fica (as pendências antigas guardam a data;
--     as novas gravam nula) — a tela não mostra mais;
--   - validar_transicao_status: mensagem sem a data;
--   - mudar_status_caso: p_retorno_previsto continua na assinatura, aceito e
--     IGNORADO, para não quebrar chamadas antigas.
--     TODO (remover depois): tirar p_retorno_previsto da assinatura de
--     mudar_status_caso (e a coluna casos_pendencias.retorno_previsto, se os
--     dados antigos não forem mais necessários);
--   - notificar_pendencias (pg_cron diário): sai o lembrete "Cobrar o
--     fornecedor…" por data. Os do Pendente cliente (3, 7 e 15 dias) ficam
--     iguais.
--
-- Idempotente.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Constraint
-- ----------------------------------------------------------------------------

alter table public.casos_pendencias drop constraint if exists casos_pendencias_dados_por_tipo;
alter table public.casos_pendencias add constraint casos_pendencias_dados_por_tipo check (
  case tipo
    when 'fornecedor' then
      fornecedor is not null and length(btrim(fornecedor)) between 1 and 100
      and (protocolo_fornecedor is null or length(protocolo_fornecedor) <= 100)
      and proposta is null and proposta_enviada_em is null and resultado is null
    when 'cliente' then
      proposta is not null and length(btrim(proposta)) between 1 and 500
      and proposta_enviada_em is not null
      and fornecedor is null and protocolo_fornecedor is null and retorno_previsto is null
  end
);

comment on column public.casos_pendencias.retorno_previsto is
  'Obsoleta desde 20261217000001: sempre nula nas pendências novas; só as antigas têm a data. Não é mais exibida.';

-- ----------------------------------------------------------------------------
-- Transições (mesma função de 20261216000005, só a mensagem do fornecedor)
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
    raise exception 'Informe o fornecedor para colocar o caso em Pendente fornecedor.';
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

-- ----------------------------------------------------------------------------
-- mudar_status_caso (mesma assinatura; p_retorno_previsto ignorado)
-- ----------------------------------------------------------------------------

create or replace function public.mudar_status_caso(
  p_caso_id uuid,
  p_status status_caso,
  -- Recepcionado (obrigatório, menos no CREDIPAX)
  p_prazo date default null,
  -- Pendente fornecedor
  p_fornecedor text default null,
  p_protocolo_fornecedor text default null,
  -- Ignorado desde 20261217000001 (mantido para não quebrar chamadas antigas;
  -- remover depois).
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
      -- p_retorno_previsto: ignorado (ver cabeçalho).
      insert into public.casos_pendencias (caso_id, tipo, fornecedor, protocolo_fornecedor, criado_por)
      values (p_caso_id, 'fornecedor', btrim(p_fornecedor), nullif(btrim(coalesce(p_protocolo_fornecedor, '')), ''), v_eu);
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
  'Muda o status do caso numa transação: prazo ao recepcionar, dados da pendência ao entrar em Pendente fornecedor (fornecedor; protocolo opcional) ou Pendente cliente e resultado ao sair do Pendente cliente. p_retorno_previsto é ignorado desde 20261217000001 (remover depois). Quem pode: o mesmo de status_historico_insert; as transições são validadas por validar_transicao_status.';

-- ----------------------------------------------------------------------------
-- Lembretes: só os do Pendente cliente
-- ----------------------------------------------------------------------------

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
    -- Cliente: no marco atual (3, 7, 15 dias). Marcos que o cron perdeu não são repetidos.
    select p.id as pendencia_id, c.id as caso_id, c.vendedor_dono, c.filial, m.marco,
      case when m.marco = v_ultimo
        then format('Caso #%s sem resposta do cliente há %s dias. Encerrar como ''Cliente não respondeu''?', c.protocolo, m.marco)
        else format('Cliente do caso #%s ainda não respondeu', c.protocolo)
      end as mensagem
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
  'Lembretes das pendências no sino (dono do caso + gerentes da filial): Pendente cliente a 3, 7 e 15 dias (pendencia_cliente_marcos). Uma vez por pendência, marco e destinatário; recomeçam a cada nova entrada. Pendente fornecedor não tem lembrete por data desde 20261217000001. Agendada no pg_cron (diária).';

revoke all on function public.notificar_pendencias(date) from public, anon, authenticated;
grant execute on function public.notificar_pendencias(date) to service_role;
