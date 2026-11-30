import { Controller, Get, Param, Query } from "@nestjs/common";
import { CatalogService } from "./catalog.service";

@Controller("catalog")
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /** Lista itens ativos do catálogo (público). Filamento/tempo não entram na resposta. */
  @Get()
  async list(@Query("category") category?: string) {
    return this.catalog.listActive(category?.trim() || undefined);
  }

  @Get(":slug")
  async bySlug(@Param("slug") slug: string) {
    const item = await this.catalog.getBySlug(slug);
    return { item };
  }
}
