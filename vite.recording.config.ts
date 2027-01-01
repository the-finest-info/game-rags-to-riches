import { defineConfig } from "vite";
import { assetsPlugin } from "./scripts/assets/plugin.ts";
import { writeSoundFolder } from "./src/testing/sound-folder.ts";

const SOUND = "build/recording/sound";
writeSoundFolder(SOUND);

// The development server for the recording of the sounds (TS-13.3), with test sounds in place of those in sound/.
export default defineConfig({
  plugins: [assetsPlugin({ art: "art", sound: SOUND })],
  cacheDir: "node_modules/.vite-recording",
  server: { port: 4174, strictPort: true },
});
