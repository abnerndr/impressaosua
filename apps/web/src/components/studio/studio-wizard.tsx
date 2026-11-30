"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ART_STYLE_LABELS,
  artStyleSchema,
  checkoutQuoteRequestSchema,
  type ArtStyle,
  type CheckoutQuoteRequest,
  type CheckoutQuoteResponse,
  type Generate2dResponse,
  type Generate3dResponse,
} from "@impressaosua/shared";
import { Model3DViewer } from "@impressaosua/model-3d-viewer";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { LoginRequiredModal } from "@/components/login-required-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  approveImage,
  approveModel,
  generate2d,
  generate3d,
  resolveViewerGlbUrl,
  submitCheckout,
  uploadStudioPhoto,
  type StudioApiError,
} from "@/lib/studio-api";

type Step =
  | "compose"
  | "images"
  | "models"
  | "checkout"
  | "done";

const STYLES = artStyleSchema.options;

const STYLE_BLURBS: Record<ArtStyle, string> = {
  toy_box:
    "Personagem estilizado com acessórios na vitrine — proporções robustas para impressão.",
  vinyl_chibi:
    "Cabeça generosa, corpo compacto e base circular estável — colecionável de prateleira.",
  realistic_miniature:
    "Miniatura fiel à foto, pose fechada e base sólida pensada para a impressora.",
};

function isQuotaError(err: unknown): err is StudioApiError {
  return (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as StudioApiError).message === "string"
  );
}

export function StudioWizard() {
  const [step, setStep] = useState<Step>("compose");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [style, setStyle] = useState<ArtStyle>("toy_box");
  const [optionalPrompt, setOptionalPrompt] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [imagesPayload, setImagesPayload] = useState<Generate2dResponse | null>(
    null,
  );
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [modelsPayload, setModelsPayload] = useState<Generate3dResponse | null>(
    null,
  );
  const [limitWarning, setLimitWarning] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginMessage, setLoginMessage] = useState<string | undefined>();
  const [quoteResult, setQuoteResult] = useState<CheckoutQuoteResponse | null>(
    null,
  );
  const [composeError, setComposeError] = useState<string | null>(null);

  const checkoutForm = useForm<CheckoutQuoteRequest>({
    resolver: zodResolver(checkoutQuoteRequestSchema),
    defaultValues: {
      customerName: "",
      whatsapp: "",
      address: "",
      sizeCm: 12,
      artProjectId: undefined,
    },
  });

  const startMutation = useMutation({
    mutationFn: async () => {
      if (!photoFile) {
        throw { message: "Selecione uma foto para começar." } satisfies StudioApiError;
      }
      setComposeError(null);
      const uploaded = await uploadStudioPhoto(photoFile);
      return generate2d({
        sourcePhotoUrl: uploaded.url,
        style,
        optionalPrompt: optionalPrompt.trim() || undefined,
      });
    },
    onSuccess: (data) => {
      setProjectId(data.projectId);
      setImagesPayload(data);
      setSelectedImageId(null);
      setModelsPayload(null);
      setQuoteResult(null);
      if (data.quota.code === "LIMIT_WARNING") {
        setLimitWarning(data.quota.message);
      }
      checkoutForm.setValue("artProjectId", data.projectId);
      setStep("images");
    },
    onError: (err: unknown) => {
      if (isQuotaError(err) && err.code === "LOGIN_REQUIRED") {
        setLoginMessage(err.message);
        setLoginOpen(true);
        return;
      }
      setComposeError(
        isQuotaError(err) ? err.message : "Não foi possível gerar as artes 2D.",
      );
    },
  });

  const approveImageMutation = useMutation({
    mutationFn: async (imageId: string) => {
      if (!projectId) throw { message: "Projeto ausente" } satisfies StudioApiError;
      await approveImage(projectId, imageId);
      return generate3d(projectId);
    },
    onSuccess: (data) => {
      setModelsPayload(data);
      setStep("models");
    },
  });

  const approveModelMutation = useMutation({
    mutationFn: async (modelId: string) => {
      if (!projectId) throw { message: "Projeto ausente" } satisfies StudioApiError;
      return approveModel(projectId, modelId);
    },
    onSuccess: () => {
      if (projectId) {
        checkoutForm.setValue("artProjectId", projectId);
      }
      setStep("checkout");
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: submitCheckout,
    onSuccess: (data) => {
      setQuoteResult(data);
      setStep("done");
    },
  });

  const viewerModels = useMemo(() => {
    if (!modelsPayload) return [];
    return modelsPayload.models.map((m, index) => ({
      id: m.id,
      label: `Modelo 3D #${m.variationIndex}`,
      glbUrl: resolveViewerGlbUrl(m.glbUrl, index),
    }));
  }, [modelsPayload]);

  function resetToCompose() {
    setStep("compose");
    setImagesPayload(null);
    setModelsPayload(null);
    setSelectedImageId(null);
    setProjectId(null);
    setQuoteResult(null);
    setComposeError(null);
  }

  return (
    <div className="studio">
      <header className="studio-hero">
        <p className="studio-hero__brand">Impressão Sua</p>
        <h1 className="studio-hero__title">Crie sua Arte</h1>
        <p className="studio-hero__lead">
          Transforme sua foto em um colecionável 3D autoral — escolha o estilo,
          aprove o visual e solicite o orçamento.
        </p>
        <ol className="studio-steps" aria-label="Etapas do estúdio">
          {(
            [
              ["compose", "Foto"],
              ["images", "2D"],
              ["models", "3D"],
              ["checkout", "Orçamento"],
            ] as const
          ).map(([key, label], index) => (
            <li
              key={key}
              className={
                step === key ||
                (step === "done" && key === "checkout") ||
                (["images", "models", "checkout", "done"].includes(step) &&
                  index === 0) ||
                (["models", "checkout", "done"].includes(step) && index === 1) ||
                (["checkout", "done"].includes(step) && index === 2)
                  ? "is-active"
                  : undefined
              }
            >
              <span>{index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </header>

      {limitWarning ? (
        <aside className="studio-alert studio-alert--warning" role="status">
          <strong>Limite quase no fim.</strong> {limitWarning}
        </aside>
      ) : null}

      {step === "compose" ? (
        <section className="studio-panel" aria-labelledby="compose-title">
          <h2 id="compose-title" className="studio-panel__title">
            Monte sua peça
          </h2>
          <p className="studio-panel__lead">
            Envie uma foto nítida de corpo inteiro ou rosto + torso. O prompt
            opcional acrescenta detalhes (roupa, acessório, nome na base).
          </p>

          <div className="studio-compose">
            <label className="studio-upload">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setPhotoFile(file);
                  if (photoPreview) URL.revokeObjectURL(photoPreview);
                  setPhotoPreview(file ? URL.createObjectURL(file) : null);
                }}
              />
              {photoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoPreview} alt="Prévia da foto enviada" />
              ) : (
                <span>
                  Arraste ou clique para enviar
                  <small>JPG, PNG ou WebP</small>
                </span>
              )}
            </label>

            <div className="studio-compose__fields">
              <fieldset className="studio-styles">
                <legend>Estilo</legend>
                <div className="studio-styles__grid">
                  {STYLES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={
                        style === option
                          ? "studio-style is-selected"
                          : "studio-style"
                      }
                      onClick={() => setStyle(option)}
                    >
                      <strong>{ART_STYLE_LABELS[option]}</strong>
                      <span>{STYLE_BLURBS[option]}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-2">
                <Label htmlFor="optionalPrompt">Prompt opcional</Label>
                <Input
                  id="optionalPrompt"
                  placeholder="Ex.: capacete vermelho, nome na base"
                  value={optionalPrompt}
                  onChange={(e) => setOptionalPrompt(e.target.value)}
                  maxLength={500}
                />
              </div>

              <Button
                type="button"
                disabled={startMutation.isPending || !photoFile}
                onClick={() => startMutation.mutate()}
              >
                {startMutation.isPending
                  ? "Gerando 3 propostas 2D…"
                  : "Gerar propostas 2D"}
              </Button>

              {composeError ? (
                <p className="text-sm text-red-400">{composeError}</p>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {step === "images" && imagesPayload ? (
        <section className="studio-panel" aria-labelledby="images-title">
          <h2 id="images-title" className="studio-panel__title">
            Escolha 1 proposta 2D
          </h2>
          <p className="studio-panel__lead">
            Três variações no estilo {ART_STYLE_LABELS[imagesPayload.style]}.
            Aprove a que mais combina com você.
          </p>
          <div className="studio-image-grid">
            {imagesPayload.images.map((image) => (
              <button
                key={image.id}
                type="button"
                className={
                  selectedImageId === image.id
                    ? "studio-image is-selected"
                    : "studio-image"
                }
                onClick={() => setSelectedImageId(image.id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.imageUrl}
                  alt={`Variação ${image.variationIndex}`}
                  onError={(e) => {
                    // Mock S3 URLs: placeholder visual
                    (e.target as HTMLImageElement).src =
                      `data:image/svg+xml,${encodeURIComponent(
                        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1fb8a8"/><stop offset="1" stop-color="#f0a202"/></linearGradient></defs><rect width="100%" height="100%" fill="#0d222c"/><rect x="40" y="60" width="320" height="380" rx="28" fill="url(#g)" opacity="0.35"/><text x="200" y="260" text-anchor="middle" fill="#d7ebe6" font-family="sans-serif" font-size="22">Proposta ${image.variationIndex}</text></svg>`,
                      )}`;
                  }}
                />
                <span>Variação {image.variationIndex}</span>
              </button>
            ))}
          </div>
          <div className="studio-actions">
            <Button
              type="button"
              disabled={!selectedImageId || approveImageMutation.isPending}
              onClick={() =>
                selectedImageId && approveImageMutation.mutate(selectedImageId)
              }
            >
              {approveImageMutation.isPending
                ? "Gerando modelos 3D…"
                : "Aprovar e gerar 3D"}
            </Button>
            <Button type="button" variant="outline" onClick={resetToCompose}>
              Recomeçar
            </Button>
          </div>
          {approveImageMutation.isError ? (
            <p className="text-sm text-red-400">
              {isQuotaError(approveImageMutation.error)
                ? approveImageMutation.error.message
                : "Falha ao gerar os modelos 3D."}
            </p>
          ) : null}
        </section>
      ) : null}

      {step === "models" && modelsPayload ? (
        <section className="studio-panel" aria-labelledby="models-title">
          <h2 id="models-title" className="studio-panel__title">
            Compare os 2 modelos 3D
          </h2>
          <p className="studio-panel__lead">
            Gire, dê zoom e aprove o modelo escolhido — ou crie outra arte do
            zero.
          </p>
          <div className="studio-viewer">
            <Model3DViewer
              models={viewerModels}
              approveLabel="Aprovar este modelo"
              canvasHeight={380}
              onApprove={(modelId) => approveModelMutation.mutate(modelId)}
            />
          </div>
          <div className="studio-actions">
            <Button
              type="button"
              variant="outline"
              disabled={approveModelMutation.isPending}
              onClick={resetToCompose}
            >
              Criar outra arte
            </Button>
          </div>
          {approveModelMutation.isPending ? (
            <p className="text-sm text-muted-foreground">Registrando aprovação…</p>
          ) : null}
          {approveModelMutation.isError ? (
            <p className="text-sm text-red-400">
              {isQuotaError(approveModelMutation.error)
                ? approveModelMutation.error.message
                : "Falha ao aprovar o modelo."}
            </p>
          ) : null}
        </section>
      ) : null}

      {step === "checkout" ? (
        <section className="studio-panel" aria-labelledby="checkout-title">
          <h2 id="checkout-title" className="studio-panel__title">
            Solicitar orçamento
          </h2>
          <p className="studio-panel__lead">
            Informe WhatsApp, endereço e o tamanho desejado. O valor prévio é
            calculado nos bastidores — sem exibir detalhes técnicos de impressão.
          </p>
          <form
            className="studio-checkout"
            onSubmit={checkoutForm.handleSubmit((values) =>
              checkoutMutation.mutate({
                ...values,
                artProjectId: projectId ?? values.artProjectId,
              }),
            )}
          >
            <div className="space-y-2">
              <Label htmlFor="customerName">Nome</Label>
              <Input id="customerName" {...checkoutForm.register("customerName")} />
              {checkoutForm.formState.errors.customerName ? (
                <p className="text-sm text-red-400">
                  {checkoutForm.formState.errors.customerName.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="whatsapp">WhatsApp</Label>
              <Input
                id="whatsapp"
                placeholder="+55 11 99999-0000"
                {...checkoutForm.register("whatsapp")}
              />
              {checkoutForm.formState.errors.whatsapp ? (
                <p className="text-sm text-red-400">
                  {checkoutForm.formState.errors.whatsapp.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Endereço</Label>
              <Input
                id="address"
                placeholder="Rua, número, bairro, cidade"
                {...checkoutForm.register("address")}
              />
              {checkoutForm.formState.errors.address ? (
                <p className="text-sm text-red-400">
                  {checkoutForm.formState.errors.address.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="sizeCm">Tamanho desejado (cm)</Label>
              <Input
                id="sizeCm"
                type="number"
                min={5}
                max={40}
                step={1}
                {...checkoutForm.register("sizeCm", { valueAsNumber: true })}
              />
              {checkoutForm.formState.errors.sizeCm ? (
                <p className="text-sm text-red-400">
                  {checkoutForm.formState.errors.sizeCm.message}
                </p>
              ) : null}
            </div>
            <Button type="submit" disabled={checkoutMutation.isPending}>
              {checkoutMutation.isPending
                ? "Enviando…"
                : "Enviar solicitação"}
            </Button>
            {checkoutMutation.isError ? (
              <p className="text-sm text-red-400">
                {isQuotaError(checkoutMutation.error)
                  ? checkoutMutation.error.message
                  : "Falha ao enviar o orçamento."}
              </p>
            ) : null}
          </form>
        </section>
      ) : null}

      {step === "done" && quoteResult ? (
        <section className="studio-panel studio-panel--success" aria-labelledby="done-title">
          <h2 id="done-title" className="studio-panel__title">
            Solicitação enviada
          </h2>
          <p className="studio-panel__lead">{quoteResult.message}</p>
          <dl className="studio-summary">
            <div>
              <dt>Protocolo</dt>
              <dd>{quoteResult.quoteId}</dd>
            </div>
            {quoteResult.styleLabel ? (
              <div>
                <dt>Estilo</dt>
                <dd>{quoteResult.styleLabel}</dd>
              </div>
            ) : null}
            <div>
              <dt>Tamanho</dt>
              <dd>{quoteResult.sizeCm} cm</dd>
            </div>
            {quoteResult.estimatedPrice != null ? (
              <div>
                <dt>Valor prévio</dt>
                <dd>
                  {quoteResult.estimatedPrice.toLocaleString("pt-BR", {
                    style: "currency",
                    currency: "BRL",
                  })}
                </dd>
              </div>
            ) : null}
            <div>
              <dt>WhatsApp</dt>
              <dd>{quoteResult.whatsapp}</dd>
            </div>
            <div>
              <dt>Endereço</dt>
              <dd>{quoteResult.address}</dd>
            </div>
          </dl>
          <div className="studio-actions">
            <Link href="/minhas-artes" className="btn-primary">
              Ver minhas artes
            </Link>
            <button type="button" className="btn-ghost" onClick={resetToCompose}>
              Criar outra
            </button>
          </div>
        </section>
      ) : null}

      <LoginRequiredModal
        open={loginOpen}
        message={loginMessage}
        onClose={() => setLoginOpen(false)}
        onAuthenticated={() => {
          setLoginOpen(false);
          setComposeError(null);
        }}
      />
    </div>
  );
}
