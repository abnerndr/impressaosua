import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { AdminAuthGuard } from "../admin-auth/guards/admin-auth.guard";
import { AdminRolesGuard } from "../admin-auth/guards/admin-roles.guard";
import { AdminSessionGuard } from "../admin-auth/guards/admin-session.guard";
import { CatalogService } from "./catalog.service";
import { CreateCatalogItemDto } from "./dto/create-catalog-item.dto";
import { UpdateCatalogItemDto } from "./dto/update-catalog-item.dto";

@Controller("admin/catalog")
@UseGuards(AdminAuthGuard, AdminSessionGuard, AdminRolesGuard)
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list() {
    return this.catalog.list(true);
  }

  @Get(":id")
  getOne(@Param("id") id: string) {
    return this.catalog.get(id);
  }

  @Post()
  create(@Body() body: CreateCatalogItemDto) {
    return this.catalog.create(body);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: UpdateCatalogItemDto) {
    return this.catalog.update(id, body);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.catalog.remove(id);
  }
}
