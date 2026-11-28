// Mensagem de erro que vai para erros_servidor: curta e sem dado pessoal
// nem credencial (e-mail, CPF, telefone, token).

export const MENSAGEM_ERRO_MAXIMO = 500;

const REGRAS: [RegExp, string][] = [
  // JWT / tokens longos (eyJ… ou sequências base64url grandes) e "Bearer x".
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [token]"],
  [/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)?/g, "[token]"],
  [/\b[A-Za-z0-9_-]{40,}\b/g, "[token]"],
  // E-mail.
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
  // CPF (com ou sem máscara).
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[cpf]"],
  // Telefone: (41) 99999-9999, 41999999999, 9999-9999.
  [/(\+?55\s?)?(\(?\d{2}\)?\s?)?9?\d{4}[-\s]?\d{4}\b/g, "[telefone]"],
];

/** Mascara e-mail, CPF, telefone e tokens e corta no limite da coluna. */
export function mascararMensagemErro(mensagem: string): string {
  let m = mensagem.replace(/\s+/g, " ").trim();
  for (const [regra, troca] of REGRAS) m = m.replace(regra, troca);
  return m.length > MENSAGEM_ERRO_MAXIMO ? `${m.slice(0, MENSAGEM_ERRO_MAXIMO - 1)}…` : m;
}

/** Só o caminho (sem query string, que pode ter busca por CPF/nome). */
export function rotaSemQuery(caminho: string): string {
  const semQuery = caminho.split(/[?#]/)[0] || "/";
  return semQuery.length > 300 ? semQuery.slice(0, 300) : semQuery;
}
