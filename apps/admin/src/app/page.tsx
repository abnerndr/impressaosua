"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/api";
import { QUOTE_STATUS_LABELS, formatBrl, formatDate } from "@/lib/status-labels";

export default function AdminHomePage() {
  const pendingQuery = useQuery({
    queryKey: ["admin-quotes", "pending_review"],
    queryFn: () => adminApi.listQuotes("pending_review"),
  });

  const printQuery = useQuery({
    queryKey: ["admin-print-queue"],
    queryFn: adminApi.listPrintQueue,
  });

  const pending = pendingQuery.data ?? [];
  const printing = (printQuery.data ?? []).filter(
    (q) => q.status === "paid" || q.status === "printing",
  );

  return (
    <AdminShell>
      <section className="space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Painel</h1>
          <p className="max-w-2xl text-muted-foreground">
            Fila de orçamentos, catálogo, precificação e impressão — filamento e
            horas só aparecem aqui no backoffice.
          </p>
        </header>

        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/orcamentos">Orçamentos</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/impressao">Fila de impressão</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/catalogo">Catálogo</Link>
          </Button>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <section className="space-y-3">
            <h2 className="text-lg font-medium">
              Pendentes ({pending.length})
            </h2>
            {pendingQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando…</p>
            ) : pending.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum orçamento aguardando revisão.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {pending.slice(0, 5).map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="font-medium">
                        {q.customerName ?? "Cliente"} · {formatBrl(q.calculatedPrice)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(q.createdAt)} · {QUOTE_STATUS_LABELS[q.status]}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/orcamentos/${q.id}`}>Abrir</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-medium">
              Impressão ({printing.length})
            </h2>
            {printQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando…</p>
            ) : printing.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum pedido pago na fila.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {printing.slice(0, 5).map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="font-medium">
                        {q.customerName ?? "Cliente"} · {QUOTE_STATUS_LABELS[q.status]}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatBrl(q.finalPrice ?? q.calculatedPrice)}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/impressao">Fila</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>
    </AdminShell>
  );
}
