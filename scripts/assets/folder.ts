import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

export interface Problem {
  /** Path below the folder, with / and with the ending, e.g. "street/items.png". */
  readonly file: string;
  /**
   * What is wrong; for sounds see prepareSounds. For pictures it contains the words in quotes for: "missing"; "not in the list"; "transparent" (half
   * transparent pixel, or a transparent one in a file of colours); "profile"; "credits" (no entry for the file or not a complete one); "size"; "columns"
   * (not as many as the other sheets of the figure); "key colour" (nearly one, or one that the game does not
   * replace in this sheet); "enemies" (a colour for clothes that could be taken for one of them); "night"
   * (lighter than by day, or the first two columns are not white by day); "contrast" (too low between two
   * pictures; the text has "by day" or "at night" as well, one problem for each pair and time).
   */
  readonly text: string;
}

export interface Prepared {
  /** Empty if there are problems. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly problems: readonly Problem[];
}

export const CREDITS = "credits.json";

/** All files below the folder but the hidden ones, which some systems create by themselves. */
export function filesIn(folder: string): string[] {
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

/** The files without a complete entry in the credits of the folder. */
export function creditProblems(
  folder: string,
  files: readonly string[],
): Problem[] {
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
