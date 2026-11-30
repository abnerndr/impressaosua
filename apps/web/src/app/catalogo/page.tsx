import type { Metadata } from "next";
import { CatalogClient } from "./catalog-client";

export const metadata: Metadata = {
  title: "Catálogo",
  description: "Peças prontas em impressão 3D — acessórios, decoração e utilidades.",
};

type CatalogPageProps = {
  searchParams: Promise<{ categoria?: string }>;
};

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const params = await searchParams;
  const category = params.categoria?.trim() || undefined;

  return (
    <main className="page-wrap">
      <header className="page-hero">
        <h1>Catálogo</h1>
        <p>
          Peças já produzidas pelo ateliê, com opções de tamanho e material no
          orçamento. Filamento e tempo de impressão ficam só no backoffice.
        </p>
      </header>
      <CatalogClient initialCategory={category} />
    </main>
  );
}
