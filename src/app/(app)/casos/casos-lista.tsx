import { Fragment } from "react";
import Link from "next/link";
import { ArrowDown, Plus, Trash2, X } from "lucide-react";

import { BadgePrioridade } from "@/components/badge-prioridade";
import { PrazoVigencia } from "@/components/prazo-vigencia";
import { formatarDataBr } from "@/lib/formatacao";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FILIAL_LABELS, STATUS_LABELS, STATUS_LABELS_CURTOS, SUBTIPO_RECADASTRO_LABELS, TIPO_CASO_LABELS } from "@/lib/labels";
import { PRIORIDADES_DESC, rotuloFiltroPrioridade, SEM_GRAU } from "@/lib/casos/prioridade";
import { STATUS_ORDEM } from "@/lib/casos/status";
import { STATUS_BADGE_CLASSES } from "@/lib/status-colors";
import { urlCasos, type FiltrosTelaCasos } from "@/lib/casos/barra-status";
import type { ContagemStatus, PaginaCasos } from "@/lib/casos/listar";
import type { CandidatoVendedor } from "@/lib/casos/opcoes-vendedor";
import { TIPOS_CASO } from "@/lib/validation/caso";

import { BarraStatus } from "./barra-status";
import { FiltroFilialVendedor } from "./filtro-filial-vendedor";
import { GavetaFiltros } from "@/components/gaveta-filtros";
import type { FilialCvc, StatusCaso, TipoCaso } from "@/lib/supabase/types";
import { isLoja, LOJAS } from "@/lib/lojas";

/** "2026-11-03" -> "03/11". */
function dataCurta(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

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

  /** O formulário de filtros: inline (de 768 px para cima) e dentro da gaveta no celular — ids com sufixo. */
  const formulario = (sufixo: "tela" | "celular") => (
          <form method="get" className="flex flex-col gap-3" key={urlCasos(filtros)} data-testid={`form-filtros-${sufixo}`}>
            {filtros.prazo && <input type="hidden" name="prazo" value={filtros.prazo} />}
            {filtros.aberto && <input type="hidden" name="aberto" value="1" />}
            {filtros.ordem && <input type="hidden" name="ordem" value={filtros.ordem} />}
            <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium" htmlFor={`busca-${sufixo}`}>
                  Buscar
                </label>
                <Input
                  id={`busca-${sufixo}`}
                  name="busca"
                  placeholder="Contrato, recibo, cliente, protocolo ou CPF"
                  defaultValue={filtros.busca ?? ""}
                  className="w-full md:w-72"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium">Status</label>
                <Select name="status" defaultValue={filtros.status ?? "todos"}>
                  <SelectTrigger className="w-full md:w-48">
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
                  <SelectTrigger className="w-full md:w-56">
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
                  <SelectTrigger className="w-full md:w-36" data-testid="filtro-prioridade">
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
                  className="w-full md:w-auto"
                />
              </div>

              {ehAdmMaster && (
                <div className="flex items-center gap-2">
                  <Checkbox id={`mostrarTeste-${sufixo}`} name="mostrarTeste" value="1" defaultChecked={filtros.mostrarTeste} />
                  <Label htmlFor={`mostrarTeste-${sufixo}`} className="text-sm font-normal">
                    Mostrar casos de teste
                  </Label>
                </div>
              )}

              <Button type="submit" variant={sufixo === "celular" ? "default" : "outline"} className="max-md:h-11">
                Filtrar
              </Button>

              {temFiltroAtivo && (
                <Button asChild variant="ghost" className="max-md:h-11">
                  <Link href="/casos">
                    <Trash2 /> Limpar filtros
                  </Link>
                </Button>
              )}
            </div>
          </form>
  );

  // Todos os filtros aplicados (as etiquetas do celular), cada um com o "×" que o tira.
  const aplicados = ([
    filtros.busca && { rotulo: `Busca: ${filtros.busca}`, tirar: { busca: undefined } },
    filtros.status && { rotulo: `Status: ${STATUS_LABELS[filtros.status]}`, tirar: { status: undefined } },
    filtros.tipo && { rotulo: `Tipo: ${TIPO_CASO_LABELS[filtros.tipo]}`, tirar: { tipo: undefined } },
    filtros.filial && { rotulo: `Filial: ${FILIAL_LABELS[filtros.filial]}`, tirar: { filial: undefined, vendedor: undefined } },
    filtros.vendedor && {
      rotulo: `Vendedor: ${candidatosVendedor.find((v) => v.id === filtros.vendedor)?.nome ?? "—"}`,
      tirar: { vendedor: undefined },
    },
    (filtros.dataInicio || filtros.dataFim) && {
      rotulo: `Aberto ${[filtros.dataInicio && `de ${dataCurta(filtros.dataInicio)}`, filtros.dataFim && `até ${dataCurta(filtros.dataFim)}`].filter(Boolean).join(" ")}`,
      tirar: { dataInicio: undefined, dataFim: undefined },
    },
    filtros.mostrarTeste && { rotulo: "Casos de teste", tirar: { mostrarTeste: undefined } },
    ...extras,
  ] as (Extra | false | undefined | "")[]).filter((x): x is Extra => Boolean(x));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Acompanhar Casos</h1>
        <Button asChild className="max-md:h-11">
          <Link href="/casos/novo">
            <Plus /> Adicionar caso
          </Link>
        </Button>
      </div>

      {/* Celular: "Filtros (N)" abre a gaveta; os filtros aplicados viram etiquetas. */}
      <div className="flex flex-col gap-2 md:hidden">
        <GavetaFiltros quantidade={aplicados.length}>{formulario("celular")}</GavetaFiltros>
        {aplicados.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-sm" data-testid="filtros-aplicados">
            {aplicados.map((x) => (
              <span key={x.rotulo} className="bg-muted inline-flex min-h-8 items-center gap-1 rounded-md pl-2 text-xs">
                {x.rotulo}
                <Link href={urlCasos(filtros, x.tirar)} aria-label={`Tirar filtro: ${x.rotulo}`} className="text-muted-foreground hover:text-foreground flex size-8 items-center justify-center">
                  <X className="size-3.5" />
                </Link>
              </span>
            ))}
          </div>
        )}
      </div>

      <Card className="hidden md:flex">
        <CardContent className="flex flex-col gap-3">
          {formulario("tela")}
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
            <>
            {/* Celular: um cartão por caso, inteiro clicável. */}
            <ul className="flex flex-col gap-2 md:hidden" data-testid="cartoes-casos">
              {casos.map((c, i) => (
                <Fragment key={c.id}>
                  {i === indiceDivisoria && (
                    <li className="text-muted-foreground pt-2 text-xs font-medium tracking-wide uppercase" data-testid="divisoria-resolvidos-celular">
                      Resolvidos
                    </li>
                  )}
                  <li>
                    <Link
                      href={`/casos/${c.id}`}
                      className="hover:bg-accent/50 flex flex-col gap-1.5 rounded-lg border p-3"
                      data-testid="cartao-caso"
                      data-status={c.status_atual}
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold">#{c.protocolo}</span>
                        <BadgePrioridade grau={c.prioridade} />
                        <Badge className={STATUS_BADGE_CLASSES[c.status_atual]} title={STATUS_LABELS[c.status_atual]}>
                          {STATUS_LABELS_CURTOS[c.status_atual]}
                        </Badge>
                        {c.caso_teste && <Badge variant="outline">Teste</Badge>}
                      </span>
                      <span className="text-base font-medium break-words">{c.cliente_nome}</span>
                      <span className="text-muted-foreground text-xs">
                        {TIPO_CASO_LABELS[c.tipo_caso]}
                        {c.subtipo_recadastro && ` · ${SUBTIPO_RECADASTRO_LABELS[c.subtipo_recadastro]}`} · {c.donoNome} · {c.filial}
                      </span>
                      <span className="grid grid-cols-2 gap-2 text-xs" data-testid="datas-cartao">
                        <span className="flex flex-col gap-0.5">
                          <span className="text-muted-foreground">Embarque</span>
                          <span className="text-sm font-medium">{c.data_embarque ? formatarDataBr(c.data_embarque) : "—"}</span>
                        </span>
                        <span className="flex flex-col gap-0.5">
                          <span className="text-muted-foreground">Prazo de vigência</span>
                          <PrazoVigencia
                            prazoVigencia={c.prazo_vigencia}
                            statusAtual={c.status_atual}
                            resolvidoEm={c.resolvidoEm}
                            tipoCaso={c.tipo_caso}
                          />
                        </span>
                      </span>
                    </Link>
                  </li>
                </Fragment>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block" data-rolagem-interna>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-left">
                  <th className="py-2 pr-4 font-medium">Protocolo</th>
                  <th className="py-2 pr-4 font-medium">Tipo</th>
                  <th className="py-2 pr-4 font-medium">Cliente</th>
                  <th className="hidden py-2 pr-4 font-medium xl:table-cell">Dono</th>
                  <th className="hidden py-2 pr-4 font-medium xl:table-cell">Contrato de origem</th>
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
                  <th className="hidden py-2 pr-4 font-medium xl:table-cell">Embarque</th>
                  <th className="py-2 pr-4 font-medium">Prazo de vigência</th>
                </tr>
              </thead>
              <tbody>
                {casos.map((c, i) => (
                  <Fragment key={c.id}>
                  {i === indiceDivisoria && (
                    <tr data-testid="divisoria-resolvidos" aria-hidden>
                      <td colSpan={9} className="text-muted-foreground pt-4 pb-1 text-xs font-medium tracking-wide uppercase">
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
                    <td className="hidden py-2 pr-4 xl:table-cell">{c.donoNome}</td>
                    <td className="hidden py-2 pr-4 xl:table-cell">{c.contrato_origem ?? "—"}</td>
                    <td className="py-2 pr-4">
                      <Badge className={STATUS_BADGE_CLASSES[c.status_atual]}>{STATUS_LABELS[c.status_atual]}</Badge>
                    </td>
                    <td className="py-2 pr-4">
                      <BadgePrioridade grau={c.prioridade} />
                    </td>
                    <td className="hidden py-2 pr-4 whitespace-nowrap xl:table-cell" data-testid="celula-embarque">
                      {c.data_embarque ? formatarDataBr(c.data_embarque) : "—"}
                    </td>
                    <td className="py-2 pr-4">
                      <PrazoVigencia
                        prazoVigencia={c.prazo_vigencia}
                        statusAtual={c.status_atual}
                        resolvidoEm={c.resolvidoEm}
                        tipoCaso={c.tipo_caso}
                      />
                    </td>
                  </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
            </div>
            </>
          )}
          {totalPaginas > 1 && (
            <nav className="flex items-center justify-between gap-2 pt-2 text-sm md:justify-end [&_a]:max-md:h-11 [&_button]:max-md:h-11" aria-label="Páginas" data-testid="paginacao">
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
