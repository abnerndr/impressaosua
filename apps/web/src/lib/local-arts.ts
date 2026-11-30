import type { LocalArtRecord } from "@impressaosua/shared";
import { localArtRecordSchema } from "@impressaosua/shared";

const LOCAL_ARTS_KEY = "impressaosua_local_arts";
export const LOCAL_ART_IDS_KEY = "impressaosua_local_art_ids";

function parseRecords(raw: string | null): LocalArtRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => localArtRecordSchema.safeParse(item))
      .filter((r) => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

/** Lê histórico local completo (visitante anônimo). */
export function readLocalArts(): LocalArtRecord[] {
  if (typeof window === "undefined") return [];
  const fromArts = parseRecords(window.localStorage.getItem(LOCAL_ARTS_KEY));
  if (fromArts.length > 0) return fromArts;

  // Compat: só IDs (versões anteriores) → registros mínimos
  try {
    const rawIds = window.localStorage.getItem(LOCAL_ART_IDS_KEY);
    if (!rawIds) return [];
    const ids = JSON.parse(rawIds) as unknown;
    if (!Array.isArray(ids)) return [];
    return ids
      .filter((id): id is string => typeof id === "string" && id.length > 0)
      .map((id) => ({
        id,
        style: "toy_box",
        status: "draft",
        createdAt: new Date(0).toISOString(),
      }));
  } catch {
    return [];
  }
}

export function readLocalArtIds(): string[] {
  return readLocalArts().map((art) => art.id);
}

/** Persiste uma arte localmente e mantém a lista de IDs para sync no login. */
export function saveLocalArt(record: LocalArtRecord): void {
  if (typeof window === "undefined") return;
  const next = [
    record,
    ...readLocalArts().filter((art) => art.id !== record.id),
  ];
  window.localStorage.setItem(LOCAL_ARTS_KEY, JSON.stringify(next));
  window.localStorage.setItem(
    LOCAL_ART_IDS_KEY,
    JSON.stringify(next.map((art) => art.id)),
  );
}

export function clearLocalArts(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LOCAL_ARTS_KEY);
  window.localStorage.removeItem(LOCAL_ART_IDS_KEY);
}

/** Remove apenas IDs já vinculados no PostgreSQL — nunca apaga o restante. */
export function removeLocalArtsByIds(ids: string[]): void {
  if (typeof window === "undefined" || ids.length === 0) return;
  const remove = new Set(ids);
  const remaining = readLocalArts().filter((art) => !remove.has(art.id));
  if (remaining.length === 0) {
    clearLocalArts();
    return;
  }
  window.localStorage.setItem(LOCAL_ARTS_KEY, JSON.stringify(remaining));
  window.localStorage.setItem(
    LOCAL_ART_IDS_KEY,
    JSON.stringify(remaining.map((art) => art.id)),
  );
}

/** Cria um rascunho local (útil para validar persistência antes do estúdio T10). */
export function createLocalDraftArt(input?: {
  style?: string;
  optionalPrompt?: string | null;
}): LocalArtRecord {
  const record: LocalArtRecord = {
    id: `local-${crypto.randomUUID()}`,
    style: input?.style ?? "toy_box",
    status: "draft",
    optionalPrompt: input?.optionalPrompt ?? null,
    createdAt: new Date().toISOString(),
  };
  saveLocalArt(record);
  return record;
}
