-- ============================================================================
-- Acompanhar Casos: ordem padrão por prioridade, não resolvidos primeiro,
-- ordenada e paginada no banco.
--
-- casos_lista_pagina(filtros…, p_ordem, p_limite, p_offset) devolve só os
-- ids da página, já na ordem, e o total de casos com os filtros. A tela
-- busca as linhas desses ids (RLS normal) e mostra na mesma ordem.
--
-- Ordem (p_ordem):
--   null (padrão)  1. não resolvidos: prioridade (Urgente → Sem grau), depois
--                     o prazo de vigência mais próximo/já vencido, depois o
--                     parado há mais tempo na etapa atual;
--                  2. resolvidos: do mais recente para o mais antigo (data em
--                     que entrou em Resolvido = entrada na etapa atual).
--   'parado'       mais tempo na etapa atual primeiro.
--   'prioridade'   Urgente → Sem grau; no mesmo grau, o mais parado.
--   Desempate final: protocolo.
--
-- Filtros: os mesmos da lista e da barra (casos_contagem_barra), mais o
-- status. Visibilidade: a regra de auth_pode_ver_caso escrita inline
-- (SECURITY DEFINER) — a policy linha a linha custa segundos com dezenas de
-- milhares de casos. "Etapa atual desde": uma agregação de status_historico.
--
-- Idempotente.
-- ============================================================================

drop function if exists public.casos_lista_pagina(status_caso, tipo_caso, filial_cvc, uuid, date, date, boolean, uuid[], text, date, smallint, text, integer, integer);

create function public.casos_lista_pagina(
  p_status status_caso default null,
  p_tipo tipo_caso default null,
  p_filial filial_cvc default null,
  p_vendedor uuid default null,
  p_data_inicio date default null,
  p_data_fim date default null,
  p_teste boolean default false,
  p_ids uuid[] default null,
  -- 'vencido' | 'vence5' (0..5 dias) | 'aberto': só não resolvidos.
  p_prazo text default null,
  p_hoje date default null,
  -- 1..4 = o grau; 0 = sem grau (NULL); null = todas.
  p_prioridade smallint default null,
  -- null = ordem padrão | 'parado' | 'prioridade'
  p_ordem text default null,
  p_limite integer default 50,
  p_offset integer default 0
)
returns table (id uuid, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  with hoje as (
    select coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date) as d
  ),
  eu as materialized (
    select auth.uid() as uid, public.auth_is_admin() as admin, public.auth_is_adm_master() as adm_master,
      public.auth_ativo() as ativo, public.auth_perfil() as perfil, public.auth_filial() as filial
  ),
  filtrados as materialized (
    select c.id, c.protocolo, c.status_atual, c.prioridade, c.prazo_vigencia, c.criado_em
    from public.casos c, hoje h, eu
    -- = auth_pode_ver_caso(c.id)
    where (not c.caso_teste or eu.adm_master)
      and (
        eu.admin
        or (eu.ativo and (c.vendedor_dono = eu.uid or (eu.perfil = 'gerente' and c.filial = eu.filial)))
      )
      and c.caso_teste = coalesce(p_teste, false)
      and (p_status is null or c.status_atual = p_status)
      and (p_tipo is null or c.tipo_caso = p_tipo)
      and (p_filial is null or c.filial = p_filial)
      and (p_vendedor is null or c.vendedor_dono = p_vendedor)
      -- Mesmo recorte da lista: 'aaaa-mm-ddT00:00:00' / 'T23:59:59.999' no fuso da sessão.
      and (p_data_inicio is null or c.criado_em >= (p_data_inicio::text || 'T00:00:00')::timestamptz)
      and (p_data_fim is null or c.criado_em <= (p_data_fim::text || 'T23:59:59.999')::timestamptz)
      and (p_ids is null or c.id = any (p_ids))
      and (p_prazo is null
        or (p_prazo = 'vencido' and c.status_atual <> 'resolvido' and c.prazo_vigencia < h.d)
        or (p_prazo = 'vence5' and c.status_atual <> 'resolvido' and c.prazo_vigencia between h.d and h.d + 5)
        or (p_prazo = 'aberto' and c.status_atual <> 'resolvido'))
      and (p_prioridade is null
        or (p_prioridade = 0 and c.prioridade is null)
        or c.prioridade = p_prioridade)
  ),
  etapa as (
    select sh.caso_id, max(sh.entrou_em) as entrou_em
    from public.status_historico sh
    group by sh.caso_id
  ),
  chaves as (
    select f.id, f.protocolo,
      coalesce(e.entrou_em, f.criado_em) as entrou_em,
      f.status_atual = 'resolvido' as resolvido,
      coalesce(f.prioridade, 0) as grau,
      f.prazo_vigencia
    from filtrados f
    left join etapa e on e.caso_id = f.id
  )
  select k.id, count(*) over () as total
  from chaves k
  order by
    -- Padrão: não resolvidos primeiro.
    case when p_ordem is null and k.resolvido then 1 else 0 end,
    -- Grau (padrão nos não resolvidos; 'prioridade' em todos).
    case
      when p_ordem = 'prioridade' then -k.grau
      when p_ordem is null and not k.resolvido then -k.grau
      else 0
    end,
    -- Padrão, não resolvidos: prazo mais próximo ou já vencido.
    case when p_ordem is null and not k.resolvido then k.prazo_vigencia end nulls last,
    -- Padrão, resolvidos: resolução mais recente primeiro.
    case when p_ordem is null and k.resolvido then k.entrou_em end desc nulls last,
    -- Parado há mais tempo (todas as ordens, menos nos resolvidos do padrão).
    case when p_ordem is null and k.resolvido then null else k.entrou_em end nulls last,
    k.protocolo
  limit p_limite
  offset p_offset;
$$;

comment on function public.casos_lista_pagina(status_caso, tipo_caso, filial_cvc, uuid, date, date, boolean, uuid[], text, date, smallint, text, integer, integer) is
  'Acompanhar Casos: ids de uma página já ordenada (padrão: não resolvidos por prioridade, prazo e tempo parado; depois resolvidos do mais recente) e o total com os filtros. Mesma visibilidade de auth_pode_ver_caso.';

revoke all on function public.casos_lista_pagina(status_caso, tipo_caso, filial_cvc, uuid, date, date, boolean, uuid[], text, date, smallint, text, integer, integer) from public, anon;
grant execute on function public.casos_lista_pagina(status_caso, tipo_caso, filial_cvc, uuid, date, date, boolean, uuid[], text, date, smallint, text, integer, integer) to authenticated, service_role;
