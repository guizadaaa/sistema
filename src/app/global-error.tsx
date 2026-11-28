"use client";

import "./globals.css";

import { TelaErro } from "@/components/tela-erro";

/** Erro no próprio layout raiz: substitui o layout, então traz <html> e <body>. */
export default function ErroGlobal({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body className="bg-background text-foreground min-h-svh p-4 antialiased">
        <title>Aura — erro</title>
        <TelaErro digest={error.digest} tentarDeNovo={unstable_retry} />
      </body>
    </html>
  );
}
