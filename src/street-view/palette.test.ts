import { describe, expect, it } from "vitest";
import type { Picture } from "../assets/artwork";
import { atNight } from "../assets/night";
import { cities } from "../rules/cities";
import { realArtwork } from "../testing/artwork";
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

/** Contrast of two colours after WCAG, from 1 to 21. */
function contrast(one: string, other: string): number {
  const luminance = (colour: string) => {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const value = parseInt(colour.slice(start, start + 2), 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [dark, bright] = [luminance(one), luminance(other)].sort(
    (a, b) => a - b,
  );
  return (bright + 0.05) / (dark + 0.05);
}

/** The most frequent opaque colour. */
function mainColour({ data }: Picture): string {
  const counts = new Map<string, number>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0) {
      const colour = [...data.subarray(i, i + 3)]
        .map((value) => value.toString(16).padStart(2, "0"))
        .join("");
      counts.set(`#${colour}`, (counts.get(`#${colour}`) ?? 0) + 1);
    }
  }
  return [...counts].sort(([, one], [, other]) => other - one)[0][0];
}

describe("both palettes", () => {
  it.each(["coin", "banknote", "bottle"])(
    "make every item stand out from the road: %s",
    (item) => {
      const artwork = realArtwork();
      const clip = artwork.clip("street/items", 0, item);
      expect(contrast(mainColour(clip), daytime.road)).toBeGreaterThan(3);
      const dark = atNight(clip, "lantern", artwork);
      expect(contrast(mainColour(dark), night.road)).toBeGreaterThan(3);
    },
  );

  it.each([
    ["daytime", daytime],
    ["night", night],
  ])("make the text of signs readable: %s", (_, palette) => {
    expect(contrast(palette.signText, palette.sign)).toBeGreaterThan(4.5);
  });

  it.each([
    ["daytime", daytime],
    ["night", night],
  ])("make every doorway stand out from its wall: %s", (_, palette) => {
    const open = cities.flatMap(({ buildings }) =>
      buildings.filter(({ doorway }) => doorway),
    );
    expect(open.length).toBeGreaterThan(0);
    for (const { id } of open) {
      const { wall } = palette.walls[id];
      expect(contrast(palette.doorLight, wall), id).toBeGreaterThan(3);
      expect(contrast(palette.doorLight, palette.door), id).toBeGreaterThan(3);
    }
  });
});

describe("the junkyard and the heads", () => {
  it.each([
    ["daytime", daytime],
    ["night", night],
  ])("can be made out: %s", (_, palette) => {
    expect(contrast(palette.dog, palette.scrap)).toBeGreaterThan(3);
    expect(contrast(palette.dog, palette.scrapShade)).toBeGreaterThan(3);
    expect(contrast(palette.bone, palette.dog)).toBeGreaterThan(3);
    // The beard is what tells one head from the other.
    expect(contrast(palette.hair, palette.skin)).toBeGreaterThan(3);
  });
});

describe("the station", () => {
  it.each([
    ["daytime", daytime],
    ["night", night],
  ])("stands out: %s", (_, palette) => {
    expect(contrast(palette.stairs, palette.stairwell)).toBeGreaterThan(3);
    expect(contrast(palette.doorLight, palette.station)).toBeGreaterThan(3);
  });
});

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
