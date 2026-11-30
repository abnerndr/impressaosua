# Impressão Sua

Monorepo pnpm workspaces da plataforma [impressaosua.com.br](https://impressaosua.com.br).

## Apps e pacotes

| Pacote | Descrição |
| :--- | :--- |
| `apps/api` | NestJS — API central (Prisma, Storage S3, Auth Google/Apple, CORS, Zod) |
| `apps/web` | Next.js App Router — site principal |
| `apps/admin` | Next.js App Router — backoffice |
| `packages/shared` | Schemas Zod e tipos compartilhados |
| `packages/model-3d-viewer` | Visualizador 3D (R3F + drei) compartilhado web/admin |

## Pré-requisitos

- Node.js ≥ 20
- [pnpm](https://pnpm.io/) 10+
- Docker + Docker Compose (para stack completa)

## Setup local (apps)

```bash
cp .env.example .env
pnpm install
pnpm build:shared
pnpm --filter @impressaosua/api prisma:generate
```

Com Postgres no ar (`DATABASE_URL` no `.env`):

```bash
pnpm --filter @impressaosua/api prisma:migrate
pnpm --filter @impressaosua/api prisma:seed
```

## Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

Serviços: Postgres `:5432`, MinIO `:9000`/`:9001`, API `:4000`, Web `:3000`, Admin `:3001`.

Evolution API (opcional): `docker compose --profile evolution up -d`.

Produção Dokploy: ver [`docs/deploy-dokploy.md`](./docs/deploy-dokploy.md) e `docker-compose.dokploy.yml`.

Auth clientes (Google/Apple + sync de histórico): [`docs/auth-google-apple.md`](./docs/auth-google-apple.md).

## Scripts

```bash
pnpm --filter @impressaosua/api start:dev   # :4000
pnpm --filter @impressaosua/web dev         # :3000
pnpm --filter @impressaosua/admin dev       # :3001
pnpm typecheck
pnpm build
```

## Notas

- Frontends importam `@impressaosua/shared` e `@impressaosua/model-3d-viewer` (transpilePackages no Next.js).
- Demo do visualizador: `/visualizador-3d` em web e admin.
