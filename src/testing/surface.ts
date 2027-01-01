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
  const surface: Surface = {
    draw({ width, height, data }, x, y) {
      expectWhole(x, y);
      for (let i = 0; i < width * height; i++) {
        const [red, green, blue, alpha] = data.subarray(4 * i, 4 * i + 4);
        if (alpha > 0) {
          const colour = [red, green, blue]
            .map((value) => value.toString(16).padStart(2, "0"))
            .join("");
          set(x + (i % width), y + Math.floor(i / width), `#${colour}`);
        }
      }
    },
    fill(colour, x, y, width, height) {
      expectWhole(x, y, width, height);
      const right = Math.min(x + width, VIEW_WIDTH);
      const bottom = Math.min(y + height, VIEW_HEIGHT);
      for (let py = Math.max(y, 0); py < bottom; py++) {
        for (let px = Math.max(x, 0); px < right; px++) {
          pixels[py * VIEW_WIDTH + px] = colour;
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
