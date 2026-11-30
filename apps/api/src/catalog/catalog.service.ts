import { Injectable, NotFoundException } from "@nestjs/common";
import type { CatalogItemPublic } from "@impressaosua/shared";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(category?: string): Promise<{
    items: CatalogItemPublic[];
    categories: string[];
  }> {
    const where = {
      active: true,
      ...(category ? { category } : {}),
    };

    const [rows, categoryRows] = await Promise.all([
      this.prisma.catalogItem.findMany({
        where,
        orderBy: { title: "asc" },
      }),
      this.prisma.catalogItem.findMany({
        where: { active: true },
        select: { category: true },
        distinct: ["category"],
        orderBy: { category: "asc" },
      }),
    ]);

    return {
      items: rows.map((row) => this.toPublic(row)),
      categories: categoryRows.map((row) => row.category),
    };
  }

  async getBySlug(slug: string): Promise<CatalogItemPublic> {
    const row = await this.prisma.catalogItem.findFirst({
      where: { slug, active: true },
    });
    if (!row) {
      throw new NotFoundException(`Item de catálogo não encontrado: ${slug}`);
    }
    return this.toPublic(row);
  }

  private toPublic(row: {
    id: string;
    slug: string;
    title: string;
    description: string;
    category: string;
    basePrice: { toNumber(): number } | number | string;
    imagesJson: unknown;
    previewGlbUrl: string | null;
  }): CatalogItemPublic {
    const basePrice =
      typeof row.basePrice === "number"
        ? row.basePrice
        : typeof row.basePrice === "string"
          ? Number(row.basePrice)
          : row.basePrice.toNumber();

    const images = Array.isArray(row.imagesJson)
      ? row.imagesJson.filter((v): v is string => typeof v === "string")
      : [];

    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      category: row.category,
      basePrice,
      images,
      previewGlbUrl: row.previewGlbUrl,
    };
  }
}
