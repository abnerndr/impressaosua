# APIs Image-to-3D (T07)

Pipeline NestJS (`AiModule`) com Tool LangChain plugável: imagem 2D aprovada → **2 modelos 3D** (`.glb`) + estimativa inicial de filamento (g) e tempo de impressão (h).

## Estratégia econômica (plano §4.1)

| Slot | Provedor padrão | Custo estimado | Formato |
| :--- | :--- | :--- | :--- |
| Modelo A | **fal.ai Trellis** | US$ 0,02 | `.glb` |
| Modelo B | **fal.ai Hunyuan 3D 2.1** | US$ 0,05 | `.glb` / `.obj` |
| — | **Total do par** | **US$ 0,07** | — |

Adapters opcionais (mesma interface `Model3dProvider`):

| Adapter | Env | Uso |
| :--- | :--- | :--- |
| Tripo3D | `TRIPO3D_API_KEY` | Export direto `.stl` / `.3mf` |
| Replicate Hunyuan3D-2 | `REPLICATE_API_TOKEN` | Fallback pay-per-use (~US$ 0,11) |
| Mock | — | Local / CI (buffers `.glb` distintos) |

## Fluxo

1. Cliente aprova 1 imagem 2D (`POST /ai/projects/:id/approve-image`) → status `generating_3d`.
2. Cliente (ou orquestrador) chama `POST /ai/projects/:id/generate-3d`.
3. `Model3dPairService` gera Modelo A + Modelo B via Tool `generate_model_3d_from_image`.
4. Cada `.glb` vai para S3 (`arts/{projectId}/3d/v{n}.glb`) e `art_models`.
5. Estimativa: `volume_cm3` → filamento (g) e horas (heurística PLA/FDM em `print-estimate.ts`).
6. Status → `awaiting_model_approval`.

### Cotas

A geração 3D **não consome cota**. A cota foi consumida na geração 2D (T06). Falhas de API 3D:

- removem modelos parciais;
- mantêm status `generating_3d` para retry;
- **não** chamam `QuotaService.authorizeGenerationOrThrow`.

## Endpoints

| Método | Rota | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/ai/status` | — | Provedores 2D/3D + nomes das Tools |
| `POST` | `/ai/projects/:projectId/approve-image` | Sessão do criador | Aprova 1 imagem → `generating_3d` |
| `POST` | `/ai/projects/:projectId/generate-3d` | Sessão do criador | Gera 2 `.glb` + estimativas (HTTP 201) |
| `GET` | `/ai/projects/:projectId` | Sessão do criador | Detalhe + imagens + modelos (sem filamento/tempo) |

### Exemplo — gerar 3D

```http
POST /ai/projects/{projectId}/generate-3d
```

Resposta (estimativas para uso interno / backoffice; **não exibir filamento/tempo ao cliente na UI** — T10):

```json
{
  "projectId": "clx...",
  "approvedImageId": "clx...",
  "status": "awaiting_model_approval",
  "models": [
    {
      "id": "clx...",
      "variationIndex": 1,
      "provider3d": "mock-v1",
      "glbUrl": "http://localhost:9000/impressaosua/arts/.../3d/v1.glb",
      "stlUrl": null,
      "volumeCm3Est": 47.5,
      "estimatedFilamentG": 23.56,
      "estimatedPrintHours": 3.96,
      "isApproved": false,
      "costUsdEst": 0
    },
    {
      "id": "clx...",
      "variationIndex": 2,
      "provider3d": "mock-v2",
      "glbUrl": "http://localhost:9000/impressaosua/arts/.../3d/v2.glb",
      "volumeCm3Est": 55,
      "estimatedFilamentG": 27.28,
      "estimatedPrintHours": 4.58,
      "isApproved": false,
      "costUsdEst": 0
    }
  ],
  "printEstimate": {
    "volumeCm3": 51.25,
    "filamentG": 25.42,
    "printHours": 4.27
  }
}
```

## Variáveis de ambiente

```env
# mock (padrão local/testes) | fal (Trellis + Hunyuan)
AI_3D_PROVIDER=mock

# Overrides opcionais por slot:
# mock | fal-trellis | fal-hunyuan | tripo | replicate-hunyuan
# AI_3D_PROVIDER_A=fal-trellis
# AI_3D_PROVIDER_B=fal-hunyuan

# fal.ai (placeholder — preencher secret)
FAL_KEY=
FAL_TRELLIS_MODEL=fal-ai/trellis
FAL_HUNYUAN_MODEL=fal-ai/hunyuan3d/v21

# Tripo3D (opcional)
TRIPO3D_API_KEY=

# Replicate (opcional)
REPLICATE_API_TOKEN=
```

Sem `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY`, as URLs usam `StorageService.getPublicUrl` sem `PutObject` (testes unitários).

## Tools plugáveis

| Classe | Papel |
| :--- | :--- |
| `MockModel3dProvider` | Buffers GLB distintos + volume heurístico |
| `FalTrellisProvider` | Slot A econômico (HTTP a completar com secret) |
| `FalHunyuanProvider` | Slot B variedade de malha (HTTP a completar) |
| `Tripo3dProvider` | Adapter opcional |
| `ReplicateHunyuanProvider` | Adapter opcional |
| `Model3dPairService` | Orquestra o par A+B |
| `createImageTo3dTool` | `DynamicStructuredTool` LangChain |

## Estimativa de impressão

Heurísticas em `apps/api/src/ai/estimate/print-estimate.ts`:

- Densidade PLA ≈ 1,24 g/cm³
- Fator de preenchimento efetivo ≈ 0,4
- Taxa ≈ 12 cm³/h

Persistidas em `art_models.volume_cm3_est`, `estimated_filament_g`, `estimated_print_hours` (editáveis no Backoffice na T13). O `GET /ai/projects/:id` **omite** filamento/tempo no payload público.
