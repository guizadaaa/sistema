"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { alterarDataEmbarque } from "./actions";

/**
 * Adicionar (caso antigo, sem data) ou alterar a data de embarque — adm,
 * gerente da filial e vendedor dono (alterar_data_embarque impõe no banco).
 */
export function EmbarqueAcoes({ casoId, dataEmbarque }: { casoId: string; dataEmbarque: string | null }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(dataEmbarque ?? "");
  const [erro, setErro] = useState<string | undefined>();
  const [pendente, iniciar] = useTransition();

  if (!editando) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2 max-md:h-9"
        onClick={() => {
          setValor(dataEmbarque ?? "");
          setErro(undefined);
          setEditando(true);
        }}
        data-testid="alterar-embarque"
      >
        {dataEmbarque ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
        {dataEmbarque ? "Alterar" : "Adicionar"}
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Data de embarque"
          className="h-8 w-40 max-md:h-10"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        <Button
          type="button"
          size="sm"
          disabled={pendente || !valor || valor === dataEmbarque}
          onClick={() => {
            setErro(undefined);
            iniciar(async () => {
              const r = await alterarDataEmbarque(casoId, valor);
              if (r.error) setErro(r.error);
              else setEditando(false);
            });
          }}
          data-testid="salvar-embarque"
        >
          {pendente ? "Salvando..." : "Salvar"}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={pendente} onClick={() => setEditando(false)}>
          Cancelar
        </Button>
      </div>
      {erro && <span className="text-destructive text-xs">{erro}</span>}
    </div>
  );
}
