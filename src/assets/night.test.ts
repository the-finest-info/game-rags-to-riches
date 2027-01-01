import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "./artwork";
import { atNight } from "./night";

function fakeNightArtwork(
  columns: readonly [
    readonly [number, number, number, number],
    readonly [number, number, number, number],
  ][],
): Pick<Artwork, "clip" | "count"> {
  return {
    count(sheet, what) {
      if (sheet !== "colours/night") {
        throw new Error(`unexpected sheet ${sheet}`);
      }
      return what === "rows" ? 2 : columns.length;
    },
    clip(sheet, row, column) {
      if (sheet !== "colours/night") {
        throw new Error(`unexpected sheet ${sheet}`);
      }
      const rowIndex = row === "day" || row === 0 ? 0 : 1;
      const colIndex = typeof column === "number" ? column : 0;
      return {
        width: 1,
        height: 1,
        data: Uint8ClampedArray.from(columns[colIndex][rowIndex]),
      };
    },
  };
}

describe("atNight", () => {
  const artwork = fakeNightArtwork([
    [
      [255, 255, 255, 255],
      [77, 78, 140, 255], // moon
    ],
    [
      [255, 255, 255, 255],
      [179, 178, 204, 255], // lantern
    ],
    [
      [159, 201, 232, 255],
      [16, 20, 46, 255], // exception 1
    ],
    [
      [0, 0, 0, 255],
      [1, 2, 3, 255], // exception 2 (tests transparent pixel with RGB 0,0,0)
    ],
  ]);

  it("multiplies RGB by moon or lantern light, rounded to nearest integer", () => {
    // 100 * 77 / 255 = 30.196 -> 30; 100 * 78 / 255 = 30.588 -> 31; 200 * 140 / 255 = 109.804 -> 110
    const input: Picture = {
      width: 2,
      height: 1,
      data: Uint8ClampedArray.from([100, 100, 200, 255, 0, 0, 0, 0]),
    };
    const before = new Uint8ClampedArray(input.data);

    const moon = atNight(input, "moon", artwork);
    expect(moon.data).toEqual(
      Uint8ClampedArray.from([30, 31, 110, 255, 0, 0, 0, 0]),
    );
    expect(input.data).toEqual(before);

    // 100 * 179 / 255 = 70.196 -> 70; 100 * 178 / 255 = 69.804 -> 70; 200 * 204 / 255 = 160
    const lantern = atNight(input, "lantern", artwork);
    expect(lantern.data).toEqual(
      Uint8ClampedArray.from([70, 70, 160, 255, 0, 0, 0, 0]),
    );
  });

  it("replaces exception colours and ignores transparent pixels", () => {
    const input: Picture = {
      width: 2,
      height: 1,
      data: Uint8ClampedArray.from([159, 201, 232, 255, 0, 0, 0, 0]),
    };
    const result = atNight(input, "moon", artwork);
    expect(result.data).toEqual(
      Uint8ClampedArray.from([16, 20, 46, 255, 0, 0, 0, 0]),
    );
  });

  it("leaves sheets with light 'none' unchanged, without exceptions", () => {
    const input: Picture = {
      width: 2,
      height: 1,
      data: Uint8ClampedArray.from([159, 201, 232, 255, 100, 100, 200, 255]),
    };
    const result = atNight(input, "none", artwork);
    expect(result.data).toEqual(input.data);
  });
});
