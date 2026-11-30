import Link from "next/link";
import { ART_STYLE_LABELS } from "@impressaosua/shared";
import { AuthLoginButtons } from "@/components/auth-login-buttons";
import { QuoteRequestForm } from "@/components/quote-request-form";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">impressaosua.com.br</p>
        <h1 className="text-3xl font-semibold tracking-tight">Impressão Sua</h1>
        <p className="text-muted-foreground">
          Peças em impressão 3D sob encomenda — login Google/Apple salva seu
          histórico em{" "}
          <Link className="underline" href="/minhas-artes">
            /minhas-artes
          </Link>
          .
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Entrar</h2>
        <AuthLoginButtons />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Estilos disponíveis</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {Object.values(ART_STYLE_LABELS).map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Solicitar orçamento (demo)</h2>
        <QuoteRequestForm />
      </section>
    </main>
  );
}
