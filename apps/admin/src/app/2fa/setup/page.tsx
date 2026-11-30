"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { adminTotpCodeSchema, type AdminTotpCode } from "@impressaosua/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminApi,
  getPreAuthToken,
  setAccessToken,
  setPreAuthToken,
} from "@/lib/api";

export default function Setup2faPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getPreAuthToken()) {
      router.replace("/login");
      return;
    }
    setReady(true);
  }, [router]);

  const setupQuery = useQuery({
    queryKey: ["admin-2fa-setup"],
    enabled: ready,
    queryFn: () => adminApi.setup2fa(getPreAuthToken()!),
    retry: false,
  });

  const form = useForm<AdminTotpCode>({
    resolver: zodResolver(adminTotpCodeSchema),
    defaultValues: { code: "" },
  });

  const confirmMutation = useMutation({
    mutationFn: (data: AdminTotpCode) =>
      adminApi.confirm2fa(getPreAuthToken()!, data),
    onSuccess: (data) => {
      setPreAuthToken(null);
      setAccessToken(data.accessToken);
      router.replace("/");
    },
  });

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
          Segurança
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Ativar autenticação 2FA
        </h1>
        <p className="text-sm text-muted-foreground">
          Escaneie o QR Code no Google Authenticator ou Authy e confirme com o
          código de 6 dígitos.
        </p>
      </header>

      {setupQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Gerando QR Code…</p>
      ) : null}

      {setupQuery.isError ? (
        <p className="text-sm text-destructive">
          {(setupQuery.error as Error).message}
        </p>
      ) : null}

      {setupQuery.data ? (
        <div className="space-y-6">
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/70 bg-background p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setupQuery.data.qrCodeDataUrl}
              alt="QR Code TOTP"
              className="h-48 w-48"
            />
            <p className="break-all text-center font-mono text-xs text-muted-foreground">
              {setupQuery.data.secret}
            </p>
          </div>

          <form
            className="space-y-4"
            onSubmit={form.handleSubmit((values) =>
              confirmMutation.mutate(values),
            )}
          >
            <div className="space-y-2">
              <Label htmlFor="code">Código de 6 dígitos</Label>
              <Input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                {...form.register("code")}
              />
              {form.formState.errors.code ? (
                <p className="text-sm text-destructive">
                  {form.formState.errors.code.message}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={confirmMutation.isPending}
            >
              {confirmMutation.isPending ? "Confirmando…" : "Ativar 2FA e entrar"}
            </Button>

            {confirmMutation.isError ? (
              <p className="text-sm text-destructive">
                {(confirmMutation.error as Error).message}
              </p>
            ) : null}
          </form>
        </div>
      ) : null}
    </main>
  );
}
