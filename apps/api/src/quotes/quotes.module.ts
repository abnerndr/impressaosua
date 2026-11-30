import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { QuotaModule } from "../quota/quota.module";
import { QuotesController } from "./quotes.controller";
import { QuotesService } from "./quotes.service";

@Module({
  imports: [AuthModule, QuotaModule],
  controllers: [QuotesController],
  providers: [QuotesService],
  exports: [QuotesService],
})
export class QuotesModule {}
