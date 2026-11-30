import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { AdminRole } from "@prisma/client";
import { AdminAuthService } from "./admin-auth.service";
import { Roles } from "./decorators/roles.decorator";
import { CreateAdminUserDto, UpdateAdminUserDto } from "./dto/admin-auth.dto";
import { AdminAuthGuard } from "./guards/admin-auth.guard";
import { AdminRolesGuard } from "./guards/admin-roles.guard";
import { AdminSessionGuard } from "./guards/admin-session.guard";

@Controller("admin/users")
@UseGuards(AdminAuthGuard, AdminSessionGuard, AdminRolesGuard)
@Roles(AdminRole.ADMIN)
export class AdminUsersController {
  constructor(private readonly auth: AdminAuthService) {}

  @Get()
  list() {
    return this.auth.listUsers();
  }

  @Post()
  create(@Body() body: CreateAdminUserDto) {
    return this.auth.createUser({
      name: body.name,
      email: body.email,
      password: body.password,
      whatsapp: body.whatsapp ?? null,
      role: body.role,
      receiveQuoteAlerts: body.receiveQuoteAlerts,
      active: body.active,
    });
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: UpdateAdminUserDto) {
    return this.auth.updateUser(id, body);
  }
}
