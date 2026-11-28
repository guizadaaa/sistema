import "server-only";

import { createServerClient, parseCookieHeader } from "@supabase/ssr";

import { createAdminClient } from "@/lib/supabase/admin";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

import { mascararMensagemErro, rotaSemQuery } from "./mascarar";

type RequisicaoErro = { path: string; method: string; headers: Record<string, string | string[] | undefined> };

/** Quem estava logado (sessão validada no Auth); nada além do id sai daqui. */
async function usuarioDaRequisicao(headers: RequisicaoErro["headers"]): Promise<string | null> {
  const cabecalho = headers.cookie;
  const cookie = Array.isArray(cabecalho) ? cabecalho.join("; ") : cabecalho;
  if (!cookie) return null;
  try {
    const supabase = createServerClient(supabaseUrl(), supabaseAnonKey(), {
      cookies: {
        getAll: () => parseCookieHeader(cookie).map((c) => ({ name: c.name, value: c.value ?? "" })),
        setAll: () => {},
      },
    });
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Grava o erro em erros_servidor (registrar_erro_servidor: retenção de 30
 * dias e aviso no sino do adm_master, 1 por rota por hora). Só rota sem
 * query, método, mensagem mascarada e cortada, digest e usuário — nunca
 * corpo, cookies, headers ou tokens. Nunca lança: falhar aqui não pode
 * piorar o erro original.
 */
export async function registrarErroServidor(erro: unknown, requisicao: RequisicaoErro): Promise<void> {
  try {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    const digest =
      typeof erro === "object" && erro !== null && "digest" in erro ? String((erro as { digest: unknown }).digest) : null;
    const usuarioId = await usuarioDaRequisicao(requisicao.headers);

    const { error } = await createAdminClient().rpc("registrar_erro_servidor", {
      p_rota: rotaSemQuery(requisicao.path),
      p_metodo: requisicao.method,
      p_mensagem: mascararMensagemErro(mensagem || "(sem mensagem)"),
      p_digest: digest,
      p_usuario_id: usuarioId,
    });
    if (error) console.error("Não foi possível gravar o erro do servidor:", error.message);
  } catch (falha) {
    console.error("Não foi possível gravar o erro do servidor:", falha instanceof Error ? falha.message : falha);
  }
}
