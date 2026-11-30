import type { Metadata } from "next";
import { MyArtsClient } from "./my-arts-client";

export const metadata: Metadata = {
  title: "Minhas artes",
  description:
    "Histórico local no navegador e sincronização automática após login Google/Apple.",
};

export default function MinhasArtesPage() {
  return (
    <main className="page-wrap">
      <header className="page-hero">
        <h1>Minhas artes</h1>
        <p>
          Enquanto você navega sem login, as criações ficam neste aparelho. Ao
          entrar com Google ou Apple, tudo migra para a sua conta sem perda.
        </p>
      </header>
      <MyArtsClient />
    </main>
  );
}
