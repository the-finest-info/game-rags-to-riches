import type { Artwork, Picture } from "../assets/artwork";
import type { SheetName } from "../assets/sheets";

/** A part of a figure; the first one lies at the back. */
export interface Layer {
  readonly sheet: SheetName;
  readonly row: string | number;
}

export interface Pose {
  /** The column of each layer; a sheet with a single column uses that one instead. */
  readonly frame: string | number;
  readonly isMirrored: boolean;
  /** How far the first row is moved, to the left if negative; the last row stays. */
  readonly lean: number;
  readonly isDay: boolean;
}

/** Way in pixels after which a walking figure changes its position. */
export const STRIDE = 8;

/** The position of a walking figure at a place on the line; the sheet with the most columns counts. */
export function frameAt(
  artwork: Pick<Artwork, "count">,
  sheets: readonly SheetName[],
  x: number,
): number {
  throw new Error("not written yet");
}

/**
 * Puts a figure together (TS-3.3). Key colours and height come with US-11.3. The result is as high as the cell
 * and 2 * |lean| pixels wider. At night it has the light of the sheet of the first layer.
 */
export function composeFigure(
  artwork: Artwork,
  layers: readonly Layer[],
  pose: Pose,
): Picture {
  throw new Error("not written yet");
}

/** The figures that are seen; each is composed only once as long as it is needed. */
export interface Figures {
  /** The same object for the same layers and pose, until it is forgotten. */
  picture(layers: readonly Layer[], pose: Pose): Picture;
  /** Called after each picture of the street: forgets what was not asked for since the last call. */
  forgetUnused(): void;
}

export function createFigures(artwork: Artwork): Figures {
  throw new Error("not written yet");
}
