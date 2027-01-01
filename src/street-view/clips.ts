import type { Artwork, Picture } from "../assets/artwork";
import { atNight } from "../assets/night";
import { type SheetName, SHEETS } from "../assets/sheets";

/**
 * The clips of the street by day or at night and what is put together from them (TS-3.4). Each picture is made
 * once: the same arguments always give the same object.
 */
export interface Clips {
  clip(
    sheet: SheetName,
    row: string | number,
    column: string | number,
  ): Picture;
  /** A sheet that is one clip, side by side from the left and cut off at the width; as high as the clip. */
  repeated(sheet: SheetName, width: number): Picture;
  /** A board from the nine clips of "street/board"; both sizes are at least 4. */
  board(width: number, height: number): Picture;
}

const BOARD = "street/board";

export function createClips(artwork: Artwork, isDay: boolean): Clips {
  const pictures = new Map<string, Picture>();
  const once = (key: string, make: () => Picture): Picture => {
    const picture = pictures.get(key) ?? make();
    pictures.set(key, picture);
    return picture;
  };

  const clip: Clips["clip"] = (sheet, row, column) =>
    once(`clip ${sheet} ${row} ${column}`, () => {
      const picture = artwork.clip(sheet, row, column);
      return isDay ? picture : atNight(picture, SHEETS[sheet].light, artwork);
    });

  return {
    clip,
    repeated: (sheet, width) =>
      once(`repeated ${sheet} ${width}`, () => {
        const tile = clip(sheet, 0, 0);
        const picture = emptyPicture(width, tile.height);
        for (let x = 0; x < width; x += tile.width) {
          put(picture, tile, x, 0);
        }
        return picture;
      }),
    board: (width, height) =>
      once(`board ${width} ${height}`, () => {
        const picture = emptyPicture(width, height);
        const part = clip(BOARD, "middle", "middle");
        const rows = placesOf("top", "bottom", height, part.height);
        const columns = placesOf("left", "right", width, part.width);
        for (const [row, y] of rows) {
          for (const [column, x] of columns) {
            put(picture, clip(BOARD, row, column), x, y);
          }
        }
        return picture;
      }),
  };
}

/** Where the parts of a board lie in one direction; the last part comes last and covers what reaches into it. */
function placesOf(
  first: string,
  last: string,
  size: number,
  part: number,
): readonly (readonly [name: string, at: number])[] {
  const places: [string, number][] = [[first, 0]];
  for (let at = part; at < size - part; at += part) {
    places.push(["middle", at]);
  }
  return [...places, [last, size - part]];
}

function emptyPicture(width: number, height: number): Picture {
  return { width, height, data: new Uint8ClampedArray(4 * width * height) };
}

/** Copies a picture into another one, which cuts it off at its right edge. */
function put(into: Picture, picture: Picture, x: number, y: number): void {
  const width = Math.min(picture.width, into.width - x);
  for (let row = 0; row < picture.height; row++) {
    const from = 4 * row * picture.width;
    into.data.set(
      picture.data.subarray(from, from + 4 * width),
      4 * ((y + row) * into.width + x),
    );
  }
}
