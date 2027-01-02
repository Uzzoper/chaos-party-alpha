// @ts-check
import { defineConfig } from "astro/config";

// Site 100% estático. O jogo web (play/, export do Godot) permanece na raiz
// deste repositório e é copiado para dist/play pelo script `build:deploy`,
// preservando o fluxo de release que copia o build do Godot para ./play.
export default defineConfig({
  output: "static",
  site: "https://chaospartyalpha.vercel.app",
});
