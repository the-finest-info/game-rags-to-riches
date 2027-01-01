import type { Artwork, Picture } from "../assets/artwork";
import { atNight } from "../assets/night";
import {
  KEY_COLOURS,
  type KeyColour,
  type Sheet,
  type SheetName,
  SHEETS,
} from "../assets/sheets";
import type { Clips } from "./clips";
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
  return Math.floor(value * artwork.count(sheet, "rows"));
}

type Pixel = Uint8ClampedArray;

/** Red, green and blue as one number. */
function colourOf([red, green, blue]: Pixel): number {
  return (red << 16) | (green << 8) | blue;
}

const NOTHING: Pixel = new Uint8ClampedArray(4);
const KEYS = "colours/keys";

/** Gives the pixel that takes the place of an opaque one, with the colours of a layer. */
function replacer(
  artwork: Artwork,
  { sheet, colours = {} }: Layer,
): (pixel: Pixel) => Pixel {
  const { keys }: Sheet = SHEETS[sheet];
  if (!keys) {
    return (pixel) => pixel;
  }
  const replacements = new Map<number, Pixel | undefined>();
  const replace = (key: string, by: Pixel | undefined) =>
    replacements.set(colourOf(artwork.clip(KEYS, 0, key).data), by);
  for (const key of KEY_COLOURS) {
    const colour = colours[key];
    replace(key, colour && artwork.clip(...colour, "light").data);
    replace(`${key}Shade`, colour && artwork.clip(...colour, "shade").data);
  }
  replace("erase", NOTHING);
  return (pixel) => {
    const colour = colourOf(pixel);
    if (!replacements.has(colour)) {
      return pixel;
    }
    const replacement = replacements.get(colour);
    if (!replacement) {
      throw new Error(`a key colour of "${sheet}" has no replacement`);
    }
    return replacement;
  };
}

/** The clips with their own colours over each other. */
function layOver(
  artwork: Artwork,
  layers: readonly Layer[],
  frame: string | number,
): Picture {
  const clips = layers.map(({ sheet, row }) => {
    const isSingle = artwork.count(sheet, "columns") === 1;
    return artwork.clip(sheet, row, isSingle ? 0 : frame);
  });
  const { width, height } = clips[0];
  const data = new Uint8ClampedArray(4 * width * height);
  clips.forEach((clip, index) => {
    const replace = replacer(artwork, layers[index]);
    for (let i = 0; i < data.length; i += 4) {
      const pixel = clip.data.subarray(i, i + 4);
      if (pixel[3] > 0) {
        data.set(replace(pixel), i);
      }
    }
  });
  return { width, height, data };
}

/** Repeats the first of the rows from there on, or leaves rows out if by is negative. */
function stretch(rows: readonly number[], from: number, by: number): number[] {
  const repeated = Array<number>(Math.max(0, by)).fill(rows[from]);
  return [
    ...rows.slice(0, from),
    ...repeated,
    ...rows.slice(from + Math.max(0, -by)),
  ];
}

/** The rows of a cell that a taller or shorter figure shows, from top to bottom. */
function rowsOf(height: number, tallerPixels: number): readonly number[] {
  const body = Math.trunc(tallerPixels / 2);
  const all = Array.from({ length: height }, (_, row) => row);
  // The legs first, so that the rows of the body are still at their places.
  const legs = stretch(all, STRETCH_ROWS.legs, tallerPixels - body);
  return stretch(legs, STRETCH_ROWS.body, body);
}

/**
 * Puts a figure together in the order of TS-3.3. Key colours are looked for only in sheets that have keys in
 * SHEETS; one without a replacement in its layer is an Error. The result is tallerPixels higher than the cell
 * and 2 * |lean| pixels wider.
 */
export function composeFigure(
  artwork: Artwork,
  layers: readonly Layer[],
  pose: Pose,
): Picture {
  const { isMirrored, tallerPixels, lean, isDay } = pose;
  const { width, height, data } = layOver(artwork, layers, pose.frame);
  const rows = tallerPixels === 0 ? undefined : rowsOf(height, tallerPixels);
  const wider = Math.abs(lean);
  const picture = {
    width: width + 2 * wider,
    height: height + tallerPixels,
    data: new Uint8ClampedArray(
      4 * (width + 2 * wider) * (height + tallerPixels),
    ),
  };
  const last = picture.height - 1;
  for (let y = 0; y <= last; y++) {
    const left =
      wider + Math.sign(lean) * Math.round((wider * (last - y)) / last);
    for (let x = 0; x < width; x++) {
      const row = rows ? rows[y] : y;
      const from = 4 * (row * width + (isMirrored ? width - 1 - x : x));
      picture.data.set(
        data.subarray(from, from + 4),
        4 * (y * picture.width + left + x),
      );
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
        layers.map(({ sheet, row, colours }) => [sheet, row, colours]),
        pose.frame,
        pose.isMirrored,
        pose.tallerPixels,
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

/** What is needed to draw the street by day or at night. */
export interface Stage {
  readonly surface: Surface;
  readonly artwork: Artwork;
  readonly figures: Figures;
  readonly clips: Clips;
  readonly isDay: boolean;
}
