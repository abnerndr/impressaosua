# Impressão Sua

Monorepo pnpm workspaces da plataforma [impressaosua.com.br](https://impressaosua.com.br).

## Apps e pacotes

| Pacote | Descrição |
| :--- | :--- |
| `apps/api` | NestJS — API central (Prisma, Storage S3, Auth Google/Apple, Admin 2FA, LangChain, WhatsApp, Pagamentos) |
| `apps/web` | Next.js App Router — site principal (home, catálogo, Crie sua Arte, checkout) |
| `apps/admin` | Next.js App Router — backoffice (orçamentos, catálogo, precificação, impressão) |
| `packages/shared` | Schemas Zod e tipos compartilhados |
| `packages/model-3d-viewer` | Visualizador 3D (R3F + drei) compartilhado web/admin |

## Pré-requisitos

- Node.js ≥ 20
- [pnpm](https://pnpm.io/) 10+
- **Docker + Docker Compose** (daemon em execução) para a stack completa

> **Nota cloud/CI:** se `docker compose up` falhar com erro de daemon (`Cannot connect to the Docker daemon`), rode o compose em uma máquina local com Docker Desktop/Engine ativo. Os testes unitários da API não dependem do daemon.

## Setup local do zero

```bash
cp .env.example .env
pnpm install
pnpm build:shared
pnpm --filter @impressaosua/api prisma:generate
```

### Opção A — Docker Compose (recomendado)

```bash
docker compose up --build
```

Serviços:

| Serviço | URL / porta |
| :--- | :--- |
| Postgres | `:5432` |
| MinIO API / Console | `:9000` / `:9001` |
| API | http://localhost:4000 |
| Web | http://localhost:3000 |
| Admin | http://localhost:3001 |

Evolution API (WhatsApp, opcional):

```bash
docker compose --profile evolution up -d
```

Na primeira subida o container da API aplica migrations e seed (`SEED_ADMIN_*`).

### Opção B — Apps no host (Postgres/MinIO via Docker)

```bash
docker compose up -d postgres minio minio-init
# Com DATABASE_URL apontando para localhost:
pnpm --filter @impressaosua/api prisma:migrate
pnpm --filter @impressaosua/api prisma:seed
pnpm --filter @impressaosua/api start:dev   # :4000
pnpm --filter @impressaosua/web dev         # :3000
pnpm --filter @impressaosua/admin dev       # :3001
```

## Documentação

| Guia | Conteúdo |
| :--- | :--- |
| [`docs/ia-langchain.md`](./docs/ia-langchain.md) | Pipeline LangChain 2D/3D, providers mock/reais |
| [`docs/apis-3d.md`](./docs/apis-3d.md) | APIs econômicas image→3D (Trellis, Hunyuan, etc.) |
| [`docs/auth-google-apple.md`](./docs/auth-google-apple.md) | OAuth clientes + sync de histórico |
| [`docs/auth-admin-2fa.md`](./docs/auth-admin-2fa.md) | Login backoffice + TOTP |
| [`docs/whatsapp-evolution.md`](./docs/whatsapp-evolution.md) | Evolution API, QR e alertas |
| [`docs/pagamentos-asaas-abacatepay.md`](./docs/pagamentos-asaas-abacatepay.md) | Asaas (cartão) + AbacatePay (Pix) + webhooks |
| [`docs/deploy-dokploy.md`](./docs/deploy-dokploy.md) | Deploy com `docker-compose.dokploy.yml` |
| [`docs/qa-fluxo-critico.md`](./docs/qa-fluxo-critico.md) | Checklist QA ponta a ponta + cobertura de testes |

## Scripts

```bash
pnpm typecheck
pnpm build
pnpm --filter @impressaosua/api test
```

## Segurança e branding

- Segredos só via `.env` / secrets do Dokploy — `.env.example` traz **placeholders**, nunca chaves reais.
- Interface e prompts de IA são **100% autorais** (sem nomes/marcas registradas de terceiros).
- Filamento (g) e tempo de impressão (h) **nunca** aparecem nas respostas públicas nem na UI do site.

## Notas

- Frontends importam `@impressaosua/shared` e `@impressaosua/model-3d-viewer` (`transpilePackages` no Next.js).
- Demo do visualizador: `/visualizador-3d` em web e admin.
