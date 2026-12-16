import { describe, expect, it } from "vitest";

import { dataDaBusca } from "./busca-data";

describe("dataDaBusca", () => {
  it("aceita dd/mm/aaaa e aaaa-mm-dd", () => {
    expect(dataDaBusca("25/12/2026")).toBe("2026-12-25");
    expect(dataDaBusca(" 2026-12-25 ")).toBe("2026-12-25");
  });

  it("recusa data inexistente e texto comum", () => {
    expect(dataDaBusca("31/02/2026")).toBeNull();
    expect(dataDaBusca("Maria")).toBeNull();
    expect(dataDaBusca("12345678901234")).toBeNull();
  });
});
