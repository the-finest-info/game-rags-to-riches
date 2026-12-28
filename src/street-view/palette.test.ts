import { describe, expect, it } from "vitest";
import { daytime, night, type Palette } from "./palette";

/** Brightness of a colour from 0 to 255. */
function brightness(colour: string): number {
  const [, red, green, blue] = /^#(..)(..)(..)$/.exec(colour) ?? [];
  return (
    0.3 * parseInt(red, 16) +
    0.6 * parseInt(green, 16) +
    0.1 * parseInt(blue, 16)
  );
}

function colours({ walls, ...rest }: Palette): Record<string, string> {
  const all: Record<string, string> = { ...rest };
  for (const [name, { wall, trim }] of Object.entries(walls)) {
    all[`${name} wall`] = wall;
    all[`${name} trim`] = trim;
  }
  return all;
}

describe("the night palette", () => {
  it("is darker than the daytime palette in every colour", () => {
    const bright = colours(daytime);
    const dark = colours(night);
    expect(Object.keys(dark)).toEqual(Object.keys(bright));
    for (const [name, colour] of Object.entries(dark)) {
      expect(brightness(colour), name).toBeLessThan(brightness(bright[name]));
    }
  });
});
