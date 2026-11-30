"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { categoryLabel, fetchCatalog, formatPriceBRL } from "@/lib/catalog";

type CatalogClientProps = {
  initialCategory?: string;
};

export function CatalogClient({ initialCategory }: CatalogClientProps) {
  const category = initialCategory || undefined;
  const query = useQuery({
    queryKey: ["catalog", category ?? "all"],
    queryFn: () => fetchCatalog(category),
  });

  const categories = query.data?.categories ?? [];
  const items = query.data?.items ?? [];

  return (
    <div>
      <div className="catalog-filters" role="tablist" aria-label="Categorias">
        <Link
          href="/catalogo"
          className={`catalog-filter${!category ? " is-active" : ""}`}
        >
          Todos
        </Link>
        {categories.map((cat) => (
          <Link
            key={cat}
            href={`/catalogo?categoria=${encodeURIComponent(cat)}`}
            className={`catalog-filter${category === cat ? " is-active" : ""}`}
          >
            {categoryLabel(cat)}
          </Link>
        ))}
      </div>

      {query.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando catálogo…</p>
      ) : null}

      {query.isError ? (
        <p className="text-sm text-red-400">
          {query.error instanceof Error
            ? query.error.message
            : "Não foi possível carregar o catálogo."}
        </p>
      ) : null}

      {!query.isLoading && !query.isError && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum item ativo nesta categoria.
        </p>
      ) : null}

      <div className="catalog-grid">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/catalogo/${item.slug}`}
            className="catalog-item"
          >
            <div
              className="catalog-item__media"
              data-initials={item.title.slice(0, 1).toUpperCase()}
            />
            <div className="catalog-item__meta">
              <span className="catalog-item__category">
                {categoryLabel(item.category)}
              </span>
              <h2 className="catalog-item__title">{item.title}</h2>
              <p className="catalog-item__price">
                a partir de {formatPriceBRL(item.basePrice)}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
