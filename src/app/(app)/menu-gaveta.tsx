"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import type { PerfilUsuario } from "@/lib/supabase/types";

import { ItemInstalarApp } from "./instalar-app";
import { linkAtivo, linksDoPerfil, tituloDaPagina } from "./menu-links";

/** Nome da página atual no cabeçalho do celular. */
export function TituloPagina() {
  return <span className="truncate text-base font-semibold">{tituloDaPagina(usePathname())}</span>;
}

/**
 * Menu do celular e do tablet (abaixo de 1024 px): ☰ abre uma gaveta com o
 * usuário, os links, "Instalar o app", Claro/Escuro e Sair. Fecha ao
 * escolher um link, tocando fora ou com Esc (Radix Dialog: foco preso).
 */
export function MenuGaveta({
  perfil,
  nome,
  perfilRotulo,
  sair,
}: {
  perfil: PerfilUsuario;
  nome: string;
  perfilRotulo: string;
  /** Formulário de sair (server action), montado no layout. */
  sair: React.ReactNode;
}) {
  const pathname = usePathname();
  return (
    <Sheet>
      <SheetTrigger
        className="hover:bg-accent flex size-11 shrink-0 items-center justify-center rounded-md"
        aria-label="Abrir o menu"
        data-testid="abrir-menu"
      >
        <Menu className="size-6" aria-hidden />
      </SheetTrigger>
      <SheetContent lado="esquerda" aria-label="Menu" data-testid="gaveta-menu">
        <div className="flex flex-col pr-10">
          <SheetTitle className="truncate">{nome}</SheetTitle>
          <SheetDescription className="truncate">{perfilRotulo}</SheetDescription>
        </div>
        <nav className="flex flex-col gap-1 border-t pt-3" aria-label="Menu principal">
          {linksDoPerfil(perfil).map((link) => {
            const ativo = linkAtivo(pathname, link.href);
            return (
              <SheetClose asChild key={link.href}>
                <Link
                  href={link.href}
                  aria-current={ativo ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-md px-3 text-base hover:bg-accent",
                    ativo && "bg-accent font-semibold"
                  )}
                >
                  {link.label}
                </Link>
              </SheetClose>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-2 border-t pt-3">
          <ItemInstalarApp className="min-h-11 w-full text-base" />
          <div className="flex items-center gap-2 [&_button]:min-h-11 [&_button]:flex-1 [&_form]:flex-1 [&_form_button]:w-full">
            <ThemeToggle />
            {sair}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
