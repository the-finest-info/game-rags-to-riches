import type { Sheet, SheetName, Size } from "./sheets";

/** Red, green, blue and alpha of each pixel, row by row. */
export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** Where the clips of each sheet lie in artwork.png. */
export type ArtworkIndex<Name extends string = SheetName> = Readonly<
  Record<Name, SheetPlace>
>;

export interface SheetPlace {
  /** The upper left corner. */
  readonly x: number;
  readonly y: number;
  readonly cell: Size;
  readonly columns: number;
  readonly rows: number;
}

export interface Artwork<Name extends string = SheetName> {
  /** The same object each time; throws an Error if there is no such clip. */
  clip(sheet: Name, row: string | number, column: string | number): Picture;
  count(sheet: Name, what: "rows" | "columns"): number;
}

/** Finds the clips in artwork.png. The title picture is not in it. */
export function createArtwork<Name extends string>(
  picture: Picture,
  index: Readonly<Partial<Record<Name, SheetPlace>>>,
  sheets: Readonly<Record<Name, Sheet>>,
): Artwork<Name> {
  const clips = new Map<string, Picture>();

  const placeOf = (sheet: Name): SheetPlace => {
    const place = index[sheet];
    if (!place) {
      throw new Error(`the artwork has no sheet "${sheet}"`);
    }
    return place;
  };

  const numberOf = (
    sheet: Name,
    what: "rows" | "columns",
    clip: string | number,
  ): number => {
    const names = sheets[sheet][what];
    const number =
      typeof clip === "number"
        ? clip
        : Array.isArray(names)
          ? names.indexOf(clip)
          : -1;
    if (
      !Number.isInteger(number) ||
      number < 0 ||
      number >= placeOf(sheet)[what]
    ) {
      throw new Error(`the ${what} of the sheet "${sheet}" have no "${clip}"`);
    }
    return number;
  };

  return {
    clip(sheet, row, column) {
      const { x, y, cell } = placeOf(sheet);
      const [down, across] = [
        numberOf(sheet, "rows", row),
        numberOf(sheet, "columns", column),
      ];
      const key = `${sheet} ${down} ${across}`;
      let clip = clips.get(key);
      if (!clip) {
        clip = cut(
          picture,
          x + across * cell.width,
          y + down * cell.height,
          cell,
        );
        clips.set(key, clip);
      }
      return clip;
    },
    count: (sheet, what) => placeOf(sheet)[what],
  };
}

/** The part of a picture with its upper left corner at x and y. */
export function cut(
  picture: Picture,
  x: number,
  y: number,
  { width, height }: Size,
): Picture {
  const data = new Uint8ClampedArray(4 * width * height);
  for (let row = 0; row < height; row++) {
    const start = 4 * ((y + row) * picture.width + x);
    data.set(picture.data.subarray(start, start + 4 * width), 4 * row * width);
  }
  return { width, height, data };
}
