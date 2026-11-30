import {
  adminLoginSchema,
  adminTotpCodeSchema,
  createAdminUserSchema,
  updateAdminUserSchema,
  type AdminLogin,
  type AdminTotpCode,
  type CreateAdminUser,
  type UpdateAdminUser,
} from "@impressaosua/shared";

export class AdminLoginDto {
  static zodSchema = adminLoginSchema;

  email!: AdminLogin["email"];
  password!: AdminLogin["password"];
}

export class AdminTotpCodeDto {
  static zodSchema = adminTotpCodeSchema;

  code!: AdminTotpCode["code"];
}

export class CreateAdminUserDto {
  static zodSchema = createAdminUserSchema;

  name!: CreateAdminUser["name"];
  email!: CreateAdminUser["email"];
  password!: CreateAdminUser["password"];
  whatsapp?: CreateAdminUser["whatsapp"];
  role!: CreateAdminUser["role"];
  receiveQuoteAlerts!: CreateAdminUser["receiveQuoteAlerts"];
  active!: CreateAdminUser["active"];
}

export class UpdateAdminUserDto {
  static zodSchema = updateAdminUserSchema;

  name?: UpdateAdminUser["name"];
  email?: UpdateAdminUser["email"];
  password?: UpdateAdminUser["password"];
  whatsapp?: UpdateAdminUser["whatsapp"];
  role?: UpdateAdminUser["role"];
  receiveQuoteAlerts?: UpdateAdminUser["receiveQuoteAlerts"];
  active?: UpdateAdminUser["active"];
}
