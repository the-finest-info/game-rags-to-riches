import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "../assets/artwork";
import type { SheetName } from "../assets/sheets";
import {
  composeFigure,
  createFigures,
  frameAt,
  type Layer,
  type Pose,
  STRIDE,
} from "./figure";

type Rgba = readonly [number, number, number, number];

function makePicture(
  width: number,
  height: number,
  fill: (x: number, y: number) => Rgba,
): Picture {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(fill(x, y), 4 * (y * width + x));
    }
  }
  return { width, height, data };
}

function fakeArtwork(
  sheets: Readonly<Partial<Record<SheetName, readonly (readonly Picture[])[]>>>,
  nightColumns: readonly [Rgba, Rgba][],
): Artwork {
  return {
    count(sheet, what) {
      if (sheet === "colours/night") {
        return what === "rows" ? 2 : nightColumns.length;
      }
      const grid = sheets[sheet];
      if (!grid) {
        throw new Error(`no sheet ${sheet}`);
      }
      return what === "rows" ? grid.length : grid[0].length;
    },
    clip(sheet, row, column) {
      if (sheet === "colours/night") {
        const r = row === "day" || row === 0 ? 0 : 1;
        const c = typeof column === "number" ? column : 0;
        return {
          width: 1,
          height: 1,
          data: Uint8ClampedArray.from(nightColumns[c][r]),
        };
      }
      const grid = sheets[sheet];
      if (!grid) {
        throw new Error(`no sheet ${sheet}`);
      }
      const r =
        typeof row === "number"
          ? row
          : row === "one" || row === "unkempt"
            ? 0
            : row === "shaven"
              ? 1
              : -1;
      const c =
        typeof column === "number"
          ? column
          : ["stand", "halfBent", "bent", "back"].indexOf(column);
      const found = grid[r]?.[c];
      if (!found) {
        throw new Error(`no clip ${sheet} ${row} ${column}`);
      }
      return found;
    },
  };
}

function pixelAt(picture: Picture, x: number, y: number): Rgba {
  const i = 4 * (y * picture.width + x);
  return [
    picture.data[i],
    picture.data[i + 1],
    picture.data[i + 2],
    picture.data[i + 3],
  ];
}

const NIGHT: readonly [Rgba, Rgba][] = [
  [
    [255, 255, 255, 255],
    [77, 87, 140, 255], // moon
  ],
  [
    [255, 255, 255, 255],
    [179, 179, 204, 255], // lantern
  ],
  [
    [200, 100, 50, 255],
    [10, 20, 30, 255], // exception
  ],
];

describe("composeFigure", () => {
  const body = makePicture(4, 5, (x) =>
    x === 1 ? [100, 120, 140, 255] : [0, 0, 0, 0],
  );
  const hair = makePicture(4, 5, (x, y) =>
    x === 1 && y === 0
      ? [200, 100, 50, 255]
      : x === 2 && y === 0
        ? [10, 20, 30, 255]
        : [0, 0, 0, 0],
  );
  const walk0 = makePicture(4, 5, (x, y) =>
    x === 0 && y === 4 ? [50, 60, 70, 255] : [0, 0, 0, 0],
  );
  const walk1 = makePicture(4, 5, (x, y) =>
    x === 3 && y === 4 ? [80, 90, 100, 255] : [0, 0, 0, 0],
  );
  const artwork = fakeArtwork(
    {
      "character/body": [[body, body, body, body]],
      "character/hair": [[hair, hair, hair, hair]],
      "character/walk": [[walk0, walk1]],
      "character/walk-hair": [[hair]], // single column reused for every frame
    },
    NIGHT,
  );

  it("layers clips from back to front without mutating the source clips", () => {
    const layers: readonly Layer[] = [
      { sheet: "character/body", row: "one" },
      { sheet: "character/hair", row: "unkempt" },
    ];
    const result = composeFigure(artwork, layers, {
      frame: "stand",
      isMirrored: false,
      tallerPixels: 0,
      lean: 0,
      isDay: true,
    });
    expect([result.width, result.height]).toEqual([4, 5]);
    // Hair covers body at (1, 0) and adds (2, 0); body shows at (1, 1..4).
    expect(pixelAt(result, 1, 0)).toEqual([200, 100, 50, 255]);
    expect(pixelAt(result, 2, 0)).toEqual([10, 20, 30, 255]);
    expect(pixelAt(result, 1, 1)).toEqual([100, 120, 140, 255]);
    expect(pixelAt(result, 0, 0)).toEqual([0, 0, 0, 0]);
  });

  it("mirrors horizontally", () => {
    const layers: readonly Layer[] = [
      { sheet: "character/body", row: "one" },
      { sheet: "character/hair", row: "unkempt" },
    ];
    const result = composeFigure(artwork, layers, {
      frame: "stand",
      isMirrored: true,
      tallerPixels: 0,
      lean: 0,
      isDay: true,
    });
    expect([result.width, result.height]).toEqual([4, 5]);
    // Column 1 -> 2, column 2 -> 1.
    expect(pixelAt(result, 2, 0)).toEqual([200, 100, 50, 255]);
    expect(pixelAt(result, 1, 0)).toEqual([10, 20, 30, 255]);
    expect(pixelAt(result, 2, 4)).toEqual([100, 120, 140, 255]);
    expect(pixelAt(result, 1, 4)).toEqual([0, 0, 0, 0]);
  });

  it("leans in equal steps from 0 at the bottom to lean at the top, widening without clipping", () => {
    // 5 rows: fractions 1, 0.75, 0.5, 0.25, 0.
    // With lean = 2: 2, 1.5->2, 1, 0.5->1, 0 (half away from 0).
    // With lean = -2: -2, -1.5->-2, -1, -0.5->-1, 0.
    const edge = makePicture(4, 5, (x) =>
      x === 0 || x === 3 ? [10, 20, 30, 255] : [0, 0, 0, 0],
    );
    const edgeArt = fakeArtwork({ "character/body": [[edge]] }, NIGHT);
    const layers: readonly Layer[] = [{ sheet: "character/body", row: 0 }];

    for (const [lean, expectedShifts] of [
      [2, [2, 2, 1, 1, 0]],
      [-2, [-2, -2, -1, -1, 0]],
    ] as const) {
      const result = composeFigure(edgeArt, layers, {
        frame: 0,
        isMirrored: false,
        tallerPixels: 0,
        lean,
        isDay: true,
      });
      const pad = Math.abs(lean);
      expect([result.width, result.height]).toEqual([4 + 2 * pad, 5]);
      for (let y = 0; y < 5; y++) {
        const shift = expectedShifts[y];
        expect(pixelAt(result, 0 + pad + shift, y)).toEqual([10, 20, 30, 255]);
        expect(pixelAt(result, 3 + pad + shift, y)).toEqual([10, 20, 30, 255]);
      }
    }
  });

  it("applies mirroring, lean and night (using the first layer's light) together", () => {
    const layers: readonly Layer[] = [
      { sheet: "character/body", row: "one" },
      { sheet: "character/hair", row: "unkempt" },
    ];
    const pose: Pose = {
      frame: "stand",
      isMirrored: true,
      tallerPixels: 0,
      lean: -2,
      isDay: false,
    };
    const result = composeFigure(artwork, layers, pose);
    expect([result.width, result.height]).toEqual([8, 5]);
    // At y = 0: hair (200,100,50) was at x = 1 -> mirrored to x = 2 -> +2 pad -2 lean = x = 2.
    // (200,100,50) is an exception in NIGHT -> (10,20,30).
    expect(pixelAt(result, 2, 0)).toEqual([10, 20, 30, 255]);
    // At y = 4: body (100,120,140) was at x = 1 -> mirrored to x = 2 -> +2 pad +0 lean = x = 4.
    // Lantern light (179,179,204): round(100*179/255)=70, round(120*179/255)=84, round(140*204/255)=112.
    expect(pixelAt(result, 4, 4)).toEqual([70, 84, 112, 255]);
  });

  it("reuses column 0 for a single-column layer when another layer has several frames", () => {
    const layers: readonly Layer[] = [
      { sheet: "character/walk", row: "one" },
      { sheet: "character/walk-hair", row: "unkempt" },
    ];
    const frame1 = composeFigure(artwork, layers, {
      frame: 1,
      isMirrored: false,
      tallerPixels: 0,
      lean: 0,
      isDay: true,
    });
    // walk1 has (3, 4), walk-hair (single column) has (1, 0).
    expect(pixelAt(frame1, 3, 4)).toEqual([80, 90, 100, 255]);
    expect(pixelAt(frame1, 1, 0)).toEqual([200, 100, 50, 255]);
  });

  it("throws when a clip is missing", () => {
    expect(() =>
      composeFigure(artwork, [{ sheet: "character/body", row: "one" }], {
        frame: "missing",
        isMirrored: false,
        tallerPixels: 0,
        lean: 0,
        isDay: true,
      }),
    ).toThrow(Error);
  });
});

describe("frameAt", () => {
  const counts = (map: Readonly<Partial<Record<SheetName, number>>>) => ({
    count(sheet: SheetName) {
      return map[sheet] ?? 1;
    },
  });

  it("cycles every STRIDE pixels for one, two and three columns", () => {
    expect(STRIDE).toBe(8);
    const one = counts({ "enemies/robber": 1 });
    expect(
      [0, 7, 8, 16, 25].map((x) => frameAt(one, ["enemies/robber"], x)),
    ).toEqual([0, 0, 0, 0, 0]);

    const two = counts({ "enemies/robber": 2 });
    expect(
      [0, 7.9, 8, 15.9, 16, 24].map((x) => frameAt(two, ["enemies/robber"], x)),
    ).toEqual([0, 0, 1, 1, 0, 1]);

    const three = counts({ "character/walk": 3, "character/walk-hair": 1 });
    expect(
      [0, 7, 8, 16, 24, 32].map((x) =>
        frameAt(three, ["character/walk", "character/walk-hair"], x),
      ),
    ).toEqual([0, 0, 1, 2, 0, 1]);
  });
});

describe("createFigures", () => {
  const clip = makePicture(2, 2, () => [10, 20, 30, 255]);
  const artwork = fakeArtwork(
    { "character/body": [[clip, clip, clip, clip]] },
    NIGHT,
  );
  const pose: Pose = {
    frame: "stand",
    isMirrored: false,
    tallerPixels: 0,
    lean: 0,
    isDay: true,
  };

  it("returns the same object for equal layers and pose, keeps used ones, and forgets after two unused cycles", () => {
    const figures = createFigures(artwork);
    const first = figures.picture([{ sheet: "character/body", row: "one" }], {
      ...pose,
    });
    expect(
      figures.picture([{ sheet: "character/body", row: "one" }], { ...pose }),
    ).toBe(first);

    // Kept across forgetUnused when asked for in between.
    figures.forgetUnused();
    expect(
      figures.picture([{ sheet: "character/body", row: "one" }], { ...pose }),
    ).toBe(first);
    figures.forgetUnused();
    expect(
      figures.picture([{ sheet: "character/body", row: "one" }], { ...pose }),
    ).toBe(first);

    // Two calls of forgetUnused without a request drop it from the cache.
    figures.forgetUnused();
    figures.forgetUnused();
    const rebuilt = figures.picture([{ sheet: "character/body", row: "one" }], {
      ...pose,
    });
    expect(rebuilt).not.toBe(first);
    expect(rebuilt).toEqual(first);
  });
});
