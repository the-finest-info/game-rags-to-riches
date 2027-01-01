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
  /** Has key colours. */
  readonly isKeyed: boolean;
  /** Sheets with frames of the same figure have the same number of columns, or a single one. */
  readonly figure?: "character";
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
  isKeyed: false,
} as const;

export const SHEETS = {
  // Without hair and beard, but with the eyes.
  "character/body": {
    file: "character/body",
    cell: FIGURE,
    columns: POSITIONS,
    rows: ONE,
    light: "lantern",
    isKeyed: false,
    figure: "character",
  },
  "character/hair": {
    file: "character/hair",
    cell: FIGURE,
    columns: POSITIONS,
    rows: HAIRCUTS,
    light: "lantern",
    isKeyed: false,
    figure: "character",
  },
  "character/walk": {
    file: "character/walk",
    cell: FIGURE,
    columns: "frames",
    rows: ONE,
    light: "lantern",
    isKeyed: false,
    figure: "character",
  },
  "character/walk-hair": {
    file: "character/walk-hair",
    cell: FIGURE,
    columns: "frames",
    rows: HAIRCUTS,
    light: "lantern",
    isKeyed: false,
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
    isKeyed: false,
  },
  "street/items": {
    file: "street/items",
    cell: { width: 12, height: 5 },
    columns: ["coin", "banknote", "bottle"],
    rows: ONE,
    light: "lantern",
    isKeyed: false,
  },
  title: {
    file: "title",
    cell: { width: 320, minHeight: 208, maxHeight: 208 },
    columns: ONE,
    rows: ONE,
    light: "none",
    isKeyed: false,
  },
} as const satisfies Readonly<Record<string, Sheet>>;

export type SheetName = keyof typeof SHEETS;
