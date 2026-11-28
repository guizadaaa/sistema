// Uso do Supabase (plano grátis) no Painel do adm_master. Os limites ficam
// aqui: se o plano mudar, é só trocar.

const GB = 1024 ** 3;

export const LIMITE_BANCO_BYTES = 0.5 * GB;
export const LIMITE_ARQUIVOS_BYTES = 1 * GB;

export type NivelUso = "normal" | "atencao" | "critico";

/** Amarelo acima de 70%, vermelho acima de 90%. */
export function nivelUso(usado: number, limite: number): NivelUso {
  const p = limite > 0 ? usado / limite : 0;
  if (p > 0.9) return "critico";
  if (p > 0.7) return "atencao";
  return "normal";
}

/** "0,16 GB" (até 2 casas, sem zeros sobrando). */
export function emGb(bytes: number): string {
  return `${(bytes / GB).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} GB`;
}

/** Página de Usage do projeto no Supabase, a partir da URL pública (https://<ref>.supabase.co). */
export function urlUsoSupabase(urlProjeto: string | undefined): string | null {
  const ref = urlProjeto?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
  return ref ? `https://supabase.com/dashboard/project/${ref}/usage` : null;
}
