// "Hoje" e data civil no fuso da operação (São Paulo), sempre com o fuso
// explícito — não depende do TZ do processo (o Render tem
// TZ=America/Sao_Paulo, mas o resultado não pode depender disso).

export const FUSO_OPERACAO = "America/Sao_Paulo";

const FORMATO_DATA = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO_OPERACAO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Data civil (aaaa-mm-dd) de um instante em São Paulo — evita virar o dia por causa de UTC. */
export function dataSaoPaulo(instante: string | number | Date): string {
  return FORMATO_DATA.format(new Date(instante));
}

/** "Hoje" (aaaa-mm-dd) em São Paulo. */
export function hojeSaoPaulo(agora: Date = new Date()): string {
  return dataSaoPaulo(agora);
}
