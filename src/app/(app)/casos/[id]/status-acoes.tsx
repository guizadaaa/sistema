"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUS_LABELS } from "@/lib/labels";
import { proximosStatusValidos } from "@/lib/casos/status";
import type { StatusCaso } from "@/lib/supabase/types";

import { avancarStatus } from "./actions";

export function StatusAcoes({
  casoId,
  statusAtual,
  podeAvancarStatus,
  ehAdmin,
  temComentario,
}: {
  casoId: string;
  statusAtual: StatusCaso;
  podeAvancarStatus: boolean;
  ehAdmin: boolean;
  /** Regra de negócio: um caso só pode ir para "Resolvido" com ao menos um comentário registrado (ver Comentários acima). */
  temComentario: boolean;
}) {
  const opcoes = proximosStatusValidos(statusAtual, ehAdmin);
  const [novoStatus, setNovoStatus] = useState<StatusCaso | "">("");
  const [erro, setErro] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();

  if (!podeAvancarStatus) {
    return (
      <p className="text-muted-foreground text-sm">
        Somente o vendedor dono do caso, o gerente da filial ou o adm podem avançar o status deste caso.
      </p>
    );
  }

  const bloqueadoPorFaltaDeComentario = novoStatus === "resolvido" && !temComentario;

  const confirmarAvanco = () => {
    if (!novoStatus || bloqueadoPorFaltaDeComentario) return;
    setErro(undefined);
    startTransition(async () => {
      const resultado = await avancarStatus(casoId, novoStatus);
      if (resultado.error) {
        setErro(resultado.error);
      } else {
        setNovoStatus("");
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {podeAvancarStatus && opcoes.length > 0 && (
        // Celular: fica fixo no rodapé enquanto o card estiver na tela.
        <div
          className="bg-card flex items-end gap-2 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-6 max-md:border-t max-md:px-6 max-md:py-3"
          data-testid="avancar-status"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-none">
            <span className="text-sm font-medium">Avançar status</span>
            <Select value={novoStatus} onValueChange={(v) => setNovoStatus(v as StatusCaso)}>
              <SelectTrigger className="w-full max-md:h-11 md:w-56">
                <SelectValue placeholder="Selecione o próximo status" />
              </SelectTrigger>
              <SelectContent>
                {opcoes.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button className="max-md:h-11" onClick={confirmarAvanco} disabled={!novoStatus || isPending || bloqueadoPorFaltaDeComentario}>
            {isPending ? "Salvando..." : "Confirmar"}
          </Button>
        </div>
      )}

      {podeAvancarStatus && opcoes.length === 0 && (
        <p className="text-muted-foreground text-sm">Nenhuma transição de status disponível no momento.</p>
      )}

      {bloqueadoPorFaltaDeComentario && (
        <p className="text-destructive text-sm">
          Não é possível marcar como Resolvido sem pelo menos um comentário registrado no caso. Adicione um
          comentário na seção Comentários acima antes de confirmar.
        </p>
      )}

      {erro && <p className="text-destructive text-sm">{erro}</p>}
    </div>
  );
}
