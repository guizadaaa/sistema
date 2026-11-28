import { describe, expect, it } from "vitest";

import { emGb, LIMITE_ARQUIVOS_BYTES, LIMITE_BANCO_BYTES, nivelUso, urlUsoSupabase } from "./uso-supabase";

describe("uso do Supabase", () => {
  it("limites do plano grátis: 0,5 GB de banco e 1 GB de arquivos", () => {
    expect(emGb(LIMITE_BANCO_BYTES)).toBe("0,5 GB");
    expect(emGb(LIMITE_ARQUIVOS_BYTES)).toBe("1 GB");
    expect(emGb(0.16 * 1024 ** 3)).toBe("0,16 GB");
  });

  it("amarelo acima de 70%, vermelho acima de 90%", () => {
    expect(nivelUso(70, 100)).toBe("normal");
    expect(nivelUso(71, 100)).toBe("atencao");
    expect(nivelUso(90, 100)).toBe("atencao");
    expect(nivelUso(91, 100)).toBe("critico");
  });

  it("link de Usage só a partir da URL pública do projeto", () => {
    expect(urlUsoSupabase("https://abcxyz123.supabase.co")).toBe("https://supabase.com/dashboard/project/abcxyz123/usage");
    expect(urlUsoSupabase("http://localhost:54321")).toBeNull();
    expect(urlUsoSupabase(undefined)).toBeNull();
  });
});
