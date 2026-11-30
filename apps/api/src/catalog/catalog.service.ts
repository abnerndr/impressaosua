import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(includeInactive = true) {
    const items = await this.prisma.catalogItem.findMany({
      where: includeInactive ? undefined : { active: true },
      orderBy: { updatedAt: "desc" },
    });
    return items.map((item) => this.toPublic(item));
  }

  async get(id: string) {
    const item = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException("Item de catálogo não encontrado");
    return this.toPublic(item);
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
  }) {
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
      return this.toPublic(created);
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
  ) {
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
      return this.toPublic(updated);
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

  async remove(id: string) {
    const existing = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException("Item de catálogo não encontrado");
    }

    const updated = await this.prisma.catalogItem.update({
      where: { id },
      data: { active: false },
    });

    return this.toPublic(updated);
  }

  private toPublic(item: {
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
  }) {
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
