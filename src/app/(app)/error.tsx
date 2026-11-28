"use client";

import { TelaErro } from "@/components/tela-erro";

/** Erro numa página: o menu e o cabeçalho (layout) continuam de pé. */
export default function ErroPagina({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <TelaErro digest={error.digest} tentarDeNovo={unstable_retry} />;
}
