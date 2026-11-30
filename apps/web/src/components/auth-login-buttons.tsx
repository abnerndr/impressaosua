"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  getAppleLoginUrl,
  getGoogleLoginUrl,
  mockLogin,
  syncLocalHistory,
} from "@/lib/auth";

type AuthLoginButtonsProps = {
  /** Exibe botão de login mock (dev). */
  showMock?: boolean;
  /** Se true, não redireciona após login mock (útil em modal do estúdio). */
  stayOnPage?: boolean;
  onAuthenticated?: () => void;
};

export function AuthLoginButtons({
  showMock = process.env.NODE_ENV !== "production",
  stayOnPage = false,
  onAuthenticated,
}: AuthLoginButtonsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleMock(provider: "google" | "apple") {
    setBusy(true);
    setError(null);
    try {
      await mockLogin({
        provider,
        email: `demo+${provider}@impressaosua.com.br`,
        name: `Demo ${provider}`,
      });
      await syncLocalHistory();
      onAuthenticated?.();
      if (!stayOnPage) {
        router.push("/minhas-artes");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no login mock");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="default" disabled={busy}>
          <a href={getGoogleLoginUrl()}>Entrar com Google</a>
        </Button>
        <Button asChild variant="outline" disabled={busy}>
          <a href={getAppleLoginUrl()}>Entrar com Apple</a>
        </Button>
      </div>

      {showMock ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleMock("google")}
          >
            Mock Google
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleMock("apple")}
          >
            Mock Apple
          </Button>
        </div>
      ) : null}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
