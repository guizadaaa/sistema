"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { hojeLocalIso } from "@/lib/casos/prazo";
import {
  dadosExigidos,
  exigeDialogo,
  FORNECEDOR_MAX,
  PROPOSTA_MAX,
  type DadosExigidos,
} from "@/lib/casos/pendencias";
import { proximosStatusValidos } from "@/lib/casos/status";
import { formatarDataBr } from "@/lib/formatacao";
import { RESULTADO_PENDENCIA_LABELS, STATUS_LABELS } from "@/lib/labels";
import type { ResultadoPendenciaCliente, StatusCaso, TipoCaso } from "@/lib/supabase/types";

import { avancarStatus, type DadosMudancaStatus } from "./actions";

const RESULTADOS = Object.keys(RESULTADO_PENDENCIA_LABELS) as ResultadoPendenciaCliente[];

function tituloDialogo(destino: StatusCaso, exigidos: DadosExigidos): string {
  if (exigidos.prazo) return "Recepcionar caso";
  if (exigidos.fornecedor) return "Pendente fornecedor";
  if (exigidos.proposta) return "Pendente cliente";
  return `Ir para ${STATUS_LABELS[destino]}`;
}

export function StatusAcoes({
  casoId,
  statusAtual,
  tipoCaso,
  dataEmbarque,
  podeAvancarStatus,
  gerencia,
  ehAdmin,
  temComentario,
}: {
  casoId: string;
  statusAtual: StatusCaso;
  tipoCaso: TipoCaso;
  dataEmbarque: string | null;
  podeAvancarStatus: boolean;
  /** Adm ou gerente da filial. O vendedor dono só alterna entre andamento e pendentes. */
  gerencia: boolean;
  ehAdmin: boolean;
  /** Regra de negócio: um caso só pode ir para "Resolvido" com ao menos um comentário registrado (ver Comentários acima). */
  temComentario: boolean;
}) {
  const opcoes = proximosStatusValidos(statusAtual, ehAdmin, gerencia);
  const [novoStatus, setNovoStatus] = useState<StatusCaso | "">("");
  const [erro, setErro] = useState<string | undefined>();
  const [dialogoAberto, setDialogoAberto] = useState(false);
  const [erroDialogo, setErroDialogo] = useState<string | undefined>();
  const [dados, setDados] = useState<DadosMudancaStatus>({});
  const [isPending, startTransition] = useTransition();

  if (!podeAvancarStatus) {
    return (
      <p className="text-muted-foreground text-sm">
        Somente o vendedor dono do caso, o gerente da filial ou o adm podem mudar o status deste caso.
      </p>
    );
  }

  const exigidos = novoStatus ? dadosExigidos(statusAtual, novoStatus, tipoCaso) : null;
  const bloqueadoPorFaltaDeComentario = novoStatus === "resolvido" && !temComentario;

  const enviar = (destino: StatusCaso, dadosEnvio: DadosMudancaStatus, noDialogo: boolean) => {
    startTransition(async () => {
      const resultado = await avancarStatus(casoId, destino, dadosEnvio);
      if (resultado.error) {
        if (noDialogo) setErroDialogo(resultado.error);
        else setErro(resultado.error);
        return;
      }
      setNovoStatus("");
      setDialogoAberto(false);
      setDados({});
    });
  };

  const confirmarAvanco = () => {
    if (!novoStatus || bloqueadoPorFaltaDeComentario || !exigidos) return;
    setErro(undefined);
    if (exigeDialogo(exigidos)) {
      setErroDialogo(undefined);
      setDados(exigidos.proposta ? { propostaEnviadaEm: hojeLocalIso() } : {});
      setDialogoAberto(true);
      return;
    }
    enviar(novoStatus, {}, false);
  };

  const confirmarDialogo = () => {
    if (!novoStatus || !exigidos) return;
    if (exigidos.prazo && !dados.prazo) return setErroDialogo("Informe o prazo de vigência.");
    if (exigidos.fornecedor && !dados.fornecedor?.trim()) return setErroDialogo("Informe o fornecedor.");
    if (exigidos.fornecedor && !dados.retornoPrevisto)
      return setErroDialogo("Informe a data prevista de retorno do fornecedor.");
    if (exigidos.proposta && !dados.proposta?.trim()) return setErroDialogo("Informe a proposta oferecida ao cliente.");
    if (exigidos.proposta && !dados.propostaEnviadaEm) return setErroDialogo("Informe a data de envio da proposta.");
    if (exigidos.resultado && !dados.resultado) return setErroDialogo("Informe o resultado da proposta ao cliente.");
    setErroDialogo(undefined);
    enviar(novoStatus, dados, true);
  };

  return (
    <div className="flex flex-col gap-3">
      {opcoes.length > 0 && (
        // Celular: fica fixo no rodapé enquanto o card estiver na tela.
        <div
          className="bg-card flex items-end gap-2 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-6 max-md:border-t max-md:px-6 max-md:py-3"
          data-testid="avancar-status"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-none">
            <span className="text-sm font-medium">Mudar status</span>
            <Select value={novoStatus} onValueChange={(v) => setNovoStatus(v as StatusCaso)}>
              <SelectTrigger className="w-full max-md:h-11 md:w-56" data-testid="select-novo-status">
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
          <Button
            className="max-md:h-11"
            onClick={confirmarAvanco}
            disabled={!novoStatus || isPending || bloqueadoPorFaltaDeComentario}
            data-testid="confirmar-status"
          >
            {isPending && !dialogoAberto ? "Salvando..." : "Confirmar"}
          </Button>
        </div>
      )}

      {opcoes.length === 0 && (
        <p className="text-muted-foreground text-sm">
          {gerencia || ehAdmin
            ? "Nenhuma transição de status disponível no momento."
            : "Neste status, só o gerente da filial ou o adm mudam o caso."}
        </p>
      )}

      {bloqueadoPorFaltaDeComentario && (
        <p className="text-destructive text-sm">
          Não é possível marcar como Resolvido sem pelo menos um comentário registrado no caso. Adicione um
          comentário na seção Comentários acima antes de confirmar.
        </p>
      )}

      {erro && <p className="text-destructive text-sm">{erro}</p>}

      <Dialog open={dialogoAberto} onOpenChange={(aberto) => !isPending && setDialogoAberto(aberto)}>
        <DialogContent data-testid="dialogo-status">
          {novoStatus && exigidos && (
            <>
              <DialogHeader>
                <DialogTitle>{tituloDialogo(novoStatus, exigidos)}</DialogTitle>
                <DialogDescription>
                  {STATUS_LABELS[statusAtual]} → {STATUS_LABELS[novoStatus]}
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-4">
                {exigidos.resultado && (
                  <fieldset className="flex flex-col gap-2" data-testid="campo-resultado">
                    <legend className="mb-1 text-sm font-medium">Resultado da proposta ao cliente</legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {RESULTADOS.map((r) => (
                        <label
                          key={r}
                          className="has-[:checked]:border-primary has-[:checked]:bg-accent flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm"
                        >
                          <input
                            type="radio"
                            name="resultado"
                            value={r}
                            checked={dados.resultado === r}
                            onChange={() => setDados((d) => ({ ...d, resultado: r }))}
                          />
                          {RESULTADO_PENDENCIA_LABELS[r]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                {exigidos.prazo && (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm" data-testid="embarque-no-dialogo">
                      {dataEmbarque ? `Embarque em ${formatarDataBr(dataEmbarque)}` : "Data de embarque não informada"}
                    </p>
                    <Label htmlFor="prazoRecepcionar">Prazo de vigência</Label>
                    <Input
                      id="prazoRecepcionar"
                      type="date"
                      required
                      className="max-md:h-11 sm:w-48"
                      value={dados.prazo ?? ""}
                      onChange={(e) => setDados((d) => ({ ...d, prazo: e.target.value }))}
                    />
                  </div>
                )}

                {exigidos.fornecedor && (
                  <>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="fornecedor">Fornecedor</Label>
                      <Input
                        id="fornecedor"
                        required
                        maxLength={FORNECEDOR_MAX}
                        placeholder="Ex.: Azul"
                        className="max-md:h-11"
                        value={dados.fornecedor ?? ""}
                        onChange={(e) => setDados((d) => ({ ...d, fornecedor: e.target.value }))}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="protocoloFornecedor">Protocolo (opcional)</Label>
                        <Input
                          id="protocoloFornecedor"
                          maxLength={100}
                          className="max-md:h-11"
                          value={dados.protocoloFornecedor ?? ""}
                          onChange={(e) => setDados((d) => ({ ...d, protocoloFornecedor: e.target.value }))}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="retornoPrevisto">Data prevista de retorno</Label>
                        <Input
                          id="retornoPrevisto"
                          type="date"
                          required
                          className="max-md:h-11"
                          value={dados.retornoPrevisto ?? ""}
                          onChange={(e) => setDados((d) => ({ ...d, retornoPrevisto: e.target.value }))}
                        />
                      </div>
                    </div>
                  </>
                )}

                {exigidos.proposta && (
                  <>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="proposta">Proposta oferecida ao cliente</Label>
                      <Textarea
                        id="proposta"
                        required
                        maxLength={PROPOSTA_MAX}
                        rows={4}
                        value={dados.proposta ?? ""}
                        onChange={(e) => setDados((d) => ({ ...d, proposta: e.target.value }))}
                      />
                      <span className="text-muted-foreground text-right text-xs">
                        {(dados.proposta ?? "").length}/{PROPOSTA_MAX}
                      </span>
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="propostaEnviadaEm">Data de envio</Label>
                      <Input
                        id="propostaEnviadaEm"
                        type="date"
                        required
                        className="max-md:h-11 sm:w-48"
                        value={dados.propostaEnviadaEm ?? ""}
                        onChange={(e) => setDados((d) => ({ ...d, propostaEnviadaEm: e.target.value }))}
                      />
                    </div>
                  </>
                )}

                {erroDialogo && (
                  <p className="text-destructive text-sm" role="alert">
                    {erroDialogo}
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" className="max-md:h-11" onClick={() => setDialogoAberto(false)} disabled={isPending}>
                  Cancelar
                </Button>
                <Button className="max-md:h-11" onClick={confirmarDialogo} disabled={isPending} data-testid="confirmar-dialogo-status">
                  {isPending ? "Salvando..." : "Confirmar"}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
