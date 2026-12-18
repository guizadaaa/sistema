import { BadgePrioridade } from "@/components/badge-prioridade";
import { PrazoVigencia } from "@/components/prazo-vigencia";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DetalheCaso } from "@/lib/casos/detalhe";
import {
  FILIAL_LABELS,
  MOTIVO_LABELS,
  QUEM_PAGA_LABELS,
  STATUS_LABELS,
  SUBTIPO_RECADASTRO_LABELS,
  TIPO_CASO_LABELS,
} from "@/lib/labels";
import { descricaoTempoPorSituacao, desfechoSugerido, tempoPorSituacao } from "@/lib/casos/pendencias";
import { STATUS_BADGE_CLASSES } from "@/lib/status-colors";

import { AnexosSecao } from "./anexos-secao";
import { EmbarqueAcoes } from "./embarque-acoes";
import { HistoricoEmbarque } from "./historico-embarque";
import { HistoricoPrazo } from "./historico-prazo";
import { HistoricoPrioridade } from "./historico-prioridade";
import { PrazoAcoes } from "./prazo-acoes";
import { PrioridadeAcoes } from "./prioridade-acoes";
import { RecibosRecadastradosSecao } from "./recibos-recadastrados-secao";
import { CasoTesteAcoes } from "./caso-teste-acoes";
import { ComplementosSecao } from "./complementos-secao";
import { ContratosAdicionaisSecao } from "./contratos-adicionais-secao";
import { DesfechoForm } from "./desfecho-form";
import { DesfechosSecao } from "./desfechos-secao";
import { ImplicacaoForm } from "./implicacao-form";
import { StatusAcoes } from "./status-acoes";
import { Timeline } from "./timeline";

function formatarData(data: string) {
  return new Date(`${data}T00:00:00`).toLocaleDateString("pt-BR");
}

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function CasoDetalhe({
  detalhe,
  podeConduzirFluxo,
  podeAvancarStatus,
  ehAdmin,
  ehAdmMaster,
  usuarioId,
  podeGerenciarCaso,
  podeAlterarEmbarque,
}: {
  detalhe: DetalheCaso;
  /** Desfecho e implicações: admin ou gerente com delegação. */
  podeConduzirFluxo: boolean;
  /** Avançar status: admin, gerente da filial (sem exigir delegação) ou vendedor dono do caso. */
  podeAvancarStatus: boolean;
  ehAdmin: boolean;
  ehAdmMaster: boolean;
  usuarioId: string;
  /** Admin ou gerente da filial do caso: altera a prioridade e edita comentário de qualquer anexo. */
  podeGerenciarCaso: boolean;
  /** Admin, gerente da filial ou vendedor dono: adiciona/altera a data de embarque. */
  podeAlterarEmbarque: boolean;
}) {
  const {
    caso,
    imagensDescricao,
    donoNome,
    criadoPorNome,
    historico,
    historicoPrioridade,
    historicoPrazo,
    historicoEmbarque,
    pendencias,
    anexos,
    contratosAdicionais,
    recibosRecadastrados,
    complementos,
    desfechos,
    implicacao,
  } = detalhe;

  const ultimaEntrada = historico.at(-1);
  const resolvidoEm = caso.status_atual === "resolvido" ? (ultimaEntrada?.entrou_em ?? null) : null;
  const tempo = tempoPorSituacao(historico);
  const ehCancelamento = caso.tipo_caso === "cancelamento";

  // Resolvido saindo de Pendente cliente com "recusou"/"não respondeu": o
  // formulário de desfecho já vem com o desfecho correspondente.
  const ultimaPendenciaCliente = pendencias.filter((p) => p.tipo === "cliente").at(-1);
  const resolveuSaindoDoCliente =
    resolvidoEm !== null &&
    ultimaPendenciaCliente?.fim != null &&
    Math.abs(Date.parse(ultimaPendenciaCliente.fim) - Date.parse(resolvidoEm)) < 1000;
  const tipoDesfechoSugerido =
    resolveuSaindoDoCliente && !desfechos.some((d) => !d.substituido_por && !d.cancelado_em)
      ? desfechoSugerido(ultimaPendenciaCliente?.resultado)
      : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Protocolo #{caso.protocolo}</h1>
        <Badge className={STATUS_BADGE_CLASSES[caso.status_atual]}>{STATUS_LABELS[caso.status_atual]}</Badge>
        <span className="flex items-center gap-2" data-testid="prioridade-caso">
          <span className="text-muted-foreground text-sm">Prioridade</span>
          <BadgePrioridade grau={caso.prioridade} />
          {podeGerenciarCaso && <PrioridadeAcoes casoId={caso.id} grau={caso.prioridade} />}
        </span>
        {caso.caso_teste && <Badge variant="outline">Caso de teste</Badge>}
        {ehAdmMaster && <CasoTesteAcoes casoId={caso.id} casoTeste={caso.caso_teste} />}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dados do caso</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Tipo</dt>
              <dd>{TIPO_CASO_LABELS[caso.tipo_caso]}</dd>

              {caso.subtipo_recadastro && (
                <>
                  <dt className="text-muted-foreground">Subtipo</dt>
                  <dd>{SUBTIPO_RECADASTRO_LABELS[caso.subtipo_recadastro]}</dd>
                </>
              )}

              <dt className="text-muted-foreground">Filial</dt>
              <dd>{FILIAL_LABELS[caso.filial]}</dd>

              <dt className="text-muted-foreground">Dono do caso</dt>
              <dd>{donoNome}</dd>

              <dt className="text-muted-foreground">Registrado por</dt>
              <dd>{criadoPorNome}</dd>

              <dt className="text-muted-foreground">{ehCancelamento ? "Contrato original (cancelado)" : "Contrato"}</dt>
              <dd data-testid="contrato-principal">{caso.contrato_numero ?? "—"}</dd>

              {ehCancelamento && (
                <>
                  <dt className="text-muted-foreground">Novo contrato</dt>
                  <dd data-testid="contrato-novo">{caso.contrato_novo ?? "—"}</dd>
                </>
              )}

              {caso.contrato_origem && (
                <>
                  <dt className="text-muted-foreground">Contrato de origem</dt>
                  <dd>{caso.contrato_origem}</dd>
                </>
              )}

              <dt className="text-muted-foreground">Cliente</dt>
              <dd>{caso.cliente_nome}</dd>

              <dt className="text-muted-foreground">CPF</dt>
              <dd>{caso.cliente_cpf}</dd>

              <dt className="text-muted-foreground">Data de embarque</dt>
              <dd className="flex flex-wrap items-start gap-2">
                <span data-testid="data-embarque">{caso.data_embarque ? formatarData(caso.data_embarque) : "—"}</span>
                {podeAlterarEmbarque && caso.tipo_caso !== "credipax" && (
                  <EmbarqueAcoes casoId={caso.id} dataEmbarque={caso.data_embarque} />
                )}
              </dd>

              <dt className="text-muted-foreground">Prazo de vigência</dt>
              <dd className="flex flex-wrap items-start gap-2" data-testid="prazo-detalhe">
                <PrazoVigencia
                  prazoVigencia={caso.prazo_vigencia}
                  statusAtual={caso.status_atual}
                  resolvidoEm={resolvidoEm}
                  tipoCaso={caso.tipo_caso}
                />
                {podeGerenciarCaso && caso.prazo_vigencia && caso.tipo_caso !== "credipax" && (
                  <PrazoAcoes casoId={caso.id} prazo={caso.prazo_vigencia} />
                )}
              </dd>

              {caso.motivo && (
                <>
                  <dt className="text-muted-foreground">Motivo</dt>
                  <dd>{MOTIVO_LABELS[caso.motivo]}</dd>
                </>
              )}

              {caso.parcelas_em_aberto !== null && (
                <>
                  <dt className="text-muted-foreground">Parcelas em aberto</dt>
                  <dd>{caso.parcelas_em_aberto}</dd>
                </>
              )}

              {caso.data_cancelamento && (
                <>
                  <dt className="text-muted-foreground">Data de cancelamento</dt>
                  <dd>{formatarData(caso.data_cancelamento)}</dd>
                </>
              )}
            </dl>

            {(caso.descricao || imagensDescricao.length > 0) && (
              <div className="mt-3 flex flex-col gap-1">
                <span className="text-muted-foreground text-sm">Descrição</span>
                {caso.descricao && <p className="text-sm">{caso.descricao}</p>}
                {imagensDescricao.length > 0 && (
                  <ul className="mt-1 flex flex-wrap gap-2" aria-label="Imagens da descrição">
                    {imagensDescricao.map((imagem) => (
                      <li key={imagem.id}>
                        <a href={imagem.url} target="_blank" rel="noopener noreferrer" title="Abrir em tamanho real">
                          {/* eslint-disable-next-line @next/next/no-img-element -- signed URL do Storage, curta e privada */}
                          <img
                            src={imagem.url}
                            alt={imagem.nome}
                            loading="lazy"
                            decoding="async"
                            className="max-h-48 w-auto max-w-full rounded-md border object-contain"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Linha do tempo</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-sm" data-testid="tempo-por-situacao">
              {descricaoTempoPorSituacao(tempo)}
            </p>
            <Timeline historico={historico} pendencias={pendencias} />
            <HistoricoPrazo historico={historicoPrazo} />
            <HistoricoEmbarque historico={historicoEmbarque} />
            <HistoricoPrioridade historico={historicoPrioridade} />
            <ComplementosSecao casoId={caso.id} complementos={complementos} />
            <StatusAcoes
              casoId={caso.id}
              statusAtual={caso.status_atual}
              tipoCaso={caso.tipo_caso}
              dataEmbarque={caso.data_embarque}
              podeAvancarStatus={podeAvancarStatus}
              gerencia={podeGerenciarCaso}
              ehAdmin={ehAdmin}
              temComentario={complementos.length > 0}
            />
          </CardContent>
        </Card>
      </div>

      <ContratosAdicionaisSecao casoId={caso.id} contratos={contratosAdicionais} />

      {caso.tipo_caso === "recadastro_sem_reserva" && (
        <RecibosRecadastradosSecao casoId={caso.id} recibos={recibosRecadastrados} />
      )}

      <AnexosSecao casoId={caso.id} anexos={anexos} usuarioId={usuarioId} podeGerenciarCaso={podeGerenciarCaso} />

      {podeConduzirFluxo && (
        <DesfechoForm
          casoId={caso.id}
          tiposAnexosExistentes={anexos.map((a) => a.tipo_documento)}
          tipoSugerido={tipoDesfechoSugerido}
        />
      )}

      <DesfechosSecao
        casoId={caso.id}
        desfechos={desfechos}
        tiposAnexosExistentes={anexos.map((a) => a.tipo_documento)}
        podeConduzirFluxo={podeConduzirFluxo}
      />

      <Card>
        <CardHeader>
          <CardTitle>Implicações financeiras</CardTitle>
        </CardHeader>
        <CardContent>
          {implicacao ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Multa contratual</dt>
              <dd>{formatarMoeda(implicacao.multa_contratual_valor)}</dd>

              <dt className="text-muted-foreground">Multa do fornecedor</dt>
              <dd>{formatarMoeda(implicacao.multa_fornecedor_valor)}</dd>

              <dt className="text-muted-foreground">Quem paga</dt>
              <dd>{QUEM_PAGA_LABELS[implicacao.quem_paga]}</dd>

              {implicacao.quem_paga === "vendedor" && implicacao.reducao_markup && (
                <>
                  <dt className="text-muted-foreground">Redução de markup</dt>
                  <dd>Sim</dd>
                </>
              )}

              {implicacao.quem_paga === "vendedor" && implicacao.reducao_comissao && (
                <>
                  <dt className="text-muted-foreground">Redução de comissão</dt>
                  <dd>{formatarMoeda(implicacao.reducao_comissao_valor ?? 0)}</dd>
                </>
              )}

              {implicacao.quem_paga === "vendedor" && implicacao.utilizacao_cortesia && (
                <>
                  <dt className="text-muted-foreground">Cortesia utilizada</dt>
                  <dd>{formatarMoeda(implicacao.utilizacao_cortesia_valor ?? 0)}</dd>
                </>
              )}
            </dl>
          ) : (
            <p className="text-muted-foreground text-sm">Nenhuma implicação financeira registrada ainda.</p>
          )}
        </CardContent>
      </Card>

      {podeConduzirFluxo && <ImplicacaoForm casoId={caso.id} implicacaoExistente={implicacao} />}
    </div>
  );
}
