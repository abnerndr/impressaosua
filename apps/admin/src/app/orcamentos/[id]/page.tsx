"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Model3DViewer } from "@impressaosua/model-3d-viewer";
import { approveQuoteSchema, type ApproveQuote } from "@impressaosua/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminApi } from "@/lib/api";
import {
  QUOTE_STATUS_LABELS,
  STYLE_LABELS,
  formatBrl,
  formatDate,
} from "@/lib/status-labels";

type QuoteForm = ApproveQuote;

export default function OrcamentoDetailPage() {
  const params = useParams<{ id: string }>();
  const quoteId = params.id;
  const queryClient = useQueryClient();

  const quoteQuery = useQuery({
    queryKey: ["admin-quote", quoteId],
    queryFn: () => adminApi.getQuote(quoteId),
    enabled: Boolean(quoteId),
  });

  const form = useForm<QuoteForm>({
    resolver: zodResolver(approveQuoteSchema),
    defaultValues: {
      estimatedFilamentG: 80,
      estimatedPrintHours: 4,
      finalPrice: 100,
    },
  });

  useEffect(() => {
    const q = quoteQuery.data;
    if (!q) return;
    form.reset({
      estimatedFilamentG: q.estimatedFilamentG,
      estimatedPrintHours: q.estimatedPrintHours,
      finalPrice: q.finalPrice ?? q.suggestedPrice ?? q.calculatedPrice,
    });
  }, [quoteQuery.data, form]);

  const saveMutation = useMutation({
    mutationFn: (data: QuoteForm) =>
      adminApi.updateQuote(quoteId, {
        estimatedFilamentG: data.estimatedFilamentG,
        estimatedPrintHours: data.estimatedPrintHours,
        finalPrice: data.finalPrice,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-quote", quoteId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-quotes"] });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (data: QuoteForm) => adminApi.approveQuote(quoteId, data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-quote", quoteId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-quotes"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    },
  });

  const quote = quoteQuery.data;
  const isPending = quote?.status === "pending_review";
  const models = quote?.approvedModel
    ? [
        {
          id: quote.approvedModel.id,
          label: "Modelo aprovado",
          glbUrl: quote.approvedModel.glbUrl,
        },
      ]
    : (quote?.artProject?.models ?? []).map((m) => ({
        id: m.id,
        label: `Modelo #${m.variationIndex}`,
        glbUrl: m.glbUrl,
      }));

  return (
    <AdminShell>
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <header className="space-y-2">
            <p className="text-sm text-muted-foreground">
              <Link href="/orcamentos" className="hover:underline">
                Orçamentos
              </Link>{" "}
              / {quoteId.slice(0, 8)}…
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              {quote?.customerName ?? "Orçamento"}
            </h1>
            {quote ? (
              <p className="text-sm text-muted-foreground">
                {QUOTE_STATUS_LABELS[quote.status]} ·{" "}
                {quote.style
                  ? STYLE_LABELS[quote.style] ?? quote.style
                  : quote.catalogTitle ?? "Catálogo"}{" "}
                · {formatDate(quote.createdAt)}
              </p>
            ) : null}
          </header>
        </div>

        {quoteQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : null}
        {quoteQuery.isError ? (
          <p className="text-sm text-destructive">
            {(quoteQuery.error as Error).message}
          </p>
        ) : null}

        {quote ? (
          <div className="grid gap-8 lg:grid-cols-2">
            <section className="space-y-3">
              <h2 className="text-lg font-medium">Modelo 3D</h2>
              {models.length > 0 ? (
                <Model3DViewer
                  models={models}
                  canvasHeight={380}
                  approveLabel="Modelo em revisão"
                />
              ) : (
                <p className="rounded-xl border border-dashed border-border px-4 py-12 text-sm text-muted-foreground">
                  Nenhum arquivo `.glb` vinculado a este orçamento.
                </p>
              )}
              <div className="space-y-1 text-sm text-muted-foreground">
                <p>WhatsApp: {quote.customerWhatsapp ?? "—"}</p>
                <p>E-mail: {quote.customerEmail ?? "—"}</p>
                <p>Tamanho: {quote.sizeCm} cm</p>
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="text-lg font-medium">
                Estimativas (somente backoffice)
              </h2>
              <p className="text-sm text-muted-foreground">
                Sugerido pela precificação: {formatBrl(quote.suggestedPrice)}.
                Calculado atual: {formatBrl(quote.calculatedPrice)}.
              </p>

              <form
                className="space-y-4"
                onSubmit={form.handleSubmit((values) => {
                  if (isPending) {
                    approveMutation.mutate(values);
                  }
                })}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="estimatedFilamentG">Filamento (g)</Label>
                    <Input
                      id="estimatedFilamentG"
                      type="number"
                      step="0.1"
                      disabled={!isPending}
                      {...form.register("estimatedFilamentG", {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="estimatedPrintHours">
                      Tempo de impressão (h)
                    </Label>
                    <Input
                      id="estimatedPrintHours"
                      type="number"
                      step="0.1"
                      disabled={!isPending}
                      {...form.register("estimatedPrintHours", {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="finalPrice">Valor final (R$)</Label>
                  <Input
                    id="finalPrice"
                    type="number"
                    step="0.01"
                    disabled={!isPending}
                    {...form.register("finalPrice", { valueAsNumber: true })}
                  />
                </div>

                {isPending ? (
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saveMutation.isPending}
                      onClick={form.handleSubmit((values) =>
                        saveMutation.mutate(values),
                      )}
                    >
                      {saveMutation.isPending ? "Salvando…" : "Salvar estimativas"}
                    </Button>
                    <Button type="submit" disabled={approveMutation.isPending}>
                      {approveMutation.isPending
                        ? "Aprovando…"
                        : "Aprovar Orçamento"}
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Este orçamento já foi processado (
                    {QUOTE_STATUS_LABELS[quote.status]}).
                  </p>
                )}

                {saveMutation.isError ? (
                  <p className="text-sm text-destructive">
                    {(saveMutation.error as Error).message}
                  </p>
                ) : null}
                {approveMutation.isError ? (
                  <p className="text-sm text-destructive">
                    {(approveMutation.error as Error).message}
                  </p>
                ) : null}
                {approveMutation.isSuccess ? (
                  <div className="rounded-lg border border-border bg-secondary/40 px-4 py-3 text-sm">
                    <p className="font-medium">Orçamento aprovado</p>
                    <p className="text-muted-foreground">
                      WhatsApp: {approveMutation.data.whatsappDelivery.deliveryStatus}
                    </p>
                    <a
                      href={approveMutation.data.paymentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block underline-offset-2 hover:underline"
                    >
                      Abrir link de pagamento
                    </a>
                  </div>
                ) : null}
              </form>
            </section>
          </div>
        ) : null}
      </div>
    </AdminShell>
  );
}
