# Deploy no Dokploy — Impressão Sua

Guia para publicar o monorepo com [Dokploy Docker Compose](https://docs.dokploy.com/docs/core/docker-compose).

## Domínios

| Domínio | Serviço Compose | Porta interna |
| :--- | :--- | :--- |
| `impressaosua.com.br` | `web` | `3000` |
| `admin.impressaosua.com.br` | `admin` | `3001` |
| `api.impressaosua.com.br` | `api` | `4000` |

No Dokploy, use o arquivo `docker-compose.dokploy.yml` e mapeie cada domínio ao serviço correspondente ([Domains](https://docs.dokploy.com/docs/core/docker-compose/domains)).

O Postgres **não** publica porta no host — só acessível na rede interna `impressaosua`.

## Pré-requisitos

1. Repositório conectado ao Dokploy (branch de produção).
2. Variáveis de ambiente preenchidas (base em `.env.example` — **nunca** commitar valores reais):
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
   - `S3_*` apontando para **Cloudflare R2** (recomendado) ou MinIO gerenciado
   - `WEB_ORIGIN`, `ADMIN_ORIGIN`, `NEXT_PUBLIC_API_URL`
   - `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (primeiro bootstrap; troque após login)
   - Auth clientes: `CUSTOMER_JWT_SECRET`, `ANON_SESSION_SECRET`, `GOOGLE_*`, `APPLE_*` (ver [`auth-google-apple.md`](./auth-google-apple.md))
   - Auth admin: `ADMIN_JWT_SECRET`, `ADMIN_TOTP_ENCRYPTION_KEY` (ver [`auth-admin-2fa.md`](./auth-admin-2fa.md))
   - IA: `AI_IMAGE_PROVIDER`, `AI_3D_PROVIDER`, `GEMINI_API_KEY` / `FAL_KEY` conforme ambiente
   - WhatsApp: `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE`, `EVOLUTION_USE_MOCK=false` (ver [`whatsapp-evolution.md`](./whatsapp-evolution.md))
   - Pagamentos: `ASAAS_*`, `ABACATEPAY_*` com `*_USE_MOCK=false` (ver [`pagamentos-asaas-abacatepay.md`](./pagamentos-asaas-abacatepay.md))
3. DNS dos 3 hosts apontando para o servidor Dokploy.

## Passos

1. Crie um projeto **Docker Compose** no Dokploy.
2. Selecione `docker-compose.dokploy.yml` como compose file.
3. Configure os secrets/env do projeto.
4. Associe os 3 domínios aos serviços `web`, `admin` e `api`.
5. Faça o deploy. O container `api` roda `prisma migrate deploy` no start.
6. Após o primeiro deploy saudável, rode o seed uma vez:

```bash
# No container da API (exec do Dokploy)
pnpm prisma:seed
```

7. Confirme healthchecks:
   - `https://api.impressaosua.com.br/health`
   - `https://impressaosua.com.br`
   - `https://admin.impressaosua.com.br`

## Storage (R2)

Em produção, preferir R2 em vez de MinIO no mesmo compose:

```env
S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
S3_REGION=auto
S3_FORCE_PATH_STYLE=false
S3_PUBLIC_BASE_URL=https://cdn.impressaosua.com.br
```

O módulo `StorageModule` da API usa o SDK S3 e é compatível com MinIO (local) e R2 (prod).

## Local vs produção

| Arquivo | Uso |
| :--- | :--- |
| `docker-compose.yml` | Dev local — Postgres + MinIO + portas publicadas |
| `docker-compose.dokploy.yml` | Prod — sem publish de DB; domínios via Dokploy |

Evolution API é **opcional** no compose local (`--profile evolution`). Em produção, aponte `EVOLUTION_*` para uma instância externa.

### Subida local do zero

```bash
cp .env.example .env
# Requer Docker Engine/Desktop com o daemon ativo
docker compose up --build
```

Se o ambiente cloud/CI não tiver daemon (`Cannot connect to the Docker daemon`), rode o compose em uma máquina local. Os testes unitários (`pnpm --filter @impressaosua/api test`) não dependem do Docker.

## Troubleshooting

- **Docker daemon ausente:** instale/inicie Docker Desktop ou o serviço `docker` no host; o compose não sobe sem daemon.
- **API unhealthy:** verifique `DATABASE_URL` e logs de `prisma migrate deploy`.
- **Upload falha:** confira `S3_ENDPOINT`, credenciais e bucket.
- **CORS:** `WEB_ORIGIN` e `ADMIN_ORIGIN` devem bater com os domínios públicos HTTPS.
- **WhatsApp/pagamentos em mock:** com `EVOLUTION_USE_MOCK` / `ASAAS_USE_MOCK` / `ABACATEPAY_USE_MOCK=true` o fluxo fecha em memória — útil para smoke sem provedores externos.
