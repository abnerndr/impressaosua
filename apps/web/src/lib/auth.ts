import type { CustomerSession, SyncLocalHistoryInput } from "@impressaosua/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const LOCAL_ART_IDS_KEY = "impressaosua_local_art_ids";
const ANON_SESSION_KEY = "impressaosua_anon_session_token";

export function getApiBaseUrl(): string {
  return API_URL;
}

/** URL de início do OAuth Google (redirect full-page). */
export function getGoogleLoginUrl(): string {
  return `${API_URL}/auth/google`;
}

/** URL de início do Sign in with Apple (redirect). */
export function getAppleLoginUrl(): string {
  return `${API_URL}/auth/apple`;
}

export function readLocalArtIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ART_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveLocalArtId(artProjectId: string): void {
  if (typeof window === "undefined") return;
  const ids = new Set(readLocalArtIds());
  ids.add(artProjectId);
  window.localStorage.setItem(LOCAL_ART_IDS_KEY, JSON.stringify([...ids]));
}

export function clearLocalArtIds(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LOCAL_ART_IDS_KEY);
}

export function readAnonymousSessionToken(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return window.localStorage.getItem(ANON_SESSION_KEY) ?? undefined;
}

export function ensureAnonymousSessionToken(): string {
  if (typeof window === "undefined") {
    return "";
  }
  const existing = window.localStorage.getItem(ANON_SESSION_KEY);
  if (existing) return existing;
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  window.localStorage.setItem(ANON_SESSION_KEY, token);
  return token;
}

export async function fetchCurrentCustomer(): Promise<CustomerSession | null> {
  const response = await fetch(`${API_URL}/auth/me`, {
    credentials: "include",
  });
  if (response.status === 401) return null;
  if (!response.ok) {
    throw new Error(`Falha ao carregar sessão (${response.status})`);
  }
  const json = (await response.json()) as { customer: CustomerSession };
  return json.customer;
}

export async function logoutCustomer(): Promise<void> {
  await fetch(`${API_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
}

/**
 * Envia IDs locais + token anônimo para vincular artes à conta no PostgreSQL.
 * Limpa o storage local apenas se a API confirmar vínculo.
 */
export async function syncLocalHistory(): Promise<{
  linkedProjects: number;
  projectIds: string[];
}> {
  const payload: SyncLocalHistoryInput = {
    artProjectIds: readLocalArtIds(),
    anonymousSessionToken: readAnonymousSessionToken(),
  };

  if (
    (!payload.artProjectIds || payload.artProjectIds.length === 0) &&
    !payload.anonymousSessionToken
  ) {
    return { linkedProjects: 0, projectIds: [] };
  }

  const response = await fetch(`${API_URL}/auth/sync-local-history`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Falha ao sincronizar histórico (${response.status})`);
  }

  const result = (await response.json()) as {
    linkedProjects: number;
    projectIds: string[];
  };

  if (result.linkedProjects > 0 || result.projectIds.length > 0) {
    clearLocalArtIds();
  }

  return result;
}

export async function fetchMyArts(): Promise<
  Array<{
    id: string;
    style: string;
    status: string;
    sourcePhotoUrl: string;
    optionalPrompt: string | null;
    createdAt: string;
  }>
> {
  const response = await fetch(`${API_URL}/auth/my-arts`, {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`Falha ao listar artes (${response.status})`);
  }
  const json = (await response.json()) as {
    projects: Array<{
      id: string;
      style: string;
      status: string;
      sourcePhotoUrl: string;
      optionalPrompt: string | null;
      createdAt: string;
    }>;
  };
  return json.projects;
}

/** Login mock (somente se a API estiver com AUTH_OAUTH_MODE=mock). */
export async function mockLogin(input: {
  provider: "google" | "apple";
  email: string;
  name?: string;
}): Promise<CustomerSession> {
  const response = await fetch(`${API_URL}/auth/mock/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new Error(`Mock login falhou (${response.status})`);
  }
  const json = (await response.json()) as { customer: CustomerSession };
  return json.customer;
}
