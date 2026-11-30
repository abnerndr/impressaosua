import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "node:crypto";
import type { Customer } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  OAUTH_PROVIDERS,
  type OAuthProfile,
  type OAuthProvider,
} from "./providers/oauth-provider.interface";

export interface SyncLocalHistoryResult {
  linkedProjects: number;
  migratedSession: boolean;
  projectIds: string[];
}

@Injectable()
export class AuthService {
  private readonly providersByName: Map<string, OAuthProvider>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(OAUTH_PROVIDERS) providers: OAuthProvider[],
  ) {
    this.providersByName = new Map(providers.map((p) => [p.provider, p]));
  }

  isMockMode(): boolean {
    return (this.config.get<string>("AUTH_OAUTH_MODE") ?? "real") === "mock";
  }

  getProvider(name: "google" | "apple"): OAuthProvider {
    const provider = this.providersByName.get(name);
    if (!provider) {
      throw new BadRequestException(`Provedor OAuth não configurado: ${name}`);
    }
    return provider;
  }

  createOAuthState(): string {
    return randomBytes(24).toString("hex");
  }

  async loginWithProfile(profile: OAuthProfile): Promise<Customer> {
    if (!profile.emailVerified) {
      throw new UnauthorizedException("E-mail do provedor não verificado");
    }

    const existingByProvider = await this.prisma.customer.findUnique({
      where: {
        authProvider_providerUserId: {
          authProvider: profile.provider,
          providerUserId: profile.providerUserId,
        },
      },
    });

    if (existingByProvider) {
      return this.prisma.customer.update({
        where: { id: existingByProvider.id },
        data: {
          email: profile.email,
          name: profile.name ?? existingByProvider.name,
        },
      });
    }

    const existingByEmail = await this.prisma.customer.findUnique({
      where: { email: profile.email },
    });

    if (existingByEmail) {
      // Mesmo e-mail com outro provedor — não sobrescreve vínculo OAuth.
      throw new UnauthorizedException(
        `Já existe conta com este e-mail via ${existingByEmail.authProvider}`,
      );
    }

    return this.prisma.customer.create({
      data: {
        email: profile.email,
        name: profile.name,
        authProvider: profile.provider,
        providerUserId: profile.providerUserId,
      },
    });
  }

  async getCustomerById(id: string): Promise<Customer | null> {
    return this.prisma.customer.findUnique({ where: { id } });
  }

  toSession(customer: Customer) {
    return {
      id: customer.id,
      email: customer.email,
      name: customer.name,
      authProvider: customer.authProvider,
      hasPurchased: customer.hasPurchased,
    };
  }

  hashSessionToken(rawToken: string): string {
    return createHash("sha256").update(rawToken).digest("hex");
  }

  /**
   * Vincula artes anônimas (por IDs e/ou token de sessão anônima) ao cliente logado.
   */
  async syncLocalHistory(
    customerId: string,
    input: {
      artProjectIds?: string[];
      anonymousSessionToken?: string;
    },
  ): Promise<SyncLocalHistoryResult> {
    const projectIds = new Set<string>(input.artProjectIds ?? []);
    let migratedSession = false;

    if (input.anonymousSessionToken) {
      const tokenHash = this.hashSessionToken(input.anonymousSessionToken);
      const session = await this.prisma.anonymousSession.findUnique({
        where: { sessionTokenHash: tokenHash },
        include: { artProjects: { select: { id: true } } },
      });

      if (session) {
        for (const project of session.artProjects) {
          projectIds.add(project.id);
        }

        await this.prisma.anonymousSession.update({
          where: { id: session.id },
          data: { migratedCustomerId: customerId },
        });
        migratedSession = true;
      }
    }

    if (projectIds.size === 0) {
      return { linkedProjects: 0, migratedSession, projectIds: [] };
    }

    const ids = [...projectIds];
    const result = await this.prisma.artProject.updateMany({
      where: {
        id: { in: ids },
        OR: [{ customerId: null }, { customerId }],
      },
      data: { customerId },
    });

    const linked = await this.prisma.artProject.findMany({
      where: { id: { in: ids }, customerId },
      select: { id: true },
    });

    return {
      linkedProjects: result.count,
      migratedSession,
      projectIds: linked.map((p) => p.id),
    };
  }

  webOrigin(): string {
    return this.config.get<string>("WEB_ORIGIN") ?? "http://localhost:3000";
  }

  async listCustomerArts(customerId: string) {
    return this.prisma.artProject.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        style: true,
        status: true,
        sourcePhotoUrl: true,
        optionalPrompt: true,
        createdAt: true,
      },
    });
  }
}
