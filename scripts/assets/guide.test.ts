import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Sheet, SHEETS } from "../../src/assets/sheets";
import { readPng } from "./png";

const REQUIRED_TEMPLATES = [
  "person.psd",
  "character.psd",
  "front.psd",
  "boards.png",
] as const;

function expectedSize({ cell, columns, rows }: Sheet): string {
  if ("minHeight" in cell) {
    const width = cell.width === "any" ? "any" : String(cell.width);
    const height =
      cell.minHeight === cell.maxHeight
        ? String(cell.minHeight)
        : `${cell.minHeight} to ${cell.maxHeight}`;
    return `${width} × ${height}`;
  }
  const width =
    typeof columns === "string"
      ? `${cell.width} each`
      : String(cell.width * columns.length);
  const height =
    typeof rows === "string"
      ? `${cell.height} each`
      : String(cell.height * rows.length);
  return `${width} × ${height}`;
}

function parseFileRows(markdown: string): Map<string, string[]> {
  const rows = new Map<string, string[]>();
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) {
      continue;
    }
    const cells = trimmed
      .slice(1, trimmed.endsWith("|") ? -1 : undefined)
      .split("|")
      .map((cell) => cell.trim());
    if (cells.length < 2) {
      continue;
    }
    const match = /^`([^`]+\.png)`$/.exec(cells[0]);
    if (!match) {
      continue;
    }
    const file = match[1];
    const sizes = rows.get(file) ?? [];
    sizes.push(cells[1]);
    rows.set(file, sizes);
  }
  return rows;
}

function hexOf(bytes: Uint8ClampedArray): string {
  return `#${[bytes[0], bytes[1], bytes[2]]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

describe("art/README.md guide for artists", () => {
  const guide = readFileSync("art/README.md", "utf8");

  it("lists every sheet of SHEETS once with its expected size and no unknown PNG files", () => {
    const rows = parseFileRows(guide);
    const expectedFiles = new Set<string>();

    for (const sheet of Object.values(SHEETS)) {
      const file = `${sheet.file}.png`;
      expectedFiles.add(file);
      const sizes = rows.get(file) ?? [];
      expect(sizes, file).toEqual([expectedSize(sheet)]);
    }

    const extra = [...rows.keys()].filter(
      (file) => !expectedFiles.has(file) && !file.startsWith("templates/"),
    );
    expect(extra).toEqual([]);
  });

  it("has the four required templates and names every file in art/templates/", () => {
    const files = readdirSync("art/templates", { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
      .map((entry) => entry.name);

    for (const required of REQUIRED_TEMPLATES) {
      expect(files, required).toContain(required);
    }
    for (const file of files) {
      expect(guide, file).toContain(file);
    }
  });

  it("names every key colour from art/colours/keys.png, credits.json and npm run dev", () => {
    const keys = readPng(readFileSync("art/colours/keys.png"));
    const lower = guide.toLowerCase();
    const names = SHEETS["colours/keys"].columns;

    for (let i = 0; i < keys.width; i++) {
      const hex = hexOf(keys.data.subarray(4 * i, 4 * i + 3));
      expect(lower, `${names[i]} (${hex})`).toContain(hex);
    }
    expect(guide).toContain("credits.json");
    expect(guide).toContain("npm run dev");
  });

  it("is linked from README.md via a GitHub URL", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(readme).toMatch(/https:\/\/github\.com\/[^\s)>]+\/art\/README\.md/);
  });
});
