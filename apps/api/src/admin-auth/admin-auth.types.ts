import type { AdminRole } from "@prisma/client";

export type AdminTokenPurpose = "admin_pre_2fa" | "admin_session";

export interface AdminJwtPayload {
  sub: string;
  email: string;
  role: AdminRole;
  receiveQuoteAlerts: boolean;
  purpose: AdminTokenPurpose;
}

export interface AdminRequestUser {
  id: string;
  email: string;
  role: AdminRole;
  receiveQuoteAlerts: boolean;
  purpose: AdminTokenPurpose;
  name: string;
  totpEnabled: boolean;
  active: boolean;
}

export const ADMIN_COOKIE_NAME = "admin_access_token";
export const ADMIN_PRE_2FA_COOKIE_NAME = "admin_pre_2fa_token";
