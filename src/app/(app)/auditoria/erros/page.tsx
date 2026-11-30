import Link from "next/link";
import { redirect } from "next/navigation";

import { Card, CardContent } from "@/components/ui/card";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { carregarNomesUsuarios } from "@/lib/erros/listar";
import { createClient } from "@/lib/supabase/server";

/** Últimos erros do servidor (erros_servidor) — só adm_master (RLS e aqui). */
export default async function ErrosServidorPage() {
  const usuario = await requireCurrentUser();
  if (usuario.perfil !== "adm_master") redirect("/");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("erros_servidor")
    .select("id, quando, rota, metodo, mensagem, digest, usuario_id")
    .order("quando", { ascending: false })
    .limit(200);
  if (error) throw error;
  const erros = data ?? [];
  const nomes = await carregarNomesUsuarios(erros.map((e) => e.usuario_id).filter((id): id is string => Boolean(id)));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Erros do servidor</h1>
        <Link href="/auditoria" className="text-primary text-sm hover:underline">
          Voltar à Auditoria
        </Link>
      </div>
      <p className="text-muted-foreground text-sm">
        Os 200 mais recentes dos últimos 30 dias. O código é o mesmo que aparece na tela de erro.
      </p>
      <Card>
        <CardContent className="overflow-x-auto">
          {erros.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhum erro registrado.</p>
          ) : (
            <div className="max-w-full overflow-x-auto" data-rolagem-interna>
              <table className="w-full text-sm" data-testid="lista-erros">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="py-2 pr-4 font-medium">Quando</th>
                    <th className="py-2 pr-4 font-medium">Rota</th>
                    <th className="py-2 pr-4 font-medium">Mensagem</th>
                    <th className="py-2 pr-4 font-medium">Código</th>
                    <th className="py-2 pr-4 font-medium">Usuário</th>
                  </tr>
                </thead>
                <tbody>
                  {erros.map((e) => (
                    <tr key={e.id} className="border-b align-top last:border-0">
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {new Date(e.quando).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                      </td>
                      <td className="py-2 pr-4 font-mono text-xs">
                        {e.metodo} {e.rota}
                      </td>
                      <td className="py-2 pr-4">{e.mensagem}</td>
                      <td className="py-2 pr-4 font-mono text-xs">{e.digest ?? "—"}</td>
                      <td className="py-2 pr-4">{e.usuario_id ? (nomes.get(e.usuario_id) ?? "—") : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
