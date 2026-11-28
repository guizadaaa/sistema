// Normalização de texto para busca e comparação — o lugar único para tirar
// acento (antes havia 4 cópias).

/** Tira acentos e cedilha (marcas combinantes depois do NFD); o resto do texto fica igual. */
export function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

type OpcoesNormalizar = {
  /** "baixa" = minúsculas; "alta" = MAIÚSCULAS; sem a opção, a caixa fica como está. */
  caixa?: "baixa" | "alta";
  /** Junta espaços repetidos em um e apara as pontas. */
  espacos?: boolean;
};

/** semAcento + caixa e espaços, conforme as opções (null/undefined vira ""). */
export function normalizarTexto(texto: string | null | undefined, { caixa, espacos = false }: OpcoesNormalizar = {}): string {
  let t = semAcento(texto ?? "");
  if (caixa === "baixa") t = t.toLowerCase();
  if (caixa === "alta") t = t.toUpperCase();
  if (espacos) t = t.replace(/\s+/g, " ").trim();
  return t;
}
