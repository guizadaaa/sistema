import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({
  requireCurrentUser: vi.fn().mockResolvedValue({ id: "00000000-0000-4000-8000-000000000004", perfil: "adm_master" }),
}));

const insertCaso = vi.fn();
const insertAnexo = vi.fn();
const upload = vi.fn();
const rpc = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: (tabela: string) => {
      if (tabela === "casos") {
        return {
          insert: (linha: unknown) => {
            insertCaso(linha);
            return { select: () => ({ single: async () => ({ data: { id: "caso-1", protocolo: 123 }, error: null }) }) };
          },
        };
      }
      if (tabela === "anexos") {
        return { insert: async (linha: unknown) => insertAnexo(linha) };
      }
      return { insert: async () => ({ error: null }) };
    },
    storage: { from: () => ({ upload }) },
    rpc,
  })),
}));

const { criarCaso } = await import("./actions");

const DONO = "00000000-0000-4000-8000-000000000001";

function formCredipax(extra: Record<string, string> = {}, arquivo?: File): FormData {
  const fd = new FormData();
  const campos: Record<string, string> = {
    tipoCaso: "credipax",
    vendedorDono: DONO,
    clienteNome: "Maria Credipax",
    clienteCpf: "111.444.777-35",
    prioridade: "2",
    ...extra,
  };
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  if (arquivo) {
    fd.append("anexoArquivo", arquivo);
    fd.append("anexoTipo", "outro");
    fd.append("anexoComentario", "");
  }
  return fd;
}

const PDF = () => new File([new Uint8Array([37, 80, 68, 70])], "proposta.pdf", { type: "application/pdf" });

beforeEach(() => {
  insertCaso.mockReset();
  insertAnexo.mockReset().mockResolvedValue({ error: null });
  upload.mockReset().mockResolvedValue({ error: null });
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
});

describe("criarCaso — CREDIPAX", () => {
  it("sem anexo é recusado antes de gravar qualquer coisa", async () => {
    const r = await criarCaso({}, formCredipax());
    expect(r.sucesso).toBeUndefined();
    expect(r.fieldErrors?.anexos).toBe("No CREDIPAX é preciso anexar pelo menos um documento.");
    expect(insertCaso).not.toHaveBeenCalled();
  });

  it("anexo em formato não aceito conta como sem anexo", async () => {
    const r = await criarCaso({}, formCredipax({}, new File(["x"], "planilha.xlsx", { type: "application/vnd.ms-excel" })));
    expect(r.fieldErrors?.anexos).toMatch(/pelo menos um documento válido/);
    expect(insertCaso).not.toHaveBeenCalled();
  });

  it("com 1 anexo cria sem contrato, prazo, embarque, motivo e descrição", async () => {
    const r = await criarCaso(
      {},
      formCredipax({ contratoNumero: "17100000000001", dataEmbarque: "2026-12-31", motivo: "pedido_cliente", descricao: "x" }, PDF())
    );
    expect(r.sucesso).toMatchObject({ id: "caso-1", protocolo: 123 });
    expect(insertCaso).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo_caso: "credipax",
        contrato_numero: null,
        contrato_novo: null,
        prazo_vigencia: null,
        data_embarque: null,
        motivo: null,
        descricao: null,
        contrato_origem: null,
      })
    );
    // Dono com loja: a filial fica com o banco (set_caso_defaults).
    expect(insertCaso.mock.calls[0][0]).not.toHaveProperty("filial");
    expect(insertAnexo).toHaveBeenCalledTimes(1);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("dono sem loja: a filial escolhida vai no insert", async () => {
    await criarCaso({}, formCredipax({ filial: "1714" }, PDF()));
    expect(insertCaso).toHaveBeenCalledWith(expect.objectContaining({ filial: "1714" }));
  });

  it("se o upload falha, o caso é desfeito e nada fica criado", async () => {
    upload.mockResolvedValue({ error: { message: "storage fora" } });
    const r = await criarCaso({}, formCredipax({}, PDF()));
    expect(r.sucesso).toBeUndefined();
    expect(r.fieldErrors?.anexos).toMatch(/o CREDIPAX não foi criado/);
    expect(rpc).toHaveBeenCalledWith("desfazer_caso_credipax_sem_anexo", { p_caso_id: "caso-1" });
  });
});

describe("criarCaso — demais tipos", () => {
  it("grava a data de embarque e o prazo fica para o recebimento", async () => {
    const fd = formCredipax({
      tipoCaso: "cancelamento",
      contratoNumero: "17100000000001",
      contratoNovo: "17100000000002",
      dataEmbarque: "2025-01-10",
      motivo: "pedido_cliente",
      descricao: "Cancelou",
    });
    const r = await criarCaso({}, fd);
    expect(r.sucesso).toBeTruthy();
    expect(insertCaso).toHaveBeenCalledWith(
      expect.objectContaining({
        contrato_numero: "17100000000001",
        contrato_novo: "17100000000002",
        data_embarque: "2025-01-10",
        prazo_vigencia: null,
      })
    );
  });

  it("Novo contrato é descartado se o tipo não é Cancelamento", async () => {
    const fd = formCredipax({
      tipoCaso: "alteracao_data",
      contratoNumero: "17100000000001",
      contratoNovo: "17100000000002",
      dataEmbarque: "2026-12-20",
      motivo: "pedido_cliente",
      descricao: "Troca",
    });
    await criarCaso({}, fd);
    expect(insertCaso).toHaveBeenCalledWith(expect.objectContaining({ contrato_novo: null }));
  });

  it("sem contrato é recusado", async () => {
    const r = await criarCaso(
      {},
      formCredipax({ tipoCaso: "alteracao_data", dataEmbarque: "2026-12-20", motivo: "pedido_cliente", descricao: "x" })
    );
    expect(r.fieldErrors?.contratoNumero).toBeTruthy();
    expect(insertCaso).not.toHaveBeenCalled();
  });
});
