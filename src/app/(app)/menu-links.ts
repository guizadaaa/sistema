import type { PerfilUsuario } from "@/lib/supabase/types";

export type LinkMenu = {
  href: string;
  label: string;
  visivel: (perfil: PerfilUsuario) => boolean;
  /**
   * Entre 1024 e 1279 px o menu horizontal não cabe inteiro: os itens
   * "secundarios" vão para o botão "Mais ▾" (de 1280 px para cima aparecem
   * todos, como antes).
   */
  secundario?: boolean;
};

export const LINKS_MENU: LinkMenu[] = [
  { href: "/casos", label: "Casos", visivel: () => true },
  {
    href: "/painel",
    label: "Painel",
    visivel: (perfil) => perfil === "adm" || perfil === "adm_master" || perfil === "gerente",
  },
  // Usuários e Delegações vivem sob a mesma rota /usuarios (abas internas
  // para quem enxerga as duas — hoje só adm_master); um único link aqui,
  // cada perfil cai direto no que pode ver.
  {
    href: "/usuarios",
    label: "Usuários",
    visivel: (perfil) => perfil === "adm" || perfil === "adm_master" || perfil === "gerente",
  },
  { href: "/auditoria", label: "Auditoria", visivel: (perfil) => perfil === "adm_master", secundario: true },
  { href: "/vendas", label: "Vendas", visivel: () => true },
  { href: "/clientes", label: "Clientes", visivel: () => true },
  { href: "/cliques", label: "Cliques", visivel: () => true, secundario: true },
  { href: "/materiais", label: "Materiais de apoio", visivel: () => true, secundario: true },
  { href: "/seguranca", label: "Segurança", visivel: () => true, secundario: true },
];

export function linksDoPerfil(perfil: PerfilUsuario): LinkMenu[] {
  return LINKS_MENU.filter((l) => l.visivel(perfil));
}

export function linkAtivo(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Nome da página atual para o cabeçalho do celular ("Início" na raiz). */
export function tituloDaPagina(pathname: string): string {
  if (pathname === "/") return "Início";
  if (pathname === "/casos/novo") return "Adicionar caso";
  return LINKS_MENU.find((l) => linkAtivo(pathname, l.href))?.label ?? "Aura";
}

/** "Guilherme Luz" -> "GL". */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const letras = partes.length > 1 ? [partes[0], partes[partes.length - 1]] : partes;
  return letras.map((p) => p[0]!.toUpperCase()).join("") || "?";
}
