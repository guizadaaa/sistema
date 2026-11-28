import { describe, expect, it } from "vitest";

import { normalizarTexto, semAcento } from "./texto";

describe("semAcento / normalizarTexto", () => {
  it("tira acento e cedilha, mais nada", () => {
    expect(semAcento("São José  Conceição Ação")).toBe("Sao Jose  Conceicao Acao");
  });

  it("mesma saída das cópias antigas", () => {
    // vitrine-tela: sem acento + minúsculas
    expect(normalizarTexto("Pacote  Ônibus", { caixa: "baixa" })).toBe("pacote  onibus");
    // vendedor-opcoes: + espaços simples e aparado
    expect(normalizarTexto("  Jéssica   Müller ", { caixa: "baixa", espacos: true })).toBe("jessica muller");
    // tipos-servico: MAIÚSCULAS + espaços simples; null vira ""
    expect(normalizarTexto("  hotel   três noites ", { caixa: "alta", espacos: true })).toBe("HOTEL TRES NOITES");
    expect(normalizarTexto(null, { caixa: "alta", espacos: true })).toBe("");
  });
});
