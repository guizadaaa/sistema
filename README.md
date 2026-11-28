# Aura

Sistema interno das lojas CVC 1710, 1714 e 1730: acompanhamento de casos
(protocolos), base de clientes e campanhas, vendas, cliques do Linkly e
materiais de apoio. Next.js (App Router) + Supabase (Postgres com RLS,
Auth e Storage).

O guia operacional completo (deploy, espelhos, emergências) está no
[`RUNBOOK.md`](RUNBOOK.md).

## Rodar local

```bash
npm ci
npm run dev    # http://localhost:3000
```

Antes, crie um `.env.local` com `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` (esta só no
servidor). Os valores nunca vão para o Git.

Verificações antes de abrir um PR:

```bash
npx tsc --noEmit
npm run lint
npm test            # vitest
npm run test:rls    # migrations + asserts de RLS num Postgres local
npm run build
```

## Deploy

- **App:** Render (plano Free), pelo Blueprint [`render.yaml`](render.yaml) —
  `npm ci && npm run build` e `npm run start`, deploy automático a cada push
  na branch `claude/new-session-x4vojn`.
- **Banco:** as migrations de `supabase/migrations` são aplicadas pelo GitHub
  Actions ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml))
  depois do merge.
- **Espelhos no GitLab:** rodar `push-all.ps1` na máquina do Guilherme, que
  envia a branch para o GitHub e os dois GitLab (ver RUNBOOK).
