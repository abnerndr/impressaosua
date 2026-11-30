import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Crie sua Arte",
  description:
    "Estúdio para transformar sua foto em colecionável 3D impresso sob encomenda.",
};

/**
 * Stub de navegação do T09 — o estúdio completo (upload → 2D → 3D → checkout)
 * chega na tarefa T10.
 */
export default function CriarArtePage() {
  return (
    <main className="page-wrap">
      <header className="page-hero">
        <p className="home-section__eyebrow">Estúdio</p>
        <h1>Crie sua Arte</h1>
        <p>
          Em breve: envie uma foto, escolha o estilo, aprove três propostas 2D e
          dois modelos 3D no visualizador interativo — tudo sem expor filamento
          ou tempo de impressão.
        </p>
      </header>
      <div className="home-hero__actions">
        <Link href="/catalogo" className="btn-primary">
          Explorar catálogo
        </Link>
        <Link href="/minhas-artes" className="btn-ghost">
          Ver minhas artes
        </Link>
        <Link href="/visualizador-3d" className="btn-ghost">
          Demo do visualizador 3D
        </Link>
      </div>
    </main>
  );
}
