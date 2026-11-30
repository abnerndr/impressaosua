import { AuthLoginButtons } from "@/components/auth-login-buttons";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-6 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">impressaosua.com.br</p>
        <h1 className="text-3xl font-semibold tracking-tight">Entrar</h1>
        <p className="text-muted-foreground">
          Use Google ou Apple para salvar suas artes em{" "}
          <code>/minhas-artes</code> e continuar de onde parou.
        </p>
      </header>

      <AuthLoginButtons />
    </main>
  );
}
