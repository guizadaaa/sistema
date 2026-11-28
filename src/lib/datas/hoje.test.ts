import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { hojeLocalIso, dataLocalSaoPaulo } from "@/lib/casos/prazo";
import { hojeSaoPaulo as hojeLinkly } from "@/lib/linkly/mes";

import { dataSaoPaulo, hojeSaoPaulo } from "./hoje";

// O processo em UTC (como um servidor sem TZ configurado): o resultado tem
// que continuar sendo a data de São Paulo.
const tzOriginal = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "UTC";
});
afterAll(() => {
  process.env.TZ = tzOriginal;
});

describe("hoje em São Paulo", () => {
  // 27/11 23:30 em São Paulo = 28/11 02:30 UTC.
  const agora = new Date("2026-11-28T02:30:00Z");

  it("23:30 em São Paulo ainda é o dia de São Paulo, com o processo em UTC", () => {
    expect(new Date(agora).getUTCDate()).toBe(28);
    expect(hojeSaoPaulo(agora)).toBe("2026-11-27");
  });

  it("as funções antigas apontam para a mesma", () => {
    expect(hojeLocalIso(agora)).toBe("2026-11-27");
    expect(hojeLinkly(agora)).toBe("2026-11-27");
    expect(dataLocalSaoPaulo(agora)).toBe("2026-11-27");
    expect(dataSaoPaulo("2026-11-28T02:59:59Z")).toBe("2026-11-27");
    expect(dataSaoPaulo("2026-11-28T03:00:00Z")).toBe("2026-11-28");
  });
});
