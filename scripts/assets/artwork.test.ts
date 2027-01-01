import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import type { ArtworkIndex, Picture } from "../../src/assets/artwork";
import { type Sheet, SHEETS } from "../../src/assets/sheets";
import { writeArtFolder } from "../../src/testing/art-folder";
import { prepareArtwork } from "./artwork";
import { readPng, writePng } from "./png";

const tempDirs: string[] = [];

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "artwork-test-"));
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

function solidPicture(
  width: number,
  height: number,
  colour: readonly [number, number, number, number],
): Picture {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.set(colour, i * 4);
  }
  return { width, height, data };
}

function nightSheet(
  columns: readonly [
    readonly [number, number, number, number],
    readonly [number, number, number, number],
  ][],
): Picture {
  const width = columns.length;
  const data = new Uint8ClampedArray(width * 2 * 4);
  for (let x = 0; x < width; x++) {
    data.set(columns[x][0], x * 4);
    data.set(columns[x][1], (width + x) * 4);
  }
  return { width, height: 2, data };
}

function pngWithIccp(picture: Picture): Uint8Array {
  const base = writePng(picture);
  // Insert an iCCP chunk right after IHDR (offset 33).
  const payload = Uint8Array.from([
    65,
    0,
    0,
    ...new Uint8Array(deflateSync(Uint8Array.from([0]))),
  ]);
  const chunk = new Uint8Array(12 + payload.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length);
  chunk.set([105, 67, 67, 80], 4); // "iCCP"
  chunk.set(payload, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + payload.length; i++) {
    crc ^= chunk[i];
    for (let k = 0; k < 8; k++) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  view.setUint32(8 + payload.length, (crc ^ 0xffffffff) >>> 0);

  const out = new Uint8Array(base.length + chunk.length);
  out.set(base.subarray(0, 33), 0);
  out.set(chunk, 33);
  out.set(base.subarray(33), 33 + chunk.length);
  return out;
}

const VALID_NIGHT = nightSheet([
  [
    [255, 255, 255, 255],
    [77, 87, 140, 255],
  ],
  [
    [255, 255, 255, 255],
    [179, 179, 204, 255],
  ],
  [
    [159, 201, 232, 255],
    [16, 20, 46, 255],
  ],
]);

function makeValidArt(dir: string): { readonly titleBytes: Uint8Array } {
  writeArtFolder(dir);
  const titleBytes = writePng(solidPicture(320, 208, [20, 30, 40, 255]));
  writeFile(dir, "colours/night.png", writePng(VALID_NIGHT));
  writeFile(
    dir,
    "street/items.png",
    writePng(solidPicture(36, 5, [200, 150, 50, 255])),
  );
  writeFile(dir, "title.png", titleBytes);
  const credits = JSON.parse(readFileSync(join(dir, "credits.json"), "utf8"));
  credits["title.png"] = {
    author: "Artist",
    origin: "third-party",
    source: "https://example.invalid/title",
    licence: "CC-BY-4.0",
  };
  writeFile(dir, "credits.json", JSON.stringify(credits));
  return { titleBytes };
}

describe("prepareArtwork", () => {
  it("packs valid artwork, writes the index, and passes title.png unchanged", () => {
    const dir = makeDir();
    const { titleBytes } = makeValidArt(dir);
    // Allowed non-sheet files and hidden files are ignored.
    writeFile(dir, "README.md", "# Guide");
    writeFile(dir, "templates/figure.xcf", "template");
    writeFile(dir, ".DS_Store", "hidden");
    writeFile(dir, "street/.hidden.png", "hidden");

    const { files, problems } = prepareArtwork(dir);
    expect(problems).toEqual([]);
    expect(files.get("title.png")).toEqual(titleBytes);

    const atlas = readPng(files.get("artwork.png")!);
    const index = JSON.parse(
      new TextDecoder().decode(files.get("artwork.json")!),
    ) as ArtworkIndex;
    expect(Object.keys(index).sort()).toEqual(
      Object.keys(SHEETS)
        .filter((name) => name !== "title")
        .sort(),
    );
    expect(index["street/items"].columns).toBe(3);
    expect(index["street/items"].rows).toBe(1);
    expect(index["street/items"].cell).toEqual({ width: 12, height: 5 });
    expect(index["colours/night"].columns).toBe(3);
    expect(index["colours/night"].rows).toBe(2);

    const itemsPlace = index["street/items"];
    const first = (itemsPlace.y * atlas.width + itemsPlace.x) * 4;
    expect(atlas.data.subarray(first, first + 4)).toEqual(
      Uint8ClampedArray.from([200, 150, 50, 255]),
    );
  });

  it("checks file problems: missing, unknown, bad PNG, transparency, profile and credits", () => {
    // Missing file
    const dirMissing = makeDir();
    makeValidArt(dirMissing);
    rmSync(join(dirMissing, "street/items.png"));
    const missing = prepareArtwork(dirMissing);
    expect(missing.files.size).toBe(0);
    expect(missing.problems).toContainEqual({
      file: "street/items.png",
      text: expect.stringContaining("missing"),
    });

    // Unknown file
    const dirExtra = makeDir();
    makeValidArt(dirExtra);
    writeFile(
      dirExtra,
      "street/extra.png",
      writePng(solidPicture(1, 1, [0, 0, 0, 255])),
    );
    const extra = prepareArtwork(dirExtra);
    expect(extra.problems).toContainEqual({
      file: "street/extra.png",
      text: expect.stringContaining("not in the list"),
    });

    // Non-PNG file
    const dirBadPng = makeDir();
    makeValidArt(dirBadPng);
    writeFile(dirBadPng, "street/items.png", "not a png");
    const badPng = prepareArtwork(dirBadPng);
    expect(badPng.problems.some((p) => p.file === "street/items.png")).toBe(
      true,
    );

    // Half-transparent pixel vs fully transparent (0) and opaque (255)
    const dirHalf = makeDir();
    makeValidArt(dirHalf);
    const half = solidPicture(36, 5, [10, 20, 30, 255]);
    half.data[3] = 128;
    writeFile(dirHalf, "street/items.png", writePng(half));
    expect(prepareArtwork(dirHalf).problems).toContainEqual({
      file: "street/items.png",
      text: expect.stringContaining("transparent"),
    });

    half.data[3] = 0;
    writeFile(dirHalf, "street/items.png", writePng(half));
    expect(prepareArtwork(dirHalf).problems).toEqual([]);

    // Colour profile
    const dirProfile = makeDir();
    makeValidArt(dirProfile);
    writeFile(
      dirProfile,
      "street/items.png",
      pngWithIccp(solidPicture(36, 5, [10, 20, 30, 255])),
    );
    expect(prepareArtwork(dirProfile).problems).toContainEqual({
      file: "street/items.png",
      text: expect.stringContaining("profile"),
    });

    // Credits: missing entry, empty field, incomplete third-party, splash-screen.jpeg without entry
    const dirCredits = makeDir();
    makeValidArt(dirCredits);
    writeFile(dirCredits, "splash-screen.jpeg", "jpeg");
    writeFile(
      dirCredits,
      "credits.json",
      JSON.stringify({
        "colours/night.png": { author: "", origin: "project" },
        "title.png": { author: "Artist", origin: "third-party", source: "x" },
      }),
    );
    const creditsProblems = prepareArtwork(dirCredits).problems;
    expect(creditsProblems).toContainEqual({
      file: "colours/night.png",
      text: expect.stringContaining("credits"),
    });
    expect(creditsProblems).toContainEqual({
      file: "street/items.png",
      text: expect.stringContaining("credits"),
    });
    expect(creditsProblems).toContainEqual({
      file: "title.png",
      text: expect.stringContaining("credits"),
    });
    expect(creditsProblems).toContainEqual({
      file: "splash-screen.jpeg",
      text: expect.stringContaining("credits"),
    });
  });

  it("checks size problems at boundaries and with Whole sheets", () => {
    const sheets: Readonly<Record<string, Sheet>> = {
      grid: {
        file: "grid",
        cell: { width: 10, height: 8 },
        columns: "frames",
        rows: "variants",
        light: "none",
        isKeyed: false,
      },
      front: {
        file: "front",
        cell: { width: 20, minHeight: 10, maxHeight: 14 },
        columns: ["one"],
        rows: ["one"],
        light: "none",
        isKeyed: false,
      },
    };
    const credits = JSON.stringify({
      "grid.png": { author: "A", origin: "project" },
      "front.png": { author: "A", origin: "project" },
    });

    // Exact boundaries pass
    const dirOk = makeDir();
    writeFile(dirOk, "credits.json", credits);
    writeFile(
      dirOk,
      "grid.png",
      writePng(solidPicture(20, 16, [1, 2, 3, 255])),
    );
    writeFile(
      dirOk,
      "front.png",
      writePng(solidPicture(20, 10, [1, 2, 3, 255])),
    );
    expect(prepareArtwork(dirOk, sheets).problems).toEqual([]);

    writeFile(
      dirOk,
      "front.png",
      writePng(solidPicture(20, 14, [1, 2, 3, 255])),
    );
    expect(prepareArtwork(dirOk, sheets).problems).toEqual([]);

    // Non-multiple of cell, too low, too high, wrong width
    const dirBad = makeDir();
    writeFile(dirBad, "credits.json", credits);
    writeFile(
      dirBad,
      "grid.png",
      writePng(solidPicture(21, 16, [1, 2, 3, 255])),
    );
    writeFile(
      dirBad,
      "front.png",
      writePng(solidPicture(20, 9, [1, 2, 3, 255])),
    );
    const bad1 = prepareArtwork(dirBad, sheets).problems;
    expect(bad1).toContainEqual({
      file: "grid.png",
      text: expect.stringContaining("size"),
    });
    expect(bad1).toContainEqual({
      file: "front.png",
      text: expect.stringContaining("size"),
    });

    writeFile(
      dirBad,
      "grid.png",
      writePng(solidPicture(20, 16, [1, 2, 3, 255])),
    );
    writeFile(
      dirBad,
      "front.png",
      writePng(solidPicture(20, 15, [1, 2, 3, 255])),
    );
    expect(prepareArtwork(dirBad, sheets).problems).toContainEqual({
      file: "front.png",
      text: expect.stringContaining("size"),
    });

    writeFile(
      dirBad,
      "front.png",
      writePng(solidPicture(19, 12, [1, 2, 3, 255])),
    );
    expect(prepareArtwork(dirBad, sheets).problems).toContainEqual({
      file: "front.png",
      text: expect.stringContaining("size"),
    });
  });

  it("checks night problems: lighter at night and non-white first two columns", () => {
    // Equal luminance (0.3*100 + 0.6*100 + 0.1*100 = 100) just passes
    const dir = makeDir();
    makeValidArt(dir);
    writeFile(
      dir,
      "colours/night.png",
      writePng(
        nightSheet([
          [
            [255, 255, 255, 255],
            [77, 87, 140, 255],
          ],
          [
            [255, 255, 255, 255],
            [179, 179, 204, 255],
          ],
          [
            [100, 100, 100, 255],
            [100, 100, 100, 255],
          ],
        ]),
      ),
    );
    expect(prepareArtwork(dir).problems).toEqual([]);

    // Strictly lighter at night fails
    writeFile(
      dir,
      "colours/night.png",
      writePng(
        nightSheet([
          [
            [255, 255, 255, 255],
            [77, 87, 140, 255],
          ],
          [
            [255, 255, 255, 255],
            [179, 179, 204, 255],
          ],
          [
            [100, 100, 100, 255],
            [100, 101, 100, 255],
          ],
        ]),
      ),
    );
    expect(prepareArtwork(dir).problems).toContainEqual({
      file: "colours/night.png",
      text: expect.stringContaining("night"),
    });

    // First two columns not white in row day fails
    writeFile(
      dir,
      "colours/night.png",
      writePng(
        nightSheet([
          [
            [254, 255, 255, 255],
            [77, 87, 140, 255],
          ],
          [
            [255, 255, 255, 255],
            [179, 179, 204, 255],
          ],
        ]),
      ),
    );
    expect(prepareArtwork(dir).problems).toContainEqual({
      file: "colours/night.png",
      text: expect.stringContaining("night"),
    });
  });

  it("reports several problems at once", () => {
    const dir = makeDir();
    makeValidArt(dir);
    rmSync(join(dir, "street/items.png"));
    writeFile(dir, "extra.png", writePng(solidPicture(1, 1, [0, 0, 0, 255])));
    const { files, problems } = prepareArtwork(dir);
    expect(files.size).toBe(0);
    expect(problems.length).toBeGreaterThanOrEqual(2);
    expect(problems.some((p) => p.file === "street/items.png")).toBe(true);
    expect(problems.some((p) => p.file === "extra.png")).toBe(true);
  });

  it.each([
    ["wider", 4097, 1],
    ["higher", 1, 4097],
  ])("refuses sheets that are %s than 4,096 pixels", (_, width, height) => {
    const dir = makeDir();
    const picture = solidPicture(width, height, [1, 2, 3, 255]);
    writeFile(dir, "large.png", writePng(picture));
    writeFile(
      dir,
      "credits.json",
      JSON.stringify({ "large.png": { author: "A", origin: "project" } }),
    );
    const sheets: Record<string, Sheet> = {
      large: {
        file: "large",
        cell: { width: "any", minHeight: 1, maxHeight: 5000 },
        columns: ["one"],
        rows: ["one"],
        light: "none",
        isKeyed: false,
      },
    };
    const { files, problems } = prepareArtwork(dir, sheets);
    expect(files.size).toBe(0);
    expect(problems).toEqual([
      { file: "artwork.png", text: expect.stringContaining("size") },
    ]);
  });

  it.each([
    ["is missing", undefined],
    ["is no JSON", "{"],
    ["is no group", "[]"],
  ])("names a problem when credits.json %s", (_, content) => {
    const dir = makeDir();
    makeValidArt(dir);
    rmSync(join(dir, "credits.json"));
    if (content !== undefined) {
      writeFile(dir, "credits.json", content);
    }
    const { files, problems } = prepareArtwork(dir);
    expect(files.size).toBe(0);
    expect(problems.length).toBeGreaterThan(0);
    for (const { text } of problems) {
      expect(text).toContain("credits");
    }
  });

  it("names every file when the folder does not exist", () => {
    const { problems } = prepareArtwork(join(makeDir(), "nothing"));
    for (const { file } of Object.values(SHEETS)) {
      expect(problems).toContainEqual({
        file: `${file}.png`,
        text: expect.stringContaining("missing"),
      });
    }
  });

  it("refuses a transparent pixel in the colours of the night", () => {
    const dir = makeDir();
    makeValidArt(dir);
    const night = { ...VALID_NIGHT, data: VALID_NIGHT.data.slice() };
    night.data.set([0, 0, 0, 0], night.data.length - 4);
    writeFile(dir, "colours/night.png", writePng(night));
    expect(prepareArtwork(dir).problems).toEqual([
      { file: "colours/night.png", text: expect.stringContaining("night") },
    ]);
  });

  it("needs a column for the light of the moon and one for the lantern", () => {
    const dir = makeDir();
    makeValidArt(dir);
    writeFile(
      dir,
      "colours/night.png",
      writePng(solidPicture(1, 2, [255, 255, 255, 255])),
    );
    expect(prepareArtwork(dir).problems).toEqual([
      { file: "colours/night.png", text: expect.stringContaining("size") },
    ]);
  });

  it("packs wide sheets onto multiple rows within 4096 pixels", () => {
    const dir = makeDir();
    const sheets: Record<string, Sheet> = {};
    const credits: Record<string, { author: string; origin: string }> = {};
    for (let i = 0; i < 3; i++) {
      const name = `wide-${i}`;
      sheets[name] = {
        file: name,
        cell: { width: 2000, minHeight: 10, maxHeight: 10 },
        columns: ["one"],
        rows: ["one"],
        light: "none",
        isKeyed: false,
      };
      credits[`${name}.png`] = { author: "A", origin: "project" };
      writeFile(
        dir,
        `${name}.png`,
        writePng(solidPicture(2000, 10, [10 * (i + 1), 20, 30, 255])),
      );
    }
    writeFile(dir, "credits.json", JSON.stringify(credits));

    const { files, problems } = prepareArtwork(dir, sheets);
    expect(problems).toEqual([]);
    const atlas = readPng(files.get("artwork.png")!);
    expect(atlas.width).toBeLessThanOrEqual(4096);
    expect(atlas.height).toBeLessThanOrEqual(4096);
    expect(atlas.height).toBeGreaterThanOrEqual(20);

    const index = JSON.parse(
      new TextDecoder().decode(files.get("artwork.json")!),
    ) as ArtworkIndex<string>;
    for (let i = 0; i < 3; i++) {
      const place = index[`wide-${i}`];
      const offset = (place.y * atlas.width + place.x) * 4;
      expect(atlas.data[offset]).toBe(10 * (i + 1));
    }
  });

  it("gives the place, frames and variants of each sheet in the index", () => {
    const dir = makeDir();
    const sheet = (file: string): Sheet => ({
      file,
      cell: { width: 3, height: 2 },
      columns: "frames",
      rows: "variants",
      light: "none",
      isKeyed: false,
    });
    const sheets = { one: sheet("one"), several: sheet("parts/several") };
    // Every pixel differs, so that a clip from a wrong place is noticed.
    const numbered = (width: number, height: number, blue: number): Picture => {
      const data = new Uint8ClampedArray(4 * width * height);
      for (let i = 0; i < width * height; i++) {
        data.set([i % width, Math.floor(i / width), blue, 255], 4 * i);
      }
      return { width, height, data };
    };
    const pictures = { one: numbered(3, 2, 1), several: numbered(12, 6, 2) };
    writeFile(dir, "one.png", writePng(pictures.one));
    writeFile(dir, "parts/several.png", writePng(pictures.several));
    const credit = { author: "A", origin: "project" };
    writeFile(
      dir,
      "credits.json",
      JSON.stringify({ "one.png": credit, "parts/several.png": credit }),
    );

    const { files, problems } = prepareArtwork(dir, sheets);
    expect(problems).toEqual([]);
    const atlas = readPng(files.get("artwork.png")!);
    const index = JSON.parse(
      new TextDecoder().decode(files.get("artwork.json")!),
    ) as ArtworkIndex<keyof typeof sheets>;
    const cell = { width: 3, height: 2 };
    expect(index.one).toMatchObject({ cell, columns: 1, rows: 1 });
    expect(index.several).toMatchObject({ cell, columns: 4, rows: 3 });
    for (const name of ["one", "several"] as const) {
      const { x, y } = index[name];
      const { width, height, data } = pictures[name];
      for (let row = 0; row < height; row++) {
        const start = 4 * ((y + row) * atlas.width + x);
        expect(atlas.data.subarray(start, start + 4 * width)).toEqual(
          data.subarray(4 * width * row, 4 * width * (row + 1)),
        );
      }
    }
  });

  it("accepts the real files in art/ and preserves every pixel", () => {
    const { files, problems } = prepareArtwork("art");
    expect(problems).toEqual([]);
    expect(files.get("title.png")).toEqual(
      new Uint8Array(readFileSync("art/title.png")),
    );

    const atlas = readPng(files.get("artwork.png")!);
    const index = JSON.parse(
      new TextDecoder().decode(files.get("artwork.json")!),
    ) as ArtworkIndex;
    for (const [name, sheet] of Object.entries(SHEETS)) {
      if (name === "title") {
        continue;
      }
      const place = index[name as keyof typeof index];
      const raw = readPng(readFileSync(`art/${sheet.file}.png`));
      for (let y = 0; y < raw.height; y++) {
        for (let x = 0; x < raw.width; x++) {
          const src = (y * raw.width + x) * 4;
          const dst = ((place.y + y) * atlas.width + (place.x + x)) * 4;
          expect(atlas.data.subarray(dst, dst + 4)).toEqual(
            raw.data.subarray(src, src + 4),
          );
        }
      }
    }
  });
});
