import {
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import type { AdminRequestUser } from "../admin-auth/admin-auth.types";
import { CurrentAdmin } from "../admin-auth/decorators/current-admin.decorator";
import { AdminAuthGuard } from "../admin-auth/guards/admin-auth.guard";
import { AdminRolesGuard } from "../admin-auth/guards/admin-roles.guard";
import { AdminSessionGuard } from "../admin-auth/guards/admin-session.guard";
import { NotificationsService } from "./notifications.service";

@Controller("admin/notifications")
@UseGuards(AdminAuthGuard, AdminSessionGuard, AdminRolesGuard)
export class AdminNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(
    @CurrentAdmin() admin: AdminRequestUser,
    @Query("unreadOnly") unreadOnly?: string,
  ) {
    return this.notifications.listForAdmin(
      admin.id,
      unreadOnly === "true" || unreadOnly === "1",
    );
  }

  @Patch(":id/read")
  markRead(
    @CurrentAdmin() admin: AdminRequestUser,
    @Param("id") id: string,
  ) {
    return this.notifications.markRead(admin.id, id);
  }

  @Post("read-all")
  markAllRead(@CurrentAdmin() admin: AdminRequestUser) {
    return this.notifications.markAllRead(admin.id);
  }
}
