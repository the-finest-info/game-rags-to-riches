import type { Picture } from "../assets/artwork";
import { LETTERS, type SheetName, SHEETS } from "../assets/sheets";
import { artFile } from "./artwork";
import type { recordingSurface } from "./surface";

type Recording = Pick<ReturnType<typeof recordingSurface>, "at">;

/** A clip as it should be seen: colours like "#f5c838", undefined where it is transparent. */
export interface SeenClip {
  readonly width: number;
  readonly height: number;
  at(x: number, y: number): string | undefined;
}

const files = new Map<string, Picture>();

/** Each file is read once. */
function fileOf(name: string): Picture {
  const file = files.get(name) ?? artFile(name);
  files.set(name, file);
  return file;
}

function rgbAt({ width, data }: Picture, x: number, y: number) {
  return [...data.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)];
}

function hexOf(rgb: readonly number[]): string {
  return `#${rgb
    .slice(0, 3)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** The colour at night, worked out from "colours/night" as TS-3.3 says. */
function nightOf(rgb: readonly number[], light: "moon" | "lantern"): string {
  const file = fileOf("colours/night");
  for (let x = 2; x < file.width; x++) {
    if (hexOf(rgbAt(file, x, 0)) === hexOf(rgb)) {
      return hexOf(rgbAt(file, x, 1));
    }
  }
  const factors = rgbAt(file, light === "moon" ? 0 : 1, 1);
  return hexOf(rgb.map((value, i) => Math.round((value * factors[i]) / 255)));
}

/** A clip straight from its PNG file, without the code of the game; row and column count from 0. */
export function clipOfFile(
  sheet: SheetName,
  isDay = true,
  column = 0,
  row = 0,
): SeenClip {
  const { file, cell, light } = SHEETS[sheet];
  const picture = fileOf(file);
  const { width, height } = "minHeight" in cell ? picture : cell;
  return {
    width,
    height,
    at(x, y) {
      const rgba = rgbAt(picture, column * width + x, row * height + y);
      if (rgba[3] === 0) {
        return undefined;
      }
      return isDay || light === "none" ? hexOf(rgba) : nightOf(rgba, light);
    },
  };
}

/** The places "x,y" in the clip where the recording shows something else, if its upper left corner is at left and top. */
export function differences(
  recording: Recording,
  clip: SeenClip,
  left: number,
  top: number,
  isCovered: (x: number, y: number) => boolean = () => false,
): string[] {
  const places: string[] = [];
  for (let y = 0; y < clip.height; y++) {
    for (let x = 0; x < clip.width; x++) {
      const isSeen =
        left + x >= 0 && left + x < 320 && top + y >= 0 && top + y < 152;
      const colour = clip.at(x, y);
      if (
        isSeen &&
        colour &&
        !isCovered(x, y) &&
        recording.at(left + x, top + y) !== colour
      ) {
        places.push(`${x},${y}`);
      }
    }
  }
  return places;
}

export interface Area {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The line of text on a board that lies wholly in an area of the recording, "" if there is none. It compares
 * with the files of the letters and the board, so any drawing of them will do. Of several lines it reads the
 * longest one, so an area should have one only.
 */
export function readText(
  recording: Recording,
  { left, right, top, bottom }: Area,
  isDay = true,
): string {
  const letters = LETTERS.map((name, column) => ({
    name,
    clip: clipOfFile("letters", isDay, column),
  }));
  const ground = new Set<string | undefined>();
  for (const column of [0, 1, 2]) {
    for (const row of [0, 1, 2]) {
      const part = clipOfFile("street/board", isDay, column, row);
      for (let i = 0; i < part.width * part.height; i++) {
        ground.add(part.at(i % part.width, Math.floor(i / part.width)));
      }
    }
  }
  const { width, height } = letters[0].clip;
  const shapes = letters.map(({ name, clip }) => ({
    name,
    pixels: Array.from({ length: width * height }, (_, i) =>
      clip.at(i % width, Math.floor(i / width)),
    ),
  }));
  const letterAt = (x: number, y: number): string | undefined =>
    shapes.find(({ pixels }) =>
      pixels.every((colour, i) => {
        const shown = recording.at(x + (i % width), y + Math.floor(i / width));
        return colour ? shown === colour : ground.has(shown);
      }),
    )?.name;

  let longest = "";
  for (let y = top; y + height <= bottom; y++) {
    for (let x = left; x + width <= right; x++) {
      let text = "";
      for (let at = x; at + width <= right; at += width + 2) {
        const letter = letterAt(at, y);
        if (letter === undefined) {
          break;
        }
        text += letter;
      }
      text = text.trim();
      if (text.length > longest.length) {
        longest = text;
      }
    }
  }
  return longest;
}
