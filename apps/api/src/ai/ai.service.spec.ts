import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AiService } from "./ai.service";
import { FalImageProvider } from "./tools/fal-image.provider";
import { GeminiImageProvider } from "./tools/gemini-image.provider";
import { MockImageProvider } from "./tools/mock-image.provider";
import { FalHunyuanProvider } from "./tools/model3d/fal-hunyuan.provider";
import { FalTrellisProvider } from "./tools/model3d/fal-trellis.provider";
import { MockModel3dProvider } from "./tools/model3d/mock-model3d.provider";
import { Model3dPairService } from "./tools/model3d/model3d-pair.service";
import { ReplicateHunyuanProvider } from "./tools/model3d/replicate-hunyuan.provider";
import { Tripo3dProvider } from "./tools/model3d/tripo3d.provider";

type PrismaMock = {
  anonymousSession: {
    findUnique: jest.Mock;
  };
  artProject: {
    create: jest.Mock;
    update: jest.Mock;
    findUnique: jest.Mock;
  };
  artImage: {
    create: jest.Mock;
    updateMany: jest.Mock;
    update: jest.Mock;
    findMany: jest.Mock;
  };
  $transaction: jest.Mock;
};

function createPrismaMock(): PrismaMock {
  const prisma: PrismaMock = {
    anonymousSession: { findUnique: jest.fn() },
    artProject: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    artImage: {
      create: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(
    async (fn: (tx: PrismaMock) => Promise<unknown>) => fn(prisma),
  );
  return prisma;
}

function createConfig(overrides: Record<string, string> = {}): ConfigService {
  const values: Record<string, string> = {
    AI_IMAGE_PROVIDER: "mock",
    AI_3D_PROVIDER: "mock",
    ANON_SESSION_SECRET: "anon-secret-at-least-16",
    ANON_IP_HASH_SALT: "ip-salt-test",
    CUSTOMER_JWT_SECRET: "test-secret-at-least-16",
    NODE_ENV: "test",
    ...overrides,
  };
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

function createQuotaMock() {
  return {
    authorizeGenerationOrThrow: jest.fn().mockResolvedValue({
      allowed: true,
      code: "OK",
      message: "Geração permitida",
      generationsUsed: 1,
      generationsLimit: 2,
      anonymousSessionToken: "raw-anon-token-abc",
    }),
    hashSessionToken: jest.fn().mockReturnValue("hashed-token"),
    resolveRawAnonymousToken: jest.fn((t: string | null) => t),
    signedAnonymousCookie: jest.fn((t: string) => `signed.${t}`),
    anonymousCookieOptions: jest.fn().mockReturnValue({ httpOnly: true }),
  };
}

function createStorageMock() {
  return {
    upload: jest.fn().mockResolvedValue({
      key: "arts/proj/2d/v1.png",
      url: "http://localhost:9000/impressaosua/arts/proj/2d/v1.png",
    }),
    getPublicUrl: jest.fn(
      (key: string) => `http://localhost:9000/impressaosua/${key}`,
    ),
  };
}

describe("AiService (T06)", () => {
  let prisma: PrismaMock;
  let quota: ReturnType<typeof createQuotaMock>;
  let storage: ReturnType<typeof createStorageMock>;
  let service: AiService;
  let imageCreateCount: number;

  beforeEach(() => {
    prisma = createPrismaMock();
    quota = createQuotaMock();
    storage = createStorageMock();
    imageCreateCount = 0;

    prisma.anonymousSession.findUnique.mockResolvedValue({
      id: "anon-sess-1",
      sessionTokenHash: "hashed-token",
    });
    prisma.artProject.create.mockResolvedValue({
      id: "proj-1",
      style: "toy_box",
      sourcePhotoUrl: "https://cdn.example.com/photo.jpg",
      optionalPrompt: null,
      status: "generating_2d",
      customerId: null,
      anonymousSessionId: "anon-sess-1",
      approvedImageId: null,
    });
    prisma.artProject.update.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "proj-1",
        style: "toy_box",
        sourcePhotoUrl: "https://cdn.example.com/photo.jpg",
        optionalPrompt: null,
        status: data.status ?? "awaiting_image_approval",
        approvedImageId: data.approvedImageId ?? null,
      }),
    );
    prisma.artImage.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => {
        imageCreateCount += 1;
        return {
          id: `img-${imageCreateCount}`,
          artProjectId: "proj-1",
          variationIndex: data.variationIndex,
          imageUrl: `http://localhost:9000/impressaosua/arts/proj-1/2d/v${data.variationIndex}.png`,
          promptUsed: data.promptUsed,
          isApproved: false,
        };
      },
    );

    const config = createConfig({ AI_3D_PROVIDER: "mock" });
    const mockProvider = new MockImageProvider();
    const model3dPair = new Model3dPairService(
      config,
      new MockModel3dProvider(),
      new FalTrellisProvider(config),
      new FalHunyuanProvider(config),
      new Tripo3dProvider(config),
      new ReplicateHunyuanProvider(config),
    );
    service = new AiService(
      prisma as unknown as ConstructorParameters<typeof AiService>[0],
      quota as unknown as ConstructorParameters<typeof AiService>[1],
      storage as unknown as ConstructorParameters<typeof AiService>[2],
      config,
      mockProvider,
      new GeminiImageProvider(config),
      new FalImageProvider(config),
      model3dPair,
    );
  });

  it("uma solicitação gera 3 imagens 2D distintas e chama a cota", async () => {
    const { response, quota: decision } = await service.generate2dImages({
      sourcePhotoUrl: "https://cdn.example.com/photo.jpg",
      style: "toy_box",
      optionalPrompt: "firefighter helmet",
      clientIp: "203.0.113.10",
    });

    expect(quota.authorizeGenerationOrThrow).toHaveBeenCalled();
    expect(response.images).toHaveLength(3);
    expect(response.status).toBe("awaiting_image_approval");
    expect(response.projectId).toBe("proj-1");
    expect(decision.code).toBe("OK");

    const urls = response.images.map((i) => i.imageUrl);
    expect(new Set(urls).size).toBe(3);
    const prompts = response.images.map((i) => i.promptUsed);
    expect(new Set(prompts).size).toBe(3);
    expect(prisma.artImage.create).toHaveBeenCalledTimes(3);
  });

  it("aprova exatamente 1 imagem e rejeita segunda aprovação", async () => {
    const images = [
      {
        id: "img-1",
        variationIndex: 1,
        imageUrl: "https://cdn.example.com/1.png",
        promptUsed: "p1",
        isApproved: false,
      },
      {
        id: "img-2",
        variationIndex: 2,
        imageUrl: "https://cdn.example.com/2.png",
        promptUsed: "p2",
        isApproved: false,
      },
      {
        id: "img-3",
        variationIndex: 3,
        imageUrl: "https://cdn.example.com/3.png",
        promptUsed: "p3",
        isApproved: false,
      },
    ];

    prisma.artProject.findUnique.mockResolvedValue({
      id: "proj-1",
      customerId: null,
      anonymousSessionId: "anon-sess-1",
      status: "awaiting_image_approval",
      approvedImageId: null,
      images,
    });
    prisma.artImage.findMany.mockResolvedValue([
      { ...images[0], isApproved: true },
      { ...images[1], isApproved: false },
      { ...images[2], isApproved: false },
    ]);

    const approved = await service.approveImage({
      projectId: "proj-1",
      imageId: "img-1",
      anonymousSessionToken: "raw-anon-token-abc",
    });

    expect(approved.approvedImageId).toBe("img-1");
    expect(approved.status).toBe("generating_3d");
    expect(approved.images.filter((i) => i.isApproved)).toHaveLength(1);
    expect(prisma.artImage.updateMany).toHaveBeenCalled();
    expect(prisma.artImage.update).toHaveBeenCalledWith({
      where: { id: "img-1" },
      data: { isApproved: true },
    });

    prisma.artProject.findUnique.mockResolvedValue({
      id: "proj-1",
      customerId: null,
      anonymousSessionId: "anon-sess-1",
      status: "generating_3d",
      approvedImageId: "img-1",
      images: [
        { ...images[0], isApproved: true },
        images[1],
        images[2],
      ],
    });

    await expect(
      service.approveImage({
        projectId: "proj-1",
        imageId: "img-2",
        anonymousSessionToken: "raw-anon-token-abc",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("nega acesso a projeto de outro customer", async () => {
    prisma.artProject.findUnique.mockResolvedValue({
      id: "proj-1",
      customerId: "cust-a",
      anonymousSessionId: null,
      status: "awaiting_image_approval",
      approvedImageId: null,
      images: [],
    });

    await expect(
      service.approveImage({
        projectId: "proj-1",
        imageId: "img-1",
        customerId: "cust-b",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("expõe Tool LangChain plugável com provedor mock", () => {
    const tool = service.getImageGenerationTool();
    expect(tool.name).toBe("generate_stylized_2d_image");
    expect(service.getActiveProviderName()).toBe("mock");
  });
});

describe("MockImageProvider", () => {
  it("produz 3 buffers distintos para as variações", async () => {
    const provider = new MockImageProvider();
    const results = await Promise.all(
      ([1, 2, 3] as const).map((variationIndex) =>
        provider.generate({
          prompt: `prompt-${variationIndex}`,
          referenceImageUrl: "https://cdn.example.com/photo.jpg",
          variationIndex,
          style: "toy_box",
        }),
      ),
    );
    const hexes = results.map((r) => r.buffer.toString("hex"));
    expect(new Set(hexes).size).toBe(3);
  });
});
