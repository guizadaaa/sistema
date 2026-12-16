import { describe, expect, it } from "vitest";

import { lerOrdemFiltro, lerPagina, segmentosStatus, statusAoClicar, urlCasos } from "./barra-status";

describe("barra de status", () => {
  it("segmentos na ordem da lista, zerados inclusive, com percentual", () => {
    const s = segmentosStatus({ inicial: 25, recepcionado: 0, em_andamento_interno: 20, pendente_fornecedor: 0, pendente_cliente: 0, reavaliacao: 5, ouvidoria: 0, resolvido: 75 });
    expect(s.map((x) => x.status)).toEqual(["inicial", "recepcionado", "em_andamento_interno", "pendente_fornecedor", "pendente_cliente", "reavaliacao", "ouvidoria", "resolvido"]);
    expect(s.find((x) => x.status === "em_andamento_interno")).toEqual({ status: "em_andamento_interno", quantidade: 20, percentual: 16 });
    expect(s.find((x) => x.status === "recepcionado")?.quantidade).toBe(0);
  });

  it("sem casos: tudo zero", () => {
    expect(segmentosStatus({ inicial: 0, recepcionado: 0, em_andamento_interno: 0, pendente_fornecedor: 0, pendente_cliente: 0, reavaliacao: 0, ouvidoria: 0, resolvido: 0 }).every((x) => x.percentual === 0)).toBe(true);
  });

  it("clicar aplica o status; clicar de novo volta para Todos", () => {
    expect(statusAoClicar(undefined, "inicial")).toBe("inicial");
    expect(statusAoClicar("recepcionado", "inicial")).toBe("inicial");
    expect(statusAoClicar("inicial", "inicial")).toBeUndefined();
  });

  it("URL mantém os outros filtros e troca só o pedido", () => {
    const f = { filial: "1714" as const, busca: "maria", status: "inicial" as const, mostrarTeste: true };
    expect(urlCasos(f, { status: "resolvido" })).toBe("/casos?busca=maria&status=resolvido&filial=1714&mostrarTeste=1");
    expect(urlCasos(f, { status: undefined })).toBe("/casos?busca=maria&filial=1714&mostrarTeste=1");
    expect(urlCasos({}, { prazo: "vencido" })).toBe("/casos?prazo=vencido");
    expect(urlCasos({})).toBe("/casos");
  });
});

describe("urlCasos — prioridade e ordem", () => {
  it("prioridade= e ordem=prioridade entram na URL e saem com undefined", () => {
    const f = { aberto: true, prioridade: "urgente" as const, ordem: "prioridade" as const };
    expect(urlCasos(f)).toBe("/casos?prioridade=urgente&aberto=1&ordem=prioridade");
    expect(urlCasos(f, { prioridade: undefined })).toBe("/casos?aberto=1&ordem=prioridade");
    expect(urlCasos({}, { prioridade: "sem" })).toBe("/casos?prioridade=sem");
  });

  it("lerOrdemFiltro só aceita parado e prioridade", () => {
    expect([lerOrdemFiltro("parado"), lerOrdemFiltro("prioridade"), lerOrdemFiltro("x")]).toEqual(["parado", "prioridade", undefined]);
  });
});

describe("urlCasos — página", () => {
  it("só a mudança de página mantém os filtros e troca a página; qualquer outra volta para a 1", () => {
    const f = { filial: "1714" as const, pagina: 3 };
    expect(urlCasos(f)).toBe("/casos?filial=1714&pagina=3");
    expect(urlCasos(f, { pagina: 4 })).toBe("/casos?filial=1714&pagina=4");
    expect(urlCasos(f, { pagina: 1 })).toBe("/casos?filial=1714");
    expect(urlCasos(f, { status: "inicial" })).toBe("/casos?status=inicial&filial=1714");
    expect(urlCasos(f, { ordem: "parado" })).toBe("/casos?filial=1714&ordem=parado");
  });

  it("lerPagina aceita só números a partir de 1", () => {
    expect([lerPagina("2"), lerPagina("0"), lerPagina("-1"), lerPagina("abc"), lerPagina(undefined)]).toEqual([2, 1, 1, 1, 1]);
  });
});
