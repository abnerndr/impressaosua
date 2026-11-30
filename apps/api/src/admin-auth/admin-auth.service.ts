import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { AdminRole, type AdminUser } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { generateSecret, generateURI, verify as verifyTotpToken } from "otplib";
import * as QRCode from "qrcode";
import { PrismaService } from "../prisma/prisma.service";
import type { AdminJwtPayload, AdminRequestUser } from "./admin-auth.types";
import { decryptSecret, deriveEncryptionKey, encryptSecret } from "./crypto.util";

const PRE_2FA_TTL = "10m";
const SESSION_TTL = "8h";

@Injectable()
export class AdminAuthService {
  private readonly encryptionKey: Buffer;
  private readonly issuer: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {
    const secret =
      this.config.get<string>("ADMIN_TOTP_ENCRYPTION_KEY") ??
      this.config.getOrThrow<string>("ADMIN_JWT_SECRET");
    this.encryptionKey = deriveEncryptionKey(secret);
    this.issuer =
      this.config.get<string>("ADMIN_TOTP_ISSUER") ?? "ImpressaoSua Admin";
  }

  async login(email: string, password: string) {
    const user = await this.prisma.adminUser.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException("Credenciais inválidas");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Credenciais inválidas");
    }

    const preAuthToken = await this.signToken(user, "admin_pre_2fa", PRE_2FA_TTL);
    const status = user.totpEnabled
      ? ("VERIFY_2FA_REQUIRED" as const)
      : ("SETUP_2FA_REQUIRED" as const);

    return {
      status,
      preAuthToken,
      user: this.toPublic(user),
    };
  }

  async setupTotp(admin: AdminRequestUser) {
    this.assertPre2fa(admin);

    const user = await this.requireUser(admin.id);
    if (user.totpEnabled) {
      throw new BadRequestException("2FA já está habilitado nesta conta");
    }

    const secret = generateSecret();
    const otpauthUrl = generateURI({
      issuer: this.issuer,
      label: user.email,
      secret,
    });
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    await this.prisma.adminUser.update({
      where: { id: user.id },
      data: {
        totpSecretEnc: encryptSecret(secret, this.encryptionKey),
        totpEnabled: false,
      },
    });

    return {
      otpauthUrl,
      qrCodeDataUrl,
      secret,
    };
  }

  async confirmTotp(admin: AdminRequestUser, code: string) {
    this.assertPre2fa(admin);

    const user = await this.requireUser(admin.id);
    if (!user.totpSecretEnc) {
      throw new BadRequestException(
        "Configure o 2FA antes de confirmar (chame /admin/auth/2fa/setup)",
      );
    }
    if (user.totpEnabled) {
      throw new BadRequestException("2FA já está habilitado");
    }

    const secret = decryptSecret(user.totpSecretEnc, this.encryptionKey);
    const result = await verifyTotpToken({ token: code, secret });
    if (!result.valid) {
      throw new UnauthorizedException("Código TOTP inválido");
    }

    const updated = await this.prisma.adminUser.update({
      where: { id: user.id },
      data: { totpEnabled: true },
    });

    const accessToken = await this.signToken(
      updated,
      "admin_session",
      SESSION_TTL,
    );

    return {
      accessToken,
      user: this.toPublic(updated),
    };
  }

  async verifyTotp(admin: AdminRequestUser, code: string) {
    this.assertPre2fa(admin);

    const user = await this.requireUser(admin.id);
    if (!user.totpEnabled || !user.totpSecretEnc) {
      throw new BadRequestException(
        "2FA ainda não configurado — use o fluxo de setup",
      );
    }

    const secret = decryptSecret(user.totpSecretEnc, this.encryptionKey);
    const result = await verifyTotpToken({ token: code, secret });
    if (!result.valid) {
      throw new UnauthorizedException("Código TOTP inválido");
    }

    const accessToken = await this.signToken(user, "admin_session", SESSION_TTL);
    return {
      accessToken,
      user: this.toPublic(user),
    };
  }

  async me(admin: AdminRequestUser) {
    const user = await this.requireUser(admin.id);
    return this.toPublic(user);
  }

  async listUsers() {
    const users = await this.prisma.adminUser.findMany({
      orderBy: { createdAt: "asc" },
    });
    return users.map((u) => this.toPublic(u));
  }

  async createUser(input: {
    name: string;
    email: string;
    password: string;
    whatsapp?: string | null;
    role: AdminRole;
    receiveQuoteAlerts: boolean;
    active: boolean;
  }) {
    const email = input.email.toLowerCase().trim();
    const existing = await this.prisma.adminUser.findUnique({
      where: { email },
    });
    if (existing) {
      throw new ConflictException("Já existe uma conta com este e-mail");
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await this.prisma.adminUser.create({
      data: {
        name: input.name,
        email,
        passwordHash,
        whatsapp: input.whatsapp ?? null,
        role: input.role,
        receiveQuoteAlerts: input.receiveQuoteAlerts,
        active: input.active,
        totpEnabled: false,
      },
    });

    return this.toPublic(user);
  }

  async updateUser(
    id: string,
    input: {
      name?: string;
      email?: string;
      password?: string;
      whatsapp?: string | null;
      role?: AdminRole;
      receiveQuoteAlerts?: boolean;
      active?: boolean;
    },
  ) {
    const existing = await this.prisma.adminUser.findUnique({ where: { id } });
    if (!existing) {
      throw new BadRequestException("Conta não encontrada");
    }

    if (input.email && input.email.toLowerCase().trim() !== existing.email) {
      const conflict = await this.prisma.adminUser.findUnique({
        where: { email: input.email.toLowerCase().trim() },
      });
      if (conflict) {
        throw new ConflictException("Já existe uma conta com este e-mail");
      }
    }

    const passwordHash = input.password
      ? await bcrypt.hash(input.password, 12)
      : undefined;

    // Resetar 2FA se a senha for trocada pelo admin (nova sessão precisa reconfigurar)
    const resetTotp = Boolean(input.password);

    const user = await this.prisma.adminUser.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined
          ? { email: input.email.toLowerCase().trim() }
          : {}),
        ...(passwordHash ? { passwordHash } : {}),
        ...(input.whatsapp !== undefined ? { whatsapp: input.whatsapp } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.receiveQuoteAlerts !== undefined
          ? { receiveQuoteAlerts: input.receiveQuoteAlerts }
          : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(resetTotp
          ? { totpEnabled: false, totpSecretEnc: null }
          : {}),
      },
    });

    return this.toPublic(user);
  }

  toPublic(user: AdminUser) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      whatsapp: user.whatsapp,
      role: user.role,
      receiveQuoteAlerts: user.receiveQuoteAlerts,
      totpEnabled: user.totpEnabled,
      active: user.active,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private async signToken(
    user: AdminUser,
    purpose: AdminJwtPayload["purpose"],
    expiresIn: string,
  ) {
    const payload: AdminJwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      receiveQuoteAlerts: user.receiveQuoteAlerts,
      purpose,
    };

    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>("ADMIN_JWT_SECRET"),
      expiresIn: expiresIn as `${number}${"s" | "m" | "h" | "d"}`,
    });
  }

  private assertPre2fa(admin: AdminRequestUser) {
    if (admin.purpose !== "admin_pre_2fa") {
      throw new BadRequestException(
        "Esta rota exige token pré-2FA (após login com senha)",
      );
    }
  }

  private async requireUser(id: string) {
    const user = await this.prisma.adminUser.findUnique({ where: { id } });
    if (!user || !user.active) {
      throw new UnauthorizedException("Conta inativa ou inexistente");
    }
    return user;
  }
}
