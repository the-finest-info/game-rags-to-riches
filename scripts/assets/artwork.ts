import { type Sheet, SHEETS } from "../../src/assets/sheets";

export interface Problem {
  /** Path below the folder, with / and with the ending, e.g. "street/items.png". */
  readonly file: string;
  /**
   * What is wrong. It contains the word in quotes for: "missing"; "not in the list"; "transparent" (half
   * transparent pixel); "profile"; "credits" (no entry for the file or not a complete one); "size"; "night"
   * (lighter than by day, or the first two columns are not white by day).
   */
  readonly text: string;
}

export interface Prepared {
  /** Empty if there are problems. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly problems: readonly Problem[];
}

/**
 * Checks the files of the sheets and makes artwork.png, artwork.json (an ArtworkIndex) and, if "title" is one of
 * the sheets, title.png, which is not in the other two. The checks of the night belong to the sheet
 * "colours/night", if it is one of the sheets.
 */
export function prepareArtwork(
  folder: string,
  sheets: Readonly<Record<string, Sheet>> = SHEETS,
): Prepared {
  throw new Error("not written yet");
}
