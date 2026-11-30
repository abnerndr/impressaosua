import { PrismaClient, AdminRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@impressaosua.com.br";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMeAdmin123!";
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  await prisma.adminUser.upsert({
    where: { email: adminEmail },
    update: {
      name: "Administrador",
      passwordHash,
      role: AdminRole.ADMIN,
      receiveQuoteAlerts: true,
      active: true,
    },
    create: {
      name: "Administrador",
      email: adminEmail,
      passwordHash,
      whatsapp: process.env.SEED_ADMIN_WHATSAPP ?? null,
      role: AdminRole.ADMIN,
      receiveQuoteAlerts: true,
      totpEnabled: false,
      active: true,
    },
  });

  await prisma.pricingSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      filamentCostPerGram: 0.12,
      printerHourCost: 8.0,
      energyAndWearFactor: 1.15,
      profitMarginPct: 40.0,
      freeLoggedGenerationsLimit: 5,
    },
  });

  const catalogSamples = [
    {
      slug: "chaveiro-geometrico",
      title: "Chaveiro Geométrico",
      description:
        "Chaveiro compacto com formas geométricas sólidas, ideal para impressão rápida em PLA.",
      category: "acessorios",
      basePrice: 29.9,
      estimatedFilamentG: 8,
      estimatedPrintHours: 0.6,
      imagesJson: ["/catalog/chaveiro-geometrico.jpg"],
      previewGlbUrl: null,
      stlFileUrl: null,
    },
    {
      slug: "vaso-minimalista",
      title: "Vaso Minimalista",
      description:
        "Vaso decorativo de linhas limpas, com base estável e paredes reforçadas para PLA.",
      category: "decoracao",
      basePrice: 79.9,
      estimatedFilamentG: 95,
      estimatedPrintHours: 6.5,
      imagesJson: ["/catalog/vaso-minimalista.jpg"],
      previewGlbUrl: null,
      stlFileUrl: null,
    },
    {
      slug: "suporte-celular",
      title: "Suporte para Celular",
      description:
        "Suporte angular para mesa, encaixe estável e ângulo ergonômico para visualização.",
      category: "utilidades",
      basePrice: 49.9,
      estimatedFilamentG: 42,
      estimatedPrintHours: 3.2,
      imagesJson: ["/catalog/suporte-celular.jpg"],
      previewGlbUrl: null,
      stlFileUrl: null,
    },
  ];

  for (const item of catalogSamples) {
    await prisma.catalogItem.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        description: item.description,
        category: item.category,
        basePrice: item.basePrice,
        estimatedFilamentG: item.estimatedFilamentG,
        estimatedPrintHours: item.estimatedPrintHours,
        imagesJson: item.imagesJson,
        active: true,
      },
      create: {
        ...item,
        active: true,
      },
    });
  }

  // eslint-disable-next-line no-console
  console.log("Seed OK:", {
    admin: adminEmail,
    pricing: "default",
    catalog: catalogSamples.map((c) => c.slug),
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
