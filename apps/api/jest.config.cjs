/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: ".",
  testMatch: ["<rootDir>/src/**/*.spec.ts"],
  /** Specs Vitest (imports de 'vitest') ficam de fora do Jest. */
  testPathIgnorePatterns: [
    "/node_modules/",
    "/dist/",
    "/src/admin-auth/",
    "/src/payments/",
    "/src/whatsapp/",
    "/src/quotes/",
  ],
  modulePathIgnorePatterns: ["<rootDir>/dist/"],
  moduleFileExtensions: ["ts", "js", "json"],
  clearMocks: true,
  moduleNameMapper: {
    "^@nestjs/config$": "<rootDir>/src/auth/__mocks__/nestjs-config.ts",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "CommonJS",
          moduleResolution: "Node",
          esModuleInterop: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          strict: true,
          skipLibCheck: true,
        },
      },
    ],
  },
};
