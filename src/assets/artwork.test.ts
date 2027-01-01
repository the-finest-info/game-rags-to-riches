import { describe, expect, it } from "vitest";
import { type ArtworkIndex, createArtwork, type Picture } from "./artwork";
import type { Sheet } from "./sheets";

function makeAtlas(width: number, height: number): Picture {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i] = x * 10;
      data[i + 1] = y * 20;
      data[i + 2] = (x + y) * 5;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

function slicePixels(
  atlas: Picture,
  x: number,
  y: number,
  width: number,
  height: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    const src = ((y + row) * atlas.width + x) * 4;
    out.set(atlas.data.subarray(src, src + width * 4), row * width * 4);
  }
  return out;
}

const TEST_SHEETS = {
  named: {
    file: "named",
    cell: { width: 2, height: 2 },
    columns: ["left", "right"],
    rows: ["top", "bottom"],
    light: "none",
    isKeyed: false,
  },
  frames: {
    file: "frames",
    cell: { width: 3, height: 1 },
    columns: "frames",
    rows: "variants",
    light: "none",
    isKeyed: false,
  },
  title: {
    file: "title",
    cell: { width: 10, minHeight: 10, maxHeight: 10 },
    columns: ["one"],
    rows: ["one"],
    light: "none",
    isKeyed: false,
  },
} as const satisfies Readonly<Record<string, Sheet>>;

type TestName = keyof typeof TEST_SHEETS;

describe("createArtwork", () => {
  const atlas = makeAtlas(10, 6);
  const index: Partial<ArtworkIndex<TestName>> = {
    named: { x: 1, y: 1, cell: { width: 2, height: 2 }, columns: 2, rows: 2 },
    frames: { x: 0, y: 4, cell: { width: 3, height: 1 }, columns: 3, rows: 2 },
  };
  const artwork = createArtwork(atlas, index, TEST_SHEETS);

  it("extracts clips by name and by number with exact pixels", () => {
    const topLeft = artwork.clip("named", "top", "left");
    expect(topLeft.width).toBe(2);
    expect(topLeft.height).toBe(2);
    expect(topLeft.data).toEqual(slicePixels(atlas, 1, 1, 2, 2));

    const bottomRight = artwork.clip("named", "bottom", "right");
    expect(bottomRight.data).toEqual(slicePixels(atlas, 3, 3, 2, 2));
    expect(artwork.clip("named", 1, 1)).toEqual(bottomRight);

    const frame = artwork.clip("frames", 1, 2);
    expect(frame.width).toBe(3);
    expect(frame.height).toBe(1);
    expect(frame.data).toEqual(slicePixels(atlas, 6, 5, 3, 1));
  });

  it("returns the same clip object on repeated calls", () => {
    const first = artwork.clip("named", "top", "right");
    const second = artwork.clip("named", "top", "right");
    expect(second).toBe(first);
  });

  it("reports row and column counts from the index", () => {
    expect(artwork.count("named", "rows")).toBe(2);
    expect(artwork.count("named", "columns")).toBe(2);
    expect(artwork.count("frames", "rows")).toBe(2);
    expect(artwork.count("frames", "columns")).toBe(3);
  });

  it("throws an Error for unknown sheets, names or out-of-range indices", () => {
    expect(() => artwork.clip("title", "one", "one")).toThrow(Error);
    expect(() => artwork.count("title", "rows")).toThrow(Error);
    expect(() => artwork.clip("named", "missing", "left")).toThrow(Error);
    expect(() => artwork.clip("named", "top", "missing")).toThrow(Error);
    expect(() => artwork.clip("named", -1, 0)).toThrow(Error);
    expect(() => artwork.clip("named", 2, 0)).toThrow(Error);
    expect(() => artwork.clip("named", 0, -1)).toThrow(Error);
    expect(() => artwork.clip("named", 0, 2)).toThrow(Error);
    expect(() => artwork.clip("frames", 0.5, 0)).toThrow(Error);
  });
});
