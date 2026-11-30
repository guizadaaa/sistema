"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Copy, Download, MessageCircle, MessageSquareText } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { dataBr, filtrosParaQuery, linkFastzap, telefoneNacional, montarMensagem, tempoDesde, type FiltrosBase } from "@/lib/clientes/base-util";
import type { ClienteBase, CompraCliente, ModeloMensagem } from "@/lib/clientes/base";
import { formatarMoeda } from "@/lib/formatacao";
import type { CategoriaVendedor } from "@/lib/supabase/types";

import { EVENTO_CAMPANHA } from "./filtros-base";
import { ProdutosIcones, ServicosIcones } from "./icones-viagem";

export type AcoesLista = {
  buscarComprasCliente: (id: string) => Promise<{ compras?: CompraCliente[]; error?: string }>;
};

const moeda = (v: number | string | null | undefined) => (v === null || v === undefined ? "—" : formatarMoeda(Number(v)));

/** Compra só da conferência: o bot ainda não coletou valor/destino. */
function NaoColetado({ oque }: { oque: "valor" | "destino" }) {
  return <span className="text-muted-foreground italic">{oque} não coletado</span>;
}

/** Nome do vendedor da venda; ex-vendedor (nome do Systur) e site com etiqueta cinza. */
export function Vendedor({ nome, categoria }: { nome: string | null; categoria: CategoriaVendedor }) {
  if (!nome) return <>—</>;
  return (
    <>
      {nome}
      {categoria !== "atual" && " "}
      {categoria !== "atual" && (
        <span className="text-muted-foreground text-xs" data-testid="etiqueta-vendedor">
          {categoria === "ex" ? "ex-vendedor" : "site"}
        </span>
      )}
    </>
  );
}

function Valor({ valor }: { valor: number | string | null | undefined }) {
  return valor === null || valor === undefined ? <NaoColetado oque="valor" /> : <>{formatarMoeda(Number(valor))}</>;
}

function BotaoCopiar({ texto, rotulo, children, testId }: { texto: string; rotulo: string; children?: React.ReactNode; testId?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-7 px-2"
      aria-label={rotulo}
      title={rotulo}
      data-testid={testId}
      onClick={async (e) => {
        // Dentro do cabeçalho do cartão: copiar não abre nem fecha.
        e.stopPropagation();
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 1500);
      }}
    >
      <Copy className="size-3.5" />
      {copiado ? "Copiado!" : children}
    </Button>
  );
}

function ComprasCliente({ compras }: { compras: CompraCliente[] }) {
  if (compras.length === 0) return <p className="text-muted-foreground text-sm">Nenhuma compra visível.</p>;
  return (
    <div className="overflow-x-auto">
      <div className="max-w-full overflow-x-auto" data-rolagem-interna>
        <table className="w-full text-sm" data-testid="compras">
          <thead className="text-muted-foreground text-left text-xs">
            <tr className="border-b">
              <th className="py-1 pr-3 font-medium">Compra</th>
              <th className="py-1 pr-3 font-medium">Produto</th>
              <th className="py-1 pr-3 font-medium">Destino</th>
              <th className="py-1 pr-3 font-medium">Embarque → retorno</th>
              <th className="py-1 pr-3 font-medium">Tipos</th>
              <th className="py-1 pr-3 text-right font-medium">Valor</th>
              <th className="py-1 pr-3 font-medium">Recibo</th>
              <th className="py-1 pr-3 font-medium">Vendedor</th>
              <th className="py-1 font-medium">Loja</th>
            </tr>
          </thead>
          <tbody>
            {compras.map((c) => (
              <tr key={c.reserva} className="border-b last:border-0 align-top">
                <td className="py-1.5 pr-3 whitespace-nowrap">{dataBr(c.data_confirmacao) || "—"}</td>
                <td className="py-1.5 pr-3">
                  <div className="font-medium">{c.descricao ?? c.tipo_produto ?? `Reserva ${c.reserva}`}</div>
                  <div className="text-muted-foreground text-xs">
                    {c.tipo_produto && c.descricao ? `${c.tipo_produto} · ` : ""}reserva {c.reserva}
                  </div>
                </td>
                <td className="py-1.5 pr-3">
                  {c.destino_cidade ? [c.destino_cidade, c.destino_pais].filter(Boolean).join(" · ") : <NaoColetado oque="destino" />}
                </td>
                <td className="py-1.5 pr-3 whitespace-nowrap">
                  {dataBr(c.data_viagem) || "—"}
                  {c.data_retorno && c.data_retorno !== c.data_viagem ? ` → ${dataBr(c.data_retorno)}` : ""}
                </td>
                <td className="py-1.5 pr-3">
                  <ServicosIcones tipos={c.tipos_servico} />
                </td>
                <td className="py-1.5 pr-3 text-right whitespace-nowrap">
                  <Valor valor={c.valor} />
                </td>
                <td className="py-1.5 pr-3 whitespace-nowrap">{c.recibo ?? "—"}</td>
                <td className="py-1.5 pr-3">
                  <Vendedor nome={c.vendedor} categoria={c.vendedor_categoria} />
                </td>
                <td className="py-1.5">{c.loja}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LinhaCliente({
  cliente,
  hoje,
  mostrarCompraFiltro,
  modelo,
  acoes,
  abertoInicial = false,
  comprasIniciais,
}: {
  cliente: ClienteBase;
  /** aaaa-mm-dd em São Paulo (vem do servidor, sem diferença de hidratação). */
  hoje: string;
  mostrarCompraFiltro: boolean;
  modelo?: ModeloMensagem;
  acoes: AcoesLista;
  abertoInicial?: boolean;
  comprasIniciais?: CompraCliente[];
}) {
  const [aberto, setAberto] = useState(abertoInicial);
  const [compras, setCompras] = useState<CompraCliente[] | undefined>(comprasIniciais);
  const [erro, setErro] = useState<string | undefined>();
  const [carregando, startTransition] = useTransition();

  const alternar = () => {
    const abrir = !aberto;
    setAberto(abrir);
    if (abrir && !compras) {
      startTransition(async () => {
        const r = await acoes.buscarComprasCliente(cliente.cliente_id);
        if (r.error) setErro(r.error);
        else setCompras(r.compras ?? []);
      });
    }
  };

  const mensagem =
    modelo && modelo.texto.trim()
      ? montarMensagem(modelo.texto, {
          nome: cliente.nome,
          destino: cliente.compra_destino,
          vendedor: cliente.compra_vendedor,
          data_embarque: cliente.compra_embarque,
        })
      : null;

  return (
    <li className="rounded-lg border" data-testid="cliente">
      <div className="flex flex-wrap items-start gap-3 p-3">
        <button type="button" onClick={alternar} aria-expanded={aberto} aria-label={`${aberto ? "Recolher" : "Expandir"} ${cliente.nome}`}
          className="text-muted-foreground hover:text-foreground mt-0.5">
          {aberto ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-0.5">
              <button type="button" onClick={alternar} className="font-medium hover:underline">
                {cliente.nome}
              </button>
              {/* No FastZap o vendedor cola o nome em "Novo Atendimento" (o preenchimento pela extensão está desligado). */}
              <BotaoCopiar texto={cliente.nome} rotulo={`Copiar nome ${cliente.nome}`} testId="copiar-nome" />
            </span>
            {cliente.lojas.map((l) => (
              <Badge key={l} variant="outline">
                {l}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {(cliente.telefones ?? []).length === 0 && <span className="text-muted-foreground">Sem telefone</span>}
            {(cliente.telefones ?? []).map((t) => {
              const fz = linkFastzap(cliente.nome, t.numero);
              const nacional = telefoneNacional(t.numero);
              return (
                <span key={t.numero} className="inline-flex items-center gap-0.5">
                  <span>{t.numero}</span>
                  <BotaoCopiar texto={t.numero} rotulo={`Copiar ${t.numero}`} />
                  {fz && (
                    <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-green-700 dark:text-green-400">
                      {/* Abre o FastZap numa aba só ("fastzap"); a extensão Aura Conferência preenche o novo
                          atendimento. O número também vai para a área de transferência (sem extensão: colar). */}
                      <a
                        href={fz}
                        target="fastzap"
                        aria-label={`Atender ${t.numero} no FastZap`}
                        title="Abrir no FastZap (novo atendimento já preenchido)"
                        onClick={() => {
                          if (nacional) void navigator.clipboard?.writeText(nacional).catch(() => undefined);
                        }}
                      >
                        <MessageCircle className="size-3.5" />
                      </a>
                    </Button>
                  )}
                </span>
              );
            })}
          </div>
          <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>
              <strong className="text-foreground">{cliente.qtd_viagens}</strong> {cliente.qtd_viagens === 1 ? "viagem" : "viagens"}
            </span>
            <span data-testid="total-cliente">
              Total{" "}
              {cliente.total_comprado === null ? (
                <NaoColetado oque="valor" />
              ) : (
                <>
                  <strong className="text-foreground">{moeda(cliente.total_comprado)}</strong>
                  {cliente.compras_sem_valor > 0 && (
                    <span title={`${cliente.compras_sem_valor} compra(s) ainda sem valor coletado`}> (parcial)</span>
                  )}
                </>
              )}
            </span>
            <span className="flex flex-col" data-testid="ultima-compra">
              <span>Última compra {dataBr(cliente.ultima_compra) || "—"}</span>
              {cliente.ultima_compra && tempoDesde(cliente.ultima_compra, hoje) && (
                <span className="text-xs" data-testid="tempo-desde">
                  {tempoDesde(cliente.ultima_compra, hoje)}
                </span>
              )}
            </span>
            <span>
              Próxima viagem{" "}
              {cliente.proxima_viagem ? <strong className="text-foreground">{dataBr(cliente.proxima_viagem)}</strong> : "—"}
            </span>
          </div>
          <span className="flex flex-wrap items-center gap-2">
            <ProdutosIcones produtos={cliente.produtos ?? []} />
            <ServicosIcones tipos={cliente.tipos} />
          </span>
          {mostrarCompraFiltro && (
            <p className="bg-muted/60 rounded-md px-2 py-1 text-sm" data-testid="compra-filtro">
              Compra do filtro: {cliente.compra_destino ? <strong>{cliente.compra_destino}</strong> : <NaoColetado oque="destino" />} ·
              embarque {dataBr(cliente.compra_embarque) || "—"}
              {cliente.compra_retorno ? ` → ${dataBr(cliente.compra_retorno)}` : ""} · <Valor valor={cliente.compra_valor} />
              {cliente.compra_vendedor && (
                <>
                  {" · "}
                  <Vendedor nome={cliente.compra_vendedor} categoria={cliente.compra_vendedor_categoria} />
                </>
              )}{" "}
              · {cliente.compra_loja}
            </p>
          )}
        </div>
        {mensagem && (
          <BotaoCopiar texto={mensagem} rotulo={`Copiar mensagem para ${cliente.nome}`}>
            Copiar mensagem
          </BotaoCopiar>
        )}
      </div>
      {aberto && (
        <div className="border-t px-3 py-2">
          {carregando && <p className="text-muted-foreground text-sm">Carregando compras...</p>}
          {erro && <p className="text-destructive text-sm">{erro}</p>}
          {compras && <ComprasCliente compras={compras} />}
        </div>
      )}
    </li>
  );
}

/** Modelo de mensagem da campanha (chave "recompra" ou "venda_adicional"). */
function modeloDaCampanha(modelos: ModeloMensagem[], camp: string | undefined): string | undefined {
  const chave = camp === "recompra" ? "recompra" : "venda_adicional";
  return modelos.find((m) => m.chave === chave)?.id;
}

export function ListaClientes({
  clientes,
  filtros,
  pagina,
  porPagina,
  modelos,
  acoes,
  expandido,
  hoje,
}: {
  clientes: ClienteBase[];
  filtros: FiltrosBase;
  pagina: number;
  porPagina: number;
  modelos: ModeloMensagem[];
  acoes: AcoesLista;
  /** Só para teste/visualização: cliente que já abre expandido. */
  expandido?: { clienteId: string; compras: CompraCliente[] };
  /** aaaa-mm-dd em São Paulo. */
  hoje: string;
}) {
  const [modeloId, setModeloId] = useState<string>(() => modeloDaCampanha(modelos, filtros.camp) ?? modelos[0]?.id ?? "");
  // Trocar a campanha na frase (antes do Filtrar) troca o modelo de Mensagem junto.
  useEffect(() => {
    const aoTrocar = (e: Event) => {
      const id = modeloDaCampanha(modelos, (e as CustomEvent<string>).detail);
      if (id) setModeloId(id);
    };
    window.addEventListener(EVENTO_CAMPANHA, aoTrocar);
    return () => window.removeEventListener(EVENTO_CAMPANHA, aoTrocar);
  }, [modelos]);
  const total = Number(clientes[0]?.total_clientes ?? 0);
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const modelo = modelos.find((m) => m.id === modeloId);
  // As duas campanhas sempre recortam a viagem (futura / encerrada): a
  // compra que casou é mostrada sempre.
  const temFiltro = true;

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" data-testid="resumo">
            <strong>{total.toLocaleString("pt-BR")}</strong> {total === 1 ? "cliente" : "clientes"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {modelos.length > 0 && (
              <label className="flex items-center gap-1.5 text-sm">
                <MessageSquareText className="size-4" /> Mensagem:
                <select value={modeloId} onChange={(e) => setModeloId(e.target.value)}
                  className="border-input dark:bg-input/30 h-8 rounded-md border bg-transparent px-2 text-sm" aria-label="Modelo de mensagem">
                  {modelos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.titulo}
                      {m.texto.trim() ? "" : " (sem texto)"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Button asChild variant="outline" size="sm">
              <a href={`/clientes/exportar?${filtrosParaQuery(filtros)}`} download>
                <Download className="size-4" /> Exportar CSV
              </a>
            </Button>
          </div>
        </div>

        {clientes.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nenhum cliente com esses filtros.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {clientes.map((c) => (
              <LinhaCliente
                key={c.cliente_id}
                cliente={c}
                hoje={hoje}
                mostrarCompraFiltro={temFiltro}
                modelo={modelo}
                acoes={acoes}
                abertoInicial={expandido?.clienteId === c.cliente_id}
                comprasIniciais={expandido?.clienteId === c.cliente_id ? expandido.compras : undefined}
              />
            ))}
          </ul>
        )}

        {paginas > 1 && (
          <nav className="flex items-center justify-between text-sm">
            {pagina > 1 ? (
              <Link className="hover:underline" href={`/clientes?${filtrosParaQuery(filtros, { pagina: String(pagina - 1) })}`}>
                ← Anterior
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground">
              Página {pagina} de {paginas}
            </span>
            {pagina < paginas ? (
              <Link className="hover:underline" href={`/clientes?${filtrosParaQuery(filtros, { pagina: String(pagina + 1) })}`}>
                Próxima →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </CardContent>
    </Card>
  );
}
