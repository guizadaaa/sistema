"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { ItemInstalarApp } from "./instalar-app";
import { iniciais } from "./menu-links";

/**
 * Usuário no cabeçalho do computador: entre 1024 e 1279 px só as iniciais
 * num círculo (nome no tooltip); de 1280 px para cima, nome e perfil em uma
 * linha cada, sem quebrar. Clicando abre o menu do usuário (Instalar o app).
 */
export function MenuUsuario({ nome, perfilRotulo }: { nome: string; perfilRotulo: string }) {
  return (
    <Popover>
      <PopoverTrigger className="hover:bg-accent flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left" title={`${nome} · ${perfilRotulo}`} data-testid="menu-usuario">
        <span className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold xl:hidden" aria-hidden>
          {iniciais(nome)}
        </span>
        <span className="sr-only xl:not-sr-only xl:flex xl:max-w-48 xl:flex-col">
          <span className="truncate text-sm font-medium">{nome}</span>
          <span className="text-muted-foreground truncate text-xs">{perfilRotulo}</span>
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-64 flex-col gap-2 p-2">
        <div className="flex flex-col px-2 pt-1">
          <span className="truncate text-sm font-medium">{nome}</span>
          <span className="text-muted-foreground truncate text-xs">{perfilRotulo}</span>
        </div>
        <ItemInstalarApp className="w-full" />
      </PopoverContent>
    </Popover>
  );
}
