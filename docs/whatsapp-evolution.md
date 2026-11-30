# WhatsApp via Evolution API (T11)

O `WhatsappModule` em `apps/api` envia alertas de orçamento e mensagens de aprovação pelo WhatsApp, usando a [Evolution API](https://docs.evolutionfoundation.com.br/evolution-api) atrás de uma interface (`EvolutionClient`).

## Variáveis

| Variável | Uso |
| :--- | :--- |
| `EVOLUTION_API_URL` ou `EVOLUTION_SERVER_URL` | Base URL da Evolution (ex.: `http://localhost:8080`) |
| `EVOLUTION_API_KEY` | Header `apikey` da Evolution |
| `EVOLUTION_INSTANCE` | Nome da instância WhatsApp (ex.: `impressaosua`) |
| `EVOLUTION_USE_MOCK` | `true` (padrão) usa stub em memória; `false` + key/instance → HTTP real |
| `ADMIN_ORIGIN` | Link do orçamento no alerta da equipe |
| `WEB_ORIGIN` | Base do link de pagamento (`/pagar/{token}`) — página implementada em T12 |

Placeholders em `.env.example`.

## Subir Evolution local (opcional)

```bash
docker compose --profile evolution up -d
```

A API Evolution fica em `http://localhost:8080` (ou `EVOLUTION_PORT`).

## Conectar instância e QR Code

1. Crie a instância (ajuste host/key):

```bash
curl -s -X POST "http://localhost:8080/instance/create" \
  -H "apikey: $EVOLUTION_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "instanceName": "impressaosua",
    "integration": "WHATSAPP-BAILEYS",
    "qrcode": true
  }'
```

2. Obtenha o QR Code:

```bash
curl -s "http://localhost:8080/instance/connect/impressaosua" \
  -H "apikey: $EVOLUTION_API_KEY"
```

Escaneie o QR com o WhatsApp do número que enviará as mensagens (app → Aparelhos conectados).

3. Confira o status:

```bash
curl -s "http://localhost:8080/instance/connectionState/impressaosua" \
  -H "apikey: $EVOLUTION_API_KEY"
```

Estado esperado: `open`.

4. No `.env` da API:

```env
EVOLUTION_USE_MOCK=false
EVOLUTION_API_URL=http://localhost:8080
EVOLUTION_API_KEY=change-me-evolution-key
EVOLUTION_INSTANCE=impressaosua
```

## Fluxos da aplicação

### Novo orçamento (`POST /quotes`)

1. Persiste cliente provisório + `quotes_orders` (`pending_review`).
2. Para cada `admin_users` ativo com `receive_quote_alerts = true`:
   - cria linha em `notifications` com `channel = backoffice`;
   - se o admin tiver `whatsapp`, envia texto via Evolution e registra `channel = whatsapp` com `delivery_status` (`sent` / `failed`).

### Aprovar orçamento (`POST /admin/quotes/:id/approve`)

Requer sessão admin pós-2FA.

1. Define `final_price`, `payment_token` e status `approved_awaiting_payment`.
2. Monta link placeholder `{WEB_ORIGIN}/pagar/{token}` (cobrança real em T12).
3. Envia WhatsApp ao cliente com valor final + link.
4. Grava log em `notifications` (`channel = whatsapp`, `delivery_status`).

## Adapter e testes

- Interface: `EvolutionClient` (`sendText`).
- Produção: `EvolutionHttpClient` → `POST /message/sendText/{instance}`.
- Testes / local sem Evolution: `EvolutionMockClient` (ativado por `EVOLUTION_USE_MOCK=true` ou ausência de key/instance).

Payload HTTP (Evolution v2):

```json
{ "number": "5511999999999", "text": "mensagem", "linkPreview": true }
```
