"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/api";
import {
  QUOTE_STATUS_LABELS,
  STYLE_LABELS,
  formatBrl,
  formatDate,
} from "@/lib/status-labels";

const FILTERS = [
  { value: "", label: "Todos" },
  { value: "pending_review", label: "Pendentes" },
  { value: "approved_awaiting_payment", label: "Aguardando pagamento" },
  { value: "paid", label: "Pagos" },
] as const;

export default function OrcamentosPage() {
  const [status, setStatus] = useState("");
  const quotesQuery = useQuery({
    queryKey: ["admin-quotes", status || "all"],
    queryFn: () => adminApi.listQuotes(status || undefined),
  });

  return (
    <AdminShell>
      <div className="space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Orçamentos</h1>
          <p className="text-sm text-muted-foreground">
            Revise o modelo 3D, ajuste filamento/tempo (somente admin) e aprove
            para disparar WhatsApp + link de pagamento.
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Button
              key={f.value || "all"}
              size="sm"
              variant={status === f.value ? "default" : "outline"}
              onClick={() => setStatus(f.value)}
            >
              {f.label}
            </Button>
          ))}
        </div>

        {quotesQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : null}
        {quotesQuery.isError ? (
          <p className="text-sm text-destructive">
            {(quotesQuery.error as Error).message}
          </p>
        ) : null}

        <ul className="divide-y divide-border rounded-xl border border-border">
          {(quotesQuery.data ?? []).map((q) => (
            <li
              key={q.id}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <p className="font-medium">
                  {q.customerName ?? "Cliente"}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    · {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {q.customerWhatsapp ?? "—"} ·{" "}
                  {q.style ? STYLE_LABELS[q.style] ?? q.style : q.catalogTitle ?? "Catálogo"}{" "}
                  · {formatDate(q.createdAt)}
                </p>
                <p className="text-sm">
                  Filamento {q.estimatedFilamentG}g · {q.estimatedPrintHours}h ·{" "}
                  {formatBrl(q.finalPrice ?? q.calculatedPrice)}
                </p>
              </div>
              <Button asChild variant="outline">
                <Link href={`/orcamentos/${q.id}`}>Revisar</Link>
              </Button>
            </li>
          ))}
          {(quotesQuery.data ?? []).length === 0 && !quotesQuery.isLoading ? (
            <li className="px-4 py-8 text-sm text-muted-foreground">
              Nenhum orçamento neste filtro.
            </li>
          ) : null}
        </ul>
      </div>
    </AdminShell>
  );
}
