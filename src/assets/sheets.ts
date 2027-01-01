import { type Building, type BuildingId, cities } from "../rules/cities.ts";
import { names } from "../street-view/fronts.ts";

/** The list of names that the artists, the build, the game and the tests share (TS-3.1). */
export interface Sheet {
  /** Below art/, without .png. */
  readonly file: string;
  readonly cell: Size | Whole;
  /** Names, or as many positions of a movement as the file has. */
  readonly columns: readonly string[] | "frames";
  /** Names, or as many variants as the file has. */
  readonly rows: readonly string[] | "variants";
  readonly light: Light;
  /**
   * The key colours, with their shades, that the game replaces in it; "erase" is always allowed besides. A
   * sheet without this has no key colours.
   */
  readonly keys?: readonly KeyColour[];
  /** Sheets with frames of the same figure have the same number of columns, or a single one. */
  readonly figure?: "character" | "people";
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The file is one clip. */
export interface Whole {
  readonly width: number | "any";
  readonly minHeight: number;
  readonly maxHeight: number;
}

export const KEY_COLOURS = ["skin", "hair", "top", "bottom"] as const;
export type KeyColour = (typeof KEY_COLOURS)[number];

/** How a sheet looks at night. */
export type Light = "moon" | "lantern" | "none";

/** The only row or column of a sheet. */
const ONE = ["one"] as const;

/** The cell of all figures, which stand on its lower edge in the middle. */
const FIGURE = { width: 24, height: 40 } as const;
const POSITIONS = ["stand", "halfBent", "bent", "back"] as const;
const HAIRCUTS = ["unkempt", "shaven"] as const;

const ENEMY = {
  cell: FIGURE,
  columns: "frames",
  rows: ONE,
  light: "lantern",
} as const;

const COLOURS = {
  cell: { width: 1, height: 1 },
  columns: ["light", "shade"],
  rows: "variants",
  light: "none",
} as const;

const PERSON = {
  cell: FIGURE,
  columns: "frames",
  light: "lantern",
  figure: "people",
} as const;

const OUTFIT = {
  ...PERSON,
  rows: "variants",
  keys: ["skin", "top", "bottom"],
} as const;
/** An outfit without a second colour. */
const PLAIN_OUTFIT = { ...OUTFIT, keys: ["skin", "top"] } as const;

/** A file that is one clip. */
const WHOLE = { columns: ONE, rows: ONE, light: "moon" } as const;

/** The letters that signs and boards can have, in the order of their sheet. */
export const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$-%.←→ "];

const FIXED = {
  // Without hair and beard, but with the eyes.
  "character/body": {
    file: "character/body",
    cell: FIGURE,
    columns: POSITIONS,
    rows: ONE,
    light: "lantern",
    figure: "character",
  },
  "character/hair": {
    file: "character/hair",
    cell: FIGURE,
    columns: POSITIONS,
    rows: HAIRCUTS,
    light: "lantern",
    figure: "character",
  },
  "character/walk": {
    file: "character/walk",
    cell: FIGURE,
    columns: "frames",
    rows: ONE,
    light: "lantern",
    figure: "character",
  },
  "character/walk-hair": {
    file: "character/walk-hair",
    cell: FIGURE,
    columns: "frames",
    rows: HAIRCUTS,
    light: "lantern",
    figure: "character",
  },
  "enemies/robber": { file: "enemies/robber", ...ENEMY },
  "enemies/police": { file: "enemies/police", ...ENEMY },
  "enemies/tax-collector": { file: "enemies/tax-collector", ...ENEMY },
  "colours/night": {
    file: "colours/night",
    cell: { width: 1, height: 1 },
    // The light of the moon, that of the lantern, then the exceptions.
    columns: "frames",
    rows: ["day", "night"],
    light: "none",
  },
  "colours/keys": {
    file: "colours/keys",
    cell: { width: 1, height: 1 },
    // The shade of a key colour is its name with "Shade".
    columns: [
      "erase",
      "skin",
      "skinShade",
      "hair",
      "hairShade",
      "top",
      "topShade",
      "bottom",
      "bottomShade",
    ],
    rows: ONE,
    light: "none",
  },
  "colours/skins": { file: "colours/skins", ...COLOURS },
  "colours/hairs": { file: "colours/hairs", ...COLOURS },
  "colours/clothes": { file: "colours/clothes", ...COLOURS },
  "colours/loud-clothes": { file: "colours/loud-clothes", ...COLOURS },
  "colours/evening-clothes": { file: "colours/evening-clothes", ...COLOURS },
  "colours/dinner-jackets": { file: "colours/dinner-jackets", ...COLOURS },
  "colours/punk-clothes": { file: "colours/punk-clothes", ...COLOURS },
  "colours/worn-clothes": { file: "colours/worn-clothes", ...COLOURS },
  "colours/worn-trousers": { file: "colours/worn-trousers", ...COLOURS },
  "colours/dungarees": { file: "colours/dungarees", ...COLOURS },
  "people/heads": {
    file: "people/heads",
    ...PERSON,
    rows: ["woman", "man"],
    keys: ["skin"],
  },
  "people/hair": {
    file: "people/hair",
    ...PERSON,
    rows: "variants",
    keys: ["hair"],
  },
  "people/beards": {
    file: "people/beards",
    ...PERSON,
    rows: "variants",
    keys: ["hair"],
  },
  "people/punk-hair": {
    file: "people/punk-hair",
    ...PERSON,
    rows: "variants",
    keys: ["hair"],
  },
  "people/woollen-hats": {
    file: "people/woollen-hats",
    ...PERSON,
    rows: "variants",
    keys: [],
  },
  "people/helmets": {
    file: "people/helmets",
    ...PERSON,
    rows: "variants",
    keys: [],
  },
  "people/outfits/homeless-woman": {
    file: "people/outfits/homeless-woman",
    ...OUTFIT,
  },
  "people/outfits/homeless-man": {
    file: "people/outfits/homeless-man",
    ...OUTFIT,
  },
  "people/outfits/blue-collar-woman": {
    file: "people/outfits/blue-collar-woman",
    ...OUTFIT,
  },
  "people/outfits/blue-collar-man": {
    file: "people/outfits/blue-collar-man",
    ...OUTFIT,
  },
  "people/outfits/casual-woman": {
    file: "people/outfits/casual-woman",
    ...OUTFIT,
  },
  "people/outfits/casual-man": { file: "people/outfits/casual-man", ...OUTFIT },
  "people/outfits/business-woman": {
    file: "people/outfits/business-woman",
    ...OUTFIT,
  },
  "people/outfits/business-man": {
    file: "people/outfits/business-man",
    ...PLAIN_OUTFIT,
  },
  "people/outfits/punk-woman": { file: "people/outfits/punk-woman", ...OUTFIT },
  "people/outfits/punk-man": { file: "people/outfits/punk-man", ...OUTFIT },
  "people/outfits/nightlife-bold-woman": {
    file: "people/outfits/nightlife-bold-woman",
    ...OUTFIT,
  },
  "people/outfits/nightlife-bold-man": {
    file: "people/outfits/nightlife-bold-man",
    ...OUTFIT,
  },
  "people/outfits/nightlife-party-woman": {
    file: "people/outfits/nightlife-party-woman",
    ...PLAIN_OUTFIT,
  },
  "people/outfits/nightlife-party-man": {
    file: "people/outfits/nightlife-party-man",
    ...OUTFIT,
  },
  "people/outfits/nightlife-elegant-woman": {
    file: "people/outfits/nightlife-elegant-woman",
    ...PLAIN_OUTFIT,
  },
  "people/outfits/nightlife-elegant-man": {
    file: "people/outfits/nightlife-elegant-man",
    ...PLAIN_OUTFIT,
  },
  "street/items": {
    file: "street/items",
    cell: { width: 12, height: 5 },
    columns: ["coin", "banknote", "bottle"],
    rows: ONE,
    light: "lantern",
  },
  "street/sky": {
    file: "street/sky",
    cell: { width: "any", minHeight: 124, maxHeight: 124 },
    ...WHOLE,
  },
  "street/pavement": {
    file: "street/pavement",
    cell: { width: "any", minHeight: 21, maxHeight: 21 },
    ...WHOLE,
  },
  // With the kerb.
  "street/road": {
    file: "street/road",
    cell: { width: "any", minHeight: 7, maxHeight: 7 },
    ...WHOLE,
  },
  "street/hills": {
    file: "street/hills",
    cell: { width: "any", minHeight: 1, maxHeight: 124 },
    ...WHOLE,
  },
  // With the fence.
  "street/meadow": {
    file: "street/meadow",
    cell: { width: "any", minHeight: 1, maxHeight: 124 },
    ...WHOLE,
  },
  "street/yard": {
    file: "street/yard",
    cell: { width: "any", minHeight: 1, maxHeight: 124 },
    ...WHOLE,
  },
  "street/doors": {
    file: "street/doors",
    cell: { width: 24, height: 44 },
    columns: ["closed", "open"],
    rows: ONE,
    light: "moon",
  },
  "street/stairs": {
    file: "street/stairs",
    cell: { width: 24, minHeight: 44, maxHeight: 44 },
    ...WHOLE,
  },
  "street/station": {
    file: "street/station",
    cell: { width: 264, minHeight: 94, maxHeight: 124 },
    ...WHOLE,
  },
  "street/cell-bars": {
    file: "street/cell-bars",
    cell: { width: 100, minHeight: 42, maxHeight: 42 },
    ...WHOLE,
  },
  "street/heap": {
    file: "street/heap",
    cell: { width: 124, minHeight: 1, maxHeight: 74 },
    ...WHOLE,
    light: "lantern",
  },
  "street/dog": {
    file: "street/dog",
    cell: { width: 34, height: 20 },
    columns: ["shut", "open", "bone"],
    rows: ONE,
    light: "moon",
  },
  "street/sign-post": {
    file: "street/sign-post",
    cell: { width: 4, minHeight: 38, maxHeight: 38 },
    ...WHOLE,
  },
  "street/junkyard-post": {
    file: "street/junkyard-post",
    cell: { width: 4, minHeight: 80, maxHeight: 80 },
    ...WHOLE,
  },
  "street/board": {
    file: "street/board",
    cell: { width: 2, height: 2 },
    columns: ["left", "middle", "right"],
    rows: ["top", "middle", "bottom"],
    light: "moon",
  },
  letters: {
    file: "letters",
    cell: { width: 6, height: 10 },
    columns: LETTERS,
    rows: ONE,
    light: "lantern",
  },
  title: {
    file: "title",
    cell: { width: 320, minHeight: 208, maxHeight: 208 },
    columns: ONE,
    rows: ONE,
    light: "none",
  },
} as const satisfies Readonly<Record<string, Sheet>>;

type FrontName = `fronts/${BuildingId}`;
export type SheetName = keyof typeof FIXED | FrontName;

const CAREER_AND_SCHOOLS: readonly string[] = [
  "packer",
  "clerk",
  "manager",
  "director",
  "highSchool",
  "college",
];
/** The upper edge of the pavement, on which all fronts stand. */
const GROUND = 124;

/** A front is high enough for its door and for the boards that hang on it (TS-3.1). */
function heightsOf({ id, doorway }: Building): Omit<Whole, "width"> {
  if (id === "junkyard") {
    // Its boards hang on posts.
    return { minHeight: 1, maxHeight: 80 };
  }
  const minHeight = doorway
    ? CAREER_AND_SCHOOLS.includes(doorway.place)
      ? 116
      : 84
    : names[id]
      ? 64
      : 44;
  return { minHeight, maxHeight: GROUND };
}

const FRONTS = Object.fromEntries(
  cities
    .flatMap(({ buildings }) => buildings)
    .map((building): [string, Sheet] => {
      const file = `fronts/${building.id}`;
      const cell = { width: building.width, ...heightsOf(building) };
      return [file, { file, cell, ...WHOLE }];
    }),
) as Readonly<Record<FrontName, Sheet>>;

export const SHEETS: Readonly<Record<SheetName, Sheet>> = {
  ...FIXED,
  ...FRONTS,
};
