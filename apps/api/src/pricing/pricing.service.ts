import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    const settings = await this.prisma.pricingSettings.findUnique({
      where: { id: "default" },
    });

    if (!settings) {
      throw new NotFoundException("Configurações de precificação não encontradas");
    }

    return this.toPublic(settings);
  }

  async update(input: {
    filamentCostPerGram?: number;
    printerHourCost?: number;
    energyAndWearFactor?: number;
    profitMarginPct?: number;
    freeLoggedGenerationsLimit?: number;
  }) {
    const updated = await this.prisma.pricingSettings.update({
      where: { id: "default" },
      data: {
        ...(input.filamentCostPerGram !== undefined
          ? { filamentCostPerGram: input.filamentCostPerGram }
          : {}),
        ...(input.printerHourCost !== undefined
          ? { printerHourCost: input.printerHourCost }
          : {}),
        ...(input.energyAndWearFactor !== undefined
          ? { energyAndWearFactor: input.energyAndWearFactor }
          : {}),
        ...(input.profitMarginPct !== undefined
          ? { profitMarginPct: input.profitMarginPct }
          : {}),
        ...(input.freeLoggedGenerationsLimit !== undefined
          ? { freeLoggedGenerationsLimit: input.freeLoggedGenerationsLimit }
          : {}),
      },
    });

    return this.toPublic(updated);
  }

  private toPublic(settings: {
    id: string;
    filamentCostPerGram: { toString(): string } | number;
    printerHourCost: { toString(): string } | number;
    energyAndWearFactor: { toString(): string } | number;
    profitMarginPct: { toString(): string } | number;
    freeLoggedGenerationsLimit: number;
    updatedAt: Date;
  }) {
    return {
      id: settings.id,
      filamentCostPerGram: Number(settings.filamentCostPerGram),
      printerHourCost: Number(settings.printerHourCost),
      energyAndWearFactor: Number(settings.energyAndWearFactor),
      profitMarginPct: Number(settings.profitMarginPct),
      freeLoggedGenerationsLimit: settings.freeLoggedGenerationsLimit,
      updatedAt: settings.updatedAt.toISOString(),
    };
  }
}
