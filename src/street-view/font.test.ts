import { describe, expect, it, vi } from "vitest";
import { drawText, textWidth } from "./font";
import { fronts } from "./fronts";

describe("drawText", () => {
  it("draws a letter pixel by pixel in the given size", () => {
    const fill = vi.fn();
    drawText(fill, "L", 10, 20, 2);
    expect(fill.mock.calls).toEqual([
      [10, 20, 2, 2],
      [10, 22, 2, 2],
      [10, 24, 2, 2],
      [10, 26, 2, 2],
      [10, 28, 2, 2],
      [12, 28, 2, 2],
      [14, 28, 2, 2],
    ]);
  });

  it("refuses a letter it does not have", () => {
    expect(() => drawText(vi.fn(), "?", 0, 0, 1)).toThrow('no letter "?"');
  });

  it("has all letters of the signs", () => {
    for (const { sign } of Object.values(fronts)) {
      expect(() => drawText(vi.fn(), sign ?? "", 0, 0, 1)).not.toThrow();
    }
  });
});

describe("textWidth", () => {
  it("counts letters and the gaps between them", () => {
    expect(textWidth("AB", 2)).toBe(14);
  });
});
