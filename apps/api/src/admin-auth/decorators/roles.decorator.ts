import { SetMetadata } from "@nestjs/common";
import type { AdminRole } from "@prisma/client";

export const ROLES_KEY = "admin_roles";
export const Roles = (...roles: AdminRole[]) => SetMetadata(ROLES_KEY, roles);

export const REQUIRE_QUOTE_ALERTS_KEY = "require_quote_alerts";
export const RequireQuoteAlerts = () =>
  SetMetadata(REQUIRE_QUOTE_ALERTS_KEY, true);
