import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { CatalogItem, CatalogItemPublic } from "@impressaosua/shared";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Catálogo público (site) — sem filamento/tempo. */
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
      items: rows.map((row) => this.toPublicSite(row)),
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
    return this.toPublicSite(row);
  }

  /** Catálogo admin — inclui filamento/horas. */
  async list(includeInactive = true): Promise<CatalogItem[]> {
    const items = await this.prisma.catalogItem.findMany({
      where: includeInactive ? undefined : { active: true },
      orderBy: { updatedAt: "desc" },
    });
    return items.map((item) => this.toAdmin(item));
  }

  async get(id: string): Promise<CatalogItem> {
    const item = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException("Item de catálogo não encontrado");
    return this.toAdmin(item);
  }

  async create(input: {
    slug: string;
    title: string;
    description: string;
    category: string;
    basePrice: number;
    estimatedFilamentG: number;
    estimatedPrintHours: number;
    images?: string[];
    previewGlbUrl?: string | null;
    stlFileUrl?: string | null;
    active?: boolean;
  }): Promise<CatalogItem> {
    try {
      const created = await this.prisma.catalogItem.create({
        data: {
          slug: input.slug,
          title: input.title,
          description: input.description,
          category: input.category,
          basePrice: input.basePrice,
          estimatedFilamentG: input.estimatedFilamentG,
          estimatedPrintHours: input.estimatedPrintHours,
          imagesJson: input.images ?? [],
          previewGlbUrl: input.previewGlbUrl ?? null,
          stlFileUrl: input.stlFileUrl ?? null,
          active: input.active ?? true,
        },
      });
      return this.toAdmin(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("Já existe um item com este slug");
      }
      throw error;
    }
  }

  async update(
    id: string,
    input: {
      slug?: string;
      title?: string;
      description?: string;
      category?: string;
      basePrice?: number;
      estimatedFilamentG?: number;
      estimatedPrintHours?: number;
      images?: string[];
      previewGlbUrl?: string | null;
      stlFileUrl?: string | null;
      active?: boolean;
    },
  ): Promise<CatalogItem> {
    const existing = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException("Item de catálogo não encontrado");
    }

    try {
      const updated = await this.prisma.catalogItem.update({
        where: { id },
        data: {
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.basePrice !== undefined
            ? { basePrice: input.basePrice }
            : {}),
          ...(input.estimatedFilamentG !== undefined
            ? { estimatedFilamentG: input.estimatedFilamentG }
            : {}),
          ...(input.estimatedPrintHours !== undefined
            ? { estimatedPrintHours: input.estimatedPrintHours }
            : {}),
          ...(input.images !== undefined ? { imagesJson: input.images } : {}),
          ...(input.previewGlbUrl !== undefined
            ? { previewGlbUrl: input.previewGlbUrl }
            : {}),
          ...(input.stlFileUrl !== undefined
            ? { stlFileUrl: input.stlFileUrl }
            : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
        },
      });
      return this.toAdmin(updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("Já existe um item com este slug");
      }
      throw error;
    }
  }

  async remove(id: string): Promise<CatalogItem> {
    const existing = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException("Item de catálogo não encontrado");
    }

    const updated = await this.prisma.catalogItem.update({
      where: { id },
      data: { active: false },
    });

    return this.toAdmin(updated);
  }

  private toPublicSite(row: {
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

  private toAdmin(item: {
    id: string;
    slug: string;
    title: string;
    description: string;
    category: string;
    basePrice: { toString(): string } | number;
    estimatedFilamentG: { toString(): string } | number;
    estimatedPrintHours: { toString(): string } | number;
    imagesJson: unknown;
    previewGlbUrl: string | null;
    stlFileUrl: string | null;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): CatalogItem {
    const images = Array.isArray(item.imagesJson)
      ? (item.imagesJson as string[])
      : [];

    return {
      id: item.id,
      slug: item.slug,
      title: item.title,
      description: item.description,
      category: item.category,
      basePrice: Number(item.basePrice),
      estimatedFilamentG: Number(item.estimatedFilamentG),
      estimatedPrintHours: Number(item.estimatedPrintHours),
      images,
      previewGlbUrl: item.previewGlbUrl,
      stlFileUrl: item.stlFileUrl,
      active: item.active,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }
}
