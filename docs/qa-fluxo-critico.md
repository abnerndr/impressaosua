# QA — fluxo crítico ponta a ponta

Checklist de validação da plataforma após merge das stacks web/AI (T10) e admin/WhatsApp/pagamentos (T13).

## Pré-condições

1. `cp .env.example .env` (providers em `mock` / `*_USE_MOCK=true` para smoke local).
2. `docker compose up --build` **com Docker daemon ativo** (se o daemon estiver ausente no ambiente cloud, execute na máquina local — ver [`deploy-dokploy.md`](./deploy-dokploy.md)).
3. Seed admin: e-mail/senha de `SEED_ADMIN_*`; concluir 2FA no `/2fa/setup`.

## Fluxo

| # | Passo | Esperado |
| :--- | :--- | :--- |
| 1 | Visitante cria **2 artes** em `/criar-arte` (foto + estilo → 3 imagens 2D → 1 aprovada → 2 modelos 3D → 1 aprovado) | Sucesso; cota anônima = 2 |
| 2 | Tentativa de **3ª arte** anônima | Bloqueio `LOGIN_REQUIRED` + CTA Google/Apple |
| 3 | Login (mock ou OAuth) + sync histórico | Artes locais migradas para `/minhas-artes` |
| 4 | Checkout do modelo aprovado | Payload/UI **sem** filamento (g) nem horas; WhatsApp + endereço |
| 5 | Alerta equipe | Notificação backoffice + WhatsApp (mock ou Evolution) |
| 6 | Admin (`/orcamentos/[id]`) edita filamento/tempo se preciso e **Aprova** (sessão 2FA) | Link `/pagar/{token}` + WhatsApp ao cliente |
| 7 | Cliente em `/pagar/[token]` escolhe Pix ou Cartão | Cobrança mock/real conforme env |
| 8 | Webhook pago (Asaas ou AbacatePay) | `quotes_orders.status=paid`, `has_purchased=true`, fila `/impressao` |

## Cobertura automatizada (API)

`pnpm --filter @impressaosua/api test` cobre, em isolamento:

- Cotas anônimas (2 → bloqueio 3ª) e aviso na 5ª logada
- Geração 2D (3 imagens) e 3D (2 modelos) com providers mock
- Checkout público sem expor filamento/horas + alerta WhatsApp
- Aprovação admin → payment URL
- Webhooks Asaas/AbacatePay → `paid`

## Segurança / branding

- Segredos só em `.env` / secrets Dokploy (placeholders em `.env.example`).
- Zero marcas registradas de terceiros na UI e nos prompts de IA (cópia 100% autoral).
