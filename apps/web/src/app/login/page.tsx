import type { Metadata } from "next";
import Link from "next/link";
import { AuthLoginButtons } from "@/components/auth-login-buttons";

export const metadata: Metadata = {
  title: "Entrar",
};

export default function LoginPage() {
  return (
    <main className="page-wrap" style={{ maxWidth: "36rem" }}>
      <header className="page-hero">
        <h1>Entrar</h1>
        <p>
          Use Google ou Apple para salvar suas artes em{" "}
          <Link href="/minhas-artes" className="underline underline-offset-4">
            Minhas artes
          </Link>{" "}
          e migrar o histórico local sem perda.
        </p>
      </header>
      <AuthLoginButtons />
    </main>
  );
}
