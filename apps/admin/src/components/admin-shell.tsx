"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AdminUserPublic } from "@impressaosua/shared";
import { NotificationsBell } from "@/components/notifications-bell";
import { Button } from "@/components/ui/button";
import { adminApi, clearAuthTokens, getAccessToken } from "@/lib/api";
import { cn } from "@/lib/utils";

export function AdminShell({
  children,
  requireAdmin = false,
}: {
  children: ReactNode;
  requireAdmin?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AdminUserPublic | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!getAccessToken()) {
        router.replace("/login");
        return;
      }
      try {
        const me = await adminApi.me();
        if (cancelled) return;
        if (requireAdmin && me.role !== "ADMIN") {
          router.replace("/");
          return;
        }
        setUser(me);
      } catch {
        if (!cancelled) {
          clearAuthTokens();
          router.replace("/login");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [router, requireAdmin]);

  async function handleLogout() {
    try {
      await adminApi.logout();
    } catch {
      /* ignore */
    }
    clearAuthTokens();
    router.replace("/login");
  }

  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <p className="text-sm text-muted-foreground">Verificando sessão…</p>
      </main>
    );
  }

  const nav = [
    { href: "/", label: "Início" },
    { href: "/orcamentos", label: "Orçamentos" },
    { href: "/impressao", label: "Impressão" },
    { href: "/catalogo", label: "Catálogo" },
    ...(user.role === "ADMIN"
      ? [
          { href: "/precificacao", label: "Precificação" },
          { href: "/contas", label: "Contas" },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_hsl(210_40%_98%),_hsl(0_0%_100%))]">
      <header className="border-b border-border/80 bg-background/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="space-y-0.5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              Backoffice
            </p>
            <Link href="/" className="text-lg font-semibold tracking-tight">
              Impressão Sua
            </Link>
          </div>
          <nav className="flex flex-wrap items-center gap-1">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-3 py-2 text-sm transition-colors",
                  pathname === item.href ||
                    (item.href !== "/" && pathname.startsWith(item.href))
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
            <NotificationsBell />
            <Button variant="ghost" size="sm" onClick={() => void handleLogout()}>
              Sair
            </Button>
          </nav>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{user.email}</p>
            <p className="text-sm font-medium">
              {user.name} · {user.role}
            </p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
