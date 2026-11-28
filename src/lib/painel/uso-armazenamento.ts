import "server-only";

import { createClient } from "@/lib/supabase/server";

/** Bytes do banco e dos arquivos (uso_armazenamento — só adm_master). Falhar aqui não derruba o Painel. */
export async function carregarUsoArmazenamento(): Promise<{ bancoBytes: number; arquivosBytes: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("uso_armazenamento");
  if (error || !data?.[0]) {
    if (error) console.error("Erro ao ler o uso do Supabase:", error.message);
    return null;
  }
  return { bancoBytes: Number(data[0].banco_bytes), arquivosBytes: Number(data[0].arquivos_bytes) };
}
