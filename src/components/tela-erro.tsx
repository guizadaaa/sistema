"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Tela de erro da Aura (error.tsx e global-error.tsx). Nunca mostra a
 * mensagem técnica nem o stack: só o código (digest), que é o mesmo gravado
 * em erros_servidor — o adm_master acha o erro por ele.
 */
export function TelaErro({ digest, tentarDeNovo }: { digest?: string; tentarDeNovo: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center" data-testid="tela-erro">
      <AlertTriangle className="text-muted-foreground size-10" aria-hidden />
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">Não foi possível carregar esta página.</h1>
        <p className="text-muted-foreground text-sm">Tente de novo. Se continuar, avise o Guilherme com o código abaixo.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={tentarDeNovo}>
          <RotateCcw /> Tentar de novo
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Voltar ao início</Link>
        </Button>
      </div>
      {digest && (
        <p className="text-muted-foreground text-xs" data-testid="erro-digest">
          Código do erro: <span className="font-mono select-all">{digest}</span>
        </p>
      )}
    </div>
  );
}
