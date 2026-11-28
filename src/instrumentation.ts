import type { Instrumentation } from "next";

/**
 * Erro no servidor (página, rota, server action) -> erros_servidor e aviso
 * no sino do adm_master. Só no runtime Node (o admin client não roda no
 * edge). O digest gravado é o mesmo que a tela de erro mostra.
 */
export const onRequestError: Instrumentation.onRequestError = async (erro, requisicao) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { registrarErroServidor } = await import("@/lib/erros/registrar");
  await registrarErroServidor(erro, requisicao);
};
