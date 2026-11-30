import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "../auth/auth.module";
import { AnonSessionCookieService } from "./anon-session-cookie.service";
import { QuotaController } from "./quota.controller";
import { QuotaService } from "./quota.service";

@Module({
  imports: [ConfigModule, AuthModule],
  controllers: [QuotaController],
  providers: [QuotaService, AnonSessionCookieService],
  exports: [QuotaService, AnonSessionCookieService],
})
export class QuotaModule {}
