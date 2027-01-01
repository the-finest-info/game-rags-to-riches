import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Picture } from "../../src/assets/artwork";
import { SHEETS } from "../../src/assets/sheets";
import { writeArtFolder } from "../../src/testing/art-folder";
import { MIN_CONTRAST, prepareArtwork } from "./artwork";
import { writePng } from "./png";

const tempDirs: string[] = [];

function makeArt(): string {
  const dir = mkdtempSync(join(tmpdir(), "contrast-test-"));
  tempDirs.push(dir);
  writeArtFolder(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

type Rgba = readonly [number, number, number, number];

function solid(width: number, height: number, colour: Rgba): Picture {
  const data = new Uint8ClampedArray(4 * width * height);
  for (let i = 0; i < width * height; i++) {
    data.set(colour, 4 * i);
  }
  return { width, height, data };
}

function writeSheet(dir: string, file: string, picture: Picture): void {
  writeFileSync(join(dir, `${file}.png`), writePng(picture));
}

function fillRect(
  picture: Picture,
  x0: number,
  y0: number,
  width: number,
  height: number,
  colour: Rgba,
): void {
  for (let y = y0; y < y0 + height; y++) {
    for (let x = x0; x < x0 + width; x++) {
      picture.data.set(colour, 4 * (y * picture.width + x));
    }
  }
}

// Against #141414 ([20, 20, 20]): [97, 97, 97] has WCAG contrast 2.97 (< 3), [98, 98, 98] has 3.02 (>= 3).
const DARK: Rgba = [20, 20, 20, 255];
const WHITE: Rgba = [255, 255, 255, 255];
const TOO_LOW_VS_DARK: Rgba = [97, 97, 97, 255];
const JUST_ENOUGH_VS_DARK: Rgba = [98, 98, 98, 255];

// Against #ffffff ([255, 255, 255]): [149, 149, 149] has WCAG contrast 2.99 (< 3), [148, 148, 148] has 3.03 (>= 3).
const TOO_LOW_VS_WHITE: Rgba = [149, 149, 149, 255];
const JUST_ENOUGH_VS_WHITE: Rgba = [148, 148, 148, 255];

// Day colour that stays high contrast by day and maps to a chosen colour at night via an exception column.
const NIGHT_MARKER: Rgba = [250, 250, 250, 255];

function writeNightWithException(dir: string, nightColour: Rgba): void {
  const data = Uint8ClampedArray.from([
    ...WHITE,
    ...WHITE,
    ...NIGHT_MARKER,
    ...WHITE,
    ...WHITE,
    ...nightColour,
  ]);
  writeSheet(dir, "colours/night", { width: 3, height: 2, data });
}

function writeNightWithLights(
  dir: string,
  moon: Rgba,
  lantern: Rgba,
  exception?: readonly [Rgba, Rgba],
): void {
  const width = exception ? 3 : 2;
  const data = Uint8ClampedArray.from([
    ...WHITE,
    ...WHITE,
    ...(exception ? exception[0] : []),
    ...moon,
    ...lantern,
    ...(exception ? exception[1] : []),
  ]);
  writeSheet(dir, "colours/night", { width, height: 2, data });
}

describe("prepareArtwork contrast checks", () => {
  it("uses MIN_CONTRAST of 3", () => {
    expect(MIN_CONTRAST).toBe(3);
  });

  it.each([
    ["coin", 0],
    ["banknote", 1],
    ["bottle", 2],
  ])(
    "checks contrast of item %s against street/road by day and only at night",
    (_, col) => {
      const dir = makeArt();
      const items = solid(36, 5, WHITE);
      fillRect(items, col * 12, 0, 12, 5, TOO_LOW_VS_DARK);
      writeSheet(dir, "street/items", items);
      const bad = prepareArtwork(dir).problems;
      expect(bad).toHaveLength(2);
      expect(bad).toContainEqual({
        file: "street/items.png",
        text: expect.stringMatching(/contrast.*by day|by day.*contrast/),
      });
      expect(bad).toContainEqual({
        file: "street/items.png",
        text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
      });

      fillRect(items, col * 12, 0, 12, 5, JUST_ENOUGH_VS_DARK);
      writeSheet(dir, "street/items", items);
      expect(prepareArtwork(dir).problems).toEqual([]);

      // Only at night: passes by day, fails at night.
      fillRect(items, col * 12, 0, 12, 5, NIGHT_MARKER);
      writeSheet(dir, "street/items", items);
      writeNightWithException(dir, TOO_LOW_VS_DARK);
      expect(prepareArtwork(dir).problems).toEqual([
        {
          file: "street/items.png",
          text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
        },
      ]);

      writeNightWithException(dir, JUST_ENOUGH_VS_DARK);
      expect(prepareArtwork(dir).problems).toEqual([]);
    },
  );

  it("checks contrast of open door against a front with a doorway by day and only at night", () => {
    const dir = makeArt();
    writeSheet(dir, "fronts/bakery", solid(220, 84, TOO_LOW_VS_WHITE));
    const bad = prepareArtwork(dir).problems;
    expect(bad).toHaveLength(2);
    expect(bad).toContainEqual({
      file: "fronts/bakery.png",
      text: expect.stringMatching(/contrast.*by day|by day.*contrast/),
    });
    expect(bad).toContainEqual({
      file: "fronts/bakery.png",
      text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
    });

    writeSheet(dir, "fronts/bakery", solid(220, 84, JUST_ENOUGH_VS_WHITE));
    expect(prepareArtwork(dir).problems).toEqual([]);

    // Only at night: open door dims under moonlight while dark front stays #141414.
    writeSheet(dir, "fronts/bakery", solid(220, 84, DARK));
    writeNightWithLights(dir, TOO_LOW_VS_DARK, WHITE, [DARK, DARK]);
    const nightOnly = prepareArtwork(dir).problems;
    expect(nightOnly).toContainEqual({
      file: "fronts/bakery.png",
      text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
    });
    expect(nightOnly.some(({ text }) => text.includes("by day"))).toBe(false);

    writeNightWithLights(dir, JUST_ENOUGH_VS_DARK, WHITE, [DARK, DARK]);
    expect(prepareArtwork(dir).problems).toEqual([]);
  });

  it("does not check contrast for a front without a doorway", () => {
    const dir = makeArt();
    writeSheet(dir, "fronts/pharmacy", solid(180, 64, WHITE));
    writeSheet(dir, "fronts/greyFlats", solid(260, 44, WHITE));
    expect(prepareArtwork(dir).problems).toEqual([]);
  });

  it("checks contrast of open door against closed door by day and only at night", () => {
    const dir = makeArt();
    const doors = solid(48, 44, WHITE);
    fillRect(doors, 0, 0, 24, 44, TOO_LOW_VS_WHITE);
    writeSheet(dir, "street/doors", doors);
    const bad = prepareArtwork(dir).problems;
    expect(bad).toHaveLength(2);
    expect(bad).toContainEqual({
      file: "street/doors.png",
      text: expect.stringMatching(/contrast.*by day|by day.*contrast/),
    });
    expect(bad).toContainEqual({
      file: "street/doors.png",
      text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
    });

    fillRect(doors, 0, 0, 24, 44, JUST_ENOUGH_VS_WHITE);
    writeSheet(dir, "street/doors", doors);
    expect(prepareArtwork(dir).problems).toEqual([]);

    // Only at night.
    fillRect(doors, 0, 0, 24, 44, DARK);
    writeSheet(dir, "street/doors", doors);
    writeNightWithLights(dir, TOO_LOW_VS_DARK, WHITE, [DARK, DARK]);
    const nightOnly = prepareArtwork(dir).problems;
    expect(nightOnly).toContainEqual({
      file: "street/doors.png",
      text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
    });
    expect(nightOnly.some(({ text }) => text.includes("by day"))).toBe(false);

    writeNightWithLights(dir, JUST_ENOUGH_VS_DARK, WHITE, [DARK, DARK]);
    expect(prepareArtwork(dir).problems).toEqual([]);
  });

  it("checks contrast of letters against the middle clip of street/board by day and only at night", () => {
    const dir = makeArt();
    const lettersWidth = SHEETS.letters.columns.length * 6;

    // Outer 8 clips of street/board match letters, only the middle 2 x 2 clip is dark: passes.
    const board = solid(6, 6, WHITE);
    fillRect(board, 2, 2, 2, 2, DARK);
    writeSheet(dir, "street/board", board);
    expect(prepareArtwork(dir).problems).toEqual([]);

    // Outer 8 clips are dark, middle clip has too-low contrast with white letters: fails.
    const badBoard = solid(6, 6, DARK);
    fillRect(badBoard, 2, 2, 2, 2, TOO_LOW_VS_WHITE);
    writeSheet(dir, "street/board", badBoard);
    const bad = prepareArtwork(dir).problems;
    expect(bad).toHaveLength(2);
    expect(bad).toContainEqual({
      file: "letters.png",
      text: expect.stringMatching(/contrast.*by day|by day.*contrast/),
    });
    expect(bad).toContainEqual({
      file: "letters.png",
      text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
    });

    fillRect(badBoard, 2, 2, 2, 2, JUST_ENOUGH_VS_WHITE);
    writeSheet(dir, "street/board", badBoard);
    expect(prepareArtwork(dir).problems).toEqual([]);

    // Only at night.
    writeSheet(dir, "street/board", solid(6, 6, DARK));
    writeSheet(dir, "letters", solid(lettersWidth, 10, NIGHT_MARKER));
    writeNightWithException(dir, TOO_LOW_VS_DARK);
    expect(prepareArtwork(dir).problems).toEqual([
      {
        file: "letters.png",
        text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
      },
    ]);

    writeNightWithException(dir, JUST_ENOUGH_VS_DARK);
    expect(prepareArtwork(dir).problems).toEqual([]);
  });

  it.each([
    ["shut", 0],
    ["open", 1],
    ["bone", 2],
  ])(
    "checks contrast of dog clip %s against street/heap by day and only at night",
    (_, col) => {
      const dir = makeArt();
      const dog = solid(102, 20, DARK);
      fillRect(dog, col * 34, 0, 34, 20, TOO_LOW_VS_WHITE);
      writeSheet(dir, "street/dog", dog);
      const bad = prepareArtwork(dir).problems;
      expect(bad).toHaveLength(2);
      expect(bad).toContainEqual({
        file: "street/dog.png",
        text: expect.stringMatching(/contrast.*by day|by day.*contrast/),
      });
      expect(bad).toContainEqual({
        file: "street/dog.png",
        text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
      });

      fillRect(dog, col * 34, 0, 34, 20, JUST_ENOUGH_VS_WHITE);
      writeSheet(dir, "street/dog", dog);
      expect(prepareArtwork(dir).problems).toEqual([]);

      // Only at night: other two clips of dog are black (contrast > 3 against [97,97,97]), tested clip is DARK.
      const nightDog = solid(102, 20, [0, 0, 0, 255]);
      fillRect(nightDog, col * 34, 0, 34, 20, DARK);
      writeSheet(dir, "street/dog", nightDog);
      writeSheet(dir, "street/heap", solid(124, 1, NIGHT_MARKER));
      writeNightWithException(dir, TOO_LOW_VS_DARK);
      expect(prepareArtwork(dir).problems).toEqual([
        {
          file: "street/dog.png",
          text: expect.stringMatching(/contrast.*at night|at night.*contrast/),
        },
      ]);

      writeNightWithException(dir, JUST_ENOUGH_VS_DARK);
      expect(prepareArtwork(dir).problems).toEqual([]);
    },
  );

  it("uses the most frequent opaque colour and ignores transparent pixels and minority colours", () => {
    const dir = makeArt();
    // 50 transparent pixels, 6 white (high contrast), 4 dark (low contrast) -> passes.
    const items = solid(36, 5, WHITE);
    fillRect(items, 0, 0, 12, 5, [0, 0, 0, 0]);
    for (let i = 0; i < 6; i++) {
      items.data.set(WHITE, 4 * i);
    }
    for (let i = 6; i < 10; i++) {
      items.data.set(DARK, 4 * i);
    }
    writeSheet(dir, "street/items", items);
    expect(prepareArtwork(dir).problems).toEqual([]);

    // Now 6 dark (low contrast), 4 white (high contrast), 50 transparent -> fails.
    fillRect(items, 0, 0, 12, 5, [0, 0, 0, 0]);
    for (let i = 0; i < 6; i++) {
      items.data.set(DARK, 4 * i);
    }
    for (let i = 6; i < 10; i++) {
      items.data.set(WHITE, 4 * i);
    }
    writeSheet(dir, "street/items", items);
    expect(
      prepareArtwork(dir).problems.some(
        ({ file, text }) =>
          file === "street/items.png" && text.includes("contrast"),
      ),
    ).toBe(true);
  });

  it("adds up colours by day that become the same one at night", () => {
    const dir = makeArt();
    // By day white is the most frequent colour; at night two others are the same dark one and more frequent.
    const items = solid(36, 5, WHITE);
    fillRect(items, 0, 0, 4, 5, [250, 250, 250, 255]);
    fillRect(items, 4, 0, 3, 5, [240, 240, 240, 255]);
    writeSheet(dir, "street/items", items);
    const night = solid(4, 2, WHITE);
    night.data.set([250, 250, 250, 255], 4 * 2);
    night.data.set([240, 240, 240, 255], 4 * 3);
    night.data.set(DARK, 4 * 6);
    night.data.set(DARK, 4 * 7);
    writeSheet(dir, "colours/night", night);
    expect(prepareArtwork(dir).problems).toEqual([
      {
        file: "street/items.png",
        text: expect.stringMatching(/contrast.*at night/),
      },
    ]);
  });

  it("skips contrast when either file of the pair already has another problem", () => {
    const dir = makeArt();
    // street/road has wrong height (8 instead of 7) and is white (same as items).
    writeSheet(dir, "street/road", solid(1, 8, WHITE));
    const problems = prepareArtwork(dir).problems;
    expect(problems).toEqual([
      { file: "street/road.png", text: expect.stringContaining("size") },
    ]);

    // street/items has wrong height (6 instead of 5) and is dark (same as road).
    const dir2 = makeArt();
    writeSheet(dir2, "street/items", solid(36, 6, DARK));
    expect(prepareArtwork(dir2).problems).toEqual([
      { file: "street/items.png", text: expect.stringContaining("size") },
    ]);
  });
});

describe("prepareArtwork height limits", () => {
  it.each([
    {
      label: "regular job",
      file: "fronts/shipping",
      width: 210,
      min: 116,
      max: 124,
      colour: DARK,
    },
    {
      label: "high school",
      file: "fronts/highSchool",
      width: 200,
      min: 116,
      max: 124,
      colour: DARK,
    },
    {
      label: "college",
      file: "fronts/college",
      width: 400,
      min: 116,
      max: 124,
      colour: DARK,
    },
    {
      label: "other place",
      file: "fronts/bakery",
      width: 220,
      min: 84,
      max: 124,
      colour: DARK,
    },
    {
      label: "only a name",
      file: "fronts/pharmacy",
      width: 180,
      min: 64,
      max: 124,
      colour: DARK,
    },
    {
      label: "nothing",
      file: "fronts/greyFlats",
      width: 260,
      min: 44,
      max: 124,
      colour: DARK,
    },
    {
      label: "junkyard",
      file: "fronts/junkyard",
      width: 320,
      min: 1,
      max: 80,
      colour: DARK,
    },
    {
      label: "station",
      file: "street/station",
      width: 264,
      min: 94,
      max: 124,
      colour: WHITE,
    },
    {
      label: "heap",
      file: "street/heap",
      width: 124,
      min: 1,
      max: 74,
      colour: WHITE,
    },
  ])(
    "checks height limits for $label ($file): $min to $max",
    ({ file, width, min, max, colour }) => {
      const dir = makeArt();

      writeSheet(dir, file, solid(width, min, colour));
      expect(prepareArtwork(dir).problems).toEqual([]);

      writeSheet(dir, file, solid(width, max, colour));
      expect(prepareArtwork(dir).problems).toEqual([]);

      if (min > 1) {
        writeSheet(dir, file, solid(width, min - 1, colour));
        expect(prepareArtwork(dir).problems).toEqual([
          { file: `${file}.png`, text: expect.stringContaining("size") },
        ]);
      }

      writeSheet(dir, file, solid(width, max + 1, colour));
      expect(prepareArtwork(dir).problems).toEqual([
        { file: `${file}.png`, text: expect.stringContaining("size") },
      ]);
    },
  );
});
