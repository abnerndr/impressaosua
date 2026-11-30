import { Module } from "@nestjs/common";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { AuthModule } from "../auth/auth.module";
import { QuotaModule } from "../quota/quota.module";
import { WhatsappModule } from "../whatsapp/whatsapp.module";
import { AdminQuotesController } from "./admin-quotes.controller";
import { QuotesController } from "./quotes.controller";
import { QuotesService } from "./quotes.service";

@Module({
  imports: [AuthModule, QuotaModule, WhatsappModule, AdminAuthModule],
  controllers: [QuotesController, AdminQuotesController],
  providers: [QuotesService],
  exports: [QuotesService],
})
export class QuotesModule {}
