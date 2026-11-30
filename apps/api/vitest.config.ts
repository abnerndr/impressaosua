import { defineConfig } from "vitest/config";
import path from "path";

/** Specs escritos para Vitest (stack admin/WhatsApp/pagamentos + quotes unificados). */
const vitestGlobs = [
  "src/admin-auth/**/*.spec.ts",
  "src/payments/**/*.spec.ts",
  "src/whatsapp/**/*.spec.ts",
  "src/quotes/**/*.spec.ts",
];

export default defineConfig({
  test: {
    environment: "node",
    include: vitestGlobs,
    globals: true,
  },
  resolve: {
    alias: {
      "@impressaosua/shared": path.resolve(
        __dirname,
        "../../packages/shared/src/index.ts",
      ),
    },
  },
});
