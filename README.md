# Impressão Sua

Monorepo pnpm workspaces da plataforma [impressaosua.com.br](https://impressaosua.com.br).

## Apps e pacotes

| Pacote | Descrição |
| :--- | :--- |
| `apps/api` | NestJS — API central (CORS + validação Zod global) |
| `apps/web` | Next.js App Router — site principal |
| `apps/admin` | Next.js App Router — backoffice |
| `packages/shared` | Schemas Zod e tipos compartilhados |

## Pré-requisitos

- Node.js ≥ 20
- [pnpm](https://pnpm.io/) 10+

## Setup

```bash
pnpm install
pnpm build:shared
```

## Scripts

```bash
pnpm --filter @impressaosua/api start:dev   # :4000
pnpm --filter @impressaosua/web dev         # :3000
pnpm --filter @impressaosua/admin dev       # :3001
pnpm typecheck
pnpm build
```

## Notas

- Prisma/DB e Docker ficam para a tarefa T02.
- Frontends importam `@impressaosua/shared` (transpilePackages no Next.js).
