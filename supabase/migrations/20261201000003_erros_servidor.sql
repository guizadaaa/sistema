-- ============================================================================
-- Aviso de erro do servidor para o adm_master (sem serviço externo).
--
-- erros_servidor: um registro por erro capturado pelo onRequestError do
-- Next (src/instrumentation.ts). Só rota (sem query string), método,
-- mensagem curta (até 500 caracteres, já com e-mail/CPF/telefone/token
-- mascarados pelo app), digest e quem estava logado. Nunca corpo,
-- cookies, headers ou dados de cliente.
--
-- registrar_erro_servidor(...) — só service_role (o servidor grava):
--   1. grava o erro (o mesmo digest na mesma rota em 1 minuto conta uma vez:
--      o Next chama onRequestError mais de uma vez por requisição);
--   2. apaga os registros com mais de 30 dias (retenção na própria gravação);
--   3. avisa no sino de cada adm_master ativo, no máximo 1 vez por rota a
--      cada 1 hora: "Erro em /clientes (3× na última hora)".
--
-- Leitura: só adm_master (RLS). Idempotente.
-- ============================================================================

create table if not exists public.erros_servidor (
  id uuid primary key default gen_random_uuid(),
  quando timestamptz not null default now(),
  rota text not null,
  metodo text not null,
  mensagem text not null check (char_length(mensagem) <= 500),
  digest text,
  usuario_id uuid references public.usuarios (id) on delete set null
);

create index if not exists erros_servidor_quando_idx on public.erros_servidor (quando desc);
create index if not exists erros_servidor_rota_quando_idx on public.erros_servidor (rota, quando desc);

comment on table public.erros_servidor is
  'Erros do servidor (onRequestError do Next). Só rota, método, mensagem curta mascarada, digest e usuário. Leitura só adm_master; retenção de 30 dias.';

alter table public.erros_servidor enable row level security;

drop policy if exists erros_servidor_select_adm_master on public.erros_servidor;
create policy erros_servidor_select_adm_master
  on public.erros_servidor for select to authenticated
  using (public.auth_is_adm_master());

revoke all on public.erros_servidor from anon, authenticated;
grant select on public.erros_servidor to authenticated;
grant select, insert, delete on public.erros_servidor to service_role;

create or replace function public.registrar_erro_servidor(
  p_rota text,
  p_metodo text,
  p_mensagem text,
  p_digest text default null,
  p_usuario_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_rota text := left(coalesce(nullif(p_rota, ''), '/'), 300);
  v_vezes integer;
begin
  -- O Next chama onRequestError mais de uma vez para a mesma requisição
  -- (render do RSC e do HTML): o mesmo digest na mesma rota dentro de 1
  -- minuto é o mesmo erro — não grava de novo nem conta duas vezes.
  if p_digest is not null then
    select e.id into v_id
    from public.erros_servidor e
    where e.digest = left(p_digest, 100) and e.rota = v_rota and e.quando > now() - interval '1 minute'
    limit 1;
    if v_id is not null then
      return v_id;
    end if;
  end if;

  insert into public.erros_servidor (rota, metodo, mensagem, digest, usuario_id)
  values (
    v_rota,
    left(coalesce(nullif(p_metodo, ''), '?'), 10),
    left(coalesce(p_mensagem, ''), 500),
    left(p_digest, 100),
    case when exists (select 1 from public.usuarios u where u.id = p_usuario_id) then p_usuario_id end
  )
  returning id into v_id;

  delete from public.erros_servidor where quando < now() - interval '30 days';

  -- No máximo 1 aviso por rota a cada hora (o mesmo erro repetido não vira spam).
  if not exists (
    select 1 from public.notificacoes n
    where n.tipo = 'erro_servidor'
      and n.criado_em > now() - interval '1 hour'
      and starts_with(n.mensagem, 'Erro em ' || v_rota || ' (')
  ) then
    select count(*) into v_vezes
    from public.erros_servidor e
    where e.rota = v_rota and e.quando > now() - interval '1 hour';

    insert into public.notificacoes (destinatario_id, tipo, mensagem)
    select u.id, 'erro_servidor', format('Erro em %s (%s× na última hora)', v_rota, v_vezes)
    from public.usuarios u
    where u.ativo and u.perfil = 'adm_master';
  end if;

  return v_id;
end;
$$;

comment on function public.registrar_erro_servidor(text, text, text, text, uuid) is
  'Grava um erro do servidor, apaga os de mais de 30 dias e avisa o adm_master (1 vez por rota por hora). Só service_role.';

revoke all on function public.registrar_erro_servidor(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.registrar_erro_servidor(text, text, text, text, uuid) to service_role;
