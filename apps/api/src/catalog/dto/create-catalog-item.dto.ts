import {
  createCatalogItemSchema,
  type CreateCatalogItem,
} from "@impressaosua/shared";

export class CreateCatalogItemDto {
  static zodSchema = createCatalogItemSchema;

  slug!: CreateCatalogItem["slug"];
  title!: CreateCatalogItem["title"];
  description!: CreateCatalogItem["description"];
  category!: CreateCatalogItem["category"];
  basePrice!: CreateCatalogItem["basePrice"];
  estimatedFilamentG!: CreateCatalogItem["estimatedFilamentG"];
  estimatedPrintHours!: CreateCatalogItem["estimatedPrintHours"];
  images!: CreateCatalogItem["images"];
  previewGlbUrl?: CreateCatalogItem["previewGlbUrl"];
  stlFileUrl?: CreateCatalogItem["stlFileUrl"];
  active!: CreateCatalogItem["active"];
}
