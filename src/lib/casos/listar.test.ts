import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake mínimo do query builder do supabase-js: cada chamada de filtro
// (.eq/.ilike/.gte/.lte/.in) refina um array em memória; `await` funciona
// porque o objeto é "thenable" (.then), igual ao builder real do
// postgrest-js. Não simula RLS nem policies — só a forma da query, que é o
// que este teste quer garantir (nenhuma interpolação crua vira `.or()`).
type Row = Record<string, unknown>;

function criarSupabaseFake(tabelas: Record<string, Row[]>) {
  return {
    // nomes_usuarios_casos: no banco real só devolve nomes de participantes
    // de casos visíveis (testado em supabase/tests/17_*); aqui basta
    // devolver (id, nome) dos donos dos casos pedidos.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- argumentos variam por função
    rpc(funcao: string, args: any) {
      // casos_lista_pagina: no banco filtra, ordena e pagina (ordem testada em
      // supabase/tests/51_*); aqui só aplica os filtros que este teste usa,
      // na ordem dos dados.
      if (funcao === "casos_lista_pagina") {
        const linhas = (tabelas.casos ?? []).filter(
          (c) =>
            c.caso_teste === Boolean(args.p_teste) &&
            (!args.p_ids || args.p_ids.includes(c.id)) &&
            (!args.p_vendedor || c.vendedor_dono === args.p_vendedor) &&
            (!args.p_data_inicio || String(c.criado_em) >= `${args.p_data_inicio}T00:00:00`) &&
            (!args.p_data_fim || String(c.criado_em) <= `${args.p_data_fim}T23:59:59.999`)
        );
        const pagina = linhas.slice(args.p_offset, args.p_offset + args.p_limite);
        return Promise.resolve({ data: pagina.map((c) => ({ id: c.id, total: linhas.length })), error: null });
      }
      if (funcao !== "nomes_usuarios_casos") throw new Error(`rpc inesperada: ${funcao}`);
      const donos = new Set(
        (tabelas.casos ?? []).filter((c) => args.p_caso_ids.includes(c.id as string)).map((c) => c.vendedor_dono)
      );
      const data = (tabelas.usuarios ?? [])
        .filter((u) => donos.has(u.id))
        .map((u) => ({ id: u.id, nome_completo: u.nome_completo }));
      return Promise.resolve({ data, error: null });
    },
    from(tabela: string) {
      let filtrado = tabelas[tabela] ?? [];
      const builder = {
        select() {
          return builder;
        },
        order() {
          return builder;
        },
        eq(coluna: string, valor: unknown) {
          filtrado = filtrado.filter((r) => r[coluna] === valor);
          return builder;
        },
        ilike(coluna: string, padrao: string) {
          const agulha = padrao.replace(/^%|%$/g, "").toLowerCase();
          filtrado = filtrado.filter((r) => String(r[coluna] ?? "").toLowerCase().includes(agulha));
          return builder;
        },
        gte(coluna: string, valor: string) {
          filtrado = filtrado.filter((r) => String(r[coluna]) >= valor);
          return builder;
        },
        lte(coluna: string, valor: string) {
          filtrado = filtrado.filter((r) => String(r[coluna]) <= valor);
          return builder;
        },
        in(coluna: string, valores: unknown[]) {
          filtrado = filtrado.filter((r) => valores.includes(r[coluna]));
          return builder;
        },
        then(resolve: (v: { data: Row[]; error: null }) => void) {
          resolve({ data: filtrado, error: null });
        },
      };
      return builder;
    },
  };
}

const createClientMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

const { listarCasos } = await import("./listar");

const CASOS_FIXTURE: Row[] = [
  {
    id: "c1",
    protocolo: 100,
    cliente_nome: "Maria (Filial Centro)",
    status_atual: "inicial",
    prazo_vigencia: "2026-12-31",
    tipo_caso: "alteracao_data",
    filial: "1710",
    criado_em: "2026-01-10T10:00:00",
    vendedor_dono: "v1",
    contrato_numero: "17100000000001",
    cliente_cpf: "11144477735",
    caso_teste: false,
  },
  {
    id: "c2",
    protocolo: 101,
    cliente_nome: "João Silva",
    status_atual: "inicial",
    prazo_vigencia: "2026-12-31",
    tipo_caso: "alteracao_data",
    filial: "1710",
    criado_em: "2026-06-15T10:00:00",
    vendedor_dono: "v1",
    contrato_numero: "17100000000002",
    cliente_cpf: "22233344456",
    caso_teste: false,
  },
  {
    id: "c3",
    protocolo: 102,
    cliente_nome: "Caso de Teste",
    status_atual: "inicial",
    prazo_vigencia: "2026-12-31",
    tipo_caso: "alteracao_data",
    filial: "1710",
    criado_em: "2026-06-20T10:00:00",
    vendedor_dono: "v1",
    contrato_numero: "17100000000003",
    cliente_cpf: "33344455567",
    caso_teste: true,
  },
];

const CONTRATOS_ADICIONAIS_FIXTURE: Row[] = [{ caso_id: "c2", contrato_numero: "99999999999999" }];
const USUARIOS_FIXTURE: Row[] = [{ id: "v1", nome_completo: "Vendedor Um" }];

beforeEach(() => {
  createClientMock.mockResolvedValue(
    criarSupabaseFake({
      casos: CASOS_FIXTURE,
      casos_contratos_adicionais: CONTRATOS_ADICIONAIS_FIXTURE,
      usuarios: USUARIOS_FIXTURE,
    })
  );
});

describe("listarCasos — busca geral (bug B1)", () => {
  it("nome de cliente com parênteses não quebra a busca (antes: .or() cru interpolava o termo)", async () => {
    const resultado = await listarCasos({ busca: "Maria (Filial Centro)" });
    expect(resultado.casos.map((c) => c.id)).toEqual(["c1"]);
  });

  it("busca por protocolo numérico", async () => {
    const resultado = await listarCasos({ busca: "101" });
    expect(resultado.casos.map((c) => c.id)).toEqual(["c2"]);
  });

  it("busca geral acha pelo contrato adicional, não só o principal", async () => {
    const resultado = await listarCasos({ busca: "9999" });
    expect(resultado.casos.map((c) => c.id)).toEqual(["c2"]);
  });

  it("busca geral com 11 dígitos casa por CPF (com ou sem máscara)", async () => {
    const resultado = await listarCasos({ busca: "111.444.777-35" });
    expect(resultado.casos.map((c) => c.id)).toEqual(["c1"]);
  });
});

describe("listarCasos — filtros novos", () => {
  it("filtro de período exclui casos abertos fora do intervalo", async () => {
    const resultado = await listarCasos({ dataInicio: "2026-06-01", dataFim: "2026-06-30" });
    expect(resultado.casos.map((c) => c.id)).toEqual(["c2"]);
  });

  it("busca + período combinados são interseção (AND), não união", async () => {
    const resultado = await listarCasos({ busca: "Maria", dataInicio: "2026-06-01", dataFim: "2026-06-30" });
    expect(resultado.casos).toEqual([]);
  });
});

describe("listarCasos — casos de teste", () => {
  it("sem mostrarTeste, casos de teste ficam de fora por padrão", async () => {
    const resultado = await listarCasos({});
    expect(resultado.casos.map((c) => c.id)).toEqual(["c1", "c2"]);
  });

  it("com mostrarTeste, aparecem SOMENTE os casos de teste (sem os reais)", async () => {
    const resultado = await listarCasos({ mostrarTeste: true });
    expect(resultado.casos.map((c) => c.id)).toEqual(["c3"]);
  });

  it("mostrarTeste combina com os demais filtros", async () => {
    expect((await listarCasos({ mostrarTeste: true, busca: "Caso de Teste" })).casos.map((c) => c.id)).toEqual(["c3"]);
    expect((await listarCasos({ mostrarTeste: true, busca: "Maria" })).casos).toEqual([]);
  });
});

describe("listarCasos — data de resolução", () => {
  it("caso Resolvido recebe resolvidoEm = entrada mais recente em Resolvido; demais ficam null", async () => {
    createClientMock.mockResolvedValue(
      criarSupabaseFake({
        casos: [{ ...CASOS_FIXTURE[0], status_atual: "resolvido" }, CASOS_FIXTURE[1]],
        casos_contratos_adicionais: [],
        usuarios: USUARIOS_FIXTURE,
        status_historico: [
          // Resolvido, reaberto e resolvido de novo — vale a resolução vigente (a mais recente).
          { caso_id: "c1", status: "resolvido", entrou_em: "2026-08-01T15:00:00Z" },
          { caso_id: "c1", status: "reavaliacao", entrou_em: "2026-08-05T15:00:00Z" },
          { caso_id: "c1", status: "resolvido", entrou_em: "2026-08-10T15:00:00Z" },
          { caso_id: "c2", status: "resolvido", entrou_em: "2026-07-01T15:00:00Z" },
        ],
      })
    );

    const resultado = await listarCasos({});

    expect(resultado.casos.find((c) => c.id === "c1")?.resolvidoEm).toBe("2026-08-10T15:00:00Z");
    // c2 não está Resolvido hoje (status_atual inicial) — histórico antigo não conta.
    expect(resultado.casos.find((c) => c.id === "c2")?.resolvidoEm).toBeNull();
  });
});

describe("listarCasos — nome do dono", () => {
  it("resolve o nome via nomes_usuarios_casos, nunca SELECT direto em usuarios (RLS escondia de vendedor/gerente)", async () => {
    const fake = criarSupabaseFake({ casos: CASOS_FIXTURE, casos_contratos_adicionais: [], usuarios: USUARIOS_FIXTURE });
    const fromOriginal = fake.from.bind(fake);
    const tabelasLidas: string[] = [];
    fake.from = (tabela: string) => {
      tabelasLidas.push(tabela);
      return fromOriginal(tabela);
    };
    createClientMock.mockResolvedValue(fake);

    const resultado = await listarCasos({});

    expect(resultado.casos.map((c) => c.donoNome)).toEqual(["Vendedor Um", "Vendedor Um"]);
    expect(tabelasLidas).not.toContain("usuarios");
  });
});

describe("listarCasos — filtro Vendedor (dono do caso)", () => {
  it("filtra por vendedor_dono e combina com os demais filtros (AND)", async () => {
    createClientMock.mockResolvedValue(
      criarSupabaseFake({
        casos: [...CASOS_FIXTURE, { ...CASOS_FIXTURE[1], id: "c4", protocolo: 103, vendedor_dono: "v2" }],
        casos_contratos_adicionais: [],
        usuarios: [...USUARIOS_FIXTURE, { id: "v2", nome_completo: "Vendedor Dois" }],
      })
    );

    expect((await listarCasos({ vendedor: "v2" })).casos.map((c) => c.id)).toEqual(["c4"]);
    expect((await listarCasos({ vendedor: "v1" })).casos.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect((await listarCasos({ vendedor: "v2", busca: "Maria" })).casos).toEqual([]);
  });
});

describe("listarCasos — busca por recibo recadastrado", () => {
  it("busca geral encontra o caso pelo número (ou parte) do recibo recadastrado", async () => {
    createClientMock.mockResolvedValue(
      criarSupabaseFake({
        casos: CASOS_FIXTURE,
        casos_contratos_adicionais: [],
        casos_recibos_recadastrados: [{ caso_id: "c2", recibo_numero: "17109999000777" }],
        usuarios: USUARIOS_FIXTURE,
      })
    );

    expect((await listarCasos({ busca: "9999000777" })).casos.map((c) => c.id)).toEqual(["c2"]);
  });
});

describe("listarCasos — busca por contrato de origem", () => {
  it("busca geral encontra o caso de cancelamento pelo contrato de origem", async () => {
    createClientMock.mockResolvedValue(
      criarSupabaseFake({
        casos: [...CASOS_FIXTURE, { ...CASOS_FIXTURE[1], id: "c5", protocolo: 105, contrato_origem: "17105555000001" }],
        casos_contratos_adicionais: [],
        casos_recibos_recadastrados: [],
        usuarios: USUARIOS_FIXTURE,
      })
    );

    const resultado = await listarCasos({ busca: "5555000001" });
    expect(resultado.casos.map((c) => c.id)).toEqual(["c5"]);
    expect(resultado.casos[0].contrato_origem).toBe("17105555000001");
  });
});
