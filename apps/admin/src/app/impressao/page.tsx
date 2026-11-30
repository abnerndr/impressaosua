"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/api";
import {
  QUOTE_STATUS_LABELS,
  formatBrl,
  formatDate,
} from "@/lib/status-labels";

export default function ImpressaoPage() {
  const queryClient = useQueryClient();
  const queueQuery = useQuery({
    queryKey: ["admin-print-queue"],
    queryFn: adminApi.listPrintQueue,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "printing" | "shipped";
    }) => adminApi.updatePrintStatus(id, { status }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-print-queue"] });
    },
  });

  return (
    <AdminShell>
      <div className="space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Fila de impressão
          </h1>
          <p className="text-sm text-muted-foreground">
            Pedidos pagos: baixe os arquivos 3D e atualize o status para Em
            impressão ou Enviado.
          </p>
        </header>

        {queueQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : null}
        {queueQuery.isError ? (
          <p className="text-sm text-destructive">
            {(queueQuery.error as Error).message}
          </p>
        ) : null}

        <ul className="divide-y divide-border rounded-xl border border-border">
          {(queueQuery.data ?? []).map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="space-y-1">
                <p className="font-medium">
                  {item.customerName ?? "Cliente"}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    · {QUOTE_STATUS_LABELS[item.status] ?? item.status}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {item.customerWhatsapp ?? "—"} ·{" "}
                  {formatBrl(item.finalPrice ?? item.calculatedPrice)} ·{" "}
                  {item.updatedAt ? formatDate(item.updatedAt) : formatDate(item.createdAt)}
                </p>
                <p className="text-sm">
                  Filamento {item.estimatedFilamentG}g · {item.estimatedPrintHours}h
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {item.files.glbUrl ? (
                  <Button asChild size="sm" variant="outline">
                    <a href={item.files.glbUrl} download target="_blank" rel="noreferrer">
                      Baixar GLB
                    </a>
                  </Button>
                ) : null}
                {item.files.stlUrl ? (
                  <Button asChild size="sm" variant="outline">
                    <a href={item.files.stlUrl} download target="_blank" rel="noreferrer">
                      Baixar STL
                    </a>
                  </Button>
                ) : null}
                {!item.files.glbUrl && !item.files.stlUrl ? (
                  <span className="self-center text-xs text-muted-foreground">
                    Sem arquivos 3D
                  </span>
                ) : null}
                {item.status === "paid" || item.status === "printing" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({ id: item.id, status: "printing" })
                    }
                  >
                    Em impressão
                  </Button>
                ) : null}
                {item.status !== "shipped" ? (
                  <Button
                    size="sm"
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({ id: item.id, status: "shipped" })
                    }
                  >
                    Marcar enviado
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
          {(queueQuery.data ?? []).length === 0 && !queueQuery.isLoading ? (
            <li className="px-4 py-8 text-sm text-muted-foreground">
              Nenhum pedido pago na fila.
            </li>
          ) : null}
        </ul>

        {statusMutation.isError ? (
          <p className="text-sm text-destructive">
            {(statusMutation.error as Error).message}
          </p>
        ) : null}
      </div>
    </AdminShell>
  );
}
