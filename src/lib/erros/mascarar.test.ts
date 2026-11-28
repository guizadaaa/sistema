import { describe, expect, it } from "vitest";

import { MENSAGEM_ERRO_MAXIMO, mascararMensagemErro, rotaSemQuery } from "./mascarar";

describe("mascararMensagemErro", () => {
  it("mascara e-mail, CPF, telefone e token", () => {
    const m = mascararMensagemErro(
      "Falhou para maria.silva@exemplo.com.br CPF 111.444.777-35 / 11144477735 tel (41) 99876-5432 token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc Bearer abc.def"
    );
    expect(m).not.toMatch(/maria|111\.444|11144477735|99876|eyJ|abc\.def/);
    expect(m).toContain("[email]");
    expect(m).toContain("[cpf]");
    expect(m).toContain("[telefone]");
    expect(m).toContain("[token]");
  });

  it("mantém o resto e corta no limite", () => {
    expect(mascararMensagemErro("relation \"casos\" does not exist")).toBe('relation "casos" does not exist');
    const longa = mascararMensagemErro("x ".repeat(600));
    expect(longa.length).toBe(MENSAGEM_ERRO_MAXIMO);
  });
});

describe("rotaSemQuery", () => {
  it("tira a query string (busca pode ter CPF ou nome)", () => {
    expect(rotaSemQuery("/casos?busca=111.444.777-35")).toBe("/casos");
    expect(rotaSemQuery("/clientes#x")).toBe("/clientes");
    expect(rotaSemQuery("")).toBe("/");
  });
});
