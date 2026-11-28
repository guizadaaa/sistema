import { Fragment } from "react";
import Link from "next/link";
import { ArrowDown, Plus, Trash2, X } from "lucide-react";

import { BadgePrioridade } from "@/components/badge-prioridade";
import { PrazoVigencia } from "@/components/prazo-vigencia";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUS_LABELS, SUBTIPO_RECADASTRO_LABELS, TIPO_CASO_LABELS } from "@/lib/labels";
import { PRIORIDADES_DESC, rotuloFiltroPrioridade, SEM_GRAU } from "@/lib/casos/prioridade";
import { STATUS_ORDEM } from "@/lib/casos/status";
import { STATUS_BADGE_CLASSES } from "@/lib/status-colors";
import { urlCasos, type FiltrosTelaCasos } from "@/lib/casos/barra-status";
import type { ContagemStatus, PaginaCasos } from "@/lib/casos/listar";
import type { CandidatoVendedor } from "@/lib/casos/opcoes-vendedor";
import { TIPOS_CASO } from "@/lib/validation/caso";

import { BarraStatus } from "./barra-status";
import { FiltroFilialVendedor } from "./filtro-filial-vendedor";
import type { FilialCvc, StatusCaso, TipoCaso } from "@/lib/supabase/types";
import { isLoja, LOJAS } from "@/lib/lojas";

export const STATUS_OPCOES: readonly StatusCaso[] = STATUS_ORDEM;

export const FILIAL_OPCOES: readonly FilialCvc[] = LOJAS;

export function isStatusCaso(v: string): v is StatusCaso {
  return (STATUS_OPCOES as string[]).includes(v);
}
export function isTipoCaso(v: string): v is TipoCaso {
  return (TIPOS_CASO as readonly string[]).includes(v);
}
export function isFilialCvc(v: string): v is FilialCvc {
  return isLoja(v);
}

const ROTULO_ORDEM: Record<NonNullable<FiltrosTelaCasos["ordem"]>, string> = {
  parado: "mais tempo na etapa",
  prioridade: "prioridade (Urgente primeiro)",
};

export function CasosLista({
  paginaCasos,
  filtros,
  contagem,
  candidatosVendedor,
  filialUsuario,
  mostrarFiltroFilial,
  ehAdmMaster,
}: {
  paginaCasos: PaginaCasos;
  filtros: FiltrosTelaCasos;
  contagem: ContagemStatus;
  candidatosVendedor: CandidatoVendedor[];
  /** Filial do gerente/vendedor (o select de Filial só aparece para admin). */
  filialUsuario?: FilialCvc;
  mostrarFiltroFilial: boolean;
  ehAdmMaster: boolean;
}) {
  const { casos, total, pagina, porPagina } = paginaCasos;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const primeiraLinha = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const ultimaLinha = Math.min(total, pagina * porPagina);
  // Na ordem padrão, os resolvidos vêm depois: divisória antes do primeiro
  // resolvido quando há não resolvidos antes dele na mesma página.
  const indiceDivisoria = filtros.ordem
    ? -1
    : casos.findIndex((c, i) => c.status_atual === "resolvido" && i > 0 && casos[i - 1].status_atual !== "resolvido");
  const temFiltroAtivo = Boolean(
    filtros.busca ||
      filtros.status ||
      filtros.tipo ||
      filtros.filial ||
      filtros.vendedor ||
      filtros.dataInicio ||
      filtros.dataFim ||
      filtros.mostrarTeste ||
      filtros.prazo ||
      filtros.aberto ||
      filtros.prioridade ||
      filtros.ordem
  );
  // Filtros que chegam por link (página inicial, barra de status): aparecem
  // no card para a pessoa ver o que está aplicado e poder tirar.
  type Extra = { rotulo: string; tirar: Partial<FiltrosTelaCasos> };
  const extras = ([
    filtros.prazo === "vencido" && { rotulo: "Prazo: vencidos (não resolvidos)", tirar: { prazo: undefined } },
    filtros.prazo === "vence5" && { rotulo: "Prazo: vencem em até 5 dias (não resolvidos)", tirar: { prazo: undefined } },
    filtros.aberto && { rotulo: "Só em aberto (não resolvidos)", tirar: { aberto: undefined } },
    filtros.prioridade && { rotulo: `Prioridade: ${rotuloFiltroPrioridade(filtros.prioridade)}`, tirar: { prioridade: undefined } },
  ] as (Extra | false | undefined)[]).filter((x): x is Extra => Boolean(x));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Acompanhar Casos</h1>
        <Button asChild>
          <Link href="/casos/novo">
            <Plus /> Adicionar caso
          </Link>
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3">
          {/* key: navegar pela barra (status/vencidos) remonta o form, e o select Status acompanha a URL. */}
          <form method="get" className="flex flex-col gap-3" key={urlCasos(filtros)}>
            {filtros.prazo && <input type="hidden" name="prazo" value={filtros.prazo} />}
            {filtros.aberto && <input type="hidden" name="aberto" value="1" />}
            {filtros.ordem && <input type="hidden" name="ordem" value={filtros.ordem} />}
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium" htmlFor="busca">
                  Buscar
                </label>
                <Input
                  id="busca"
                  name="busca"
                  placeholder="Contrato, recibo, cliente, protocolo ou CPF"
                  defaultValue={filtros.busca ?? ""}
                  className="w-72"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium">Status</label>
                <Select name="status" defaultValue={filtros.status ?? "todos"}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    {STATUS_OPCOES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium">Tipo</label>
                <Select name="tipo" defaultValue={filtros.tipo ?? "todos"}>
                  <SelectTrigger className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    {TIPOS_CASO.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TIPO_CASO_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium">Prioridade</label>
                <Select name="prioridade" defaultValue={filtros.prioridade ?? "todas"}>
                  <SelectTrigger className="w-36" data-testid="filtro-prioridade">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas</SelectItem>
                    {PRIORIDADES_DESC.map((p) => (
                      <SelectItem key={p.slug} value={p.slug}>
                        {p.nome}
                      </SelectItem>
                    ))}
                    <SelectItem value="sem">{SEM_GRAU}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <FiltroFilialVendedor
                candidatos={candidatosVendedor}
                filialInicial={filtros.filial}
                vendedorInicial={filtros.vendedor}
                mostrarFiltroFilial={mostrarFiltroFilial}
                filialFixa={filialUsuario}
                filiais={FILIAL_OPCOES}
              />

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium">Aberto entre</label>
                <DateRangePicker
                  nomeInicio="dataInicio"
                  nomeFim="dataFim"
                  valorInicialInicio={filtros.dataInicio}
                  valorInicialFim={filtros.dataFim}
                />
              </div>

              {ehAdmMaster && (
                <div className="flex items-center gap-2">
                  <Checkbox id="mostrarTeste" name="mostrarTeste" value="1" defaultChecked={filtros.mostrarTeste} />
                  <Label htmlFor="mostrarTeste" className="text-sm font-normal">
                    Mostrar casos de teste
                  </Label>
                </div>
              )}

              <Button type="submit" variant="outline">
                Filtrar
              </Button>

              {temFiltroAtivo && (
                <Button asChild variant="ghost">
                  <Link href="/casos">
                    <Trash2 /> Limpar filtros
                  </Link>
                </Button>
              )}
            </div>
            {extras.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="filtros-extras">
                <span className="text-muted-foreground">Aplicado também:</span>
                {extras.map((x) => (
                  <span key={x.rotulo} className="bg-muted inline-flex items-center gap-1 rounded-md px-2 py-0.5">
                    {x.rotulo}
                    <Link href={urlCasos(filtros, x.tirar)} aria-label={`Tirar filtro: ${x.rotulo}`} className="text-muted-foreground hover:text-foreground">
                      <X className="size-3.5" />
                    </Link>
                  </span>
                ))}
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <BarraStatus contagem={contagem} filtros={filtros} />

      <Card>
        <CardContent className="flex flex-col gap-2 overflow-x-auto">
          <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs" data-testid="ordem-lista">
            <span>
              {filtros.ordem ? (
                <>
                  Ordenado por {ROTULO_ORDEM[filtros.ordem]} ·{" "}
                  <Link href={urlCasos(filtros, { ordem: undefined })} className="text-primary hover:underline" data-testid="ordem-padrao">
                    Ordem padrão
                  </Link>
                </>
              ) : (
                "Ordenado por prioridade · não resolvidos primeiro"
              )}
            </span>
            {total > 0 && (
              <span data-testid="intervalo-lista">
                {primeiraLinha}–{ultimaLinha} de {total.toLocaleString("pt-BR")}
              </span>
            )}
          </div>
          {casos.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {filtros.mostrarTeste ? "Nenhum caso de teste encontrado." : "Nenhum caso encontrado."}
              {pagina > 1 && (
                <>
                  {" "}
                  <Link href={urlCasos(filtros, { pagina: 1 })} className="text-primary hover:underline">
                    Voltar à primeira página
                  </Link>
                </>
              )}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-left">
                  <th className="py-2 pr-4 font-medium">Protocolo</th>
                  <th className="py-2 pr-4 font-medium">Tipo</th>
                  <th className="py-2 pr-4 font-medium">Cliente</th>
                  <th className="py-2 pr-4 font-medium">Dono</th>
                  <th className="py-2 pr-4 font-medium">Contrato de origem</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium" aria-sort={filtros.ordem === "prioridade" ? "descending" : "none"}>
                    <Link
                      href={urlCasos(filtros, { ordem: filtros.ordem === "prioridade" ? undefined : "prioridade" })}
                      className="hover:text-foreground inline-flex items-center gap-1"
                      data-testid="ordenar-prioridade"
                      title={filtros.ordem === "prioridade" ? "Voltar à ordem padrão" : "Ordenar por prioridade (Urgente primeiro)"}
                    >
                      Prioridade
                      <ArrowDown className={filtros.ordem === "prioridade" ? "size-3.5" : "size-3.5 opacity-30"} />
                    </Link>
                  </th>
                  <th className="py-2 pr-4 font-medium">Prazo de vigência</th>
                </tr>
              </thead>
              <tbody>
                {casos.map((c, i) => (
                  <Fragment key={c.id}>
                  {i === indiceDivisoria && (
                    <tr data-testid="divisoria-resolvidos" aria-hidden>
                      <td colSpan={8} className="text-muted-foreground pt-4 pb-1 text-xs font-medium tracking-wide uppercase">
                        Resolvidos
                      </td>
                    </tr>
                  )}
                  <tr className="border-b last:border-0 hover:bg-accent/50" data-testid="linha-caso" data-status={c.status_atual}>
                    <td className="py-2 pr-4">
                      <div className="flex items-center gap-2">
                        <Link href={`/casos/${c.id}`} className="font-medium hover:underline">
                          #{c.protocolo}
                        </Link>
                        {c.caso_teste && <Badge variant="outline">Teste</Badge>}
                      </div>
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex flex-col">
                        <span>{TIPO_CASO_LABELS[c.tipo_caso]}</span>
                        {c.subtipo_recadastro && (
                          <span className="text-muted-foreground text-xs">
                            {SUBTIPO_RECADASTRO_LABELS[c.subtipo_recadastro]}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 pr-4">{c.cliente_nome}</td>
                    <td className="py-2 pr-4">{c.donoNome}</td>
                    <td className="py-2 pr-4">{c.contrato_origem ?? "—"}</td>
                    <td className="py-2 pr-4">
                      <Badge className={STATUS_BADGE_CLASSES[c.status_atual]}>{STATUS_LABELS[c.status_atual]}</Badge>
                    </td>
                    <td className="py-2 pr-4">
                      <BadgePrioridade grau={c.prioridade} />
                    </td>
                    <td className="py-2 pr-4">
                      <PrazoVigencia
                        prazoVigencia={c.prazo_vigencia}
                        statusAtual={c.status_atual}
                        resolvidoEm={c.resolvidoEm}
                      />
                    </td>
                  </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
          {totalPaginas > 1 && (
            <nav className="flex items-center justify-end gap-2 pt-2 text-sm" aria-label="Páginas" data-testid="paginacao">
              {pagina > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={urlCasos(filtros, { pagina: pagina - 1 })}>Anterior</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Anterior
                </Button>
              )}
              <span className="text-muted-foreground">
                Página {pagina} de {totalPaginas}
              </span>
              {pagina < totalPaginas ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={urlCasos(filtros, { pagina: pagina + 1 })} data-testid="proxima-pagina">
                    Próxima
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Próxima
                </Button>
              )}
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
