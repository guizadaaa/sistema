import { ExternalLink } from "lucide-react";

import { emGb, LIMITE_ARQUIVOS_BYTES, LIMITE_BANCO_BYTES, nivelUso, urlUsoSupabase, type NivelUso } from "@/lib/painel/uso-supabase";
import { cn } from "@/lib/utils";

const COR_BARRA: Record<NivelUso, string> = {
  normal: "bg-foreground/40",
  atencao: "bg-yellow-500",
  critico: "bg-red-600",
};

function Medida({ rotulo, usado, limite }: { rotulo: string; usado: number; limite: number }) {
  const nivel = nivelUso(usado, limite);
  const pct = Math.min(100, Math.round((usado / limite) * 100));
  return (
    <span className="flex items-center gap-2" data-testid={`uso-${rotulo.toLowerCase()}`} data-nivel={nivel}>
      <span className={cn(nivel === "critico" && "text-red-600 dark:text-red-400", nivel === "atencao" && "text-yellow-700 dark:text-yellow-400")}>
        {rotulo}: {emGb(usado)} de {emGb(limite)}
      </span>
      <span className="bg-muted inline-block h-1.5 w-20 overflow-hidden rounded-full" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${rotulo}: ${pct}%`}>
        <span className={cn("block h-full rounded-full", COR_BARRA[nivel])} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

/** Linha discreta só para o adm_master: banco e arquivos do Supabase contra o plano grátis. */
export function UsoSupabase({ bancoBytes, arquivosBytes }: { bancoBytes: number; arquivosBytes: number }) {
  const urlUso = urlUsoSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 text-xs" data-testid="uso-supabase">
      <Medida rotulo="Banco" usado={bancoBytes} limite={LIMITE_BANCO_BYTES} />
      <Medida rotulo="Arquivos" usado={arquivosBytes} limite={LIMITE_ARQUIVOS_BYTES} />
      {urlUso && (
        <a href={urlUso} target="_blank" rel="noopener noreferrer" className="hover:text-foreground inline-flex items-center gap-1 underline-offset-2 hover:underline">
          Ver egress no Supabase <ExternalLink className="size-3" aria-hidden />
        </a>
      )}
    </div>
  );
}
