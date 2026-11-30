"use client";

import Link from "next/link";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";

export default function AdminHomePage() {
  return (
    <AdminShell>
      <section className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight">Painel</h1>
        <p className="max-w-2xl text-muted-foreground">
          Sessão autenticada com 2FA. Gestão de orçamentos, catálogo e
          impressão entram nas próximas tarefas; contas internas já estão
          disponíveis para Administradores.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/contas">Gerenciar contas</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/visualizador-3d">Visualizador 3D</Link>
          </Button>
        </div>
      </section>
    </AdminShell>
  );
}
