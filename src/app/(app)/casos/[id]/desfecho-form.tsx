"use client";

import { useActionState, useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { CampoMoeda } from "@/components/ui/campo-moeda";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ANEXO_TIPO_LABELS,
  ORIGEM_REMARCACAO_COM_CUSTO_LABELS,
  SUBTIPO_REEMBOLSO_LABELS,
  SUBTIPO_REMARCACAO_LABELS,
  TIPO_DESFECHO_LABELS,
} from "@/lib/labels";
import { BANCOS, CODIGO_BANCO_OUTRO } from "@/lib/validation/bancos";
import { cpfValido } from "@/lib/validation/cpf";
import {
  ORIGENS_REEMBOLSO_INTEGRAL,
  ORIGENS_REMARCACAO_COM_CUSTO,
  SUBTIPOS_REEMBOLSO,
  SUBTIPOS_REMARCACAO,
  TIPOS_DESFECHO,
  anexoObrigatorioFaltando,
} from "@/lib/validation/desfecho";
import type {
  OrigemReembolsoIntegral,
  OrigemRemarcacaoComCusto,
  SubtipoReembolso,
  SubtipoRemarcacao,
  TipoDesfecho,
  TipoDocumentoAnexo,
} from "@/lib/supabase/types";
import type { DesfechoVisivelRow } from "@/lib/casos/detalhe";

import { corrigirDesfecho, registrarDesfecho, type CorrigirDesfechoState, type RegistrarDesfechoState } from "./actions";

const initialState: RegistrarDesfechoState = {};
const initialCorrecaoState: CorrigirDesfechoState = {};

// Máscaras genéricas (não específicas de um banco — o formato varia demais
// entre instituições para validar com precisão): agência até 4 dígitos +
// dígito verificador opcional; conta com dígito verificador destacado por
// hífen, sem limitar o tamanho a um banco específico.
function formatarAgencia(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 5);
  return digitos.length > 4 ? `${digitos.slice(0, 4)}-${digitos.slice(4)}` : digitos;
}

function formatarConta(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 11);
  return digitos.length > 1 ? `${digitos.slice(0, -1)}-${digitos.slice(-1)}` : digitos;
}

export function DesfechoForm({
  casoId,
  tiposAnexosExistentes,
  desfechoParaCorrigir,
  onCancelarCorrecao,
  tipoSugerido,
}: {
  casoId: string;
  /** Pré-seleção vinda do resultado do Pendente cliente (recusou / não respondeu). */
  tipoSugerido?: TipoDesfecho | null;
  tiposAnexosExistentes: TipoDocumentoAnexo[];
  /** Presente = formulário em modo correção (pré-preenchido, grava como desfecho novo e substitui este). */
  desfechoParaCorrigir?: DesfechoVisivelRow;
  onCancelarCorrecao?: () => void;
}) {
  const action = desfechoParaCorrigir
    ? corrigirDesfecho.bind(null, casoId, desfechoParaCorrigir.id)
    : registrarDesfecho.bind(null, casoId);
  const [state, formAction, isPending] = useActionState(action, desfechoParaCorrigir ? initialCorrecaoState : initialState);

  const [tipo, setTipo] = useState<TipoDesfecho | "">(desfechoParaCorrigir?.tipo ?? tipoSugerido ?? "");
  const [subtipoReembolso, setSubtipoReembolso] = useState<SubtipoReembolso | "">(
    desfechoParaCorrigir?.subtipo_reembolso ?? ""
  );
  const [origemIntegral, setOrigemIntegral] = useState<OrigemReembolsoIntegral | "">(
    desfechoParaCorrigir?.origem_reembolso_integral ?? ""
  );
  const [subtipoRemarcacao, setSubtipoRemarcacao] = useState<SubtipoRemarcacao | "">(
    desfechoParaCorrigir?.subtipo_remarcacao ?? ""
  );
  const [origemRemarcacaoComCusto, setOrigemRemarcacaoComCusto] = useState<OrigemRemarcacaoComCusto | "">(
    desfechoParaCorrigir?.origem_remarcacao_com_custo ?? ""
  );
  const [bancoCodigo, setBancoCodigo] = useState(desfechoParaCorrigir?.banco_codigo ?? "");
  const [agencia, setAgencia] = useState(desfechoParaCorrigir?.banco_agencia ?? "");
  const [conta, setConta] = useState(desfechoParaCorrigir?.banco_conta ?? "");
  const [cpfError, setCpfError] = useState<string | undefined>();

  const avisoAnexo = useMemo(() => {
    if (tipo === "reembolso" && subtipoReembolso) {
      return anexoObrigatorioFaltando(
        { tipo: "reembolso", subtipoReembolso, origemReembolsoIntegral: origemIntegral || undefined },
        tiposAnexosExistentes
      );
    }
    if (tipo === "remarcacao" && subtipoRemarcacao) {
      return anexoObrigatorioFaltando(
        { tipo: "remarcacao", subtipoRemarcacao, origemRemarcacaoComCusto: origemRemarcacaoComCusto || undefined },
        tiposAnexosExistentes
      );
    }
    return null;
  }, [tipo, subtipoReembolso, origemIntegral, subtipoRemarcacao, origemRemarcacaoComCusto, tiposAnexosExistentes]);

  const exigeBanco = tipo === "reembolso" && subtipoReembolso && subtipoReembolso !== "sem_reembolso";
  const exigeOrigem = tipo === "reembolso" && subtipoReembolso === "integral";
  const exigeValorRemarcacao = tipo === "remarcacao" && subtipoRemarcacao === "com_custo";

  const validarAntesDeEnviar = (event: FormEvent<HTMLFormElement>) => {
    if (avisoAnexo) {
      event.preventDefault();
      return;
    }
    if (exigeBanco) {
      const cpf = String(new FormData(event.currentTarget).get("bancoCpf") ?? "");
      if (!cpfValido(cpf)) {
        event.preventDefault();
        setCpfError("CPF inválido");
        return;
      }
    }
    setCpfError(undefined);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{desfechoParaCorrigir ? "Corrigir desfecho" : "Registrar desfecho"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} onSubmit={validarAntesDeEnviar} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="tipo">Tipo de desfecho</Label>
            <Select name="tipo" required value={tipo} onValueChange={(v) => setTipo(v as TipoDesfecho)}>
              <SelectTrigger id="tipo" className="w-full sm:w-64" data-testid="select-tipo-desfecho">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_DESFECHO.map((t) => (
                  <SelectItem key={t} value={t}>
                    {TIPO_DESFECHO_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {tipoSugerido && !desfechoParaCorrigir && tipo === tipoSugerido && (
              <p className="text-muted-foreground text-xs" data-testid="desfecho-sugerido">
                Sugerido pelo resultado da proposta ao cliente. Confira antes de registrar.
              </p>
            )}
          </div>

          {tipo === "reembolso" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="subtipoReembolso">Subtipo</Label>
              <Select
                name="subtipoReembolso"
                required
                value={subtipoReembolso}
                onValueChange={(v) => setSubtipoReembolso(v as SubtipoReembolso)}
              >
                <SelectTrigger id="subtipoReembolso" className="w-64">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {SUBTIPOS_REEMBOLSO.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SUBTIPO_REEMBOLSO_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {exigeOrigem && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="origemReembolsoIntegral">Origem</Label>
              <Select
                name="origemReembolsoIntegral"
                required
                value={origemIntegral}
                onValueChange={(v) => setOrigemIntegral(v as OrigemReembolsoIntegral)}
              >
                <SelectTrigger id="origemReembolsoIntegral" className="w-64">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {ORIGENS_REEMBOLSO_INTEGRAL.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o === "fornecedor" ? "Fornecedor" : "Saúde"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {avisoAnexo && (
            <p className="text-destructive text-sm">
              Anexe {avisoAnexo.map((t) => ANEXO_TIPO_LABELS[t]).join(" ou ")} ao caso antes de registrar este
              desfecho.
            </p>
          )}

          {exigeBanco && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="bancoCodigo">Banco</Label>
                <Select name="bancoCodigo" required value={bancoCodigo} onValueChange={setBancoCodigo}>
                  <SelectTrigger id="bancoCodigo">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {BANCOS.map((b) => (
                      <SelectItem key={b.codigo} value={b.codigo}>
                        {b.codigo} - {b.nome}
                      </SelectItem>
                    ))}
                    <SelectItem value={CODIGO_BANCO_OUTRO}>Outro (não listado)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {bancoCodigo === CODIGO_BANCO_OUTRO && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bancoNomeCompleto">Nome do banco</Label>
                  <Input
                    id="bancoNomeCompleto"
                    name="bancoNomeCompleto"
                    required
                    defaultValue={desfechoParaCorrigir?.banco_nome_completo ?? undefined}
                  />
                </div>
              )}
              <div className="flex flex-col gap-2">
                <Label htmlFor="bancoAgencia">Agência</Label>
                <Input
                  id="bancoAgencia"
                  name="bancoAgencia"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={agencia}
                  onChange={(e) => setAgencia(formatarAgencia(e.target.value))}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="bancoConta">Conta</Label>
                <Input
                  id="bancoConta"
                  name="bancoConta"
                  inputMode="numeric"
                  maxLength={12}
                  required
                  value={conta}
                  onChange={(e) => setConta(formatarConta(e.target.value))}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="bancoCpf">CPF do titular</Label>
                <Input
                  id="bancoCpf"
                  name="bancoCpf"
                  inputMode="numeric"
                  maxLength={14}
                  required
                  defaultValue={desfechoParaCorrigir?.banco_cpf ?? undefined}
                  aria-invalid={Boolean(cpfError)}
                  onChange={() => cpfError && setCpfError(undefined)}
                />
                {cpfError && <p className="text-destructive text-sm">{cpfError}</p>}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="valor">Valor</Label>
                <CampoMoeda id="valor" name="valor" required defaultValue={desfechoParaCorrigir?.valor} />
              </div>
            </div>
          )}

          {tipo === "remarcacao" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="subtipoRemarcacao">Subtipo</Label>
              <Select
                name="subtipoRemarcacao"
                required
                value={subtipoRemarcacao}
                onValueChange={(v) => setSubtipoRemarcacao(v as SubtipoRemarcacao)}
              >
                <SelectTrigger id="subtipoRemarcacao" className="w-64">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {SUBTIPOS_REMARCACAO.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SUBTIPO_REMARCACAO_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {exigeValorRemarcacao && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="origemRemarcacaoComCusto">Motivo</Label>
              <Select
                name="origemRemarcacaoComCusto"
                required
                value={origemRemarcacaoComCusto}
                onValueChange={(v) => setOrigemRemarcacaoComCusto(v as OrigemRemarcacaoComCusto)}
              >
                <SelectTrigger id="origemRemarcacaoComCusto" className="w-64">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {ORIGENS_REMARCACAO_COM_CUSTO.map((o) => (
                    <SelectItem key={o} value={o}>
                      {ORIGEM_REMARCACAO_COM_CUSTO_LABELS[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {exigeValorRemarcacao && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="valorTaxas">Valor das taxas</Label>
                <CampoMoeda id="valorTaxas" name="valorTaxas" required defaultValue={desfechoParaCorrigir?.valor_taxas} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="valorDiferencaTarifaria">Diferença tarifária</Label>
                <CampoMoeda
                  id="valorDiferencaTarifaria"
                  name="valorDiferencaTarifaria"
                  required
                  defaultValue={desfechoParaCorrigir?.valor_diferenca_tarifaria}
                />
              </div>
            </div>
          )}

          {tipo === "carta_credito" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="valor">Valor</Label>
              <CampoMoeda id="valor" name="valor" required className="w-48" defaultValue={desfechoParaCorrigir?.valor} />
            </div>
          )}

          {state.error && <p className="text-destructive text-sm">{state.error}</p>}

          {tipo && (
            <div className="flex gap-2">
              <Button type="submit" disabled={isPending} className="w-fit">
                {isPending ? "Salvando..." : desfechoParaCorrigir ? "Salvar correção" : "Registrar desfecho"}
              </Button>
              {desfechoParaCorrigir && (
                <Button type="button" variant="ghost" disabled={isPending} onClick={onCancelarCorrecao} className="w-fit">
                  Cancelar
                </Button>
              )}
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
