import type {
  CatalogItemPublic,
  CatalogListResponse,
} from "@impressaosua/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export function getApiBaseUrl(): string {
  return API_URL;
}

export async function fetchCatalog(
  category?: string,
): Promise<CatalogListResponse> {
  const params = category ? `?category=${encodeURIComponent(category)}` : "";
  const response = await fetch(`${API_URL}/catalog${params}`, {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`Falha ao carregar catálogo (${response.status})`);
  }
  return (await response.json()) as CatalogListResponse;
}

export async function fetchCatalogItem(
  slug: string,
): Promise<CatalogItemPublic> {
  const response = await fetch(`${API_URL}/catalog/${encodeURIComponent(slug)}`, {
    credentials: "include",
  });
  if (response.status === 404) {
    throw new Error("Item não encontrado");
  }
  if (!response.ok) {
    throw new Error(`Falha ao carregar item (${response.status})`);
  }
  const json = (await response.json()) as { item: CatalogItemPublic };
  return json.item;
}

export function formatPriceBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export const CATEGORY_LABELS: Record<string, string> = {
  acessorios: "Acessórios",
  decoracao: "Decoração",
  utilidades: "Utilidades",
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}
