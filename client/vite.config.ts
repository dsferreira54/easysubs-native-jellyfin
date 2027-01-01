import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import copyBergamot from "./utils/plugins/copy-bergamot.ts";
import copyOnnxRuntime from "./utils/plugins/copy-onnx-runtime.ts";

const here = import.meta.dirname;
const output = resolve(here, "dist");

export default defineConfig({
  base: "./",
  resolve: {
    alias: {
      "@root": here,
      "@src": resolve(here, "src"),
      "@pages": resolve(here, "src/pages"),
      "@assets": resolve(here, "src/assets"),
      "node:crypto": resolve(here, "src/utils/webCrypto.ts"),
      "webext-dynamic-content-scripts": resolve(here, "playground/src/noop.ts"),
      "virtual:reload-on-update-in-background-script": resolve(here, "port/noop.ts"),
      "virtual:reload-on-update-in-view": resolve(here, "port/noop.ts"),
    },
  },
  plugins: [
    react(),
    copyBergamot(output),
    copyOnnxRuntime(output),
    {
      name: "easysubs-page-runtime",
      enforce: "pre",
      transform(code, id) {
        if (
          (id.endsWith("/utils/fetcher/basicFetcher.js") && id.includes("/anylang/")) ||
          id.endsWith("/deeplx.esm.js")
        ) {
          return 'import { providerFetch as fetch } from "@root/port/runtime";\n' + code;
        }
        if (!id.startsWith(resolve(here, "src") + "/") || !/\.tsx?$/.test(id)) return;
        // Module-local bindings. Never patch Jellyfin's globals or intercept its networking.
        const imports = [];
        if (/\bchrome\./.test(code)) imports.push("extension as chrome");
        if (/\bfetch\(/.test(code)) imports.push("providerFetch as fetch");
        const prefix = imports.length ? "import { " + imports.join(", ") + ' } from "@root/port/runtime";\n' : "";
        return prefix + code.replace(/console\.log\(/g, "void (").replace(/^debug\([\s\S]*?\);/gm, "");
      },
    },
  ],
  worker: { format: "es" },
  build: {
    target: "chrome110",
    cssCodeSplit: false,
    rollupOptions: {
      input: resolve(here, "port/index.ts"),
      preserveEntrySignatures: "strict",
      output: {
        entryFileNames: "client.js",
        assetFileNames: (asset) => (asset.names[0]?.endsWith(".css") ? "client.css" : "assets/[name]-[hash][extname]"),
      },
    },
  },
});
