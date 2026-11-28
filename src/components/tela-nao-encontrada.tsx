import Link from "next/link";
import { SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";

/** "Página não encontrada" — também para caso inexistente ou sem permissão (não diz qual dos dois). */
export function TelaNaoEncontrada() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center" data-testid="tela-nao-encontrada">
      <SearchX className="text-muted-foreground size-10" aria-hidden />
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">Página não encontrada</h1>
        <p className="text-muted-foreground text-sm">O endereço não existe ou você não tem acesso a ele.</p>
      </div>
      <Button asChild variant="outline">
        <Link href="/">Voltar ao início</Link>
      </Button>
    </div>
  );
}
