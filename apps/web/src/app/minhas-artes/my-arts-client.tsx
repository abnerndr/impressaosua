"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ART_STYLE_LABELS, type ArtStyle, type CustomerSession } from "@impressaosua/shared";
import { AuthLoginButtons } from "@/components/auth-login-buttons";
import { Button } from "@/components/ui/button";
import {
  fetchCurrentCustomer,
  fetchMyArts,
  logoutCustomer,
  readLocalArts,
  syncLocalHistory,
  type RemoteArt,
} from "@/lib/auth";
import { createLocalDraftArt } from "@/lib/local-arts";

function styleLabel(style: string): string {
  return ART_STYLE_LABELS[style as ArtStyle] ?? style;
}

type DisplayArt = {
  id: string;
  style: string;
  status: string;
  optionalPrompt?: string | null;
  createdAt: string;
  source: "local" | "cloud";
};

export function MyArtsClient() {
  const [customer, setCustomer] = useState<CustomerSession | null>(null);
  const [arts, setArts] = useState<DisplayArt[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function refreshLocalIntoState(extraCloud: RemoteArt[] = []) {
    const local = readLocalArts().map((art) => ({
      ...art,
      source: "local" as const,
    }));
    const cloud = extraCloud.map((art) => ({
      id: art.id,
      style: art.style,
      status: art.status,
      optionalPrompt: art.optionalPrompt,
      createdAt:
        typeof art.createdAt === "string"
          ? art.createdAt
          : new Date(art.createdAt).toISOString(),
      source: "cloud" as const,
    }));
    const cloudIds = new Set(cloud.map((a) => a.id));
    const merged = [
      ...cloud,
      ...local.filter((art) => !cloudIds.has(art.id)),
    ].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    setArts(merged);
  }

  useEffect(() => {
    startTransition(() => {
      void (async () => {
        try {
          // Sempre mostra local primeiro (persiste após reload).
          refreshLocalIntoState();

          const session = await fetchCurrentCustomer();
          setCustomer(session);
          if (!session) return;

          const sync = await syncLocalHistory();
          if (sync.linkedProjects > 0) {
            setMessage(
              `${sync.linkedProjects} arte(s) migrada(s) para a sua conta sem perda.`,
            );
          }

          const projects = await fetchMyArts();
          refreshLocalIntoState(projects);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Erro ao carregar");
        }
      })();
    });
  }, []);

  return (
    <section className="space-y-6">
      {!customer && !pending ? (
        <div className="space-y-4 rounded-2xl border border-border/60 p-4">
          <p className="text-sm text-muted-foreground">
            Visitante: suas artes ficam neste navegador. Ao entrar com Google ou
            Apple, o histórico migra para a conta automaticamente.
          </p>
          <AuthLoginButtons
            onAuthenticated={() => {
              startTransition(() => {
                void (async () => {
                  const session = await fetchCurrentCustomer();
                  setCustomer(session);
                  if (!session) return;
                  const sync = await syncLocalHistory();
                  if (sync.linkedProjects > 0) {
                    setMessage(
                      `${sync.linkedProjects} arte(s) migrada(s) para a sua conta sem perda.`,
                    );
                  }
                  const projects = await fetchMyArts();
                  refreshLocalIntoState(projects);
                })();
              });
            }}
          />
        </div>
      ) : null}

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
                    refreshLocalIntoState();
                    setMessage(null);
                  })();
                });
              }}
            >
              Sair
            </Button>
          </div>
        </div>
      ) : null}

      {message ? <p className="text-sm text-emerald-400">{message}</p> : null}
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {pending ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : null}

      {arts.length === 0 && !pending ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Nenhuma arte ainda. Crie no estúdio ou salve um rascunho local para
            validar a persistência neste navegador.
          </p>
          <div className="home-hero__actions">
            <Link href="/criar-arte" className="btn-primary">
              Crie sua Arte
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                createLocalDraftArt({
                  style: "vinyl_chibi",
                  optionalPrompt: "Rascunho local de teste",
                });
                refreshLocalIntoState();
                setMessage("Rascunho local salvo — recarregue a página para ver a persistência.");
              }}
            >
              Salvar rascunho local
            </Button>
          </div>
        </div>
      ) : null}

      <ul className="arts-list">
        {arts.map((art) => (
          <li key={`${art.source}-${art.id}`} className="arts-row">
            <div className="flex flex-wrap items-center gap-2">
              <p className="arts-row__title">{styleLabel(art.style)}</p>
              <span
                className={
                  art.source === "local" ? "badge badge--local" : "badge badge--cloud"
                }
              >
                {art.source === "local" ? "Local" : "Conta"}
              </span>
            </div>
            <p className="arts-row__meta">
              {art.status} ·{" "}
              {new Date(art.createdAt).toLocaleString("pt-BR", {
                dateStyle: "short",
                timeStyle: "short",
              })}
              {art.optionalPrompt ? ` · ${art.optionalPrompt}` : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">{art.id}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
