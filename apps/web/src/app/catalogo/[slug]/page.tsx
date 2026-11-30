import type { Metadata } from "next";
import { CatalogItemClient } from "./catalog-item-client";

type CatalogItemPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: CatalogItemPageProps): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: slug.replace(/-/g, " "),
  };
}

export default async function CatalogItemPage({ params }: CatalogItemPageProps) {
  const { slug } = await params;

  return (
    <main className="page-wrap">
      <CatalogItemClient slug={slug} />
    </main>
  );
}
