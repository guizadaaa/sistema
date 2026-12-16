import { describe, expect, it } from "vitest";

import { proximosStatusValidos } from "./status";

describe("proximosStatusValidos", () => {
  it("Inicial só vai para Recepcionado (gerente/adm)", () => {
    expect(proximosStatusValidos("inicial", true)).toEqual(["recepcionado"]);
    expect(proximosStatusValidos("inicial", false, true)).toEqual(["recepcionado"]);
  });

  it("vendedor não recepciona", () => {
    expect(proximosStatusValidos("inicial", false, false)).toEqual([]);
  });

  it("depois de Recepcionado o fluxo é livre entre andamento, pendentes e Reavaliação", () => {
    expect(proximosStatusValidos("recepcionado", true)).toEqual([
      "em_andamento_interno",
      "pendente_fornecedor",
      "pendente_cliente",
      "reavaliacao",
    ]);
  });

  it("Em andamento interno: pendentes, Reavaliação, Ouvidoria (adm) e Resolvido", () => {
    expect(proximosStatusValidos("em_andamento_interno", true)).toEqual([
      "pendente_fornecedor",
      "pendente_cliente",
      "reavaliacao",
      "ouvidoria",
      "resolvido",
    ]);
    expect(proximosStatusValidos("em_andamento_interno", false)).not.toContain("ouvidoria");
  });

  it("dos pendentes e de Reavaliação volta-se a qualquer livre ou resolve", () => {
    expect(proximosStatusValidos("pendente_cliente", false)).toEqual([
      "em_andamento_interno",
      "pendente_fornecedor",
      "reavaliacao",
      "resolvido",
    ]);
    expect(proximosStatusValidos("reavaliacao", false)).toEqual([
      "em_andamento_interno",
      "pendente_fornecedor",
      "pendente_cliente",
      "resolvido",
    ]);
  });

  it("vendedor dono só alterna entre andamento e pendentes, sem resolver", () => {
    expect(proximosStatusValidos("em_andamento_interno", false, false)).toEqual([
      "pendente_fornecedor",
      "pendente_cliente",
    ]);
    expect(proximosStatusValidos("pendente_fornecedor", false, false)).toEqual([
      "em_andamento_interno",
      "pendente_cliente",
    ]);
    expect(proximosStatusValidos("reavaliacao", false, false)).toEqual([
      "em_andamento_interno",
      "pendente_fornecedor",
      "pendente_cliente",
    ]);
  });

  it("Ouvidoria só resolve; Resolvido não tem próximo", () => {
    expect(proximosStatusValidos("ouvidoria", true)).toEqual(["resolvido"]);
    expect(proximosStatusValidos("resolvido", true)).toEqual([]);
  });
});
