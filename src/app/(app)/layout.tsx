import { requireCurrentUser } from "@/lib/auth/current-user";
import { buscarProximaDelegacaoParaAviso } from "@/lib/delegacoes/listar";
import { FILIAL_LABELS, PERFIL_LABELS } from "@/lib/labels";
import { buscarNotificacoesRecentes, contarNotificacoesNaoLidas } from "@/lib/notificacoes/listar";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

import { DelegacaoAvisoBanner } from "./delegacao-aviso-banner";
import { AvisoInstalarApp } from "./instalar-app";
import { MenuGaveta, TituloPagina } from "./menu-gaveta";
import { MenuUsuario } from "./menu-usuario";
import { NavLinks } from "./nav-links";
import { PopupsAvisos } from "./popup-vendas-importadas";
import { SinoNotificacoes } from "./sino-notificacoes";
import { logout } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const usuario = await requireCurrentUser();

  // Só gerente pode ter uma delegação agendada em seu nome (adm_id sempre é
  // adm_master, gerente_id sempre gerente — ver validate_delegacao).
  const proximaDelegacao =
    usuario.perfil === "gerente" ? await buscarProximaDelegacaoParaAviso(usuario.id) : null;

  const [naoLidas, recentes] = await Promise.all([contarNotificacoesNaoLidas(), buscarNotificacoesRecentes(10)]);

  const perfilRotulo = `${PERFIL_LABELS[usuario.perfil]}${usuario.filial ? ` · ${FILIAL_LABELS[usuario.filial]}` : ""}`;
  const sair = (
    <form action={logout}>
      <Button type="submit" variant="outline" size="sm">
        Sair
      </Button>
    </form>
  );

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center gap-2 border-b px-2 py-1.5 lg:gap-4 lg:px-4 lg:py-3">
        {/* Celular e tablet: ☰, nome da página e o sino. */}
        <div className="flex min-w-0 flex-1 items-center gap-1 lg:hidden">
          <MenuGaveta perfil={usuario.perfil} nome={usuario.nome_completo} perfilRotulo={perfilRotulo} sair={sair} />
          <TituloPagina />
        </div>
        {/* Computador: usuário e menu horizontal. */}
        <div className="hidden min-w-0 flex-1 items-center gap-4 lg:flex xl:gap-6">
          <MenuUsuario nome={usuario.nome_completo} perfilRotulo={perfilRotulo} />
          <NavLinks perfil={usuario.perfil} />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <SinoNotificacoes naoLidasInicial={naoLidas} recentesIniciais={recentes} />
          <div className="hidden items-center gap-2 lg:flex">
            <ThemeToggle />
            {sair}
          </div>
        </div>
      </header>
      {proximaDelegacao && <DelegacaoAvisoBanner inicio={proximaDelegacao.inicio} />}
      <main className="min-w-0 flex-1 p-3 sm:p-4">{children}</main>
      <PopupsAvisos />
      <AvisoInstalarApp />
    </div>
  );
}
