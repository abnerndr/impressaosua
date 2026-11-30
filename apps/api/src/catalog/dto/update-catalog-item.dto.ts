import {
  updateCatalogItemSchema,
  type UpdateCatalogItem,
} from "@impressaosua/shared";

export class UpdateCatalogItemDto {
  static zodSchema = updateCatalogItemSchema;

  slug?: UpdateCatalogItem["slug"];
  title?: UpdateCatalogItem["title"];
  description?: UpdateCatalogItem["description"];
  category?: UpdateCatalogItem["category"];
  basePrice?: UpdateCatalogItem["basePrice"];
  estimatedFilamentG?: UpdateCatalogItem["estimatedFilamentG"];
  estimatedPrintHours?: UpdateCatalogItem["estimatedPrintHours"];
  images?: UpdateCatalogItem["images"];
  previewGlbUrl?: UpdateCatalogItem["previewGlbUrl"];
  stlFileUrl?: UpdateCatalogItem["stlFileUrl"];
  active?: UpdateCatalogItem["active"];
}
