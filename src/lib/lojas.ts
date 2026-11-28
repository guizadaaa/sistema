// As lojas (filiais) da operação — a lista única do app. O banco tem o enum
// filial_cvc; isto aqui só espelha para a tela e as validações.

import type { FilialCvc } from "@/lib/supabase/types";

export const LOJAS = ["1710", "1714", "1730"] as const satisfies readonly FilialCvc[];

export const NOME_LOJA: Record<FilialCvc, string> = {
  "1710": "1710 — Palladium",
  "1714": "1714 — Batel",
  "1730": "1730 — São José",
};

export function isLoja(valor: unknown): valor is FilialCvc {
  return (LOJAS as readonly unknown[]).includes(valor);
}

/** "1710, 1714 ou 1730". */
export const LOJAS_TEXTO = `${LOJAS.slice(0, -1).join(", ")} ou ${LOJAS[LOJAS.length - 1]}`;
