import { describe, expect, it } from "vitest";

import { duracaoEmDiasFracionarios, formatarDuracaoEmDias } from "./duracao";

describe("formatarDuracaoEmDias", () => {
  it("formatos do interval do Postgres", () => {
    expect(formatarDuracaoEmDias("02:30:00")).toBe("Menos de 1 dia");
    expect(formatarDuracaoEmDias("1 day 03:00:00")).toBe("1 dia");
    expect(formatarDuracaoEmDias("240 days 10:00:00.123")).toBe("240 dias");
  });

  it("dias exatos, sem horas (\"1 day\") — antes aparecia em inglês na tela", () => {
    expect(formatarDuracaoEmDias("1 day")).toBe("1 dia");
    expect(formatarDuracaoEmDias("3 days")).toBe("3 dias");
    expect(duracaoEmDiasFracionarios("3 days")).toBe(3);
    expect(duracaoEmDiasFracionarios("1 day 12:00:00")).toBe(1.5);
  });

  it("texto que não é intervalo volta como veio", () => {
    expect(formatarDuracaoEmDias("—")).toBe("—");
    expect(duracaoEmDiasFracionarios("x")).toBe(0);
  });
});
