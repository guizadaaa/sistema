"use client";

import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/** Celular: os filtros ficam recolhidos em "Filtros (N)" e abrem numa gaveta de baixo para cima. */
export function GavetaFiltros({ quantidade, children }: { quantidade: number; children: React.ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-11 w-full justify-center" data-testid="abrir-filtros">
          <SlidersHorizontal /> Filtros{quantidade > 0 ? ` (${quantidade})` : ""}
        </Button>
      </SheetTrigger>
      <SheetContent
        lado="baixo"
        aria-label="Filtros"
        data-testid="gaveta-filtros"
        // Sem focar o Buscar ao abrir: no celular isso abre o teclado por cima dos filtros.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="pr-10">
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription>Escolha e toque em Filtrar.</SheetDescription>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  );
}
