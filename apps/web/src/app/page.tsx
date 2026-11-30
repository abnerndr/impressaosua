import Link from "next/link";

/**
 * Placeholder temporário durante o merge T07+T08.
 * Substituído pela Home completa do T09 no mesmo branch.
 */
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">impressaosua.com.br</p>
        <h1 className="text-3xl font-semibold tracking-tight">Impressão Sua</h1>
        <p className="text-muted-foreground">
          Peças em impressão 3D sob encomenda.
        </p>
      </header>
      <Link href="/visualizador-3d" className="underline">
        Visualizador 3D
      </Link>
    </main>
  );
}
