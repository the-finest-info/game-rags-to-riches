import { expect } from "vitest";
import { VIEW_WIDTH } from "../rules/map";
import { type Surface, VIEW_HEIGHT } from "../street-view/surface";

/** A surface that keeps the colour of every pixel drawn on it, e.g. "#f5c838". */
export function recordingSurface() {
  const pixels = new Array<string | undefined>(VIEW_WIDTH * VIEW_HEIGHT).fill(
    undefined,
  );
  const set = (x: number, y: number, colour: string) => {
    if (x >= 0 && x < VIEW_WIDTH && y >= 0 && y < VIEW_HEIGHT) {
      pixels[y * VIEW_WIDTH + x] = colour;
    }
  };
  const expectWhole = (...values: number[]) => {
    for (const value of values) {
      expect(Number.isInteger(value)).toBe(true);
    }
  };
  // Pictures have many pixels, but only a few colours.
  const colours = new Map<number, string>();
  const surface: Surface = {
    draw({ width, height, data }, x, y) {
      expectWhole(x, y);
      for (let i = 0; i < width * height; i++) {
        if (data[4 * i + 3] > 0) {
          const key =
            (data[4 * i] << 16) | (data[4 * i + 1] << 8) | data[4 * i + 2];
          const colour =
            colours.get(key) ?? `#${key.toString(16).padStart(6, "0")}`;
          colours.set(key, colour);
          set(x + (i % width), y + Math.floor(i / width), colour);
        }
      }
    },
  };
  return {
    surface,
    at: (x: number, y: number) => pixels[y * VIEW_WIDTH + x],
    count: () => pixels.filter(Boolean).length,
    picture: () => pixels.join(),
  };
}
