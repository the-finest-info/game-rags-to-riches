import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build, createServer } from "vite";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Picture } from "../../src/assets/artwork";
import type { AssetFiles } from "../../src/assets/assets";
import { silentMp3, writeSoundFolder } from "../../src/testing/sound-folder";
import { writeArtFolder } from "../../src/testing/art-folder";
import { readPng, writePng } from "./png";
import { assetsPlugin } from "./plugin";

const tempDirs: string[] = [];

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "assets-plugin-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function writeFile(dir: string, rel: string, content: Uint8Array | string) {
  const full = join(dir, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function solid(
  width: number,
  height: number,
  colour: readonly [number, number, number, number],
): Uint8Array {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.set(colour, i * 4);
  }
  const picture: Picture = { width, height, data };
  return writePng(picture);
}

function setupProject(dir: string): string {
  const artDir = join(dir, "art");
  writeFile(
    dir,
    "index.html",
    '<!doctype html><script type="module" src="/main.ts"></script>',
  );
  writeFile(
    dir,
    "main.ts",
    'import files from "virtual:assets"; (globalThis as Record<string, unknown>).__assets = files;',
  );
  writeArtFolder(artDir);
  writeSoundFolder(join(dir, "sound"));
  writeFile(artDir, "street/items.png", solid(36, 5, [200, 150, 50, 255]));
  return artDir;
}

describe("assetsPlugin", () => {
  it("emits hashed files with pictures and sounds in a Vite build", async () => {
    const dir = makeDir();
    const artDir = setupProject(dir);
    await build({
      root: dir,
      configFile: false,
      logLevel: "silent",
      plugins: [assetsPlugin({ art: artDir, sound: join(dir, "sound") })],
      build: { outDir: join(dir, "dist") },
    });
    const names = readdirSync(join(dir, "dist"), {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
    expect(names.some((name) => /^artwork-[\w-]+\.png$/.test(name))).toBe(true);
    expect(names.some((name) => /^title-[\w-]+\.png$/.test(name))).toBe(true);
    expect(names.some((name) => /^sounds-[\w-]+\.wav$/.test(name))).toBe(true);
    expect(names.some((name) => /^music-[\w-]+\.mp3$/.test(name))).toBe(true);
  });

  it("fails the build with every problem line when files are broken", async () => {
    const dir = makeDir();
    const artDir = setupProject(dir);
    rmSync(join(artDir, "street/items.png"));
    writeFile(artDir, "extra.png", solid(1, 1, [0, 0, 0, 255]));
    rmSync(join(dir, "sound/effects/steps.wav"));

    let message = "";
    try {
      await build({
        root: dir,
        configFile: false,
        logLevel: "silent",
        plugins: [assetsPlugin({ art: artDir, sound: join(dir, "sound") })],
        build: { outDir: join(dir, "dist") },
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("art/street/items.png");
    expect(message).toContain("art/extra.png");
    expect(message).toContain("sound/effects/steps.wav");
    expect(existsSync(join(dir, "dist"))).toBe(false);
  });

  it("reloads on valid changes, reports problems, and recovers when repaired", async () => {
    const dir = makeDir();
    const artDir = setupProject(dir);
    const server = await createServer({
      root: dir,
      configFile: false,
      logLevel: "silent",
      server: { port: 0 },
      plugins: [assetsPlugin({ art: artDir, sound: join(dir, "sound") })],
    });
    try {
      await server.listen();
      const send = vi.spyOn(server.ws, "send");
      /** What the browser gets: the colour of the first coin pixel in artwork.png. */
      const servedColour = async () => {
        const { default: files } = (await server.ssrLoadModule(
          "virtual:assets",
        )) as { default: AssetFiles };
        const url = new URL(files.artwork, server.resolvedUrls!.local[0]);
        const response = await fetch(url);
        const { width, data } = readPng(
          new Uint8Array(await response.arrayBuffer()),
        );
        const { x, y } = files.artworkIndex["street/items"];
        const start = 4 * (y * width + x);
        return [...data.subarray(start, start + 3)];
      };
      expect(await servedColour()).toEqual([200, 150, 50]);

      const loaded = await server.transformRequest("virtual:assets");
      expect(loaded?.code).toContain("artworkIndex");

      // Valid change triggers full-reload.
      writeFile(artDir, "street/items.png", solid(36, 5, [10, 200, 30, 255]));
      await vi.waitFor(
        () => {
          expect(send).toHaveBeenCalledWith({ type: "full-reload" });
        },
        { timeout: 5000 },
      );
      expect(await servedColour()).toEqual([10, 200, 30]);

      // A sound as well.
      send.mockClear();
      writeFile(dir, "sound/music.mp3", silentMp3(50));
      await vi.waitFor(
        () => {
          expect(send).toHaveBeenCalledWith({ type: "full-reload" });
        },
        { timeout: 5000 },
      );

      // A hidden file changes nothing.
      send.mockClear();
      writeFile(artDir, ".DS_Store", "hidden");
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(send).not.toHaveBeenCalled();

      // Broken file sends an error overlay and fails virtual:assets transform.
      send.mockClear();
      writeFile(artDir, "street/items.png", "broken");
      await vi.waitFor(
        () => {
          expect(send).toHaveBeenCalledWith(
            expect.objectContaining({
              type: "error",
              err: expect.objectContaining({
                message: expect.stringContaining("art/street/items.png"),
              }),
            }),
          );
        },
        { timeout: 5000 },
      );
      await expect(server.transformRequest("virtual:assets")).rejects.toThrow(
        /art\/street\/items\.png/,
      );

      // Repairing sends full-reload and restores virtual:assets.
      send.mockClear();
      writeFile(artDir, "street/items.png", solid(36, 5, [150, 160, 170, 255]));
      await vi.waitFor(
        () => {
          expect(send).toHaveBeenCalledWith({ type: "full-reload" });
        },
        { timeout: 5000 },
      );
      const repaired = await server.transformRequest("virtual:assets");
      expect(repaired?.code).toContain("artworkIndex");
      expect(await servedColour()).toEqual([150, 160, 170]);
    } finally {
      await server.close();
    }
  });
});
