import type { EmbarqueHistoricoComNome } from "@/lib/casos/detalhe";
import { formatarDataBr } from "@/lib/formatacao";

/** Data de embarque adicionada ou alterada depois da criação (de → para, quem, quando). */
export function HistoricoEmbarque({ historico }: { historico: EmbarqueHistoricoComNome[] }) {
  if (historico.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 border-t pt-3" data-testid="historico-embarque">
      <span className="text-sm font-medium">Data de embarque</span>
      <ol className="flex flex-col gap-1.5">
        {historico.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center gap-1.5 text-sm">
            {h.de === null ? (
              <span>Adicionada:</span>
            ) : (
              <>
                <span>{formatarDataBr(h.de)}</span>
                <span aria-label="para">→</span>
              </>
            )}
            <span className="font-medium">{h.para ? formatarDataBr(h.para) : "—"}</span>
            <span className="text-muted-foreground">
              · {new Date(h.alterado_em).toLocaleString("pt-BR")} · {h.alteradoPorNome}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
