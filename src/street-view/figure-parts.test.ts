import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "../assets/artwork";
import type { SheetName } from "../assets/sheets";
import { TEST_KEYS } from "../testing/art-folder";
import {
  composeFigure,
  createFigures,
  type Layer,
  type Pose,
  STRETCH_ROWS,
  variantOf,
} from "./figure";

type Rgba = readonly [number, number, number, number];

const CELL_W = 4;
const CELL_H = 40;

const KEY = {
  erase: [...TEST_KEYS[0], 255] as Rgba,
  skin: [...TEST_KEYS[1], 255] as Rgba,
  skinShade: [...TEST_KEYS[2], 255] as Rgba,
  hair: [...TEST_KEYS[3], 255] as Rgba,
  hairShade: [...TEST_KEYS[4], 255] as Rgba,
  top: [...TEST_KEYS[5], 255] as Rgba,
  topShade: [...TEST_KEYS[6], 255] as Rgba,
  bottom: [...TEST_KEYS[7], 255] as Rgba,
  bottomShade: [...TEST_KEYS[8], 255] as Rgba,
} as const;

const KEY_COLS = [
  "erase",
  "skin",
  "skinShade",
  "hair",
  "hairShade",
  "top",
  "topShade",
  "bottom",
  "bottomShade",
] as const;

const CLEAR: Rgba = [0, 0, 0, 0];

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

function pixelAt(picture: Picture, x: number, y: number): Rgba {
  const i = 4 * (y * picture.width + x);
  return [
    picture.data[i],
    picture.data[i + 1],
    picture.data[i + 2],
    picture.data[i + 3],
  ];
}

function px(colour: Rgba): Picture {
  return { width: 1, height: 1, data: Uint8ClampedArray.from(colour) };
}

const NIGHT_COLS: readonly [Rgba, Rgba][] = [
  [
    [255, 255, 255, 255],
    [77, 87, 140, 255],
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

const COLOUR_SHEETS: Readonly<
  Partial<Record<SheetName, readonly [Rgba, Rgba][]>>
> = {
  "colours/skins": [
    [
      [220, 170, 130, 255],
      [180, 130, 90, 255],
    ],
    [
      [140, 90, 60, 255],
      [100, 60, 40, 255],
    ],
  ],
  "colours/hairs": [
    [
      [60, 40, 20, 255],
      [30, 20, 10, 255],
    ],
  ],
  "colours/clothes": [
    [
      [200, 100, 50, 255],
      [150, 75, 35, 255],
    ],
    [
      [80, 180, 90, 255],
      [50, 120, 60, 255],
    ],
  ],
  "colours/loud-clothes": [
    [
      [240, 60, 160, 255],
      [180, 40, 120, 255],
    ],
  ],
};

function fakeArtwork(
  sheets: Readonly<Partial<Record<SheetName, readonly (readonly Picture[])[]>>>,
): Artwork {
  return {
    count(sheet, what) {
      if (sheet === "colours/night") {
        return what === "rows" ? 2 : NIGHT_COLS.length;
      }
      if (sheet === "colours/keys") {
        return what === "rows" ? 1 : KEY_COLS.length;
      }
      const colours = COLOUR_SHEETS[sheet];
      if (colours) {
        return what === "rows" ? colours.length : 2;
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
        return px(NIGHT_COLS[c][r]);
      }
      if (sheet === "colours/keys") {
        const c =
          typeof column === "number"
            ? column
            : KEY_COLS.indexOf(column as (typeof KEY_COLS)[number]);
        return px([...TEST_KEYS[c], 255]);
      }
      const colours = COLOUR_SHEETS[sheet];
      if (colours) {
        const r = typeof row === "number" ? row : 0;
        const c =
          typeof column === "number" ? column : column === "light" ? 0 : 1;
        return px(colours[r][c]);
      }
      const grid = sheets[sheet];
      if (!grid) {
        throw new Error(`no sheet ${sheet}`);
      }
      const r =
        typeof row === "number"
          ? row
          : row === "woman" || row === "one"
            ? 0
            : row === "man"
              ? 1
              : -1;
      const c =
        typeof column === "number" ? column : column === "stand" ? 0 : -1;
      const found = grid[r]?.[c];
      if (!found) {
        throw new Error(`no clip ${sheet} ${row} ${column}`);
      }
      return found;
    },
  };
}

describe("variantOf", () => {
  const counts = (rows: number) => ({
    count: () => rows,
  });

  it("maps 0 and values just below 1 to the first and last variant", () => {
    expect(variantOf(counts(1), "people/hair", 0)).toBe(0);
    expect(variantOf(counts(1), "people/hair", 0.9999)).toBe(0);

    expect(variantOf(counts(4), "people/hair", 0)).toBe(0);
    expect(variantOf(counts(4), "people/hair", 0.2499)).toBe(0);
    expect(variantOf(counts(4), "people/hair", 0.25)).toBe(1);
    expect(variantOf(counts(4), "people/hair", 0.5)).toBe(2);
    expect(variantOf(counts(4), "people/hair", 0.75)).toBe(3);
    expect(variantOf(counts(4), "people/hair", 0.9999)).toBe(3);
  });
});

describe("composeFigure with key colours, erase and height", () => {
  const basePose: Pose = {
    frame: 0,
    isMirrored: false,
    tallerPixels: 0,
    lean: 0,
    isDay: true,
  };

  it("replaces key colours and their shades and throws when a replacement is missing", () => {
    const outfit = makePicture(CELL_W, CELL_H, (x, y) => {
      if (y === 0 && x === 0) return KEY.skin;
      if (y === 0 && x === 1) return KEY.skinShade;
      if (y === 1 && x === 0) return KEY.top;
      if (y === 1 && x === 1) return KEY.topShade;
      if (y === 2 && x === 0) return KEY.bottom;
      if (y === 2 && x === 1) return KEY.bottomShade;
      if (y === 3 && x === 0) return [42, 43, 44, 255]; // fixed colour
      return CLEAR;
    });
    const artwork = fakeArtwork({ "people/outfits/casual-man": [[outfit]] });
    const layers: readonly Layer[] = [
      {
        sheet: "people/outfits/casual-man",
        row: 0,
        colours: {
          skin: ["colours/skins", 0],
          top: ["colours/clothes", 0],
          bottom: ["colours/loud-clothes", 0],
        },
      },
    ];
    const result = composeFigure(artwork, layers, basePose);
    expect(pixelAt(result, 0, 0)).toEqual(
      COLOUR_SHEETS["colours/skins"]![0][0],
    );
    expect(pixelAt(result, 1, 0)).toEqual(
      COLOUR_SHEETS["colours/skins"]![0][1],
    );
    expect(pixelAt(result, 0, 1)).toEqual(
      COLOUR_SHEETS["colours/clothes"]![0][0],
    );
    expect(pixelAt(result, 1, 1)).toEqual(
      COLOUR_SHEETS["colours/clothes"]![0][1],
    );
    expect(pixelAt(result, 0, 2)).toEqual(
      COLOUR_SHEETS["colours/loud-clothes"]![0][0],
    );
    expect(pixelAt(result, 1, 2)).toEqual(
      COLOUR_SHEETS["colours/loud-clothes"]![0][1],
    );
    expect(pixelAt(result, 0, 3)).toEqual([42, 43, 44, 255]);

    // Missing replacement for bottom throws an Error.
    expect(() =>
      composeFigure(
        artwork,
        [
          {
            sheet: "people/outfits/casual-man",
            row: 0,
            colours: {
              skin: ["colours/skins", 0],
              top: ["colours/clothes", 0],
            },
          },
        ],
        basePose,
      ),
    ).toThrow(Error);
  });

  it("lets two layers replace the same key colour differently", () => {
    const back = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && (x === 0 || x === 1) ? KEY.top : CLEAR,
    );
    const front = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && x === 1 ? KEY.top : CLEAR,
    );
    const artwork = fakeArtwork({
      "people/outfits/casual-woman": [[back]],
      "people/outfits/casual-man": [[front]],
    });
    const result = composeFigure(
      artwork,
      [
        {
          sheet: "people/outfits/casual-woman",
          row: 0,
          colours: { top: ["colours/clothes", 0] },
        },
        {
          sheet: "people/outfits/casual-man",
          row: 0,
          colours: { top: ["colours/clothes", 1] },
        },
      ],
      basePose,
    );
    expect(pixelAt(result, 0, 0)).toEqual(
      COLOUR_SHEETS["colours/clothes"]![0][0],
    );
    expect(pixelAt(result, 1, 0)).toEqual(
      COLOUR_SHEETS["colours/clothes"]![1][0],
    );
  });

  it("erases through several layers and lets a later layer paint over the erased pixel", () => {
    const outfit = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && x < 3 ? [10, 20, 30, 255] : CLEAR,
    );
    const hair = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && x < 3 ? KEY.hair : CLEAR,
    );
    const hat = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && (x === 0 || x === 1) ? KEY.erase : CLEAR,
    );
    const helmet = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && x === 1 ? [240, 200, 40, 255] : CLEAR,
    );
    const artwork = fakeArtwork({
      "people/outfits/casual-man": [[outfit]],
      "people/hair": [[hair]],
      "people/woollen-hats": [[hat]],
      "people/helmets": [[helmet]],
    });
    const result = composeFigure(
      artwork,
      [
        { sheet: "people/outfits/casual-man", row: 0 },
        {
          sheet: "people/hair",
          row: 0,
          colours: { hair: ["colours/hairs", 0] },
        },
        { sheet: "people/woollen-hats", row: 0 },
        { sheet: "people/helmets", row: 0 },
      ],
      basePose,
    );
    expect(pixelAt(result, 0, 0)).toEqual(CLEAR);
    expect(pixelAt(result, 1, 0)).toEqual([240, 200, 40, 255]);
    expect(pixelAt(result, 2, 0)).toEqual(
      COLOUR_SHEETS["colours/hairs"]![0][0],
    );
  });

  it("leaves pixels matching key colours unchanged in a sheet without keys", () => {
    const body = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && x === 0 ? KEY.skin : y === 0 && x === 1 ? KEY.erase : CLEAR,
    );
    const artwork = fakeArtwork({ "character/body": [[body]] });
    const result = composeFigure(
      artwork,
      [{ sheet: "character/body", row: "one" }],
      { ...basePose, frame: "stand" },
    );
    expect(pixelAt(result, 0, 0)).toEqual(KEY.skin);
    expect(pixelAt(result, 1, 0)).toEqual(KEY.erase);
  });

  it.each([-4, -3, -2, -1, 0, 1, 2, 3, 4])(
    "adjusts height by %i pixels at STRETCH_ROWS",
    (tallerPixels) => {
      expect(STRETCH_ROWS).toEqual({ body: 20, legs: 34 });
      const striped = makePicture(CELL_W, CELL_H, (_, y) => [
        y * 5,
        100,
        150,
        255,
      ]);
      const artwork = fakeArtwork({ "character/body": [[striped]] });
      const result = composeFigure(
        artwork,
        [{ sheet: "character/body", row: "one" }],
        { ...basePose, frame: "stand", tallerPixels },
      );

      const bodyDelta = Math.trunc(tallerPixels / 2);
      const legsDelta = tallerPixels - bodyDelta;
      const expectedRows: number[] = [];
      for (let y = 0; y < CELL_H; y++) {
        if (bodyDelta < 0 && y >= 20 && y < 20 - bodyDelta) continue;
        if (legsDelta < 0 && y >= 34 && y < 34 - legsDelta) continue;
        expectedRows.push(y);
        if (bodyDelta > 0 && y === 20) {
          for (let k = 0; k < bodyDelta; k++) expectedRows.push(y);
        }
        if (legsDelta > 0 && y === 34) {
          for (let k = 0; k < legsDelta; k++) expectedRows.push(y);
        }
      }

      expect(result.width).toBe(CELL_W);
      expect(result.height).toBe(CELL_H + tallerPixels);
      expect(expectedRows).toHaveLength(result.height);
      for (let y = 0; y < result.height; y++) {
        expect(pixelAt(result, 0, y), `row ${y}`).toEqual([
          expectedRows[y] * 5,
          100,
          150,
          255,
        ]);
      }
    },
  );

  it("applies key colours, erase, height, mirroring, lean and night together", () => {
    const outfit = makePicture(CELL_W, CELL_H, (x, y) => {
      if (y === 0 && x === 1) return KEY.top; // exception colour (200,100,50) -> night (10,20,30)
      if (y === 20 && x === 0) return KEY.skin; // body stretch row, repeated when tallerPixels = 2
      if (y === 39 && x === 2) return [100, 120, 140, 255]; // bottom row, lean shift 0
      return CLEAR;
    });
    const hat = makePicture(CELL_W, CELL_H, (x, y) =>
      y === 0 && x === 0 ? KEY.erase : CLEAR,
    );
    const artwork = fakeArtwork({
      "people/outfits/casual-man": [[outfit]],
      "people/woollen-hats": [[hat]],
    });
    const result = composeFigure(
      artwork,
      [
        {
          sheet: "people/outfits/casual-man",
          row: 0,
          colours: {
            skin: ["colours/skins", 0],
            top: ["colours/clothes", 0],
          },
        },
        { sheet: "people/woollen-hats", row: 0 },
      ],
      {
        frame: 0,
        isMirrored: true,
        tallerPixels: 2,
        lean: -2,
        isDay: false,
      },
    );

    // Height: 40 + 2 = 42. Width: 4 + 2 * 2 = 8.
    expect([result.width, result.height]).toEqual([8, 42]);
    // y = 0: x = 1 mirrored -> 2, +2 pad -2 lean = 2; exception colour -> [10,20,30,255].
    expect(pixelAt(result, 2, 0)).toEqual([10, 20, 30, 255]);
    // y = 41 (last row): x = 2 mirrored -> 1, +2 pad +0 lean = 3; lantern (179,179,204):
    // round(100*179/255)=70, round(120*179/255)=84, round(140*204/255)=112.
    expect(pixelAt(result, 3, 41)).toEqual([70, 84, 112, 255]);
    // y = 20 and y = 21 both have the repeated skin row (220,170,130) at lantern light:
    // round(220*179/255)=154, round(170*179/255)=119, round(130*204/255)=104.
    const shift20 = -Math.round((2 * (41 - 20)) / 41);
    const shift21 = -Math.round((2 * (41 - 21)) / 41);
    // x = 0 mirrored -> 3, +2 pad + shift.
    expect(pixelAt(result, 3 + 2 + shift20, 20)).toEqual([154, 119, 104, 255]);
    expect(pixelAt(result, 3 + 2 + shift21, 21)).toEqual([154, 119, 104, 255]);
  });
});

describe("createFigures with colours and height", () => {
  const head = makePicture(CELL_W, CELL_H, (x, y) =>
    y === 0 && x === 0 ? KEY.skin : CLEAR,
  );
  const artwork = fakeArtwork({ "people/heads": [[head]] });

  it("caches separately by colours and tallerPixels", () => {
    const figures = createFigures(artwork);
    const basePose: Pose = {
      frame: 0,
      isMirrored: false,
      tallerPixels: 0,
      lean: 0,
      isDay: true,
    };
    const skin0: readonly Layer[] = [
      {
        sheet: "people/heads",
        row: "woman",
        colours: { skin: ["colours/skins", 0] },
      },
    ];
    const skin1: readonly Layer[] = [
      {
        sheet: "people/heads",
        row: "woman",
        colours: { skin: ["colours/skins", 1] },
      },
    ];

    const a = figures.picture(skin0, basePose);
    const aAgain = figures.picture(skin0, { ...basePose });
    const b = figures.picture(skin1, basePose);
    const c = figures.picture(skin0, { ...basePose, tallerPixels: 2 });

    expect(aAgain).toBe(a);
    expect(b).not.toBe(a);
    expect(b).not.toEqual(a);
    expect(c).not.toBe(a);
    expect(c.height).toBe(CELL_H + 2);
  });
});
