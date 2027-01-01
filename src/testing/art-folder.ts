import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { writePng } from "../../scripts/assets/png";
import { type Sheet, SHEETS } from "../assets/sheets";

/** Writes a small valid file for each sheet of the game and the credits, so that a test needs to change only what it is about. */
export function writeArtFolder(folder: string): void {
  const credits: Record<string, { author: string; origin: string }> = {};
  for (const sheet of Object.values<Sheet>(SHEETS)) {
    const { cell, columns, rows, file } = sheet;
    const isWhole = "minHeight" in cell;
    const across = typeof columns === "string" ? 2 : columns.length;
    const down = typeof rows === "string" ? 1 : rows.length;
    const width = (cell.width === "any" ? 1 : cell.width) * across;
    const height = isWhole ? cell.minHeight : cell.height * down;
    const data = new Uint8ClampedArray(4 * width * height).fill(255);
    const path = join(folder, `${file}.png`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, writePng({ width, height, data }));
    credits[`${file}.png`] = { author: "Project", origin: "project" };
  }
  writeFileSync(join(folder, "credits.json"), JSON.stringify(credits));
}
