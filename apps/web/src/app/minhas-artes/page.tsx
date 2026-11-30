import { MyArtsClient } from "./my-arts-client";

export default function MinhasArtesPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">impressaosua.com.br</p>
        <h1 className="text-3xl font-semibold tracking-tight">Minhas artes</h1>
        <p className="text-muted-foreground">
          Histórico vinculado à sua conta após login Google/Apple. Artes
          anônimas são migradas automaticamente.
        </p>
      </header>

      <MyArtsClient />
    </main>
  );
}
