# Pagamentos — Asaas (Cartão) + AbacatePay (Pix)

O `PaymentsModule` em `apps/api` gera cobranças e confirma pagamentos via webhook. A página pública `/pagar/[token]` em `apps/web` oferece a escolha entre **Pix** e **Cartão**.

## Variáveis

| Variável | Uso |
| :--- | :--- |
| `ASAAS_API_URL` | Base da API Asaas (sandbox: `https://sandbox.asaas.com/api`) |
| `ASAAS_API_KEY` | Token de acesso Asaas (`access_token`) |
| `ASAAS_WEBHOOK_TOKEN` | Token configurado no webhook Asaas (`asaas-access-token`) |
| `ASAAS_USE_MOCK` | `true` (padrão) usa stub; `false` + key → HTTP real |
| `ABACATEPAY_API_URL` | Base da API (`https://api.abacatepay.com`) |
| `ABACATEPAY_API_KEY` | Bearer token AbacatePay |
| `ABACATEPAY_WEBHOOK_SECRET` | Secret cadastrado no webhook AbacatePay |
| `ABACATEPAY_USE_MOCK` | `true` (padrão) usa stub; `false` + key → HTTP real |
| `ABACATEPAY_SKIP_SIGNATURE` | `true` pula validação HMAC (só para debug local) |
| `WEB_ORIGIN` | Base do site (callback Asaas + links) |

Placeholders em `.env.example`.

## Fluxo

1. Admin aprova orçamento (`POST /admin/quotes/:id/approve`) → gera `payment_token` e envia WhatsApp com link `/pagar/{token}` (T11).
2. Cliente abre `/pagar/[token]` → `GET /payments/:token` (payload **sem** filamento/tempo).
3. Cliente escolhe método:
   - **Cartão** → `POST /payments/:token/charge` `{ "method": "credit_card" }` → Asaas `POST /v3/payments` (`CREDIT_CARD`) → redireciona para `invoiceUrl`.
   - **Pix** → `{ "method": "pix" }` → AbacatePay `POST /v2/transparents/create` (`PIX`) → exibe QR / copia-e-cola.
4. Webhook confirma:
   - Asaas `POST /webhooks/asaas` — eventos `PAYMENT_CONFIRMED` / `PAYMENT_RECEIVED`.
   - AbacatePay `POST /webhooks/abacatepay` — evento `transparent.completed`.
5. Backend marca `payments.status = paid`, `quotes_orders.status = paid` e `customers.has_purchased = true` (renova cota de gerações).

## Segurança dos webhooks

### Asaas

Configure o webhook no painel/API com `authToken` igual a `ASAAS_WEBHOOK_TOKEN`. O Asaas envia o header:

```
asaas-access-token: <ASAAS_WEBHOOK_TOKEN>
```

A API compara o valor em tempo constante. Sem token válido → `401`.

### AbacatePay

Cada entrega traz:

| Prova | Onde | Validação |
| :--- | :--- | :--- |
| Secret | Header `X-Webhook-Secret` ou query `?webhookSecret=` | Compara com `ABACATEPAY_WEBHOOK_SECRET` |
| Assinatura | Header `X-Webhook-Signature` (HMAC-SHA256 base64 do corpo bruto) | Chave pública documentada pela AbacatePay |

A API NestJS sobe com `rawBody: true` para calcular o HMAC sobre os bytes originais.

## Endpoints

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/payments/:token` | Dados públicos do orçamento aprovado |
| `POST` | `/payments/:token/charge` | Gera cobrança (`method`: `pix` \| `credit_card`) |
| `POST` | `/webhooks/asaas` | Confirmação Asaas |
| `POST` | `/webhooks/abacatepay` | Confirmação AbacatePay |

## Sandbox / mocks

Com `ASAAS_USE_MOCK=true` e `ABACATEPAY_USE_MOCK=true` (padrão), os adapters devolvem IDs e URLs/QR fictícios. Os testes Vitest cobrem:

- geração de cobrança cartão e Pix;
- rejeição de token/secret inválidos;
- confirmação via webhook → `paid` + `has_purchased`.

Para sandbox real:

```env
ASAAS_USE_MOCK=false
ASAAS_API_URL=https://sandbox.asaas.com/api
ASAAS_API_KEY=seu_token_sandbox
ASAAS_WEBHOOK_TOKEN=token-seguro-com-mais-de-32-caracteres

ABACATEPAY_USE_MOCK=false
ABACATEPAY_API_KEY=abc_dev_sua_chave
ABACATEPAY_WEBHOOK_SECRET=f72179170ec5a0c845c0fcd18457e241006d09363b2d2a7d296d7bffbcd027c4
```

Webhooks locais precisam de túnel HTTPS (Asaas e AbacatePay não entregam em `localhost`).

## Privacidade do orçamento

A página `/pagar/[token]` e o `GET /payments/:token` **nunca** expõem `estimated_filament_g` nem `estimated_print_hours`. Apenas valor final, status e dados da cobrança.
