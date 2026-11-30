"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { categoryLabel, fetchCatalogItem, formatPriceBRL } from "@/lib/catalog";

type CatalogItemClientProps = {
  slug: string;
};

export function CatalogItemClient({ slug }: CatalogItemClientProps) {
  const query = useQuery({
    queryKey: ["catalog-item", slug],
    queryFn: () => fetchCatalogItem(slug),
  });

  if (query.isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando item…</p>;
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-red-400">
          {query.error instanceof Error
            ? query.error.message
            : "Item não encontrado."}
        </p>
        <Link href="/catalogo" className="btn-ghost">
          Voltar ao catálogo
        </Link>
      </div>
    );
  }

  const item = query.data;

  return (
    <article className="catalog-detail">
      <div className="catalog-detail__media" aria-hidden>
        <span>{item.title.slice(0, 1).toUpperCase()}</span>
      </div>
      <div className="space-y-4">
        <p className="catalog-item__category">{categoryLabel(item.category)}</p>
        <h1
          className="font-[family-name:var(--font-syne)] text-3xl font-extrabold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          {item.title}
        </h1>
        <p className="text-muted-foreground leading-relaxed">{item.description}</p>
        <p className="catalog-item__price text-xl">
          a partir de {formatPriceBRL(item.basePrice)}
        </p>
        <div className="home-hero__actions">
          <Link href="/criar-arte" className="btn-primary">
            Solicitar orçamento
          </Link>
          <Link href="/catalogo" className="btn-ghost">
            Ver outros itens
          </Link>
        </div>
        {item.previewGlbUrl ? (
          <p className="text-sm text-muted-foreground">
            Prévia 3D disponível — o visualizador completo entra no fluxo de
            orçamento.
          </p>
        ) : null}
      </div>
    </article>
  );
}
