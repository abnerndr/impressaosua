import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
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
import type { Model3dProvider } from "./tools/model3d/model3d-provider.interface";

type PrismaMock = {
  anonymousSession: { findUnique: jest.Mock };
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
  artModel: {
    create: jest.Mock;
    deleteMany: jest.Mock;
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
    artModel: {
      create: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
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
      key: "arts/proj/3d/v1.glb",
      url: "http://localhost:9000/impressaosua/arts/proj/3d/v1.glb",
    }),
    getPublicUrl: jest.fn(
      (key: string) => `http://localhost:9000/impressaosua/${key}`,
    ),
  };
}

function buildPairService(config: ConfigService): Model3dPairService {
  return new Model3dPairService(
    config,
    new MockModel3dProvider(),
    new FalTrellisProvider(config),
    new FalHunyuanProvider(config),
    new Tripo3dProvider(config),
    new ReplicateHunyuanProvider(config),
  );
}

function buildService(opts?: {
  config?: ConfigService;
  prisma?: PrismaMock;
  quota?: ReturnType<typeof createQuotaMock>;
  pair?: Model3dPairService;
}) {
  const prisma = opts?.prisma ?? createPrismaMock();
  const quota = opts?.quota ?? createQuotaMock();
  const storage = createStorageMock();
  const config = opts?.config ?? createConfig();
  const pair = opts?.pair ?? buildPairService(config);

  const service = new AiService(
    prisma as unknown as ConstructorParameters<typeof AiService>[0],
    quota as unknown as ConstructorParameters<typeof AiService>[1],
    storage as unknown as ConstructorParameters<typeof AiService>[2],
    config,
    new MockImageProvider(),
    new GeminiImageProvider(config),
    new FalImageProvider(config),
    pair,
  );

  return { service, prisma, quota, storage };
}

describe("AiService generate3dModels (T07)", () => {
  let prisma: PrismaMock;
  let quota: ReturnType<typeof createQuotaMock>;
  let service: AiService;
  let modelCreateCount: number;

  const approvedImage = {
    id: "img-1",
    variationIndex: 1,
    imageUrl: "https://cdn.example.com/approved.png",
    promptUsed: "p1",
    isApproved: true,
  };

  beforeEach(() => {
    modelCreateCount = 0;
    const built = buildService();
    service = built.service;
    prisma = built.prisma;
    quota = built.quota;

    prisma.anonymousSession.findUnique.mockResolvedValue({
      id: "anon-sess-1",
      sessionTokenHash: "hashed-token",
    });

    prisma.artProject.findUnique.mockResolvedValue({
      id: "proj-1",
      customerId: null,
      anonymousSessionId: "anon-sess-1",
      status: "generating_3d",
      approvedImageId: "img-1",
      style: "toy_box",
      images: [
        approvedImage,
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
      ],
      models: [],
    });

    prisma.artProject.update.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "proj-1",
        status: data.status ?? "awaiting_model_approval",
        approvedImageId: "img-1",
      }),
    );

    prisma.artModel.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => {
        modelCreateCount += 1;
        return {
          id: `model-${modelCreateCount}`,
          artProjectId: "proj-1",
          variationIndex: data.variationIndex,
          provider3d: data.provider3d,
          glbUrl: data.glbUrl,
          stlUrl: data.stlUrl ?? null,
          volumeCm3Est: data.volumeCm3Est,
          estimatedFilamentG: data.estimatedFilamentG,
          estimatedPrintHours: data.estimatedPrintHours,
          isApproved: false,
          costUsdEst: data.costUsdEst ?? null,
        };
      },
    );
  });

  it("gera 2 URLs .glb e estimativas de filamento/tempo", async () => {
    const response = await service.generate3dModels({
      projectId: "proj-1",
      anonymousSessionToken: "raw-anon-token-abc",
    });

    expect(response.models).toHaveLength(2);
    expect(response.status).toBe("awaiting_model_approval");
    expect(response.approvedImageId).toBe("img-1");

    const urls = response.models.map((m) => m.glbUrl);
    expect(new Set(urls).size).toBe(2);
    expect(urls.every((u) => u.endsWith(".glb"))).toBe(true);

    expect(response.printEstimate.filamentG).toBeGreaterThan(0);
    expect(response.printEstimate.printHours).toBeGreaterThan(0);
    expect(response.printEstimate.volumeCm3).toBeGreaterThan(0);

    expect(response.models[0]?.estimatedFilamentG).toBeGreaterThan(0);
    expect(response.models[1]?.estimatedPrintHours).toBeGreaterThan(0);
    expect(prisma.artModel.create).toHaveBeenCalledTimes(2);
  });

  it("não consome cota na geração 3D", async () => {
    await service.generate3dModels({
      projectId: "proj-1",
      anonymousSessionToken: "raw-anon-token-abc",
    });

    expect(quota.authorizeGenerationOrThrow).not.toHaveBeenCalled();
  });

  it("falha de API 3D não consome cota e permite retry (status generating_3d)", async () => {
    const failing: Model3dProvider = {
      name: "failing",
      generate: jest.fn().mockRejectedValue(
        new ServiceUnavailableException("API 3D fora do ar"),
      ),
    };

    const config = createConfig();
    const pair = {
      getProviderNames: () => ({ a: "failing", b: "failing" }),
      getImageTo3dTool: jest.fn(),
      generatePair: jest.fn().mockRejectedValue(
        new ServiceUnavailableException("API 3D fora do ar"),
      ),
    } as unknown as Model3dPairService;

    void failing;
    const built = buildService({ config, prisma, quota, pair });
    service = built.service;

    await expect(
      service.generate3dModels({
        projectId: "proj-1",
        anonymousSessionToken: "raw-anon-token-abc",
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(quota.authorizeGenerationOrThrow).not.toHaveBeenCalled();
    expect(prisma.artModel.deleteMany).toHaveBeenCalled();
    expect(prisma.artProject.update).toHaveBeenCalledWith({
      where: { id: "proj-1" },
      data: { status: "generating_3d" },
    });
  });

  it("rejeita generate-3d fora de generating_3d", async () => {
    prisma.artProject.findUnique.mockResolvedValue({
      id: "proj-1",
      customerId: null,
      anonymousSessionId: "anon-sess-1",
      status: "awaiting_image_approval",
      approvedImageId: null,
      style: "toy_box",
      images: [],
      models: [],
    });

    await expect(
      service.generate3dModels({
        projectId: "proj-1",
        anonymousSessionToken: "raw-anon-token-abc",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("expõe Tool LangChain Image-to-3D e par mock", () => {
    const tool = service.getImageTo3dTool();
    expect(tool.name).toBe("generate_model_3d_from_image");
    expect(service.getActive3dProviderNames()).toEqual({
      a: "mock",
      b: "mock",
    });
  });
});

describe("MockModel3dProvider", () => {
  it("produz 2 buffers .glb distintos", async () => {
    const provider = new MockModel3dProvider();
    const results = await Promise.all(
      ([1, 2] as const).map((variationIndex) =>
        provider.generate({
          imageUrl: "https://cdn.example.com/approved.png",
          variationIndex,
          style: "vinyl_chibi",
        }),
      ),
    );
    const hexes = results.map((r) => r.buffer.toString("hex"));
    expect(new Set(hexes).size).toBe(2);
    expect(results.every((r) => r.buffer.subarray(0, 4).toString() === "glTF")).toBe(
      true,
    );
    expect(results[0]?.volumeCm3Est).not.toBe(results[1]?.volumeCm3Est);
  });
});

describe("Model3dPairService", () => {
  it("resolve par fal → trellis + hunyuan", () => {
    const config = createConfig({ AI_3D_PROVIDER: "fal" });
    const pair = buildPairService(config);
    expect(pair.getProviderNames()).toEqual({
      a: "fal-trellis",
      b: "fal-hunyuan",
    });
  });

  it("aceita overrides Tripo / Replicate por slot", () => {
    const config = createConfig({
      AI_3D_PROVIDER: "fal",
      AI_3D_PROVIDER_A: "tripo",
      AI_3D_PROVIDER_B: "replicate-hunyuan",
    });
    const pair = buildPairService(config);
    expect(pair.getProviderNames()).toEqual({
      a: "tripo",
      b: "replicate-hunyuan",
    });
  });
});
