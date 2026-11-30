import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { AdminRole } from "@prisma/client";
import { Roles } from "../admin-auth/decorators/roles.decorator";
import { AdminAuthGuard } from "../admin-auth/guards/admin-auth.guard";
import { AdminRolesGuard } from "../admin-auth/guards/admin-roles.guard";
import { AdminSessionGuard } from "../admin-auth/guards/admin-session.guard";
import { UpdatePricingDto } from "./dto/update-pricing.dto";
import { PricingService } from "./pricing.service";

@Controller("admin/pricing")
@UseGuards(AdminAuthGuard, AdminSessionGuard, AdminRolesGuard)
export class AdminPricingController {
  constructor(private readonly pricing: PricingService) {}

  @Get()
  get() {
    return this.pricing.get();
  }

  @Patch()
  @Roles(AdminRole.ADMIN)
  update(@Body() body: UpdatePricingDto) {
    return this.pricing.update(body);
  }
}
