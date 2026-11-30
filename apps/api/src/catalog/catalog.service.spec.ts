import { NotFoundException } from "@nestjs/common";
import { CatalogService } from "./catalog.service";

describe("CatalogService", () => {
  const findMany = jest.fn();
  const findFirst = jest.fn();
  const prisma = {
    catalogItem: { findMany, findFirst },
  };

  const service = new CatalogService(prisma as never);

  beforeEach(() => {
    findMany.mockReset();
    findFirst.mockReset();
  });

  it("lista itens ativos sem expor filamento/tempo", async () => {
    findMany
      .mockResolvedValueOnce([
        {
          id: "1",
          slug: "vaso-minimalista",
          title: "Vaso Minimalista",
          description: "Linhas limpas",
          category: "decoracao",
          basePrice: { toNumber: () => 79.9 },
          imagesJson: ["/catalog/vaso.jpg"],
          previewGlbUrl: null,
          estimatedFilamentG: 95,
          estimatedPrintHours: 6.5,
        },
      ])
      .mockResolvedValueOnce([{ category: "decoracao" }]);

    const result = await service.listActive();
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      slug: "vaso-minimalista",
      basePrice: 79.9,
      images: ["/catalog/vaso.jpg"],
    });
    expect(result.items[0]).not.toHaveProperty("estimatedFilamentG");
    expect(result.items[0]).not.toHaveProperty("estimatedPrintHours");
    expect(result.categories).toEqual(["decoracao"]);
  });

  it("lança 404 quando slug inativo/inexistente", async () => {
    findFirst.mockResolvedValue(null);
    await expect(service.getBySlug("inexistente")).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
