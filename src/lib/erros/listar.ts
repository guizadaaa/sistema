import "server-only";

import { createClient } from "@/lib/supabase/server";

/** Nomes dos usuários dos erros (adm_master lê usuarios inteira pela RLS). */
export async function carregarNomesUsuarios(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("usuarios").select("id, nome_completo").in("id", [...new Set(ids)]);
  if (error) throw error;
  return new Map((data ?? []).map((u) => [u.id, u.nome_completo]));
}
