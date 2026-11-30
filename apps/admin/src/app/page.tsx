import Link from "next/link";
import { ART_STYLE_LABELS } from "@impressaosua/shared";
import { QuoteRequestForm } from "@/components/quote-request-form";

export default function AdminHomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">admin.impressaosua.com.br</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Impressão Sua — Backoffice
        </h1>
        <p className="text-muted-foreground">
          Bootstrap T01 — admin com a mesma stack do site e schemas de{" "}
          <code>@impressaosua/shared</code>.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Visualizador 3D (T08)</h2>
        <p className="text-sm text-muted-foreground">
          Componente compartilhado <code>@impressaosua/model-3d-viewer</code>{" "}
          para revisar modelos no backoffice.
        </p>
        <Link
          href="/visualizador-3d"
          className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Abrir visualizador 3D
        </Link>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Estilos do catálogo (shared)</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {Object.values(ART_STYLE_LABELS).map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Formulário demo (RHF + Zod shared)</h2>
        <QuoteRequestForm />
      </section>
    </main>
  );
}
