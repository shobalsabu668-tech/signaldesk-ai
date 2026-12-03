import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));
// `npm run eval:real` uses the configured model; `npm run eval` uses demo rules.
const mode = process.env.npm_lifecycle_event === "eval:real" ? "real" : "demo";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.join(root, "src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.eval.ts"],
    env: { SIGNALDESK_EVAL_MODE: mode },
    // A model run makes roughly 100 sequential calls.
    testTimeout: 30 * 60_000,
  },
});
