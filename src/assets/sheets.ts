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

export const SHEETS = {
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
