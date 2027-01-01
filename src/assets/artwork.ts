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
  throw new Error("not written yet");
}
