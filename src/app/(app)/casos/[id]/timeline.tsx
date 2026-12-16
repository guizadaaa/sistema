import { Badge } from "@/components/ui/badge";
import { formatarDuracaoEmDias } from "@/lib/casos/duracao";
import type { HistoricoComNome, PendenciaComNome } from "@/lib/casos/detalhe";
import { formatarDataBr } from "@/lib/formatacao";
import { RESULTADO_PENDENCIA_HISTORICO, STATUS_LABELS } from "@/lib/labels";
import { STATUS_DOT_ATUAL, STATUS_DOT_PASSADO } from "@/lib/status-colors";

/** Pendência aberta junto com esta entrada de status (mesmo instante, gravados na mesma transação). */
function pendenciaDaEntrada(item: HistoricoComNome, pendencias: PendenciaComNome[]): PendenciaComNome | undefined {
  const tipo = item.status === "pendente_fornecedor" ? "fornecedor" : item.status === "pendente_cliente" ? "cliente" : null;
  if (!tipo) return undefined;
  const entrada = Date.parse(item.entrou_em);
  return pendencias.find((p) => p.tipo === tipo && Math.abs(Date.parse(p.inicio) - entrada) < 1000);
}

function DadosPendencia({ pendencia }: { pendencia: PendenciaComNome }) {
  if (pendencia.tipo === "fornecedor") {
    return (
      <span className="text-sm break-words" data-testid="pendencia-entrada">
        Fornecedor: <strong>{pendencia.fornecedor}</strong>
        {pendencia.protocolo_fornecedor && <> · protocolo {pendencia.protocolo_fornecedor}</>}
        {pendencia.retorno_previsto && <> · retorno previsto {formatarDataBr(pendencia.retorno_previsto)}</>}
      </span>
    );
  }
  return (
    <span className="text-sm break-words" data-testid="pendencia-entrada">
      Proposta: <strong>{pendencia.proposta}</strong>
      {pendencia.proposta_enviada_em && <> · enviada em {formatarDataBr(pendencia.proposta_enviada_em)}</>}
    </span>
  );
}

export function Timeline({
  historico,
  pendencias = [],
}: {
  historico: HistoricoComNome[];
  pendencias?: PendenciaComNome[];
}) {
  return (
    <ol className="flex flex-col gap-3" data-testid="timeline">
      {historico.map((item, i) => {
        const ultimo = i === historico.length - 1;
        const pendencia = pendenciaDaEntrada(item, pendencias);
        return (
          <li key={item.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`size-2.5 rounded-full ${ultimo ? STATUS_DOT_ATUAL[item.status] : STATUS_DOT_PASSADO[item.status]}`}
              />
              {i < historico.length - 1 && <span className="bg-border mt-1 w-px flex-1" />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-medium">{STATUS_LABELS[item.status]}</span>
                {item.via_delegacao && (
                  <Badge variant="outline" className="text-xs">
                    via delegação
                  </Badge>
                )}
              </div>
              {pendencia && <DadosPendencia pendencia={pendencia} />}
              <span className="text-muted-foreground text-sm">
                {new Date(item.entrou_em).toLocaleString("pt-BR")} · {item.alteradoPorNome}
              </span>
              <span className="text-muted-foreground text-sm">
                {formatarDuracaoEmDias(item.duracao)} {ultimo ? `em ${STATUS_LABELS[item.status]}` : `neste status`}
              </span>
              {pendencia?.resultado && (
                <span className="text-sm font-medium" data-testid="pendencia-saida">
                  {RESULTADO_PENDENCIA_HISTORICO[pendencia.resultado]}
                  {pendencia.fim && (
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      · {new Date(pendencia.fim).toLocaleString("pt-BR")}
                      {pendencia.encerradoPorNome && ` · ${pendencia.encerradoPorNome}`}
                    </span>
                  )}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
