import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Picture } from "../../src/assets/artwork";
import type { Sheet } from "../../src/assets/sheets";
import { prepareArtwork } from "./artwork";
import { writePng } from "./png";

const tempDirs: string[] = [];

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "figure-columns-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function writeSheet(dir: string, file: string, columns: number, rows = 1) {
  const width = columns * 4;
  const height = rows * 4;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const picture: Picture = { width, height, data };
  const full = join(dir, `${file}.png`);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, writePng(picture));
}

function writeCredits(dir: string, files: readonly string[]) {
  const entries = Object.fromEntries(
    files.map((file) => [`${file}.png`, { author: "A", origin: "project" }]),
  );
  writeFileSync(join(dir, "credits.json"), JSON.stringify(entries));
}

const CELL = { width: 4, height: 4 } as const;

const CHARACTER_SHEETS: Readonly<Record<string, Sheet>> = {
  "character/body": {
    file: "character/body",
    cell: CELL,
    columns: ["stand", "halfBent", "bent", "back"],
    rows: ["one"],
    light: "none",
    isKeyed: false,
    figure: "character",
  },
  "character/walk": {
    file: "character/walk",
    cell: CELL,
    columns: "frames",
    rows: ["one"],
    light: "none",
    isKeyed: false,
    figure: "character",
  },
  "character/walk-hair": {
    file: "character/walk-hair",
    cell: CELL,
    columns: "frames",
    rows: ["unkempt", "shaven"],
    light: "none",
    isKeyed: false,
    figure: "character",
  },
};

describe("column count checks for figure sheets", () => {
  it("accepts equal column counts and a single column on either sheet", () => {
    for (const [walkCols, hairCols] of [
      [3, 3],
      [3, 1],
      [1, 3],
      [1, 1],
    ] as const) {
      const dir = makeDir();
      writeSheet(dir, "character/body", 4, 1);
      writeSheet(dir, "character/walk", walkCols, 1);
      writeSheet(dir, "character/walk-hair", hairCols, 2);
      writeCredits(dir, [
        "character/body",
        "character/walk",
        "character/walk-hair",
      ]);

      expect(prepareArtwork(dir, CHARACTER_SHEETS).problems).toEqual([]);
    }
  });

  it("refuses a different number of columns between character/walk and character/walk-hair", () => {
    const dir = makeDir();
    writeSheet(dir, "character/body", 4, 1);
    writeSheet(dir, "character/walk", 3, 1);
    writeSheet(dir, "character/walk-hair", 2, 2);
    writeCredits(dir, [
      "character/body",
      "character/walk",
      "character/walk-hair",
    ]);

    const { files, problems } = prepareArtwork(dir, CHARACTER_SHEETS);
    expect(files.size).toBe(0);
    expect(problems).toEqual([
      {
        file: "character/walk-hair.png",
        text: expect.stringContaining("columns"),
      },
    ]);
  });

  it("ignores named-column sheets and sheets without figure", () => {
    const dir = makeDir();
    const sheets: Readonly<Record<string, Sheet>> = {
      ...CHARACTER_SHEETS,
      "enemies/robber": {
        file: "enemies/robber",
        cell: CELL,
        columns: "frames",
        rows: ["one"],
        light: "none",
        isKeyed: false,
      },
      "enemies/police": {
        file: "enemies/police",
        cell: CELL,
        columns: "frames",
        rows: ["one"],
        light: "none",
        isKeyed: false,
      },
    };
    // Named-column body has 4, walk & walk-hair have 2, enemies have 3 and 5.
    writeSheet(dir, "character/body", 4, 1);
    writeSheet(dir, "character/walk", 2, 1);
    writeSheet(dir, "character/walk-hair", 2, 2);
    writeSheet(dir, "enemies/robber", 3, 1);
    writeSheet(dir, "enemies/police", 5, 1);
    writeCredits(dir, Object.keys(sheets));

    expect(prepareArtwork(dir, sheets).problems).toEqual([]);
  });
});
