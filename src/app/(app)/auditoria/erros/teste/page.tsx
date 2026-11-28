import { redirect } from "next/navigation";

import { requireCurrentUser } from "@/lib/auth/current-user";

/**
 * Erro de propósito, só para o adm_master conferir o caminho inteiro: tela
 * de erro com o código, registro em erros_servidor e aviso no sino.
 */
export default async function ErroDeTestePage() {
  const usuario = await requireCurrentUser();
  if (usuario.perfil !== "adm_master") redirect("/");
  throw new Error("Erro de teste forçado pelo adm_master (Auditoria › Erros do servidor).");
}
