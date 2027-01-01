import { defineConfig } from "vite";
import { assetsPlugin } from "./scripts/assets/plugin.ts";

export default defineConfig({
  plugins: [assetsPlugin({ art: "art", sound: "sound" })],
});
