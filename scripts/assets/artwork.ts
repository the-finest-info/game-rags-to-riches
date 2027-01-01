import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Picture, SheetPlace } from "../../src/assets/artwork.ts";
import { type Sheet, SHEETS, type Size } from "../../src/assets/sheets.ts";
import { PngError, readPng, writePng } from "./png.ts";

export interface Problem {
  /** Path below the folder, with / and with the ending, e.g. "street/items.png". */
  readonly file: string;
  /**
   * What is wrong. It contains the words in quotes for: "missing"; "not in the list"; "transparent" (half
   * transparent pixel, or a transparent one in a file of colours); "profile"; "credits" (no entry for the file or not a complete one); "size"; "columns"
   * (not as many as the other sheets of the figure); "key colour" (nearly one, or one that the game does not
   * replace in this sheet); "enemies" (a colour for clothes that could be taken for one of them); "night"
   * (lighter than by day, or the first two columns are not white by day).
   */
  readonly text: string;
}

/** A colour that is at most this far from a key colour in each of red, green and blue, but not equal, is a mistake. */
export const NEAR_KEY = 8;

export interface Prepared {
  /** Empty if there are problems. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly problems: readonly Problem[];
}

type Sheets = Readonly<Record<string, Sheet>>;

/** Largest width and height of artwork.png; every browser can show a picture of this size. */
const LARGEST = 4096;
const CREDITS = "credits.json";
const TITLE_SOURCE = "splash-screen.jpeg";
const OTHER_FILES: readonly string[] = ["README.md", CREDITS, TITLE_SOURCE];
const TEMPLATES = "templates/";
/** Sheets that the preparation knows by name. */
const TITLE = "title";
const NIGHT = "colours/night";

/**
 * Checks the files of the sheets and makes artwork.png, artwork.json (an ArtworkIndex) and, if "title" is one of
 * the sheets, title.png, which is not in the other two. The checks of the night belong to the sheet
 * "colours/night", if it is one of the sheets.
 */
export function prepareArtwork(
  folder: string,
  sheets: Sheets = SHEETS,
): Prepared {
  const found = filesIn(folder);
  const expected = Object.values(sheets).map(pathOf);
  const problems: Problem[] = [];
  const pictures = new Map<string, Picture>();

  for (const [name, sheet] of Object.entries(sheets)) {
    const file = pathOf(sheet);
    if (!found.includes(file)) {
      problems.push({ file, text: "is missing" });
      continue;
    }
    try {
      const picture = readPng(readFileSync(join(folder, file)));
      pictures.set(name, picture);
      const texts = [
        ...transparencyProblems(picture),
        ...sizeProblems(picture, sheet),
        ...(name === NIGHT ? nightProblems(picture) : []),
      ];
      problems.push(...texts.map((text) => ({ file, text })));
    } catch (error) {
      if (!(error instanceof PngError)) {
        throw error;
      }
      problems.push({ file, text: error.message });
    }
  }
  problems.push(...columnProblems(pictures, sheets));
  for (const file of found) {
    const isKnown =
      expected.includes(file) ||
      OTHER_FILES.includes(file) ||
      file.startsWith(TEMPLATES);
    if (!isKnown) {
      problems.push({ file, text: "is not in the list of the files" });
    }
  }
  problems.push(
    ...creditProblems(
      folder,
      [...expected, TITLE_SOURCE].filter((file) => found.includes(file)),
    ),
  );
  if (problems.length > 0) {
    return { files: new Map(), problems };
  }

  const title = sheets[TITLE];
  pictures.delete(TITLE);
  const places = pack(pictures);
  const size = sizeOf([...places.values()]);
  if (size.width > LARGEST || size.height > LARGEST) {
    const text = `would have a size of ${inPixels(size)}, more than ${LARGEST} in one direction`;
    return { files: new Map(), problems: [{ file: "artwork.png", text }] };
  }
  const index = Object.fromEntries(
    [...places].map(([name, place]) => [name, placeOf(place, sheets[name])]),
  );
  const files = new Map<string, Uint8Array>([
    ["artwork.png", writePng(layOut(pictures, places, size))],
    ["artwork.json", new TextEncoder().encode(JSON.stringify(index))],
  ]);
  if (title) {
    files.set(
      "title.png",
      new Uint8Array(readFileSync(join(folder, pathOf(title)))),
    );
  }
  return { files, problems };
}

function pathOf({ file }: Sheet): string {
  return `${file}.png`;
}

/** All files below the folder but the hidden ones, which some systems create by themselves. */
function filesIn(folder: string): string[] {
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map(({ parentPath, name }) =>
      relative(folder, join(parentPath, name)).replaceAll(sep, "/"),
    )
    .filter((path) => !path.split("/").some((part) => part.startsWith(".")))
    .sort();
}

function transparencyProblems({ width, data }: Picture): string[] {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0 && data[i] !== 255) {
      const pixel = (i - 3) / 4;
      const at = `${pixel % width}, ${Math.floor(pixel / width)}`;
      return [`has a half transparent pixel, the first one at ${at}`];
    }
  }
  return [];
}

function inPixels({ width, height }: Size): string {
  return `${width} × ${height} pixels`;
}

function sizeProblems(picture: Picture, sheet: Sheet): string[] {
  const { cell, columns, rows } = sheet;
  const wrong = (expected: string) => [
    `has the size ${inPixels(picture)} instead of ${expected}`,
  ];
  if ("minHeight" in cell) {
    const { width, minHeight, maxHeight } = cell;
    const fits =
      (width === "any" || picture.width === width) &&
      picture.height >= minHeight &&
      picture.height <= maxHeight;
    const across = width === "any" ? "any width" : `a width of ${width}`;
    return fits
      ? []
      : wrong(`${across} and a height from ${minHeight} to ${maxHeight}`);
  }
  const check = (
    size: number,
    one: number,
    names: readonly string[] | string,
  ) =>
    typeof names === "string" ? size % one === 0 : size === names.length * one;
  const describe = (one: number, names: readonly string[] | string) =>
    typeof names === "string" ? `a multiple of ${one}` : names.length * one;
  return check(picture.width, cell.width, columns) &&
    check(picture.height, cell.height, rows)
    ? []
    : wrong(
        `${describe(cell.width, columns)} × ${describe(cell.height, rows)}`,
      );
}

/** The parts of a figure that moves have to have the same positions, or a single one for all. */
function columnProblems(
  pictures: ReadonlyMap<string, Picture>,
  sheets: Sheets,
): Problem[] {
  const expected = new Map<string, { file: string; columns: number }>();
  const problems: Problem[] = [];
  for (const [name, { width }] of pictures) {
    const sheet = sheets[name];
    if (!sheet.figure || sheet.columns !== "frames") {
      continue;
    }
    const columns = width / Number(sheet.cell.width);
    // What does not fit into the cells is a problem of the size.
    if (columns === 1 || !Number.isInteger(columns)) {
      continue;
    }
    const file = pathOf(sheet);
    const first = expected.get(sheet.figure);
    if (!first) {
      expected.set(sheet.figure, { file, columns });
    } else if (columns !== first.columns) {
      const text = `has ${columns} columns, but ${first.file} has ${first.columns}`;
      problems.push({ file, text });
    }
  }
  return problems;
}

/** The light of the moon and that of the lantern. */
const LIGHTS = 2;

function nightProblems({ width, height, data }: Picture): string[] {
  if (width < LIGHTS) {
    return [
      `has the size ${inPixels({ width, height })} without a column for each of the two lights`,
    ];
  }
  const texts: string[] = [];
  if (data.some((value, i) => i % 4 === 3 && value === 0)) {
    texts.push("has a transparent pixel, which is no colour for the night");
  }
  for (let x = 0; x < width && height === 2; x++) {
    const [day, night] = [0, 1].map((y) =>
      data.subarray(4 * (y * width + x), 4 * (y * width + x) + 3),
    );
    if (x < LIGHTS && day.some((value) => value !== 255)) {
      texts.push(
        `column ${x + 1} of the colours at night is not white in the row of the day`,
      );
    }
    if (brightness(night) > brightness(day)) {
      texts.push(`column ${x + 1} is lighter at night than by day`);
    }
  }
  return texts;
}

/** Ten times as large as in TS-3.2, so that it is a whole number. */
function brightness([red, green, blue]: Uint8ClampedArray): number {
  return 3 * red + 6 * green + blue;
}

function creditProblems(folder: string, files: readonly string[]): Problem[] {
  let credits: unknown;
  try {
    credits = JSON.parse(readFileSync(join(folder, CREDITS), "utf8"));
  } catch {
    return [{ file: CREDITS, text: "is missing or no JSON file with credits" }];
  }
  return files
    .filter((file) => !isCredit(ownValue(credits, file)))
    .map((file) => ({ file, text: `has no complete credits in ${CREDITS}` }));
}

function ownValue(group: unknown, key: string): unknown {
  return typeof group === "object" &&
    group !== null &&
    Object.hasOwn(group, key)
    ? (group as Record<string, unknown>)[key]
    : undefined;
}

function isCredit(credit: unknown): boolean {
  const has = (...keys: readonly string[]) =>
    keys.every((key) => {
      const value = ownValue(credit, key);
      return typeof value === "string" && value.trim() !== "";
    });
  switch (ownValue(credit, "origin")) {
    case "project":
      return has("author");
    case "third-party":
      return has("author", "source", "licence");
    default:
      return false;
  }
}

interface Place extends Size {
  readonly x: number;
  readonly y: number;
}

/** Puts the pictures side by side in rows, the highest first, so that little room is lost. */
function pack(pictures: ReadonlyMap<string, Picture>): Map<string, Place> {
  const places = new Map<string, Place>();
  let [x, y, rowHeight] = [0, 0, 0];
  const sorted = [...pictures].sort(
    ([, one], [, other]) => other.height - one.height,
  );
  for (const [name, { width, height }] of sorted) {
    if (x > 0 && x + width > LARGEST) {
      [x, y, rowHeight] = [0, y + rowHeight, 0];
    }
    places.set(name, { x, y, width, height });
    x += width;
    rowHeight = Math.max(rowHeight, height);
  }
  return places;
}

function sizeOf(places: readonly Place[]): Size {
  return {
    width: Math.max(1, ...places.map(({ x, width }) => x + width)),
    height: Math.max(1, ...places.map(({ y, height }) => y + height)),
  };
}

function placeOf({ x, y, width, height }: Place, { cell }: Sheet): SheetPlace {
  // A sheet that is one clip has a cell of its own size.
  const size = "minHeight" in cell ? { width, height } : cell;
  return {
    x,
    y,
    cell: size,
    columns: width / size.width,
    rows: height / size.height,
  };
}

function layOut(
  pictures: ReadonlyMap<string, Picture>,
  places: ReadonlyMap<string, Place>,
  { width, height }: Size,
): Picture {
  const data = new Uint8ClampedArray(4 * width * height);
  for (const [name, { x, y }] of places) {
    const picture = pictures.get(name)!;
    for (let row = 0; row < picture.height; row++) {
      const start = 4 * picture.width * row;
      data.set(
        picture.data.subarray(start, start + 4 * picture.width),
        4 * ((y + row) * width + x),
      );
    }
  }
  return { width, height, data };
}
