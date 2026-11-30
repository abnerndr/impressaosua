import { Module } from "@nestjs/common";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { AdminPricingController } from "./admin-pricing.controller";
import { PricingService } from "./pricing.service";

@Module({
  imports: [AdminAuthModule],
  controllers: [AdminPricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
