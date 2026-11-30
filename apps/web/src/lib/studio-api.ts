import type {
  ApproveArtImageResponse,
  ApproveArtModelResponse,
  ArtStyle,
  CheckoutQuoteRequest,
  CheckoutQuoteResponse,
  Generate2dResponse,
  Generate3dResponse,
  QuotaCode,
} from "@impressaosua/shared";
import { getApiBaseUrl, saveLocalArt } from "@/lib/auth";

export type StudioApiError = {
  code?: QuotaCode | string;
  message: string;
  generationsUsed?: number;
  generationsLimit?: number | null;
};

async function parseError(response: Response): Promise<StudioApiError> {
  try {
    const json = (await response.json()) as {
      message?: string | string[] | { code?: string; message?: string };
      code?: string;
      generationsUsed?: number;
      generationsLimit?: number | null;
    };

    if (json && typeof json.message === "object" && !Array.isArray(json.message)) {
      return {
        code: (json.message.code ?? json.code) as QuotaCode | undefined,
        message: json.message.message ?? "Falha na requisição",
        generationsUsed: (json.message as { generationsUsed?: number })
          .generationsUsed,
        generationsLimit: (json.message as { generationsLimit?: number | null })
          .generationsLimit,
      };
    }

    const msg = Array.isArray(json.message)
      ? json.message.join(", ")
      : typeof json.message === "string"
        ? json.message
        : `Erro HTTP ${response.status}`;

    return {
      code: json.code as QuotaCode | undefined,
      message: msg,
      generationsUsed: json.generationsUsed,
      generationsLimit: json.generationsLimit,
    };
  } catch {
    return { message: `Erro HTTP ${response.status}` };
  }
}

export async function uploadStudioPhoto(file: File): Promise<{ url: string }> {
  const dataUrl = await fileToDataUrl(file);
  const response = await fetch(`${getApiBaseUrl()}/ai/upload-photo`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dataUrl, filename: file.name }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return response.json() as Promise<{ url: string }>;
}

export async function generate2d(input: {
  sourcePhotoUrl: string;
  style: ArtStyle;
  optionalPrompt?: string;
}): Promise<Generate2dResponse> {
  const response = await fetch(`${getApiBaseUrl()}/ai/generate-2d`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const data = (await response.json()) as Generate2dResponse;
  saveLocalArt({
    id: data.projectId,
    style: data.style,
    status: data.status,
    sourcePhotoUrl: data.sourcePhotoUrl,
    optionalPrompt: data.optionalPrompt,
    createdAt: new Date().toISOString(),
  });
  return data;
}

export async function approveImage(
  projectId: string,
  imageId: string,
): Promise<ApproveArtImageResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/ai/projects/${projectId}/approve-image`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageId }),
    },
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  return response.json() as Promise<ApproveArtImageResponse>;
}

export async function generate3d(
  projectId: string,
): Promise<Generate3dResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/ai/projects/${projectId}/generate-3d`,
    {
      method: "POST",
      credentials: "include",
    },
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  const data = (await response.json()) as Generate3dResponse;
  assertNoHiddenFields(data as unknown as Record<string, unknown>);
  for (const model of data.models) {
    assertNoHiddenFields(model as unknown as Record<string, unknown>);
  }
  return data;
}

export async function approveModel(
  projectId: string,
  modelId: string,
): Promise<ApproveArtModelResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/ai/projects/${projectId}/approve-model`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modelId }),
    },
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  return response.json() as Promise<ApproveArtModelResponse>;
}

export async function submitCheckout(
  input: CheckoutQuoteRequest,
): Promise<CheckoutQuoteResponse> {
  const response = await fetch(`${getApiBaseUrl()}/quotes`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const data = (await response.json()) as CheckoutQuoteResponse;
  assertNoHiddenFields(data as unknown as Record<string, unknown>);
  return data;
}

export async function fetchQuotaStatus(): Promise<{
  allowed: boolean;
  code: QuotaCode;
  message: string;
  generationsUsed: number;
  generationsLimit: number | null;
}> {
  const response = await fetch(`${getApiBaseUrl()}/quota/status`, {
    credentials: "include",
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return response.json();
}

/**
 * Remapeia URLs mock/S3 do backend para GLBs locais do viewer
 * quando o ambiente não tem storage real.
 */
export function resolveViewerGlbUrl(glbUrl: string, index: number): string {
  if (
    glbUrl.startsWith("/") ||
    glbUrl.startsWith("http://localhost") ||
    glbUrl.includes("/models/")
  ) {
    return glbUrl;
  }
  if (
    glbUrl.startsWith("s3://") ||
    glbUrl.includes("arts/") ||
    !glbUrl.endsWith(".glb")
  ) {
    return index === 0 ? "/models/sample-a.glb" : "/models/sample-b.glb";
  }
  return glbUrl;
}

function assertNoHiddenFields(payload: Record<string, unknown>): void {
  const banned = [
    "estimatedFilamentG",
    "estimatedPrintHours",
    "filamentG",
    "printHours",
    "printEstimate",
    "costUsdEst",
  ];
  for (const key of banned) {
    if (key in payload) {
      throw new Error(
        `Payload público expôs campo oculto "${key}" — bloqueado no cliente`,
      );
    }
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Falha ao ler a foto"));
    };
    reader.onerror = () => reject(new Error("Falha ao ler a foto"));
    reader.readAsDataURL(file);
  });
}
