"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { PerfilUsuario } from "@/lib/supabase/types";

import { linkAtivo, linksDoPerfil } from "./menu-links";

const CLASSE_LINK =
  "relative rounded-md px-2.5 py-1.5 whitespace-nowrap text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";
const CLASSE_ATIVO =
  "bg-accent font-semibold text-foreground after:absolute after:inset-x-2 after:-bottom-3 after:h-0.5 after:rounded-full after:bg-foreground after:content-['']";

/**
 * Menu horizontal (de 1024 px para cima). Entre 1024 e 1279 px os itens
 * secundários vão para "Mais ▾"; de 1280 px para cima aparecem todos.
 */
export function NavLinks({ perfil }: { perfil: PerfilUsuario }) {
  const pathname = usePathname();
  const links = linksDoPerfil(perfil);
  const secundarios = links.filter((l) => l.secundario);
  const maisAtivo = secundarios.some((l) => linkAtivo(pathname, l.href));

  return (
    <nav className="flex min-w-0 items-center gap-1 text-sm" aria-label="Menu principal">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={cn(CLASSE_LINK, linkAtivo(pathname, link.href) && CLASSE_ATIVO, link.secundario && "hidden xl:inline-block")}
        >
          {link.label}
        </Link>
      ))}
      {secundarios.length > 0 && (
        <Popover>
          <PopoverTrigger className={cn(CLASSE_LINK, "inline-flex items-center gap-1 xl:hidden", maisAtivo && CLASSE_ATIVO)} data-testid="menu-mais">
            Mais <ChevronDown className="size-3.5" aria-hidden />
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-52 flex-col gap-1 p-1">
            {secundarios.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-md px-3 py-2 text-sm hover:bg-accent",
                  linkAtivo(pathname, link.href) && "bg-accent font-semibold"
                )}
              >
                {link.label}
              </Link>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </nav>
  );
}
