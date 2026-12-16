import { describe, expect, it } from "vitest";

import {
  descricaoTempoPorSituacao,
  dadosExigidos,
  desfechoSugerido,
  exigeDialogo,
  LEMBRETES_PENDENTE_CLIENTE_DIAS,
  tempoPorSituacao,
} from "./pendencias";

describe("tempoPorSituacao", () => {
  it("soma Loja (recepcionado, andamento, reavaliação), Fornecedor e Cliente, com idas e vindas", () => {
    const tempo = tempoPorSituacao([
      { status: "inicial", duracao: "2 days" },
      { status: "recepcionado", duracao: "1 day" },
      { status: "em_andamento_interno", duracao: "2 days 12:00:00" },
      { status: "pendente_fornecedor", duracao: "12 days" },
      { status: "pendente_cliente", duracao: "4 days" },
      { status: "reavaliacao", duracao: "2 days 12:00:00" },
      { status: "pendente_cliente", duracao: "5 days 03:00:00" },
      { status: "resolvido", duracao: "30 days" },
    ]);
    expect(tempo.loja).toBe(6);
    expect(tempo.fornecedor).toBe(12);
    expect(Math.floor(tempo.cliente)).toBe(9);
    expect(descricaoTempoPorSituacao(tempo)).toBe("Loja: 6 dias · Fornecedor: 12 dias · Cliente: 9 dias");
  });

  it("singular e zero", () => {
    expect(descricaoTempoPorSituacao({ loja: 1.5, fornecedor: 0, cliente: 0.2 })).toBe(
      "Loja: 1 dia · Fornecedor: 0 dias · Cliente: 0 dias"
    );
  });
});

describe("desfechoSugerido", () => {
  it("recusou e não respondeu sugerem os desfechos novos", () => {
    expect(desfechoSugerido("recusou")).toBe("cliente_recusou");
    expect(desfechoSugerido("nao_respondeu")).toBe("cliente_nao_respondeu");
    expect(desfechoSugerido("aceitou")).toBeNull();
    expect(desfechoSugerido(null)).toBeNull();
  });
});

it("lembretes do Pendente cliente a 3, 7 e 15 dias", () => {
  expect([...LEMBRETES_PENDENTE_CLIENTE_DIAS]).toEqual([3, 7, 15]);
});

describe("dadosExigidos", () => {
  it("recepcionar pede prazo, exceto CREDIPAX", () => {
    expect(dadosExigidos("inicial", "recepcionado", "cancelamento").prazo).toBe(true);
    expect(dadosExigidos("inicial", "recepcionado", "credipax").prazo).toBe(false);
  });

  it("entrar em pendente pede os dados da pendência", () => {
    expect(dadosExigidos("em_andamento_interno", "pendente_fornecedor", "alteracao_data").fornecedor).toBe(true);
    expect(dadosExigidos("em_andamento_interno", "pendente_cliente", "alteracao_data").proposta).toBe(true);
  });

  it("sair de Pendente cliente para andamento ou Resolvido pede o resultado; para Reavaliação não", () => {
    expect(dadosExigidos("pendente_cliente", "em_andamento_interno", "alteracao_data").resultado).toBe(true);
    expect(dadosExigidos("pendente_cliente", "resolvido", "alteracao_data").resultado).toBe(true);
    expect(dadosExigidos("pendente_cliente", "reavaliacao", "alteracao_data").resultado).toBe(false);
    expect(exigeDialogo(dadosExigidos("pendente_fornecedor", "resolvido", "alteracao_data"))).toBe(false);
  });
});
