import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Picture } from "../../src/assets/artwork";
import { TEST_KEYS, writeArtFolder } from "../../src/testing/art-folder";
import { NEAR_KEY, prepareArtwork } from "./artwork";
import { writePng } from "./png";

const tempDirs: string[] = [];

function makeArt(): string {
  const dir = mkdtempSync(join(tmpdir(), "colours-test-"));
  tempDirs.push(dir);
  writeArtFolder(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function writeColourFile(
  dir: string,
  rel: string,
  light: readonly [number, number, number, number],
  shade: readonly [number, number, number, number] = [200, 180, 160, 255],
) {
  const picture: Picture = {
    width: 2,
    height: 1,
    data: Uint8ClampedArray.from([...light, ...shade]),
  };
  writeFileSync(join(dir, rel), writePng(picture));
}

function writeCell(
  dir: string,
  rel: string,
  width: number,
  height: number,
  pixel: readonly [number, number, number, number],
) {
  const data = new Uint8ClampedArray(4 * width * height).fill(255);
  data.set(pixel, 0);
  writeFileSync(join(dir, rel), writePng({ width, height, data }));
}

describe("prepareArtwork colour checks", () => {
  it("refuses a transparent pixel in art/colours/ and ignores it for other checks", () => {
    const dir = makeArt();
    writeColourFile(dir, "colours/clothes.png", [0, 0, 0, 0]);
    const { files, problems } = prepareArtwork(dir);
    expect(files.size).toBe(0);
    expect(problems).toEqual([
      {
        file: "colours/clothes.png",
        text: expect.stringContaining("transparent"),
      },
    ]);

    // Opaque safe colour passes.
    writeColourFile(dir, "colours/clothes.png", [200, 180, 160, 255]);
    expect(prepareArtwork(dir).problems).toEqual([]);
  });

  it("checks NEAR_KEY distance in one channel, allowed erase, and unreplaced key colours", () => {
    expect(NEAR_KEY).toBe(8);
    const [erase, skin, skinShade, , , top, , bottom, bottomShade] = TEST_KEYS;

    // Exactly NEAR_KEY away from a key colour in one channel fails; NEAR_KEY + 1 passes.
    const dirNear = makeArt();
    writeCell(dirNear, "people/heads.png", 48, 80, [
      skin[0] + NEAR_KEY,
      skin[1],
      skin[2],
      255,
    ]);
    expect(prepareArtwork(dirNear).problems).toEqual([
      {
        file: "people/heads.png",
        text: expect.stringContaining("key colour"),
      },
    ]);

    writeCell(dirNear, "people/heads.png", 48, 80, [
      skin[0] + NEAR_KEY + 1,
      skin[1],
      skin[2],
      255,
    ]);
    expect(prepareArtwork(dirNear).problems).toEqual([]);

    // Exact allowed key colour and its shade pass; erase passes in every keyed sheet.
    writeCell(dirNear, "people/heads.png", 48, 80, [...skin, 255]);
    expect(prepareArtwork(dirNear).problems).toEqual([]);
    writeCell(dirNear, "people/heads.png", 48, 80, [...skinShade, 255]);
    expect(prepareArtwork(dirNear).problems).toEqual([]);
    writeCell(dirNear, "people/heads.png", 48, 80, [...erase, 255]);
    expect(prepareArtwork(dirNear).problems).toEqual([]);
    writeCell(dirNear, "people/woollen-hats.png", 48, 40, [...erase, 255]);
    expect(prepareArtwork(dirNear).problems).toEqual([]);

    // A key colour that the sheet does not replace fails.
    const dirUnreplaced = makeArt();
    writeCell(dirUnreplaced, "people/heads.png", 48, 80, [...top, 255]);
    expect(prepareArtwork(dirUnreplaced).problems).toEqual([
      {
        file: "people/heads.png",
        text: expect.stringContaining("key colour"),
      },
    ]);

    const dirPlainOutfit = makeArt();
    writeCell(dirPlainOutfit, "people/outfits/business-man.png", 48, 40, [
      ...bottom,
      255,
    ]);
    expect(prepareArtwork(dirPlainOutfit).problems).toEqual([
      {
        file: "people/outfits/business-man.png",
        text: expect.stringContaining("key colour"),
      },
    ]);
    writeCell(dirPlainOutfit, "people/outfits/business-man.png", 48, 40, [
      ...bottomShade,
      255,
    ]);
    expect(prepareArtwork(dirPlainOutfit).problems).toEqual([
      {
        file: "people/outfits/business-man.png",
        text: expect.stringContaining("key colour"),
      },
    ]);

    // A sheet without keys may contain a colour near or equal to a key colour.
    const dirUnkeyed = makeArt();
    writeCell(dirUnkeyed, "character/body.png", 96, 40, [...skin, 255]);
    expect(prepareArtwork(dirUnkeyed).problems).toEqual([]);
  });

  it.each([
    { name: "too wide", width: TEST_KEYS.length + 1, height: 1 },
    { name: "too high", width: TEST_KEYS.length, height: 2 },
  ])(
    "names only the size of a file of key colours that is $name",
    ({ width, height }) => {
      const dir = makeArt();
      // What is too much is white, like the other files.
      const data = new Uint8ClampedArray(4 * width * height).fill(255);
      TEST_KEYS.forEach((key, i) => data.set(key, 4 * i));
      writeFileSync(
        join(dir, "colours/keys.png"),
        writePng({ width, height, data }),
      );
      expect(prepareArtwork(dir).problems).toEqual([
        { file: "colours/keys.png", text: expect.stringContaining("size") },
      ]);
    },
  );

  it.each([
    { name: "the light by day", pixel: 0, colour: [0, 0, 0, 0] },
    { name: "an exception by day", pixel: 2, colour: [0, 0, 0, 0] },
    { name: "an exception at night", pixel: 5, colour: [255, 255, 255, 0] },
  ])(
    "names only the transparency of a pixel in the colours of the night: $name",
    ({ pixel, colour }) => {
      const dir = makeArt();
      const data = new Uint8ClampedArray(4 * 3 * 2).fill(255);
      data.set([100, 100, 100, 255, 50, 50, 50, 255], 4 * 2);
      data.set([50, 50, 50, 255, 50, 50, 50, 255], 4 * 4);
      data.set(colour, 4 * pixel);
      writeFileSync(
        join(dir, "colours/night.png"),
        writePng({ width: 3, height: 2, data }),
      );
      expect(prepareArtwork(dir).problems).toEqual([
        {
          file: "colours/night.png",
          text: expect.stringContaining("transparent"),
        },
      ]);
    },
  );

  it.each([
    ["sum <= 120", [80, 40, 0], [81, 40, 0]],
    ["distance <= 45 to robber #1c1b20", [73, 27, 32], [74, 27, 32]],
    ["distance <= 55 to police #2f4fa3", [47, 134, 163], [47, 135, 163]],
    ["distance <= 55 to police shade #1f3673", [31, 109, 115], [31, 110, 115]],
    [
      "blue > red + 45 and > green + 35 (red limit)",
      [150, 160, 196],
      [151, 160, 196],
    ],
    [
      "blue > red + 45 and > green + 35 (green limit)",
      [150, 160, 196],
      [150, 161, 196],
    ],
  ] as const)(
    "checks enemy colour condition at its limit: %s",
    (_, bad, good) => {
      const dir = makeArt();
      writeColourFile(dir, "colours/clothes.png", [
        bad[0],
        bad[1],
        bad[2],
        255,
      ]);
      expect(prepareArtwork(dir).problems).toEqual([
        {
          file: "colours/clothes.png",
          text: expect.stringContaining("enemies"),
        },
      ]);

      writeColourFile(dir, "colours/clothes.png", [
        good[0],
        good[1],
        good[2],
        255,
      ]);
      expect(prepareArtwork(dir).problems).toEqual([]);
    },
  );

  it("checks dinner-jackets for enemies, but skips shade column and skins, hairs, keys, night", () => {
    const dir = makeArt();
    // dinner-jackets is checked.
    writeColourFile(dir, "colours/dinner-jackets.png", [28, 27, 32, 255]);
    expect(prepareArtwork(dir).problems).toEqual([
      {
        file: "colours/dinner-jackets.png",
        text: expect.stringContaining("enemies"),
      },
    ]);
    writeColourFile(dir, "colours/dinner-jackets.png", [220, 210, 200, 255]);

    // Shade column of clothes is not checked for enemies.
    writeColourFile(
      dir,
      "colours/clothes.png",
      [200, 180, 160, 255],
      [28, 27, 32, 255],
    );
    // skins and hairs are not checked for enemies.
    writeColourFile(dir, "colours/skins.png", [28, 27, 32, 255]);
    writeColourFile(dir, "colours/hairs.png", [47, 79, 163, 255]);
    // keys and night (already written by writeArtFolder) are not checked for enemies.
    expect(prepareArtwork(dir).problems).toEqual([]);
  });
});
