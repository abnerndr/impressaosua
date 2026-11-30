# Auth do Backoffice (e-mail + senha + 2FA TOTP)

Módulo exclusivo do backoffice em `apps/api` sob o prefixo `/admin/*` (separado do login de clientes Google/Apple em `/auth/*`, T03).

## Variáveis

| Variável | Uso |
| :--- | :--- |
| `ADMIN_JWT_SECRET` | Assinatura dos JWTs pré-2FA e de sessão |
| `ADMIN_TOTP_ENCRYPTION_KEY` | Criptografia AES-256-GCM do secret TOTP no banco |
| `ADMIN_TOTP_ISSUER` | Nome exibido no autenticador (padrão: `ImpressaoSua Admin`) |

Placeholders em `.env.example` — trocar em produção.

## Fluxo

1. `POST /admin/auth/login` — e-mail + senha → `SETUP_2FA_REQUIRED` ou `VERIFY_2FA_REQUIRED` + token `admin_pre_2fa`
2. Setup (primeira vez): `POST /admin/auth/2fa/setup` → QR + secret; `POST /admin/auth/2fa/confirm` com código de 6 dígitos → JWT `admin_session`
3. Login seguinte: `POST /admin/auth/2fa/verify` → JWT `admin_session`
4. Rotas administrativas exigem `AdminAuthGuard` + `AdminSessionGuard` (sem 2FA concluído → 401)
5. Gestão de contas: `GET/POST/PATCH /admin/users` — apenas `ADMIN` (`AdminRolesGuard` + `@Roles(ADMIN)`)

## UI (`apps/admin`)

- `/login` — e-mail e senha
- `/2fa/setup` — QR Code + confirmação
- `/2fa/verify` — código TOTP
- `/contas` — CRUD de contas (somente ADMIN)
