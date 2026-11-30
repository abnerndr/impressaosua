import { Module } from "@nestjs/common";
import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { WhatsappModule } from "../whatsapp/whatsapp.module";
import { AdminQuotesController } from "./admin-quotes.controller";
import { QuotesController } from "./quotes.controller";
import { QuotesService } from "./quotes.service";

@Module({
  imports: [WhatsappModule, AdminAuthModule],
  controllers: [QuotesController, AdminQuotesController],
  providers: [QuotesService],
  exports: [QuotesService],
})
export class QuotesModule {}
