# LangChain — geração 2D (3 variações)

Pipeline NestJS (`AiModule`) orquestrado com [LangChain.js](https://docs.langchain.com/oss/javascript/langchain/overview): foto de referência + prompt opcional + estilo → **3 imagens 2D distintas** → aprovação de **exatamente 1** para a etapa 3D (T07).

## Fluxo

1. Cliente envia `POST /ai/generate-2d` com `sourcePhotoUrl`, `style` (`toy_box` | `vinyl_chibi` | `realistic_miniature`) e `optionalPrompt` opcional.
2. `QuotaService.authorizeGenerationOrThrow` valida/consome cota (anônimo: cookie `impressaosua_anon_session`; logado: JWT).
3. Cria `art_projects` com status `generating_2d`.
4. Monta 3 prompts calibrados (plano §4.2) com variações clássica / dinâmica compacta / acessórios extras.
5. Tool LangChain `generate_stylized_2d_image` chama o `ImageProvider` ativo (mock / gemini / fal).
6. Salva cada imagem em S3 (`arts/{projectId}/2d/…`) e em `art_images` (`variation_index` 1..3).
7. Status → `awaiting_image_approval`.
8. Cliente chama `POST /ai/projects/:projectId/approve-image` com `{ "imageId": "…" }` → exatamente 1 `is_approved=true`, `approved_image_id` preenchido, status → `generating_3d`.
9. Etapa 3D (T07): `POST /ai/projects/:projectId/generate-3d` → 2 `.glb` + estimativas — ver `docs/apis-3d.md`.

## Endpoints

| Método | Rota | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/ai/status` | — | Provedor ativo + nome da Tool |
| `POST` | `/ai/generate-2d` | Cookie anônimo ou JWT cliente | Gera 3 imagens (HTTP 201) |
| `GET` | `/ai/projects/:projectId` | Mesma sessão do criador | Detalhe + imagens |
| `POST` | `/ai/projects/:projectId/approve-image` | Mesma sessão | Aprova exatamente 1 imagem |

### Exemplo — gerar

```http
POST /ai/generate-2d
Content-Type: application/json

{
  "sourcePhotoUrl": "https://cdn.example.com/photos/ref.jpg",
  "style": "vinyl_chibi",
  "optionalPrompt": "chef hat and wooden spoon"
}
```

### Exemplo — aprovar

```http
POST /ai/projects/{projectId}/approve-image
Content-Type: application/json

{ "imageId": "clx..." }
```

Segunda aprovação no mesmo projeto retorna `400` (`IMAGE_ALREADY_APPROVED` ou status inválido).

## Variáveis de ambiente

```env
# mock (padrão local/testes) | gemini | fal
AI_IMAGE_PROVIDER=mock

# Google AI Studio / Gemini Image (placeholder — preencher secret)
GEMINI_API_KEY=
GEMINI_IMAGE_MODEL=gemini-2.0-flash-preview-image-generation

# fal.ai Flux / image-to-image (placeholder — preencher secret)
FAL_KEY=
FAL_IMAGE_MODEL=fal-ai/flux/dev/image-to-image
```

Sem `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY`, as URLs das imagens usam `StorageService.getPublicUrl` sem `PutObject` (útil em testes unitários).

## Tools plugáveis

| Adapter | Classe | Quando usar |
| :--- | :--- | :--- |
| Mock | `MockImageProvider` | Local, CI, testes (buffers distintos por variação) |
| Gemini | `GeminiImageProvider` | Produção econômica via Google AI Studio (adapter HTTP a completar com secret) |
| fal.ai | `FalImageProvider` | Alternativa Flux image-to-image (adapter HTTP a completar com secret) |

A Tool LangChain é criada em `createImageGenerationTool(provider)` — trocar provedor = mudar `AI_IMAGE_PROVIDER` sem alterar a cadeia Nest.

## Prompts e direitos autorais

Templates em `apps/api/src/ai/prompts/style-prompts.ts` seguem o plano §4.2:

- Fundo neutro, corpo inteiro frontal, base circular sólida, geometria watertight.
- Injeta `{user_optional_prompt}` quando preenchido.
- **Proibido** texto/logotipos de terceiros e nomes de marcas registradas (Disney, Pixar, Toy Story, Funko, etc.) nos prompts e na UI.

## Cotas (T05)

Toda geração passa por `QuotaService`:

- Visitante: artes 1–2; 3ª → `LOGIN_REQUIRED`.
- Logado sem compra: aviso na 5ª (`LIMIT_WARNING`); teto em `pricing_settings.free_logged_generations_limit`.
