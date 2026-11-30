import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import {
  CUSTOMER_COOKIE_NAME,
  CustomerJwtService,
} from "./customer-jwt.service";
import { AuthService } from "./auth.service";

export type AuthenticatedCustomerRequest = Request & {
  customer: {
    id: string;
    email: string;
    name: string | null;
    authProvider: "google" | "apple";
    hasPurchased: boolean;
  };
};

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: CustomerJwtService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedCustomerRequest>();
    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException("Login necessário");
    }

    const payload = this.jwt.verifyCustomer(token);
    const customer = await this.auth.getCustomerById(payload.sub);
    if (!customer || customer.email !== payload.email) {
      throw new UnauthorizedException("Cliente não encontrado");
    }

    request.customer = this.auth.toSession(customer);
    return true;
  }

  private extractToken(request: Request): string | null {
    const cookies = (
      request as Request & { cookies?: Record<string, string> }
    ).cookies;
    const fromCookie = cookies?.[CUSTOMER_COOKIE_NAME];
    if (fromCookie) {
      return fromCookie;
    }

    const header = request.headers.authorization;
    if (header?.startsWith("Bearer ")) {
      return header.slice("Bearer ".length).trim();
    }
    return null;
  }
}
