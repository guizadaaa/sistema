import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, FileSpreadsheet, FileText } from "lucide-react";

import { requireCurrentUser } from "@/lib/auth/current-user";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { GavetaFiltros } from "@/components/gaveta-filtros";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PrazoVigencia } from "@/components/prazo-vigencia";
import { StatTile } from "@/components/stat-tile";
import { formatarDias, formatarMoeda } from "@/lib/formatacao";
import { FILIAL_LABELS, QUEM_PAGA_LABELS, STATUS_LABELS, TIPO_CASO_LABELS } from "@/lib/labels";
import { carregarMetricasPainel, listarVendedoresParaFiltro, STATUS_ORDEM } from "@/lib/painel/metricas";
import { carregarUsoArmazenamento } from "@/lib/painel/uso-armazenamento";
import { STATUS_BADGE_CLASSES } from "@/lib/status-colors";
import { TIPOS_CASO } from "@/lib/validation/caso";
import type { FilialCvc } from "@/lib/supabase/types";

import { FILIAL_OPCOES, isFilialCvc } from "../casos/casos-lista";
import { UsoSupabase } from "./uso-supabase";

const STATUS_MARCOS = STATUS_ORDEM.filter((s) => s !== "inicial");

export default async function PainelPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const usuario = await requireCurrentUser();

  // Painel de Gestão é para quem gerencia operação (gerente e admin) — o
  // vendedor já tem o Dashboard com o recorte que importa pra ele.
  if (usuario.perfil === "vendedor") {
    redirect("/");
  }

  const sp = await searchParams;
  const mostrarFiltroFilial = usuario.perfil === "adm" || usuario.perfil === "adm_master";
  const ehAdmMaster = usuario.perfil === "adm_master";
  const filial: FilialCvc | undefined =
    mostrarFiltroFilial && typeof sp.filial === "string" && isFilialCvc(sp.filial) ? sp.filial : undefined;
  const vendedorId = typeof sp.vendedorId === "string" && sp.vendedorId !== "todos" ? sp.vendedorId : undefined;
  const dataInicio = typeof sp.dataInicio === "string" ? sp.dataInicio : undefined;
  const dataFim = typeof sp.dataFim === "string" ? sp.dataFim : undefined;
  const mostrarTeste = ehAdmMaster && sp.mostrarTeste === "1";

  const [metricas, vendedoresDisponiveis, uso] = await Promise.all([
    carregarMetricasPainel({ filial, vendedorId, dataInicio, dataFim, mostrarTeste }),
    listarVendedoresParaFiltro(filial),
    ehAdmMaster ? carregarUsoArmazenamento() : Promise.resolve(null),
  ]);

  const queryStringExportacao = new URLSearchParams({
    ...(filial ? { filial } : {}),
    ...(vendedorId ? { vendedorId } : {}),
    ...(dataInicio ? { dataInicio } : {}),
    ...(dataFim ? { dataFim } : {}),
  }).toString();
  const statusComCasosTeste = STATUS_ORDEM.filter((s) => (metricas.metricasTeste?.porStatus[s] ?? 0) > 0);
  const tiposOrdenados = [...TIPOS_CASO].sort((a, b) => metricas.porTipo[b] - metricas.porTipo[a]);

  const filtrosAplicados = [filial, vendedorId, dataInicio || dataFim, mostrarTeste].filter(Boolean).length;
  /** Filtros: inline de 768 px para cima e na gaveta no celular (ids com sufixo). */
  const formulario = (sufixo: "tela" | "celular") => (
          <form method="get" className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end" data-testid={`form-filtros-${sufixo}`}>
            {mostrarFiltroFilial && (
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium">Filial</label>
                <Select name="filial" defaultValue={filial ?? "todas"}>
                  <SelectTrigger className="w-full md:w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas</SelectItem>
                    {FILIAL_OPCOES.map((f) => (
                      <SelectItem key={f} value={f}>
                        {FILIAL_LABELS[f]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium">Vendedor</label>
              <Select name="vendedorId" defaultValue={vendedorId ?? "todos"}>
                <SelectTrigger className="w-full md:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {vendedoresDisponiveis.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium">Aberto entre</label>
              {/* Seletor de período (o <input type="date"> vazio aparecia em branco no celular). */}
              <DateRangePicker
                nomeInicio="dataInicio"
                nomeFim="dataFim"
                valorInicialInicio={dataInicio}
                valorInicialFim={dataFim}
                className="w-full md:w-auto"
              />
            </div>

            {ehAdmMaster && (
              <div className="flex items-center gap-2">
                <Checkbox id={`mostrarTeste-${sufixo}`} name="mostrarTeste" value="1" defaultChecked={mostrarTeste} />
                <Label htmlFor={`mostrarTeste-${sufixo}`} className="text-sm font-normal">
                  Mostrar casos de teste
                </Label>
              </div>
            )}

            <Button type="submit" variant={sufixo === "celular" ? "default" : "outline"} className="max-md:h-11">
              Filtrar
            </Button>
          </form>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Painel de Gestão</h1>
        {uso && <UsoSupabase bancoBytes={uso.bancoBytes} arquivosBytes={uso.arquivosBytes} />}
      </div>

      <div className="md:hidden">
        <GavetaFiltros quantidade={filtrosAplicados}>{formulario("celular")}</GavetaFiltros>
      </div>
      <Card className="hidden md:flex">
        <CardContent>
          {formulario("tela")}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap [&>*]:max-sm:h-11">
        <Button asChild variant="outline" size="sm">
          <a href={`/painel/exportar/pdf?${queryStringExportacao}`}>
            <FileText /> Exportar PDF
          </a>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={`/painel/exportar/excel?${queryStringExportacao}`}>
            <FileSpreadsheet /> Exportar Excel
          </a>
        </Button>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Casos por status</CardTitle>
            <CardDescription>Total: {metricas.total}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            {metricas.total === 0 ? (
              <p className="text-muted-foreground text-sm">Nenhum caso encontrado.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {STATUS_ORDEM.map((status) => (
                  <li key={status} className="flex items-center justify-between text-sm">
                    <Badge className={STATUS_BADGE_CLASSES[status]}>{STATUS_LABELS[status]}</Badge>
                    <span className="font-medium">{metricas.porStatus[status]}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <StatTile titulo="Total de protocolos" valor={metricas.total} className="flex-1" />
          <StatTile titulo="Prazo vencido" valor={metricas.prazoVencidos} tom="destructive" className="flex-1" />
          <StatTile titulo="Vencendo em breve" valor={metricas.prazoVencendo} tom="atencao" className="flex-1" />
        </div>
      </div>

      {metricas.metricasTeste && (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Casos de teste
              <Badge variant="outline">Teste</Badge>
            </CardTitle>
            <CardDescription>
              Total: {metricas.metricasTeste.total} — nunca somados às métricas reais acima.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {metricas.metricasTeste.total === 0 ? (
              <p className="text-muted-foreground text-sm">Nenhum caso de teste encontrado no recorte atual.</p>
            ) : (
              <>
                <ul className="flex flex-col gap-2">
                  {statusComCasosTeste.map((status) => (
                    <li key={status} className="flex items-center justify-between text-sm">
                      <Badge className={STATUS_BADGE_CLASSES[status]}>{STATUS_LABELS[status]}</Badge>
                      <span className="font-medium">{metricas.metricasTeste?.porStatus[status]}</span>
                    </li>
                  ))}
                </ul>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <StatTile titulo="Prazo vencido (teste)" valor={metricas.metricasTeste.prazoVencidos} tom="destructive" />
                  <StatTile titulo="Vencendo em breve (teste)" valor={metricas.metricasTeste.prazoVencendo} tom="atencao" />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Tipos de caso mais comuns</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {metricas.total === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhum caso encontrado.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-x-12 gap-y-2 sm:grid-cols-2">
              {tiposOrdenados.map((tipo) => (
                <li key={tipo} className="flex items-center justify-between gap-4 text-sm">
                  <span>{TIPO_CASO_LABELS[tipo]}</span>
                  <span className="font-medium">{metricas.porTipo[tipo]}</span>
                </li>
              ))}
            </ul>
          )}

          {metricas.tipoMaisComumPorFilial.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Por loja</h3>
              <div className="max-w-full overflow-x-auto" data-rolagem-interna>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-muted-foreground border-b text-left">
                      <th className="py-2 pr-4 font-medium">Filial</th>
                      <th className="py-2 pr-4 font-medium">Tipo mais comum</th>
                      <th className="py-2 pr-4 font-medium">Quantidade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricas.tipoMaisComumPorFilial.map((f) => (
                      <tr key={f.filial} className="border-b last:border-0">
                        <td className="py-2 pr-4">{FILIAL_LABELS[f.filial]}</td>
                        <td className="py-2 pr-4">{TIPO_CASO_LABELS[f.tipo]}</td>
                        <td className="py-2 pr-4">{f.quantidade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {metricas.tipoMaisComumPorVendedor.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Por vendedor</h3>
              <div className="max-w-full overflow-x-auto" data-rolagem-interna>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-muted-foreground border-b text-left">
                      <th className="py-2 pr-4 font-medium">Vendedor</th>
                      <th className="py-2 pr-4 font-medium">Tipo mais comum</th>
                      <th className="py-2 pr-4 font-medium">Total de casos</th>
                      <th className="py-2 pr-4 font-medium">Extrato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricas.tipoMaisComumPorVendedor.map((v) => (
                      <tr key={v.vendedorId} className="border-b last:border-0">
                        <td className="py-2 pr-4">{v.vendedorNome}</td>
                        <td className="py-2 pr-4">{TIPO_CASO_LABELS[v.tipo]}</td>
                        <td className="py-2 pr-4">{v.totalCasos}</td>
                        <td className="flex items-center gap-1 py-2 pr-4">
                          <a
                            href={`/painel/extrato-vendedor/${v.vendedorId}`}
                            className="text-muted-foreground hover:bg-accent hover:text-foreground inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm"
                          >
                            <Download className="size-3.5" /> PDF
                          </a>
                          <a
                            href={`/painel/extrato-vendedor/${v.vendedorId}/excel`}
                            className="text-muted-foreground hover:bg-accent hover:text-foreground inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm"
                          >
                            <Download className="size-3.5" /> Excel
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tempo médio por etapa</CardTitle>
          <CardDescription>Dias corridos desde a abertura do caso até alcançar cada status pela primeira vez</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {metricas.total === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhum caso encontrado.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
              {STATUS_MARCOS.map((status) => (
                <li key={status} className="flex items-center justify-between gap-4 text-sm">
                  <span className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">Até</span>
                    <Badge className={STATUS_BADGE_CLASSES[status]}>{STATUS_LABELS[status]}</Badge>
                  </span>
                  <span className="font-medium">{formatarDias(metricas.tempoMedioPorStatus[status])}</span>
                </li>
              ))}
            </ul>
          )}

          {metricas.tempoMedioPorStatusPorFilial.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Por loja</h3>
              <div className="max-w-full overflow-x-auto" data-rolagem-interna>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-muted-foreground border-b text-left">
                      <th className="py-2 pr-4 font-medium">Filial</th>
                      {STATUS_MARCOS.map((status) => (
                        <th key={status} className="py-2 pr-4 font-medium">
                          Até {STATUS_LABELS[status]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {metricas.tempoMedioPorStatusPorFilial.map((f) => (
                      <tr key={f.filial} className="border-b last:border-0">
                        <td className="py-2 pr-4">{FILIAL_LABELS[f.filial]}</td>
                        {STATUS_MARCOS.map((status) => (
                          <td key={status} className="py-2 pr-4">
                            {formatarDias(f.porStatus[status])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {metricas.tempoMedioPorStatusPorVendedor.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Por vendedor</h3>
              <div className="overflow-x-auto">
                <div className="max-w-full overflow-x-auto" data-rolagem-interna>
                  <table className="w-full min-w-[640px] table-fixed text-sm">
                    <colgroup>
                      <col className="w-40" />
                      {STATUS_MARCOS.map((status) => (
                        <col key={status} className="w-24" />
                      ))}
                    </colgroup>
                    <thead>
                      <tr className="text-muted-foreground border-b text-left">
                        <th className="py-2 pr-4 font-medium">Vendedor</th>
                        {STATUS_MARCOS.map((status) => (
                          <th key={status} className="py-2 pr-4 font-medium">
                            <span className="flex items-center gap-1.5">
                              <span>Até</span>
                              <Badge className={STATUS_BADGE_CLASSES[status]}>{STATUS_LABELS[status]}</Badge>
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {metricas.tempoMedioPorStatusPorVendedor.map((v) => (
                        <tr key={v.vendedorId} className="border-b last:border-0">
                          <td className="truncate py-2 pr-4">{v.vendedorNome}</td>
                          {STATUS_MARCOS.map((status) => (
                            <td key={status} className="py-2 pr-4">
                              {formatarDias(v.porStatus[status])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Casos que precisam de atenção</CardTitle>
          <CardDescription>Prazo de vigência vencido ou vencendo nos próximos dias</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {metricas.casosAtencaoPrazo.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhum caso com prazo vencido ou vencendo.</p>
          ) : (
            <div className="max-w-full overflow-x-auto" data-rolagem-interna>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="py-2 pr-4 font-medium">Protocolo</th>
                    <th className="py-2 pr-4 font-medium">Cliente</th>
                    <th className="py-2 pr-4 font-medium">Vendedor</th>
                    <th className="py-2 pr-4 font-medium">Prazo de vigência</th>
                  </tr>
                </thead>
                <tbody>
                  {metricas.casosAtencaoPrazo.map((c) => (
                    <tr key={c.id} className="border-b last:border-0 hover:bg-accent/50">
                      <td className="py-2 pr-4">
                        <Link href={`/casos/${c.id}`} className="font-medium hover:underline">
                          #{c.protocolo}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">{c.clienteNome}</td>
                      <td className="py-2 pr-4">{c.vendedorNome}</td>
                      <td className="py-2 pr-4">
                        <PrazoVigencia prazoVigencia={c.prazoVigencia} statusAtual={c.statusAtual} resolvidoEm={c.resolvidoEm} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Multa total</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <span className="text-3xl font-semibold">{formatarMoeda(metricas.multaTotal)}</span>
            <ul className="flex flex-col gap-2 text-sm">
              {(Object.keys(metricas.multaPorQuemPaga) as (keyof typeof metricas.multaPorQuemPaga)[]).map((quemPaga) => (
                <li key={quemPaga} className="flex items-center justify-between">
                  <span className="text-muted-foreground">Paga pelo {QUEM_PAGA_LABELS[quemPaga].toLowerCase()}</span>
                  <span className="font-medium">{formatarMoeda(metricas.multaPorQuemPaga[quemPaga])}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Taxas de remarcação</CardTitle>
            <CardDescription>Natureza diferente de multa contratual — custo real de remarcações com custo</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm">
              <li className="flex items-center justify-between">
                <span className="text-muted-foreground">Taxas</span>
                <span className="font-medium">{formatarMoeda(metricas.taxasRemarcacao.taxas)}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-muted-foreground">Diferença tarifária</span>
                <span className="font-medium">{formatarMoeda(metricas.taxasRemarcacao.diferencaTarifaria)}</span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
