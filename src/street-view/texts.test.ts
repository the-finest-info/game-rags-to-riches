import { describe, expect, it } from "vitest";
import type { Picture } from "../assets/artwork";
import { LETTERS, type SheetName } from "../assets/sheets";
import { cities } from "../rules/cities";
import { recordingSurface } from "../testing/surface";
import type { Clips } from "./clips";
import { names } from "./fronts";
import { textWidth, write } from "./texts";

function makeLetterClips(): Clips {
  const byLetter = new Map<string, Picture>();
  LETTERS.forEach((letter, index) => {
    const data = new Uint8ClampedArray(6 * 10 * 4);
    if (letter !== " ") {
      // Unique opaque colour at (0, 0) and (5, 9) so position and size are verified.
      const colour = [
        (index * 5) % 256,
        (index * 11 + 40) % 256,
        (index * 17 + 80) % 256,
        255,
      ];
      data.set(colour, 0);
      data.set(colour, 4 * (9 * 6 + 5));
    }
    byLetter.set(letter, { width: 6, height: 10, data });
  });

  return {
    clip(sheet: SheetName, _row, column) {
      if (sheet !== "letters") {
        throw new Error(`unexpected sheet ${sheet}`);
      }
      const key = typeof column === "number" ? LETTERS[column] : String(column);
      const pic = key !== undefined ? byLetter.get(key) : undefined;
      if (!pic) {
        throw new Error(`no letter "${String(column)}"`);
      }
      return pic;
    },
    repeated() {
      throw new Error("not used");
    },
    board() {
      throw new Error("not used");
    },
  };
}

function hexOf(picture: Picture, x: number, y: number): string {
  const i = 4 * (y * picture.width + x);
  return `#${[picture.data[i], picture.data[i + 1], picture.data[i + 2]]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

describe("textWidth", () => {
  it("counts 6 pixels per letter and 2 pixels between letters", () => {
    expect(textWidth("A")).toBe(6);
    expect(textWidth("AB")).toBe(14);
    expect(textWidth("A B")).toBe(22);
    expect(textWidth("$1.50")).toBe(38);
  });
});

describe("write", () => {
  it("draws each letter clip at its place with 2-pixel gaps and leaves spaces clear", () => {
    const clips = makeLetterClips();
    const recording = recordingSurface();

    write(recording.surface, clips, "A B", 10, 20);

    const aHex = hexOf(clips.clip("letters", 0, "A"), 0, 0);
    const bHex = hexOf(clips.clip("letters", 0, "B"), 0, 0);

    expect(recording.at(10, 20)).toBe(aHex);
    expect(recording.at(15, 29)).toBe(aHex);
    // Space occupies x = 18..23; gaps are 16..17 and 24..25.
    for (let x = 16; x < 26; x++) {
      for (let y = 20; y < 30; y++) {
        expect(recording.at(x, y), `${x},${y}`).toBeUndefined();
      }
    }
    expect(recording.at(26, 20)).toBe(bHex);
    expect(recording.at(31, 29)).toBe(bHex);
  });

  it("throws an Error for a letter that is not in the sheet", () => {
    const clips = makeLetterClips();
    const recording = recordingSurface();
    expect(() => write(recording.surface, clips, "?", 0, 0)).toThrow();
    expect(() => write(recording.surface, clips, "a", 0, 0)).toThrow();
  });

  it("contains every letter of all front names and city names in LETTERS", () => {
    const allowed = new Set(LETTERS);
    for (const name of Object.values(names)) {
      if (name === undefined) {
        continue;
      }
      for (const letter of name) {
        expect(allowed.has(letter), `front "${name}": "${letter}"`).toBe(true);
      }
    }
    for (const city of cities) {
      for (const letter of city.name.toUpperCase()) {
        expect(allowed.has(letter), `city "${city.name}": "${letter}"`).toBe(
          true,
        );
      }
    }
  });
});
