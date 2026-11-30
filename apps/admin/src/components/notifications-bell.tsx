"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/api";
import { formatDate } from "@/lib/status-labels";

export function NotificationsBell() {
  const queryClient = useQueryClient();
  const notificationsQuery = useQuery({
    queryKey: ["admin-notifications"],
    queryFn: () => adminApi.listNotifications(false),
    refetchInterval: 30_000,
  });

  const markRead = useMutation({
    mutationFn: adminApi.markNotificationRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    },
  });

  const markAll = useMutation({
    mutationFn: adminApi.markAllNotificationsRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    },
  });

  const items = notificationsQuery.data ?? [];
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <details className="relative">
      <summary className="list-none cursor-pointer rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span className="relative inline-flex">
          <Bell className="h-4 w-4" />
          {unread > 0 ? (
            <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-destructive-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </span>
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-lg border border-border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-medium">Notificações</p>
          <Button
            size="sm"
            variant="ghost"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            Marcar todas
          </Button>
        </div>
        <ul className="max-h-80 overflow-y-auto">
          {items.length === 0 ? (
            <li className="px-3 py-4 text-sm text-muted-foreground">
              Nenhuma notificação.
            </li>
          ) : (
            items.slice(0, 20).map((n) => (
              <li
                key={n.id}
                className={`border-b border-border/70 px-3 py-3 text-sm last:border-0 ${
                  n.readAt ? "opacity-70" : "bg-secondary/40"
                }`}
              >
                <p className="leading-snug">{n.message}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {formatDate(n.createdAt)}
                  </span>
                  <div className="flex gap-2">
                    {n.quoteOrderId ? (
                      <Link
                        href={`/orcamentos/${n.quoteOrderId}`}
                        className="text-xs font-medium underline-offset-2 hover:underline"
                        onClick={() => {
                          if (!n.readAt) markRead.mutate(n.id);
                        }}
                      >
                        Abrir
                      </Link>
                    ) : null}
                    {!n.readAt ? (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => markRead.mutate(n.id)}
                      >
                        Lida
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </details>
  );
}
