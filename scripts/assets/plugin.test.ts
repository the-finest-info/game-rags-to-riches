import {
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
import { writePng } from "./png";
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
  const nightData = Uint8ClampedArray.from([
    255, 255, 255, 255, 255, 255, 255, 255, 77, 87, 140, 255, 179, 179, 204,
    255,
  ]);
  writeFile(
    artDir,
    "colours/night.png",
    writePng({ width: 2, height: 2, data: nightData }),
  );
  writeFile(artDir, "street/items.png", solid(36, 5, [200, 150, 50, 255]));
  writeFile(artDir, "title.png", solid(320, 208, [20, 30, 40, 255]));
  writeFile(
    artDir,
    "credits.json",
    JSON.stringify({
      "colours/night.png": { author: "Project", origin: "project" },
      "street/items.png": { author: "Project", origin: "project" },
      "title.png": { author: "Project", origin: "project" },
    }),
  );
  return artDir;
}

describe("assetsPlugin", () => {
  it("emits hashed artwork and title files in a Vite build", async () => {
    const dir = makeDir();
    const artDir = setupProject(dir);
    await build({
      root: dir,
      configFile: false,
      logLevel: "silent",
      plugins: [assetsPlugin({ art: artDir })],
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
  });

  it("fails the build with every problem line when files are broken", async () => {
    const dir = makeDir();
    const artDir = setupProject(dir);
    rmSync(join(artDir, "street/items.png"));
    writeFile(artDir, "extra.png", solid(1, 1, [0, 0, 0, 255]));

    let message = "";
    try {
      await build({
        root: dir,
        configFile: false,
        logLevel: "silent",
        plugins: [assetsPlugin({ art: artDir })],
        build: { outDir: join(dir, "dist") },
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("art/street/items.png");
    expect(message).toContain("art/extra.png");
  });

  it("reloads on valid changes, reports problems, and recovers when repaired", async () => {
    const dir = makeDir();
    const artDir = setupProject(dir);
    const server = await createServer({
      root: dir,
      configFile: false,
      logLevel: "silent",
      server: { port: 0 },
      plugins: [assetsPlugin({ art: artDir })],
    });
    try {
      await server.listen();
      const send = vi.spyOn(server.ws, "send");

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
      writeFile(artDir, "street/items.png", solid(36, 5, [50, 60, 70, 255]));
      await vi.waitFor(
        () => {
          expect(send).toHaveBeenCalledWith({ type: "full-reload" });
        },
        { timeout: 5000 },
      );
      const repaired = await server.transformRequest("virtual:assets");
      expect(repaired?.code).toContain("artworkIndex");
    } finally {
      await server.close();
    }
  });
});
