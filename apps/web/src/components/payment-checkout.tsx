"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type PaymentPageResponse = {
  token: string;
  status: string;
  finalPrice: number;
  customerName: string | null;
  itemType: string;
  alreadyPaid: boolean;
  pendingCharge: {
    method: "pix" | "credit_card";
    provider: string;
    paymentUrl: string | null;
    pixQrCode: string | null;
    status: string;
  } | null;
};

type ChargeResponse = {
  paymentId: string;
  method: "pix" | "credit_card";
  provider: string;
  status: string;
  paymentUrl: string | null;
  pixQrCode: string | null;
  pixQrCodeImage: string | null;
  externalId: string | null;
};

const apiBase = () =>
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

function formatBrl(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

async function fetchPaymentPage(token: string): Promise<PaymentPageResponse> {
  const response = await fetch(`${apiBase()}/payments/${token}`);
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? "Link de pagamento inválido ou expirado."
        : "Não foi possível carregar o pagamento.",
    );
  }
  return response.json() as Promise<PaymentPageResponse>;
}

async function createCharge(
  token: string,
  method: "pix" | "credit_card",
): Promise<ChargeResponse> {
  const response = await fetch(`${apiBase()}/payments/${token}/charge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(payload?.message)
      ? payload.message.join(", ")
      : payload?.message;
    throw new Error(message || "Falha ao gerar cobrança.");
  }

  return response.json() as Promise<ChargeResponse>;
}

export function PaymentCheckout({ token }: { token: string }) {
  const [charge, setCharge] = useState<ChargeResponse | null>(null);

  const pageQuery = useQuery({
    queryKey: ["payment-page", token],
    queryFn: () => fetchPaymentPage(token),
  });

  const chargeMutation = useMutation({
    mutationFn: (method: "pix" | "credit_card") => createCharge(token, method),
    onSuccess: (data) => {
      setCharge(data);
      if (data.method === "credit_card" && data.paymentUrl) {
        window.location.href = data.paymentUrl;
      }
    },
  });

  if (pageQuery.isLoading) {
    return (
      <p className="text-center text-sm text-muted-foreground">
        Carregando pagamento…
      </p>
    );
  }

  if (pageQuery.isError) {
    return (
      <p className="text-center text-sm text-destructive">
        {(pageQuery.error as Error).message}
      </p>
    );
  }

  const page = pageQuery.data!;

  if (page.alreadyPaid) {
    return (
      <section className="space-y-3 text-center">
        <p className="text-2xl font-semibold tracking-tight text-foreground">
          Pagamento confirmado
        </p>
        <p className="text-muted-foreground">
          Obrigado{page.customerName ? `, ${page.customerName}` : ""}! Seu
          pedido entrou na fila de impressão.
        </p>
      </section>
    );
  }

  const activeCharge =
    charge ??
    (page.pendingCharge
      ? {
          paymentId: "",
          method: page.pendingCharge.method,
          provider: page.pendingCharge.provider,
          status: page.pendingCharge.status,
          paymentUrl: page.pendingCharge.paymentUrl,
          pixQrCode: page.pendingCharge.pixQrCode,
          pixQrCodeImage: null,
          externalId: null,
        }
      : null);

  return (
    <section className="space-y-6">
      <div className="space-y-1 text-center">
        {page.customerName ? (
          <p className="text-sm text-muted-foreground">
            Olá, {page.customerName}
          </p>
        ) : null}
        <p className="text-3xl font-semibold tracking-tight">
          {formatBrl(page.finalPrice)}
        </p>
        <p className="text-sm text-muted-foreground">Valor aprovado</p>
      </div>

      {!activeCharge || activeCharge.method === "credit_card" ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            type="button"
            className="flex-1"
            disabled={chargeMutation.isPending}
            onClick={() => chargeMutation.mutate("pix")}
          >
            {chargeMutation.isPending &&
            chargeMutation.variables === "pix"
              ? "Gerando Pix…"
              : "Pagar com Pix"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={chargeMutation.isPending}
            onClick={() => chargeMutation.mutate("credit_card")}
          >
            {chargeMutation.isPending &&
            chargeMutation.variables === "credit_card"
              ? "Abrindo cartão…"
              : "Pagar com cartão"}
          </Button>
        </div>
      ) : null}

      {chargeMutation.isError ? (
        <p className="text-center text-sm text-destructive">
          {(chargeMutation.error as Error).message}
        </p>
      ) : null}

      {activeCharge?.method === "pix" && activeCharge.pixQrCode ? (
        <div className="space-y-4 rounded-xl border border-border/60 bg-background/70 p-5 backdrop-blur">
          <p className="text-center text-sm font-medium">
            Escaneie o QR Code ou copie o código Pix
          </p>
          {activeCharge.pixQrCodeImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeCharge.pixQrCodeImage}
              alt="QR Code Pix"
              className="mx-auto h-48 w-48 rounded-md bg-white p-2"
            />
          ) : (
            <div className="mx-auto flex h-48 w-48 items-center justify-center rounded-md border border-dashed border-border bg-muted/40 text-center text-xs text-muted-foreground">
              QR gerado — use o código abaixo
            </div>
          )}
          <textarea
            readOnly
            value={activeCharge.pixQrCode}
            className="min-h-24 w-full resize-none rounded-md border border-input bg-background p-3 font-mono text-xs"
          />
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() =>
              void navigator.clipboard.writeText(activeCharge.pixQrCode!)
            }
          >
            Copiar código Pix
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Após o pagamento, a confirmação chega automaticamente.
          </p>
        </div>
      ) : null}

      {activeCharge?.method === "credit_card" && activeCharge.paymentUrl ? (
        <p className="text-center text-sm text-muted-foreground">
          Redirecionando para o Asaas…{" "}
          <a
            className="underline underline-offset-2"
            href={activeCharge.paymentUrl}
          >
            Clique aqui se não abrir
          </a>
        </p>
      ) : null}
    </section>
  );
}
