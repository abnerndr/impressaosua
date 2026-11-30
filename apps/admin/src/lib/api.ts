import type {
  AdminLogin,
  AdminLoginStatus,
  AdminNotification,
  AdminTotpCode,
  AdminUserPublic,
  CatalogItem,
  CreateAdminUser,
  CreateCatalogItem,
  PresignUpload,
  PricingSettings,
  UpdateAdminUser,
  UpdateCatalogItem,
  UpdatePricingSettings,
  UpdatePrintStatus,
  UpdateQuoteEstimate,
  ApproveQuote,
} from "@impressaosua/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const TOKEN_KEY = "admin_access_token";
const PRE_TOKEN_KEY = "admin_pre_2fa_token";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(TOKEN_KEY);
}

export function getPreAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(PRE_TOKEN_KEY);
}

export function setAccessToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export function setPreAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) sessionStorage.setItem(PRE_TOKEN_KEY, token);
  else sessionStorage.removeItem(PRE_TOKEN_KEY);
}

export function clearAuthTokens() {
  setAccessToken(null);
  setPreAuthToken(null);
}

async function apiFetch<T>(
  path: string,
  init: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = init;
  const authToken = token === undefined ? getAccessToken() : token;

  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...headers,
    },
  });

  if (!response.ok) {
    let message = `Erro ${response.status}`;
    try {
      const body = (await response.json()) as {
        message?: string | string[];
      };
      if (Array.isArray(body.message)) message = body.message.join(", ");
      else if (typeof body.message === "string") message = body.message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export type LoginResponse = {
  status: AdminLoginStatus;
  preAuthToken: string;
  user: AdminUserPublic;
};

export type SessionResponse = {
  accessToken: string;
  user: AdminUserPublic;
};

export type TotpSetupResponse = {
  otpauthUrl: string;
  qrCodeDataUrl: string;
  secret: string;
};

export type AdminQuoteListItem = {
  id: string;
  status: string;
  itemType: string;
  customerName: string | null;
  customerWhatsapp: string | null;
  customerEmail?: string | null;
  style: string | null;
  catalogTitle?: string | null;
  sizeCm: number;
  estimatedFilamentG: number;
  estimatedPrintHours: number;
  calculatedPrice: number;
  finalPrice: number | null;
  paymentToken?: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type AdminQuoteDetail = AdminQuoteListItem & {
  suggestedPrice: number;
  catalogItem: {
    id: string;
    slug: string;
    title: string;
    previewGlbUrl: string | null;
    stlFileUrl: string | null;
  } | null;
  artProject: {
    id: string;
    style: string;
    optionalPrompt: string | null;
    sourcePhotoUrl: string;
    approvedModelId: string | null;
    models: Array<{
      id: string;
      variationIndex: number;
      provider3d: string;
      glbUrl: string;
      stlUrl: string | null;
      isApproved: boolean;
    }>;
    images: Array<{
      id: string;
      variationIndex: number;
      imageUrl: string;
      isApproved: boolean;
    }>;
  } | null;
  approvedModel: {
    id: string;
    glbUrl: string;
    stlUrl: string | null;
    variationIndex: number;
  } | null;
  approvedByAdmin: { id: string; name: string; email: string } | null;
};

export type PrintQueueItem = AdminQuoteListItem & {
  files: { glbUrl: string | null; stlUrl: string | null };
};

export type PresignUploadResponse = {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  contentType: string;
  expiresInSeconds: number;
};

export const adminApi = {
  login(data: AdminLogin) {
    return apiFetch<LoginResponse>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
      token: null,
    });
  },

  setup2fa(preAuthToken: string) {
    return apiFetch<TotpSetupResponse>("/admin/auth/2fa/setup", {
      method: "POST",
      token: preAuthToken,
    });
  },

  confirm2fa(preAuthToken: string, data: AdminTotpCode) {
    return apiFetch<SessionResponse>("/admin/auth/2fa/confirm", {
      method: "POST",
      body: JSON.stringify(data),
      token: preAuthToken,
    });
  },

  verify2fa(preAuthToken: string, data: AdminTotpCode) {
    return apiFetch<SessionResponse>("/admin/auth/2fa/verify", {
      method: "POST",
      body: JSON.stringify(data),
      token: preAuthToken,
    });
  },

  me() {
    return apiFetch<AdminUserPublic>("/admin/auth/me");
  },

  logout() {
    return apiFetch<{ ok: boolean }>("/admin/auth/logout", {
      method: "POST",
      token: null,
    });
  },

  listUsers() {
    return apiFetch<AdminUserPublic[]>("/admin/users");
  },

  createUser(data: CreateAdminUser) {
    return apiFetch<AdminUserPublic>("/admin/users", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateUser(id: string, data: UpdateAdminUser) {
    return apiFetch<AdminUserPublic>(`/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  listQuotes(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiFetch<AdminQuoteListItem[]>(`/admin/quotes${qs}`);
  },

  getQuote(id: string) {
    return apiFetch<AdminQuoteDetail>(`/admin/quotes/${id}`);
  },

  updateQuote(id: string, data: UpdateQuoteEstimate) {
    return apiFetch<AdminQuoteListItem>(`/admin/quotes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  approveQuote(id: string, data: ApproveQuote) {
    return apiFetch<{
      id: string;
      status: string;
      finalPrice: number;
      paymentToken: string | null;
      paymentUrl: string;
      whatsappDelivery: {
        notificationId: string;
        deliveryStatus: string;
      };
    }>(`/admin/quotes/${id}/approve`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  listPrintQueue() {
    return apiFetch<PrintQueueItem[]>("/admin/quotes/print-queue");
  },

  updatePrintStatus(id: string, data: UpdatePrintStatus) {
    return apiFetch<AdminQuoteListItem>(`/admin/quotes/${id}/print-status`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  getPrintFiles(id: string) {
    return apiFetch<{
      quoteOrderId: string;
      status: string;
      glbUrl: string | null;
      stlUrl: string | null;
    }>(`/admin/quotes/${id}/files`);
  },

  listNotifications(unreadOnly = false) {
    const qs = unreadOnly ? "?unreadOnly=true" : "";
    return apiFetch<AdminNotification[]>(`/admin/notifications${qs}`);
  },

  markNotificationRead(id: string) {
    return apiFetch<AdminNotification>(`/admin/notifications/${id}/read`, {
      method: "PATCH",
    });
  },

  markAllNotificationsRead() {
    return apiFetch<{ updated: number }>("/admin/notifications/read-all", {
      method: "POST",
    });
  },

  getPricing() {
    return apiFetch<PricingSettings>("/admin/pricing");
  },

  updatePricing(data: UpdatePricingSettings) {
    return apiFetch<PricingSettings>("/admin/pricing", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  listCatalog() {
    return apiFetch<CatalogItem[]>("/admin/catalog");
  },

  getCatalogItem(id: string) {
    return apiFetch<CatalogItem>(`/admin/catalog/${id}`);
  },

  createCatalogItem(data: CreateCatalogItem) {
    return apiFetch<CatalogItem>("/admin/catalog", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateCatalogItem(id: string, data: UpdateCatalogItem) {
    return apiFetch<CatalogItem>(`/admin/catalog/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  deleteCatalogItem(id: string) {
    return apiFetch<CatalogItem>(`/admin/catalog/${id}`, {
      method: "DELETE",
    });
  },

  presignUpload(data: PresignUpload) {
    return apiFetch<PresignUploadResponse>("/admin/uploads/presign", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
};

export async function uploadViaPresign(
  file: File,
  folder: PresignUpload["folder"],
): Promise<string> {
  const presign = await adminApi.presignUpload({
    folder,
    filename: file.name,
    contentType: file.type || "application/octet-stream",
  });

  const put = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": presign.contentType },
    body: file,
  });

  if (!put.ok) {
    throw new Error(`Falha no upload (${put.status})`);
  }

  return presign.publicUrl;
}
