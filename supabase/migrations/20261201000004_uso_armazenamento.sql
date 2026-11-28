-- ============================================================================
-- Uso do Supabase no Painel do adm_master: tamanho do banco e soma dos
-- arquivos do Storage, lidos do próprio banco. Só adm_master (a função
-- recusa os demais). Egress não dá para medir daqui — a tela só aponta para
-- a página de Usage do projeto.
-- Idempotente.
-- ============================================================================

create or replace function public.uso_armazenamento()
returns table (banco_bytes bigint, arquivos_bytes bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.auth_is_adm_master() then
    raise exception 'Só o adm_master vê o uso do Supabase.' using errcode = '42501';
  end if;
  return query
  select pg_database_size(current_database())::bigint,
    coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0)::bigint;
end;
$$;

comment on function public.uso_armazenamento() is
  'Bytes do banco (pg_database_size) e dos arquivos do Storage (soma de metadata.size). Só adm_master.';

revoke all on function public.uso_armazenamento() from public, anon;
grant execute on function public.uso_armazenamento() to authenticated, service_role;
