import type {
  AdminLogin,
  AdminLoginStatus,
  AdminTotpCode,
  AdminUserPublic,
  CreateAdminUser,
  UpdateAdminUser,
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
};
