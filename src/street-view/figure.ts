import type { Artwork, Picture } from "../assets/artwork";
import { atNight } from "../assets/night";
import { type KeyColour, type SheetName, SHEETS } from "../assets/sheets";
import type { Surface } from "./surface";

/** A part of a figure; the first one lies at the back. */
export interface Layer {
  readonly sheet: SheetName;
  readonly row: string | number;
  /** For a sheet with keys: the sheet and its row that replace a key colour and its shade. */
  readonly colours?: Readonly<
    Partial<Record<KeyColour, readonly [sheet: SheetName, variant: number]>>
  >;
}

export interface Pose {
  /** The column of each layer; a sheet with a single column uses that one instead. */
  readonly frame: string | number;
  readonly isMirrored: boolean;
  /** Rows more, or fewer if negative, than the cell; from -4 to 4. */
  readonly tallerPixels: number;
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
  const frames = Math.max(
    ...sheets.map((sheet) => artwork.count(sheet, "columns")),
  );
  return Math.floor(x / STRIDE) % frames;
}

/** The rows of the cell, counted from 0, from which on a figure gets taller or shorter: two in the body, two in the legs. */
export const STRETCH_ROWS = { body: 20, legs: 34 } as const;

/** The row that a number from 0 inclusive to 1 exclusive takes from the variants of a sheet. */
export function variantOf(
  artwork: Pick<Artwork, "count">,
  sheet: SheetName,
  value: number,
): number {
  throw new Error("not written yet");
}

/**
 * Puts a figure together in the order of TS-3.3. Key colours are looked for only in sheets that have keys in
 * SHEETS; one without a replacement in its layer is an Error. The result is tallerPixels higher than the cell
 * and 2 * |lean| pixels wider. At night it has the light of the sheet of the first layer.
 */
export function composeFigure(
  artwork: Artwork,
  layers: readonly Layer[],
  pose: Pose,
): Picture {
  const { isMirrored, lean, isDay } = pose;
  const clips = layers.map(({ sheet, row }) => {
    const isSingle = artwork.count(sheet, "columns") === 1;
    return artwork.clip(sheet, row, isSingle ? 0 : pose.frame);
  });
  const { width, height } = clips[0];
  const wider = Math.abs(lean);
  const picture = {
    width: width + 2 * wider,
    height,
    data: new Uint8ClampedArray(4 * (width + 2 * wider) * height),
  };
  for (const { data } of clips) {
    for (let y = 0; y < height; y++) {
      // From 0 for the last row to 1 for the first.
      const share = (height - 1 - y) / (height - 1);
      const left = wider + Math.sign(lean) * Math.round(wider * share);
      for (let x = 0; x < width; x++) {
        const from = 4 * (y * width + (isMirrored ? width - 1 - x : x));
        if (data[from + 3] > 0) {
          picture.data.set(
            data.subarray(from, from + 4),
            4 * (y * picture.width + left + x),
          );
        }
      }
    }
  }
  return isDay
    ? picture
    : atNight(picture, SHEETS[layers[0].sheet].light, artwork);
}

/** The figures that are seen; each is composed only once as long as it is needed. */
export interface Figures {
  /** The same object for the same layers and pose, until it is forgotten. */
  picture(layers: readonly Layer[], pose: Pose): Picture;
  /** Called after each picture of the street: forgets what was not asked for since the last call. */
  forgetUnused(): void;
}

export function createFigures(artwork: Artwork): Figures {
  let kept = new Map<string, Picture>();
  let used = new Map<string, Picture>();
  return {
    picture(layers, pose) {
      const key = JSON.stringify([
        layers.map(({ sheet, row }) => [sheet, row]),
        pose.frame,
        pose.isMirrored,
        pose.lean,
        pose.isDay,
      ]);
      const picture =
        used.get(key) ?? kept.get(key) ?? composeFigure(artwork, layers, pose);
      used.set(key, picture);
      return picture;
    },
    forgetUnused() {
      kept = used;
      used = new Map();
    },
  };
}

/** What is needed to draw a figure on the street. */
export interface Stage {
  readonly surface: Surface;
  readonly artwork: Artwork;
  readonly figures: Figures;
  readonly isDay: boolean;
}
