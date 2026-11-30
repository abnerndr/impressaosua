"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { adminTotpCodeSchema, type AdminTotpCode } from "@impressaosua/shared";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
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

export default function Verify2faPage() {
  const router = useRouter();

  useEffect(() => {
    if (!getPreAuthToken()) router.replace("/login");
  }, [router]);

  const form = useForm<AdminTotpCode>({
    resolver: zodResolver(adminTotpCodeSchema),
    defaultValues: { code: "" },
  });

  const mutation = useMutation({
    mutationFn: (data: AdminTotpCode) =>
      adminApi.verify2fa(getPreAuthToken()!, data),
    onSuccess: (data) => {
      setPreAuthToken(null);
      setAccessToken(data.accessToken);
      router.replace("/");
    },
  });

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
          Verificação
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Código 2FA</h1>
        <p className="text-sm text-muted-foreground">
          Digite o código de 6 dígitos do autenticador para concluir o acesso.
        </p>
      </header>

      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <div className="space-y-2">
          <Label htmlFor="code">Código</Label>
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

        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? "Validando…" : "Entrar"}
        </Button>

        {mutation.isError ? (
          <p className="text-sm text-destructive">
            {(mutation.error as Error).message}
          </p>
        ) : null}
      </form>
    </main>
  );
}
