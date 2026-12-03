import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

function version(): string {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "dev";
  }
}

const VERSION = `${version()}-${Date.now().toString(36)}`;

// Service worker : la liste des fichiers de l'appli est connue au moment du build.
function serviceWorker(): Plugin {
  return {
    name: "duckdle-sw",
    apply: "build",
    generateBundle(_, bundle) {
      // Fichiers de public/ gardés pour l'ouverture hors ligne (les données ont leur propre cache).
      const extra = ["manifest.webmanifest", "icons/favicon.svg", "icons/icon-192.png"];
      // Polices : seulement l'alphabet latin de base ; les autres jeux de caractères
      // arrivent à la demande (et restent ensuite en cache).
      const wanted = (name: string) => !name.endsWith(".map") && (!name.endsWith(".woff2") || /-latin-wght|duckdle-zero/.test(name));
      const files = [...Object.keys(bundle).filter(wanted), ...extra];
      const template = readFileSync(new URL("./src/sw.js", import.meta.url), "utf8");
      const source = template.replace("__VERSION__", VERSION).replace('"__SHELL__"', JSON.stringify(["./", ...files]));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  base: "./",
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  plugins: [svelte(), serviceWorker()],
  build: { target: "es2022", assetsInlineLimit: 0, sourcemap: false },
  server: { port: 5173 },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "jsdom",
  },
});
