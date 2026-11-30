"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { CustomerSession } from "@impressaosua/shared";
import { AuthLoginButtons } from "@/components/auth-login-buttons";
import { Button } from "@/components/ui/button";
import {
  fetchCurrentCustomer,
  fetchMyArts,
  logoutCustomer,
  syncLocalHistory,
} from "@/lib/auth";

type ArtRow = Awaited<ReturnType<typeof fetchMyArts>>[number];

export function MyArtsClient() {
  const [customer, setCustomer] = useState<CustomerSession | null>(null);
  const [arts, setArts] = useState<ArtRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    startTransition(() => {
      void (async () => {
        try {
          const session = await fetchCurrentCustomer();
          setCustomer(session);
          if (!session) return;

          const sync = await syncLocalHistory();
          if (sync.linkedProjects > 0) {
            setMessage(
              `${sync.linkedProjects} arte(s) anônima(s) vinculadas à sua conta.`,
            );
          }

          const projects = await fetchMyArts();
          setArts(projects);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Erro ao carregar");
        }
      })();
    });
  }, []);

  if (!customer && !pending && !error) {
    return (
      <section className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Você ainda não está logado. Entre para ver as artes salvas no banco.
        </p>
        <AuthLoginButtons />
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {customer ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Olá, <strong>{customer.name ?? customer.email}</strong> (
            {customer.authProvider})
          </p>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/login">Trocar conta</Link>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => {
                startTransition(() => {
                  void (async () => {
                    await logoutCustomer();
                    setCustomer(null);
                    setArts([]);
                  })();
                });
              }}
            >
              Sair
            </Button>
          </div>
        </div>
      ) : null}

      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {pending ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : null}

      {customer && arts.length === 0 && !pending ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma arte vinculada ainda. Crie em{" "}
          <Link className="underline" href="/">
            início
          </Link>{" "}
          (pipeline completo chega nas próximas tarefas) e faça login para
          migrar.
        </p>
      ) : null}

      <ul className="space-y-3">
        {arts.map((art) => (
          <li key={art.id} className="border-b border-border pb-3 text-sm">
            <p className="font-medium">{art.style}</p>
            <p className="text-muted-foreground">
              {art.status} · {new Date(art.createdAt).toLocaleString("pt-BR")}
            </p>
            <p className="truncate text-xs text-muted-foreground">{art.id}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
