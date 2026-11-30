# Autenticação de clientes — Google e Apple

Login do site (`apps/web`) via **Google OAuth 2.0** e **Sign in with Apple**. A API NestJS (`apps/api`) valida o provedor, faz upsert em `customers` e emite **JWT em cookie HTTP-only** (`impressaosua_customer_session`).

Após o login, o front chama `POST /auth/sync-local-history` para vincular artes criadas anonimamente à conta.

## Variáveis de ambiente

Copie de `.env.example` (placeholders — **não** commitar segredos reais):

```env
# Sessão do cliente
CUSTOMER_JWT_SECRET=change-me-customer-jwt-secret-min-16
CUSTOMER_JWT_EXPIRES_IN=7d
CUSTOMER_COOKIE_MAX_AGE_DAYS=7
COOKIE_SECURE=false

# mock = adapters locais para dev/testes | real = Google/Apple oficiais
AUTH_OAUTH_MODE=mock

# Google Cloud Console — OAuth 2.0 Client (Web)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:4000/auth/google/callback

# Apple Developer — Services ID + Key
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=
APPLE_REDIRECT_URI=http://localhost:4000/auth/apple/callback
```

Em produção: `COOKIE_SECURE=true`, `AUTH_OAUTH_MODE=real`, redirect URIs HTTPS (`https://api.impressaosua.com.br/...`) e `WEB_ORIGIN=https://impressaosua.com.br`.

## Google Cloud Console

1. Crie (ou use) um projeto em [Google Cloud Console](https://console.cloud.google.com/).
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
3. Tipo **Web application**.
4. **Authorized JavaScript origins:** `http://localhost:3000` e `https://impressaosua.com.br`.
5. **Authorized redirect URIs:**
   - Dev: `http://localhost:4000/auth/google/callback`
   - Prod: `https://api.impressaosua.com.br/auth/google/callback`
6. Copie **Client ID** e **Client Secret** para `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
7. Na tela de consentimento OAuth, publique o app (ou adicione test users) com escopos `openid`, `email`, `profile`.

### Fluxos suportados

| Fluxo | Endpoint | Uso |
| :--- | :--- | :--- |
| Redirect | `GET /auth/google` → callback | Botão “Entrar com Google” full-page |
| ID token (GIS) | `POST /auth/google/token` `{ "idToken": "..." }` | Google Identity Services / One Tap |

## Apple Developer

1. Em [Apple Developer](https://developer.apple.com/account/) → **Certificates, Identifiers & Profiles**.
2. Crie um **App ID** com a capability **Sign In with Apple**.
3. Crie um **Services ID** (será o `APPLE_CLIENT_ID`, ex.: `br.com.impressaosua.web`).
4. Em Services ID → **Sign In with Apple → Configure**:
   - Domains: `localhost` (dev) / `impressaosua.com.br` e `api.impressaosua.com.br`
   - Return URLs: `http://localhost:4000/auth/apple/callback` e `https://api.impressaosua.com.br/auth/apple/callback`
5. Crie uma **Key** com Sign In with Apple, baixe o `.p8` uma vez.
6. Preencha:
   - `APPLE_CLIENT_ID` = Services ID
   - `APPLE_TEAM_ID` = Team ID (canto superior da conta)
   - `APPLE_KEY_ID` = Key ID
   - `APPLE_PRIVATE_KEY` = conteúdo do `.p8` (pode usar `\n` escapado em env de uma linha)

### Fluxos suportados

| Fluxo | Endpoint | Uso |
| :--- | :--- | :--- |
| Redirect form_post | `GET /auth/apple` → `POST /auth/apple/callback` | Apple hospeda o formulário e posta `id_token` |
| Identity token | `POST /auth/apple/token` `{ "idToken", "fullName?" }` | Apple JS no browser |

A validação do identity token usa JWKS público (`https://appleid.apple.com/auth/keys`), checando `iss`, `aud`, `exp` e assinatura RS256.

## Cookie e sessão

- Nome: `impressaosua_customer_session`
- Flags: `HttpOnly`, `SameSite=Lax`, `Secure` em produção
- Payload JWT: `{ sub: customerId, email, typ: "customer" }`
- CORS da API usa `credentials: true` — o front deve chamar com `credentials: "include"`

### Endpoints de sessão

| Método | Rota | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/auth/me` | Cookie/JWT | Cliente atual |
| `POST` | `/auth/logout` | — | Limpa cookie |
| `POST` | `/auth/sync-local-history` | Cookie/JWT | Migra artes anônimas |
| `GET` | `/auth/my-arts` | Cookie/JWT | Lista `art_projects` do cliente |

### Body de sync

```json
{
  "artProjectIds": ["clx..."],
  "anonymousSessionToken": "token-cru-do-localStorage"
}
```

O backend hasheia o token (SHA-256), marca `anonymous_sessions.migrated_customer_id` e seta `art_projects.customer_id`.

## Modo mock (dev / testes)

Com `AUTH_OAUTH_MODE=mock`:

```bash
curl -c cookies.txt -X POST http://localhost:4000/auth/mock/login \
  -H 'Content-Type: application/json' \
  -d '{"provider":"google","email":"demo@impressaosua.com.br","name":"Demo"}'
```

Os adapters mock também aceitam tokens no formato:

```text
mock-google:<providerUserId>:<email>[:<name>]
mock-apple:<providerUserId>:<email>[:<name>]
```

via `POST /auth/google/token` ou `POST /auth/apple/token` com `{ "idToken": "mock-google:..." }` quando o modo mock está ativo (os providers injetados são os mocks).

## Front (`apps/web`)

Helpers em `apps/web/src/lib/auth.ts` e botões em `apps/web/src/components/auth-login-buttons.tsx`:

1. Redirecionar para `${API}/auth/google` ou `${API}/auth/apple`.
2. Em `/minhas-artes`, se logado, chamar `syncLocalHistory()` e depois `GET /auth/my-arts`.

## Segurança

- Nunca versionar Client Secret / `.p8` reais.
- Rotacionar `CUSTOMER_JWT_SECRET` invalida todas as sessões.
- Não expor filamento/tempo de impressão nestes endpoints (campos ocultos ficam em T05+/backoffice).
