import { Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthProvider } from "@prisma/client";
import type { OAuthProfile, OAuthProvider } from "./oauth-provider.interface";

/**
 * Adapter mock para testes e desenvolvimento local (AUTH_OAUTH_MODE=mock).
 * Tokens aceitos: `mock-<provider>:<providerUserId>:<email>[:<name>]`
 * Ex.: `mock-google:uid-1:user@example.com:Ada Lovelace`
 */
@Injectable()
export class MockOAuthProvider implements OAuthProvider {
  constructor(readonly provider: AuthProvider) {}

  getAuthorizationUrl(state: string): string {
    return `http://localhost:4000/auth/mock/authorize?provider=${this.provider}&state=${encodeURIComponent(state)}`;
  }

  async exchangeAuthorizationCode(code: string): Promise<OAuthProfile> {
    return this.verifyIdToken(code);
  }

  async verifyIdToken(idToken: string): Promise<OAuthProfile> {
    const prefix = `mock-${this.provider}:`;
    if (!idToken.startsWith(prefix)) {
      throw new UnauthorizedException(
        `Token mock inválido para ${this.provider}. Use ${prefix}<userId>:<email>[:name]`,
      );
    }

    const rest = idToken.slice(prefix.length);
    const [providerUserId, email, ...nameParts] = rest.split(":");
    if (!providerUserId || !email) {
      throw new UnauthorizedException("Formato de token mock incompleto");
    }

    return {
      provider: this.provider,
      providerUserId,
      email: email.toLowerCase(),
      name: nameParts.length > 0 ? nameParts.join(":") : null,
      emailVerified: true,
    };
  }
}

/** Factory usada no AuthModule quando AUTH_OAUTH_MODE=mock. */
export function createMockProviders(): OAuthProvider[] {
  return [
    new MockOAuthProvider("google"),
    new MockOAuthProvider("apple"),
  ];
}
