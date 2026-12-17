import { beforeEach, describe, expect, it, vi } from "vitest";

const createClientMock = vi.fn();
const rpcMock = vi.fn();

vi.mock("@/lib/auth/current-user", () => ({ requireCurrentUser: vi.fn().mockResolvedValue({ id: "u1" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { avancarStatus, alterarDataEmbarque, alterarPrazoVigencia } = await import("./actions");

function bancoRespondendo(erro: { message: string; code?: string } | null) {
  rpcMock.mockResolvedValue({ error: erro });
  createClientMock.mockResolvedValue({ rpc: rpcMock });
}

beforeEach(() => {
  createClientMock.mockReset();
  rpcMock.mockReset();
});

describe("avancarStatus — mensagens do banco", () => {
  it.each([
    "Transição de status inválida: de Inicial não é possível ir para Resolvido.",
    "O caso já está em Recepcionado.",
    "Caso Resolvido não pode mudar de status. Somente o adm pode reabri-lo, para Em andamento interno ou Reavaliação.",
    "Somente o adm pode mover um caso para Ouvidoria.",
    "Não é possível marcar como Resolvido sem pelo menos um comentário registrado no caso.",
    "Informe o prazo de vigência para recepcionar o caso.",
    "Informe o fornecedor.",
    "Informe a proposta oferecida ao cliente.",
    "Informe o resultado da proposta ao cliente (aceitou, recusou, fez contraproposta ou não respondeu).",
    "O vendedor só alterna entre Em andamento interno, Pendente fornecedor e Pendente cliente. Recepcionar, Reavaliação e Resolvido ficam com o gerente da filial ou o adm.",
    "Só o gerente da filial ou o adm recepcionam o caso.",
  ])("repassa a mensagem do banco: %s", async (mensagem) => {
    bancoRespondendo({ message: mensagem });
    expect(await avancarStatus("c1", "resolvido")).toEqual({ error: mensagem });
  });

  it("erro inesperado vira mensagem genérica, sem detalhe técnico", async () => {
    bancoRespondendo({ message: 'new row for relation "casos_pendencias" violates check constraint' });
    expect(await avancarStatus("c1", "recepcionado")).toEqual({
      error: "Não foi possível avançar o status. Verifique se você tem permissão para esta ação.",
    });
  });

  it("manda prazo, dados da pendência e resultado para mudar_status_caso", async () => {
    bancoRespondendo(null);
    expect(
      await avancarStatus("c1", "pendente_cliente", {
        proposta: "  Crédito de R$ 500  ",
        propostaEnviadaEm: "2026-12-16",
        fornecedor: "",
      })
    ).toEqual({});
    expect(rpcMock).toHaveBeenCalledWith("mudar_status_caso", {
      p_caso_id: "c1",
      p_status: "pendente_cliente",
      p_prazo: null,
      p_fornecedor: null,
      p_protocolo_fornecedor: null,
      p_proposta: "Crédito de R$ 500",
      p_proposta_enviada_em: "2026-12-16",
      p_resultado: null,
    });
  });
});

describe("alterarPrazoVigencia", () => {
  it("recusa data inválida sem ir ao banco", async () => {
    bancoRespondendo(null);
    expect(await alterarPrazoVigencia("c1", "")).toEqual({ error: "Informe o prazo de vigência." });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("repassa a recusa de permissão do banco", async () => {
    bancoRespondendo({ message: "Só o gerente da filial ou o adm alteram o prazo de vigência.", code: "42501" });
    expect(await alterarPrazoVigencia("c1", "2027-01-10")).toEqual({
      error: "Só o gerente da filial ou o adm alteram o prazo de vigência.",
    });
  });
});

describe("alterarDataEmbarque", () => {
  it("recusa data inválida sem ir ao banco", async () => {
    bancoRespondendo(null);
    expect(await alterarDataEmbarque("c1", "")).toEqual({ error: "Informe a data de embarque." });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("chama alterar_data_embarque com a data", async () => {
    bancoRespondendo(null);
    expect(await alterarDataEmbarque("c1", "2027-03-10")).toEqual({});
    expect(rpcMock).toHaveBeenCalledWith("alterar_data_embarque", { p_caso_id: "c1", p_data: "2027-03-10" });
  });

  it.each([
    ["42501", "Só o adm, o gerente da filial ou o vendedor dono do caso alteram a data de embarque."],
    ["22023", "CREDIPAX não tem data de embarque."],
  ])("repassa a recusa do banco (%s)", async (code, message) => {
    bancoRespondendo({ message, code });
    expect(await alterarDataEmbarque("c1", "2027-03-10")).toEqual({ error: message });
  });

  it("erro inesperado vira mensagem genérica", async () => {
    bancoRespondendo({ message: "boom" });
    expect(await alterarDataEmbarque("c1", "2027-03-10")).toEqual({
      error: "Não foi possível alterar a data de embarque. Verifique se você tem permissão para esta ação.",
    });
  });
});
