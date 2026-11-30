import { Body, Controller, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentAdmin } from "../admin-auth/decorators/current-admin.decorator";
import type { AdminRequestUser } from "../admin-auth/admin-auth.types";
import { AdminAuthGuard } from "../admin-auth/guards/admin-auth.guard";
import { AdminRolesGuard } from "../admin-auth/guards/admin-roles.guard";
import { AdminSessionGuard } from "../admin-auth/guards/admin-session.guard";
import { ApproveQuoteDto } from "./approve-quote.dto";
import { QuotesService } from "./quotes.service";

@Controller("admin/quotes")
@UseGuards(AdminAuthGuard, AdminSessionGuard, AdminRolesGuard)
export class AdminQuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post(":id/approve")
  approve(
    @Param("id") id: string,
    @Body() body: ApproveQuoteDto,
    @CurrentAdmin() admin: AdminRequestUser,
  ) {
    return this.quotes.approve(id, admin.id, {
      finalPrice: body.finalPrice,
      estimatedFilamentG: body.estimatedFilamentG,
      estimatedPrintHours: body.estimatedPrintHours,
    });
  }
}
