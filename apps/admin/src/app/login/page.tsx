"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { adminLoginSchema, type AdminLogin } from "@impressaosua/shared";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminApi,
  clearAuthTokens,
  setAccessToken,
  setPreAuthToken,
} from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const form = useForm<AdminLogin>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { email: "", password: "" },
  });

  const mutation = useMutation({
    mutationFn: adminApi.login,
    onSuccess: (data) => {
      clearAuthTokens();
      setAccessToken(null);
      setPreAuthToken(data.preAuthToken);
      if (data.status === "SETUP_2FA_REQUIRED") {
        router.push("/2fa/setup");
      } else {
        router.push("/2fa/verify");
      }
    },
  });

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,_hsl(210_60%_92%),_transparent_45%),radial-gradient(circle_at_80%_0%,_hsl(25_70%_92%),_transparent_40%),linear-gradient(180deg,_hsl(0_0%_100%),_hsl(210_30%_97%))]"
      />
      <div className="relative w-full max-w-md space-y-8">
        <header className="space-y-3 text-center">
          <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">
            admin.impressaosua.com.br
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">Impressão Sua</h1>
          <p className="text-sm text-muted-foreground">
            Acesso interno com e-mail, senha e 2FA obrigatório.
          </p>
        </header>

        <form
          className="space-y-4 rounded-2xl border border-border/70 bg-background/80 p-6 shadow-sm backdrop-blur"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        >
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              {...form.register("email")}
            />
            {form.formState.errors.email ? (
              <p className="text-sm text-destructive">
                {form.formState.errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              {...form.register("password")}
            />
            {form.formState.errors.password ? (
              <p className="text-sm text-destructive">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? "Entrando…" : "Continuar"}
          </Button>

          {mutation.isError ? (
            <p className="text-sm text-destructive">
              {(mutation.error as Error).message}
            </p>
          ) : null}
        </form>
      </div>
    </main>
  );
}
