import { defineConfig } from "vitest/config";

// Build the CLI as a Node.js (SSR) bundle: dependencies and node: built-ins stay external.
export default defineConfig({
  build: {
    ssr: true,
    target: "node22",
    outDir: "lib",
    emptyOutDir: true,
    sourcemap: true,
    minify: false,
    rolldownOptions: {
      input: {
        dploy: "src/dploy.ts",
        cli: "src/cli.ts",
      },
      output: {
        format: "es",
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
  },
});
