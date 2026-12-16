"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { alterarPrazoVigencia } from "./actions";

/** Alterar o prazo de vigência — só para adm e gerente da filial (o banco impõe). */
export function PrazoAcoes({ casoId, prazo }: { casoId: string; prazo: string }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(prazo);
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
          setValor(prazo);
          setEditando(true);
        }}
        data-testid="alterar-prazo"
      >
        <Pencil className="size-3.5" />
        Alterar
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Novo prazo de vigência"
          className="h-8 w-40 max-md:h-10"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        <Button
          type="button"
          size="sm"
          disabled={pendente || !valor || valor === prazo}
          onClick={() => {
            setErro(undefined);
            iniciar(async () => {
              const r = await alterarPrazoVigencia(casoId, valor);
              if (r.error) setErro(r.error);
              else setEditando(false);
            });
          }}
          data-testid="salvar-prazo"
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
