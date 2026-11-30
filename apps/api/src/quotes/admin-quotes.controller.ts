import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { QuoteOrderStatus } from "@prisma/client";
import { CurrentAdmin } from "../admin-auth/decorators/current-admin.decorator";
import type { AdminRequestUser } from "../admin-auth/admin-auth.types";
import { AdminAuthGuard } from "../admin-auth/guards/admin-auth.guard";
import { AdminRolesGuard } from "../admin-auth/guards/admin-roles.guard";
import { AdminSessionGuard } from "../admin-auth/guards/admin-session.guard";
import { ApproveQuoteDto } from "./approve-quote.dto";
import { UpdatePrintStatusDto } from "./dto/update-print-status.dto";
import { UpdateQuoteEstimateDto } from "./dto/update-quote-estimate.dto";
import { QuotesService } from "./quotes.service";

@Controller("admin/quotes")
@UseGuards(AdminAuthGuard, AdminSessionGuard, AdminRolesGuard)
export class AdminQuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get()
  list(@Query("status") status?: string) {
    const parsed =
      status && Object.values(QuoteOrderStatus).includes(status as QuoteOrderStatus)
        ? (status as QuoteOrderStatus)
        : undefined;
    return this.quotes.listForAdmin(parsed);
  }

  @Get("print-queue")
  printQueue() {
    return this.quotes.listPrintQueue();
  }

  @Get(":id")
  getOne(@Param("id") id: string) {
    return this.quotes.getForAdmin(id);
  }

  @Get(":id/files")
  files(@Param("id") id: string) {
    return this.quotes.getPrintFiles(id);
  }

  @Patch(":id")
  updateEstimate(
    @Param("id") id: string,
    @Body() body: UpdateQuoteEstimateDto,
  ) {
    return this.quotes.updateEstimate(id, {
      estimatedFilamentG: body.estimatedFilamentG,
      estimatedPrintHours: body.estimatedPrintHours,
      finalPrice: body.finalPrice,
    });
  }

  @Patch(":id/print-status")
  updatePrintStatus(
    @Param("id") id: string,
    @Body() body: UpdatePrintStatusDto,
  ) {
    return this.quotes.updatePrintStatus(id, body.status);
  }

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
