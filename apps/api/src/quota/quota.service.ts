import { ForbiddenException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ANONYMOUS_FREE_GENERATIONS,
  LOGGED_LIMIT_WARNING_AT,
  type QuotaCode,
  type QuotaDecision,
} from "@impressaosua/shared";
import { createHash } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AnonSessionCookieService } from "./anon-session-cookie.service";

export interface QuotaAttemptInput {
  /** Cliente autenticado (cookie JWT). Se presente, ignora cota anônima. */
  customerId?: string | null;
  /**
   * Token cru da sessão anônima (já parseado do cookie assinado)
   * ou cookie assinado completo — o serviço tenta ambos.
   */
  anonymousSessionToken?: string | null;
  /** IP do request para hash anti-burla. */
  clientIp?: string | null;
}

@Injectable()
export class QuotaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly anonCookie: AnonSessionCookieService,
  ) {}

  hashSessionToken(rawToken: string): string {
    return createHash("sha256").update(rawToken).digest("hex");
  }

  hashIp(ip: string | null | undefined): string | null {
    if (!ip || ip.trim().length === 0) {
      return null;
    }
    const salt =
      this.config.get<string>("ANON_IP_HASH_SALT") ??
      this.config.get<string>("ANON_SESSION_SECRET") ??
      this.config.get<string>("CUSTOMER_JWT_SECRET") ??
      "impressaosua-ip-salt";
    return createHash("sha256").update(`${salt}:${ip.trim()}`).digest("hex");
  }

  /**
   * Resolve token cru a partir de cookie assinado ou token já cru.
   */
  resolveRawAnonymousToken(
    tokenOrSigned: string | null | undefined,
  ): string | null {
    if (!tokenOrSigned) {
      return null;
    }
    const fromSigned = this.anonCookie.parseSignedCookie(tokenOrSigned);
    if (fromSigned) {
      return fromSigned;
    }
    // Aceita token cru (ex.: sync T03 / testes) se comprimento mínimo.
    if (tokenOrSigned.length >= 8 && !tokenOrSigned.includes(".")) {
      return tokenOrSigned;
    }
    return null;
  }

  /**
   * Consulta cota sem consumir (útil para UI / GET /quota/status).
   */
  async checkQuota(input: QuotaAttemptInput): Promise<QuotaDecision> {
    if (input.customerId) {
      return this.checkLoggedQuota(input.customerId);
    }
    return this.checkAnonymousQuota(input, { consume: false });
  }

  /**
   * Valida e, se permitido, registra o consumo de 1 geração (server-side).
   * Visitante: incrementa `anonymous_sessions.generations_count`.
   * Logado: não cria arte — a contagem usa `art_projects`; o caller cria o projeto
   * depois. Retorna `LIMIT_WARNING` quando a arte que está sendo liberada é a 5ª.
   */
  async consumeGeneration(input: QuotaAttemptInput): Promise<QuotaDecision> {
    if (input.customerId) {
      return this.consumeLoggedGeneration(input.customerId);
    }
    return this.checkAnonymousQuota(input, { consume: true });
  }

  /**
   * Lança `ForbiddenException` com `{ code, message }` se a geração não for permitida.
   */
  async authorizeGenerationOrThrow(
    input: QuotaAttemptInput,
  ): Promise<QuotaDecision> {
    const decision = await this.consumeGeneration(input);
    if (!decision.allowed) {
      throw new ForbiddenException({
        code: decision.code,
        message: decision.message,
        generationsUsed: decision.generationsUsed,
        generationsLimit: decision.generationsLimit,
      });
    }
    return decision;
  }

  /**
   * Renovação de cota após primeira compra paga (`has_purchased = true`).
   * Usado pelo fluxo de pagamento (T12) e coberto nos testes T05.
   */
  async renewAfterPurchase(customerId: string): Promise<void> {
    await this.prisma.customer.update({
      where: { id: customerId },
      data: { hasPurchased: true },
    });
  }

  signedAnonymousCookie(rawToken: string): string {
    return this.anonCookie.sign(rawToken);
  }

  anonymousCookieOptions() {
    return this.anonCookie.cookieOptions();
  }

  private async getFreeLoggedLimit(): Promise<number> {
    const settings = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });
    return settings?.freeLoggedGenerationsLimit ?? LOGGED_LIMIT_WARNING_AT;
  }

  private async checkLoggedQuota(customerId: string): Promise<QuotaDecision> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      return this.decision({
        allowed: false,
        code: "LOGIN_REQUIRED",
        message: "Sessão inválida — faça login novamente",
        generationsUsed: 0,
        generationsLimit: null,
      });
    }

    if (customer.hasPurchased) {
      const used = await this.countCustomerArts(customerId);
      return this.decision({
        allowed: true,
        code: "OK",
        message: "Cota renovada após compra — gerações liberadas",
        generationsUsed: used,
        generationsLimit: null,
      });
    }

    const used = await this.countCustomerArts(customerId);
    const limit = await this.getFreeLoggedLimit();

    if (used >= limit) {
      return this.decision({
        allowed: false,
        code: "LIMIT_REACHED",
        message:
          "Você atingiu o limite de criações gratuitas. Conclua um pedido para renovar.",
        generationsUsed: used,
        generationsLimit: limit,
      });
    }

    // Aviso na 5ª arte (mesmo que o teto configurável seja maior).
    if (used >= LOGGED_LIMIT_WARNING_AT) {
      return this.decision({
        allowed: true,
        code: "LIMIT_WARNING",
        message:
          "Seu limite está acabando — finalize uma compra para continuar criando sem restrições.",
        generationsUsed: used,
        generationsLimit: limit,
      });
    }

    return this.decision({
      allowed: true,
      code: "OK",
      message: "Geração permitida",
      generationsUsed: used,
      generationsLimit: limit,
    });
  }

  /**
   * Para logado: a "N-ésima" tentativa olha `used` artes já existentes.
   * Se used=4, esta tentativa é a 5ª → LIMIT_WARNING e allowed.
   * Se used>=limit, bloqueia.
   * O incremento real ocorre quando o caller cria o `art_project`.
   */
  private async consumeLoggedGeneration(
    customerId: string,
  ): Promise<QuotaDecision> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      return this.decision({
        allowed: false,
        code: "LOGIN_REQUIRED",
        message: "Sessão inválida — faça login novamente",
        generationsUsed: 0,
        generationsLimit: null,
      });
    }

    if (customer.hasPurchased) {
      const used = await this.countCustomerArts(customerId);
      return this.decision({
        allowed: true,
        code: "OK",
        message: "Cota renovada após compra — gerações liberadas",
        generationsUsed: used,
        generationsLimit: null,
      });
    }

    const used = await this.countCustomerArts(customerId);
    const limit = await this.getFreeLoggedLimit();
    const nextCount = used + 1;

    if (used >= limit) {
      return this.decision({
        allowed: false,
        code: "LIMIT_REACHED",
        message:
          "Você atingiu o limite de criações gratuitas. Conclua um pedido para renovar.",
        generationsUsed: used,
        generationsLimit: limit,
      });
    }

    if (nextCount >= LOGGED_LIMIT_WARNING_AT) {
      return this.decision({
        allowed: true,
        code: "LIMIT_WARNING",
        message:
          "Seu limite está acabando — finalize uma compra para continuar criando sem restrições.",
        generationsUsed: nextCount,
        generationsLimit: limit,
      });
    }

    return this.decision({
      allowed: true,
      code: "OK",
      message: "Geração permitida",
      generationsUsed: nextCount,
      generationsLimit: limit,
    });
  }

  private async checkAnonymousQuota(
    input: QuotaAttemptInput,
    options: { consume: boolean },
  ): Promise<QuotaDecision> {
    const limit = ANONYMOUS_FREE_GENERATIONS;
    let rawToken = this.resolveRawAnonymousToken(input.anonymousSessionToken);
    let issuedNewToken = false;

    if (!rawToken) {
      rawToken = this.anonCookie.createSignedToken().rawToken;
      issuedNewToken = true;
    }

    const tokenHash = this.hashSessionToken(rawToken);
    const ipHash = this.hashIp(input.clientIp ?? null);

    let session = await this.prisma.anonymousSession.findUnique({
      where: { sessionTokenHash: tokenHash },
    });

    if (!session) {
      session = await this.prisma.anonymousSession.create({
        data: {
          sessionTokenHash: tokenHash,
          ipHash,
          generationsCount: 0,
        },
      });
      issuedNewToken = true;
    } else if (ipHash && session.ipHash !== ipHash) {
      // Atualiza IP hash se o visitante mudou de rede (mantém a mesma sessão/cookie).
      session = await this.prisma.anonymousSession.update({
        where: { id: session.id },
        data: { ipHash },
      });
    }

    const used = session.generationsCount;

    if (used >= limit) {
      return this.decision({
        allowed: false,
        code: "LOGIN_REQUIRED",
        message: "Faça login com Google ou Apple para criar mais artes",
        generationsUsed: used,
        generationsLimit: limit,
        anonymousSessionToken: rawToken,
      });
    }

    if (!options.consume) {
      return this.decision({
        allowed: true,
        code: "OK",
        message: "Geração permitida",
        generationsUsed: used,
        generationsLimit: limit,
        anonymousSessionToken: rawToken,
      });
    }

    const updated = await this.prisma.anonymousSession.update({
      where: { id: session.id },
      data: { generationsCount: { increment: 1 } },
    });

    return this.decision({
      allowed: true,
      code: "OK",
      message: issuedNewToken
        ? "Geração permitida (nova sessão anônima)"
        : "Geração permitida",
      generationsUsed: updated.generationsCount,
      generationsLimit: limit,
      anonymousSessionToken: rawToken,
    });
  }

  private async countCustomerArts(customerId: string): Promise<number> {
    return this.prisma.artProject.count({ where: { customerId } });
  }

  private decision(partial: {
    allowed: boolean;
    code: QuotaCode;
    message: string;
    generationsUsed: number;
    generationsLimit: number | null;
    anonymousSessionToken?: string;
  }): QuotaDecision {
    return {
      allowed: partial.allowed,
      code: partial.code,
      message: partial.message,
      generationsUsed: partial.generationsUsed,
      generationsLimit: partial.generationsLimit,
      ...(partial.anonymousSessionToken
        ? { anonymousSessionToken: partial.anonymousSessionToken }
        : {}),
    };
  }
}
