import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { CustomerAuthGuard } from "./customer-auth.guard";
import { CustomerJwtService } from "./customer-jwt.service";
import { AppleOAuthProvider } from "./providers/apple-oauth.provider";
import { GoogleOAuthProvider } from "./providers/google-oauth.provider";
import { createMockProviders } from "./providers/mock-oauth.provider";
import {
  OAUTH_PROVIDERS,
  type OAuthProvider,
} from "./providers/oauth-provider.interface";

@Module({
  imports: [ConfigModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    CustomerJwtService,
    CustomerAuthGuard,
    GoogleOAuthProvider,
    AppleOAuthProvider,
    {
      provide: OAUTH_PROVIDERS,
      inject: [ConfigService, GoogleOAuthProvider, AppleOAuthProvider],
      useFactory: (
        config: ConfigService,
        google: GoogleOAuthProvider,
        apple: AppleOAuthProvider,
      ): OAuthProvider[] => {
        const mode = config.get<string>("AUTH_OAUTH_MODE") ?? "real";
        if (mode === "mock") {
          return createMockProviders();
        }
        return [google, apple];
      },
    },
  ],
  exports: [AuthService, CustomerJwtService, CustomerAuthGuard],
})
export class AuthModule {}
