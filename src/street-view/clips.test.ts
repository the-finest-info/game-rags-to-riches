import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "../assets/artwork";
import type { SheetName } from "../assets/sheets";
import { createClips } from "./clips";

type Rgba = readonly [number, number, number, number];

function makePicture(
  width: number,
  height: number,
  pixelAt: (x: number, y: number) => Rgba,
): Picture {
  const data = new Uint8ClampedArray(4 * width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(pixelAt(x, y), 4 * (y * width + x));
    }
  }
  return { width, height, data };
}

function rgbaAt(picture: Picture, x: number, y: number): Rgba {
  const i = 4 * (y * picture.width + x);
  return [
    picture.data[i],
    picture.data[i + 1],
    picture.data[i + 2],
    picture.data[i + 3],
  ];
}

const MOON: readonly [number, number, number] = [76, 87, 140];
const LANTERN: readonly [number, number, number] = [179, 179, 204];
const EXCEPTION_DAY: readonly [number, number, number] = [200, 150, 100];
const EXCEPTION_NIGHT: readonly [number, number, number] = [180, 160, 120];

function expectedNight(
  [red, green, blue, alpha]: Rgba,
  light: "moon" | "lantern" | "none",
): Rgba {
  if (alpha === 0 || light === "none") {
    return [red, green, blue, alpha];
  }
  if (
    red === EXCEPTION_DAY[0] &&
    green === EXCEPTION_DAY[1] &&
    blue === EXCEPTION_DAY[2]
  ) {
    return [...EXCEPTION_NIGHT, alpha];
  }
  const factors = light === "moon" ? MOON : LANTERN;
  return [
    Math.round((red * factors[0]) / 255),
    Math.round((green * factors[1]) / 255),
    Math.round((blue * factors[2]) / 255),
    alpha,
  ];
}

function makeFakeArtwork() {
  const nightColumns: readonly (readonly [Rgba, Rgba])[] = [
    [
      [255, 255, 255, 255],
      [...MOON, 255],
    ],
    [
      [255, 255, 255, 255],
      [...LANTERN, 255],
    ],
    [
      [...EXCEPTION_DAY, 255],
      [...EXCEPTION_NIGHT, 255],
    ],
  ];

  // A 4 x 3 tile with distinct pixels, one transparent pixel and one night exception.
  const pavement = makePicture(4, 3, (x, y) => {
    if (x === 1 && y === 1) {
      return [0, 0, 0, 0];
    }
    if (x === 2 && y === 0) {
      return [...EXCEPTION_DAY, 255];
    }
    return [40 + x * 40, 60 + y * 50, 90 + x * 10 + y * 20, 255];
  });

  const doorClosed = makePicture(2, 2, (x, y) => [
    100 + x * 20,
    80 + y * 30,
    60,
    255,
  ]);
  const itemCoin = makePicture(2, 2, (x, y) =>
    x === 0 && y === 0 ? [0, 0, 0, 0] : [220 - x * 30, 180 - y * 20, 40, 255],
  );
  const titlePic = makePicture(2, 1, (x) => [10 + x * 50, 20, 30, 255]);

  // Nine 2 x 2 board clips; every clip and every pixel inside each clip is unique.
  const boardRows = ["top", "middle", "bottom"] as const;
  const boardCols = ["left", "middle", "right"] as const;
  const boardClips = new Map<string, Picture>();
  boardRows.forEach((rowName, r) => {
    boardCols.forEach((colName, c) => {
      const pic = makePicture(2, 2, (x, y) => {
        if (r === 1 && c === 1 && x === 1 && y === 1) {
          return [...EXCEPTION_DAY, 255];
        }
        return [
          20 + r * 70 + x * 15,
          30 + c * 70 + y * 15,
          50 + (r * 3 + c) * 20 + x * 5 + y * 10,
          255,
        ];
      });
      boardClips.set(`${rowName}:${colName}`, pic);
      boardClips.set(`${r}:${c}`, pic);
    });
  });

  const artwork: Artwork = {
    count(sheet, what) {
      if (sheet === "colours/night") {
        return what === "columns" ? nightColumns.length : 2;
      }
      if (sheet === "street/board") {
        return 3;
      }
      return 1;
    },
    clip(sheet, row, column) {
      if (sheet === "colours/night") {
        const col = Number(column);
        const r = row === "day" || row === 0 ? 0 : 1;
        return {
          width: 1,
          height: 1,
          data: Uint8ClampedArray.from(nightColumns[col][r]),
        };
      }
      if (sheet === "street/pavement") {
        return pavement;
      }
      if (sheet === "street/doors") {
        return doorClosed;
      }
      if (sheet === "street/items") {
        return itemCoin;
      }
      if (sheet === "title") {
        return titlePic;
      }
      if (sheet === "street/board") {
        const found = boardClips.get(`${row}:${column}`);
        if (found) {
          return found;
        }
      }
      throw new Error(`unexpected clip ${sheet} ${row} ${column}`);
    },
  };

  return {
    artwork,
    pavement,
    doorClosed,
    itemCoin,
    titlePic,
    boardClip: (r: number, c: number) => boardClips.get(`${r}:${c}`)!,
  };
}

describe("createClips", () => {
  it("returns clips by day and at night and caches the same object", () => {
    const { artwork, doorClosed, itemCoin, titlePic } = makeFakeArtwork();
    const day = createClips(artwork, true);
    const night = createClips(artwork, false);

    const dayDoor = day.clip("street/doors", 0, "closed");
    expect(dayDoor.data).toEqual(doorClosed.data);
    expect(day.clip("street/doors", 0, "closed")).toBe(dayDoor);

    const nightDoor = night.clip("street/doors", 0, "closed");
    expect(night.clip("street/doors", 0, "closed")).toBe(nightDoor);
    for (let y = 0; y < doorClosed.height; y++) {
      for (let x = 0; x < doorClosed.width; x++) {
        expect(rgbaAt(nightDoor, x, y)).toEqual(
          expectedNight(rgbaAt(doorClosed, x, y), "moon"),
        );
      }
    }

    const nightItem = night.clip("street/items", 0, "coin");
    for (let y = 0; y < itemCoin.height; y++) {
      for (let x = 0; x < itemCoin.width; x++) {
        expect(rgbaAt(nightItem, x, y)).toEqual(
          expectedNight(rgbaAt(itemCoin, x, y), "lantern"),
        );
      }
    }

    const nightTitle = night.clip("title", 0, 0);
    expect(nightTitle.data).toEqual(titlePic.data);
  });

  it("repeats a single-clip sheet for narrower, equal, exact-multiple and partial widths", () => {
    const { artwork, pavement } = makeFakeArtwork();
    const day = createClips(artwork, true);
    const night = createClips(artwork, false);

    for (const width of [2, 4, 8, 10]) {
      const picDay = day.repeated("street/pavement", width);
      expect(picDay.width).toBe(width);
      expect(picDay.height).toBe(pavement.height);
      expect(day.repeated("street/pavement", width)).toBe(picDay);

      const picNight = night.repeated("street/pavement", width);
      expect(night.repeated("street/pavement", width)).toBe(picNight);

      for (let y = 0; y < pavement.height; y++) {
        for (let x = 0; x < width; x++) {
          const source = rgbaAt(pavement, x % pavement.width, y);
          expect(rgbaAt(picDay, x, y)).toEqual(source);
          expect(rgbaAt(picNight, x, y)).toEqual(expectedNight(source, "moon"));
        }
      }
    }

    expect(day.repeated("street/pavement", 4)).not.toBe(
      day.repeated("street/pavement", 8),
    );
  });

  it.each([
    [4, 4],
    [5, 7],
    [12, 9],
  ])(
    "builds a %d x %d board by day and at night and caches it",
    (width, height) => {
      const { artwork, boardClip } = makeFakeArtwork();
      const day = createClips(artwork, true);
      const night = createClips(artwork, false);

      const picDay = day.board(width, height);
      expect(picDay.width).toBe(width);
      expect(picDay.height).toBe(height);
      expect(day.board(width, height)).toBe(picDay);
      expect(day.board(width + 1, height)).not.toBe(picDay);

      const picNight = night.board(width, height);
      expect(night.board(width, height)).toBe(picNight);

      for (let y = 0; y < height; y++) {
        const [rowIndex, srcY] =
          y < 2
            ? [0, y]
            : y >= height - 2
              ? [2, y - (height - 2)]
              : [1, (y - 2) % 2];
        for (let x = 0; x < width; x++) {
          const [colIndex, srcX] =
            x < 2
              ? [0, x]
              : x >= width - 2
                ? [2, x - (width - 2)]
                : [1, (x - 2) % 2];
          const expected = rgbaAt(boardClip(rowIndex, colIndex), srcX, srcY);
          expect(rgbaAt(picDay, x, y), `day ${x},${y}`).toEqual(expected);
          expect(rgbaAt(picNight, x, y), `night ${x},${y}`).toEqual(
            expectedNight(expected, "moon"),
          );
        }
      }
    },
  );
});
