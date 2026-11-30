// Teste de layout: nenhuma página pode rolar para o lado (de 320 px para
// cima). Abre as páginas principais em 7 larguras e confere
// document.documentElement.scrollWidth <= window.innerWidth.
//
// Uso: npm run test:layout
//   BASE_URL       (padrão http://localhost:3000) — um `next start`/`next dev` rodando;
//   AURA_COOKIE    cookie de sessão de um adm_master ("nome=valor"), copiado do
//                  navegador (DevTools → Application → Cookies);
//   CASO_ID        um caso para o detalhe (opcional; senão pega o 1º da lista);
//   PLAYWRIGHT     caminho do pacote playwright, se não estiver instalado no projeto.
// Sai com código 1 se alguma página rolar para o lado.

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? "playwright");

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const COOKIE = process.env.AURA_COOKIE;
const LARGURAS = [
  [360, 800],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1920, 1080],
];
const PAGINAS = ["/", "/casos", "{caso}", "/painel", "/clientes", "/vendas", "/cliques", "/usuarios", "/auditoria", "/materiais", "/seguranca", "/casos/novo"];

if (!COOKIE) {
  console.error("Defina AURA_COOKIE=nome=valor (sessão de um adm_master).");
  process.exit(2);
}
const [nomeCookie, ...resto] = COOKIE.split("=");
const navegador = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const contexto = await navegador.newContext({ locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
await contexto.addCookies([{ name: nomeCookie, value: resto.join("="), url: BASE_URL }]);
const pagina = await contexto.newPage();

let casoId = process.env.CASO_ID;
if (!casoId) {
  await pagina.goto(`${BASE_URL}/casos`, { waitUntil: "networkidle", timeout: 120_000 });
  const href = await pagina.locator('a[href^="/casos/"]:not([href="/casos/novo"])').first().getAttribute("href");
  casoId = href?.split("/")[2];
}

const falhas = [];
for (const [largura, altura] of LARGURAS) {
  await pagina.setViewportSize({ width: largura, height: altura });
  for (const modelo of PAGINAS) {
    const caminho = modelo === "{caso}" ? `/casos/${casoId}` : modelo;
    await pagina.goto(`${BASE_URL}${caminho}`, { waitUntil: "networkidle", timeout: 120_000 });
    await pagina.waitForTimeout(300);
    const { scroll, janela, culpado } = await pagina.evaluate(() => {
      const janela = window.innerWidth;
      // O elemento mais largo que passa da janela ajuda a achar o culpado.
      let culpado = "";
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.right > janela + 1 && getComputedStyle(el).position !== "fixed") {
          const dentroDeRolagem = el.closest("[data-rolagem-interna]");
          if (!dentroDeRolagem) {
            culpado = `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}.${String(el.className).split(" ").slice(0, 3).join(".")} (${Math.round(r.right)}px)`;
            break;
          }
        }
      }
      return { scroll: document.documentElement.scrollWidth, janela, culpado };
    });
    const ok = scroll <= janela;
    console.log(`${ok ? "ok" : "ROLA"}  ${String(largura).padStart(4)}px  ${caminho.padEnd(24)} ${ok ? "" : `scrollWidth ${scroll} > ${janela} — ${culpado}`}`);
    if (!ok) falhas.push(`${largura}px ${caminho}`);
  }
}
await navegador.close();
if (falhas.length) {
  console.error(`\n${falhas.length} página(s) rolando para o lado:\n  ${falhas.join("\n  ")}`);
  process.exit(1);
}
console.log("\nNenhuma página rola para o lado.");
