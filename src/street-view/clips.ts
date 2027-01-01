import type { Artwork, Picture } from "../assets/artwork";
import type { SheetName } from "../assets/sheets";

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

export function createClips(artwork: Artwork, isDay: boolean): Clips {
  throw new Error(`not written yet ${artwork} ${isDay}`);
}
