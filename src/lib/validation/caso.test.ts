import { describe, expect, it } from "vitest";

import { ANEXO_COMENTARIO_MAXIMO, casoSchema, comentarioAnexoSchema, MENSAGEM_CONTRATO_NOVO_IGUAL, TIPOS_CASO } from "./caso";

const COMUNS = {
  vendedorDono: "00000000-0000-4000-8000-000000000001",
  contratoNumero: "17100000000001",
  clienteNome: "Cliente",
  clienteCpf: "111.444.777-35",
  dataEmbarque: "2026-12-31",
  prioridade: "2",
};

describe("casoSchema — contrato de origem", () => {
  it("inadimplência: opcional (vazio vira não informado) e com máscara removida", () => {
    const base = { ...COMUNS, tipoCaso: "inadimplencia", parcelasEmAberto: "2", dataCancelamento: "2026-10-01" };
    const vazio = casoSchema.parse({ ...base, contratoOrigem: "" });
    expect("contratoOrigem" in vazio ? vazio.contratoOrigem : undefined).toBeUndefined();

    const preenchido = casoSchema.parse({ ...base, contratoOrigem: "1710.0000.0000.99" });
    expect("contratoOrigem" in preenchido && preenchido.contratoOrigem).toBe("17100000000099");
  });

  it("Cancelamento não recebe mais contrato de origem na criação (virou Novo contrato)", () => {
    const r = casoSchema.parse({
      ...COMUNS,
      tipoCaso: "cancelamento",
      motivo: "pedido_cliente",
      descricao: "x",
      contratoOrigem: "17100000000099",
    });
    expect("contratoOrigem" in r).toBe(false);
  });

  it("inadimplência aceita; fora dos 14 dígitos recusa com a mesma regra do contrato", () => {
    const base = { ...COMUNS, tipoCaso: "inadimplencia", parcelasEmAberto: "2", dataCancelamento: "2026-10-01" };
    expect(casoSchema.safeParse({ ...base, contratoOrigem: "17100000000099" }).success).toBe(true);
    const invalido = casoSchema.safeParse({ ...base, contratoOrigem: "123" });
    expect(invalido.success).toBe(false);
    expect(invalido.error?.issues[0]?.message).toBe("Contrato de origem deve ter exatamente 14 números");
  });

  it("outros tipos descartam o campo (o banco também recusa)", () => {
    const resultado = casoSchema.parse({
      ...COMUNS,
      tipoCaso: "alteracao_data",
      motivo: "pedido_cliente",
      descricao: "x",
      contratoOrigem: "17100000000099",
    });
    expect("contratoOrigem" in resultado).toBe(false);
  });
});

describe("casoSchema — subtipo do Recadastro", () => {
  const base = { ...COMUNS, tipoCaso: "recadastro_sem_reserva", descricao: "x" };

  it("é obrigatório na criação de um Recadastro", () => {
    const resultado = casoSchema.safeParse(base);
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe("Selecione o subtipo do Recadastro");
  });

  it("aceita os 4 subtipos e recusa valor fora da lista", () => {
    for (const subtipo of ["troca_passageiro", "inclusao_passageiro", "troca_fornecedor", "inclusao_servicos"]) {
      expect(casoSchema.safeParse({ ...base, subtipoRecadastro: subtipo }).success).toBe(true);
    }
    expect(casoSchema.safeParse({ ...base, subtipoRecadastro: "outro" }).success).toBe(false);
  });

  it("outros tipos descartam o subtipo (o banco também recusa)", () => {
    const resultado = casoSchema.parse({
      ...COMUNS,
      tipoCaso: "alteracao_data",
      motivo: "pedido_cliente",
      descricao: "x",
      subtipoRecadastro: "troca_passageiro",
    });
    expect("subtipoRecadastro" in resultado).toBe(false);
  });
});

describe("casoSchema — prioridade", () => {
  const base = { ...COMUNS, tipoCaso: "alteracao_data", motivo: "pedido_cliente", descricao: "x" };

  it("é obrigatória na criação (sem escolha = recusa com a mensagem do campo)", () => {
    for (const valor of [undefined, "", "0", "5", "alta"]) {
      const r = casoSchema.safeParse({ ...base, prioridade: valor });
      expect(r.success).toBe(false);
      expect(r.error?.issues.find((i) => i.path[0] === "prioridade")?.message).toBe("Escolha a prioridade do caso");
    }
  });

  it("grava o grau como número, em todos os tipos de caso", () => {
    for (const grau of ["1", "2", "3", "4"]) {
      const r = casoSchema.parse({ ...base, prioridade: grau });
      expect(r.prioridade).toBe(Number(grau));
    }
    const inad = casoSchema.parse({ ...COMUNS, tipoCaso: "inadimplencia", parcelasEmAberto: "1", dataCancelamento: "2026-10-01", prioridade: "4" });
    expect(inad.prioridade).toBe(4);
  });
});

describe("comentarioAnexoSchema", () => {
  it("opcional: vazio ou só espaços vira null; texto é aparado", () => {
    expect(comentarioAnexoSchema.parse("")).toBeNull();
    expect(comentarioAnexoSchema.parse("   ")).toBeNull();
    expect(comentarioAnexoSchema.parse("  Print do Orbium com a multa da Azul ")).toBe("Print do Orbium com a multa da Azul");
  });

  it(`até ${ANEXO_COMENTARIO_MAXIMO} caracteres`, () => {
    expect(comentarioAnexoSchema.safeParse("a".repeat(300)).success).toBe(true);
    const longo = comentarioAnexoSchema.safeParse("a".repeat(301));
    expect(longo.success).toBe(false);
    expect(longo.error?.issues[0]?.message).toBe("Comentário com no máximo 300 caracteres");
  });
});

describe("casoSchema — Cancelamento: Novo contrato", () => {
  const base = { ...COMUNS, tipoCaso: "cancelamento", motivo: "pedido_cliente", descricao: "x" };

  it("opcional; vazio vira não informado", () => {
    const r = casoSchema.parse({ ...base, contratoNovo: "" });
    expect("contratoNovo" in r ? r.contratoNovo : undefined).toBeUndefined();
  });

  it("14 dígitos, com máscara removida", () => {
    const r = casoSchema.parse({ ...base, contratoNovo: "1714.0000.0000.02" });
    expect("contratoNovo" in r && r.contratoNovo).toBe("17140000000002");
    const curto = casoSchema.safeParse({ ...base, contratoNovo: "123" });
    expect(curto.error?.issues[0]?.message).toBe("Novo contrato deve ter exatamente 14 números");
  });

  it("não pode ser igual ao original", () => {
    const r = casoSchema.safeParse({ ...base, contratoNovo: COMUNS.contratoNumero });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ message: MENSAGEM_CONTRATO_NOVO_IGUAL, path: ["contratoNovo"] });
  });

  it("outros tipos descartam o Novo contrato (trocar o tipo depois de preencher)", () => {
    const r = casoSchema.parse({ ...base, tipoCaso: "alteracao_data", contratoNovo: "17140000000002" });
    expect("contratoNovo" in r).toBe(false);
  });
});

describe("casoSchema — Data de embarque", () => {
  const base = { ...COMUNS, tipoCaso: "alteracao_data", motivo: "pedido_cliente", descricao: "x" };

  it("obrigatória nos tipos com contrato; aceita data passada", () => {
    const sem = casoSchema.safeParse({ ...base, dataEmbarque: "" });
    expect(sem.error?.issues[0]?.message).toBe("Informe a data de embarque");
    expect(casoSchema.safeParse({ ...base, dataEmbarque: "2020-01-15" }).success).toBe(true);
  });

  it("prazo de vigência não é mais pedido na criação", () => {
    const r = casoSchema.parse({ ...base, prazoVigencia: "2027-01-01" });
    expect("prazoVigencia" in r).toBe(false);
  });

  it("os demais tipos continuam exigindo Contrato", () => {
    for (const extra of [
      { tipoCaso: "alteracao_data", motivo: "pedido_cliente", descricao: "x" },
      { tipoCaso: "cancelamento", motivo: "pedido_cliente", descricao: "x" },
      { tipoCaso: "recadastro_sem_reserva", subtipoRecadastro: "troca_passageiro", descricao: "x" },
      { tipoCaso: "inadimplencia", parcelasEmAberto: "1", dataCancelamento: "2026-10-01" },
    ]) {
      const r = casoSchema.safeParse({ ...COMUNS, ...extra, contratoNumero: "" });
      expect(r.success).toBe(false);
      expect(r.error?.issues.find((i) => i.path[0] === "contratoNumero")).toBeTruthy();
    }
  });
});

describe("casoSchema — CREDIPAX", () => {
  const credipax = {
    vendedorDono: COMUNS.vendedorDono,
    clienteNome: "Cliente",
    clienteCpf: COMUNS.clienteCpf,
    prioridade: "3",
    tipoCaso: "credipax",
  };

  it("é o último tipo do select", () => {
    expect(TIPOS_CASO.at(-1)).toBe("credipax");
  });

  it("só precisa de contratante, dono e prioridade; campos ocultos são descartados", () => {
    const r = casoSchema.parse({
      ...credipax,
      contratoNumero: "17100000000001",
      dataEmbarque: "2026-12-31",
      motivo: "pedido_cliente",
      descricao: "x",
      contratoOrigem: "17100000000099",
      contratoNovo: "17100000000098",
    });
    expect(r).toEqual({ ...credipax, clienteCpf: "11144477735", prioridade: 3 });
  });

  it("filial opcional (dono sem loja) e só entre as lojas", () => {
    expect(casoSchema.parse({ ...credipax, filial: "1714" })).toMatchObject({ filial: "1714" });
    expect(casoSchema.parse({ ...credipax, filial: "" })).not.toHaveProperty("filial", "");
    expect(casoSchema.safeParse({ ...credipax, filial: "9999" }).success).toBe(false);
  });

  it("prioridade continua obrigatória", () => {
    expect(casoSchema.safeParse({ ...credipax, prioridade: "" }).success).toBe(false);
  });
});
