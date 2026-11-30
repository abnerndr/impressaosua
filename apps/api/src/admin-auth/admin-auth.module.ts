import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminAuthService } from "./admin-auth.service";
import { AdminUsersController } from "./admin-users.controller";
import { AdminAuthGuard } from "./guards/admin-auth.guard";
import { AdminRolesGuard } from "./guards/admin-roles.guard";
import { AdminSessionGuard } from "./guards/admin-session.guard";

@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>("ADMIN_JWT_SECRET") ?? "dev-admin-jwt-change-me",
      }),
    }),
  ],
  controllers: [AdminAuthController, AdminUsersController],
  providers: [
    AdminAuthService,
    AdminAuthGuard,
    AdminSessionGuard,
    AdminRolesGuard,
  ],
  exports: [
    AdminAuthService,
    AdminAuthGuard,
    AdminSessionGuard,
    AdminRolesGuard,
    JwtModule,
  ],
})
export class AdminAuthModule {}
