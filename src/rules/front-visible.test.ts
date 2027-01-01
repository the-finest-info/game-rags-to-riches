import { describe, expect, it } from "vitest";
import { type BuildingId, cities } from "./cities";
import { isFrontVisible, LINE_LENGTH, VIEW_WIDTH } from "./map";

const HALF = VIEW_WIDTH / 2;

function boundsOf(id: BuildingId): {
  readonly start: number;
  readonly width: number;
} {
  let cityStart = 0;
  for (const city of cities) {
    for (const building of city.buildings) {
      if (building.id === id) {
        return { start: cityStart + building.x, width: building.width };
      }
    }
    cityStart += city.length + city.openLand.length;
  }
  throw new Error(`no building ${id}`);
}

describe("isFrontVisible", () => {
  it.each(["owlBar", "music"] as const)(
    "checks one column at either edge of %s, including fractional positions",
    (id) => {
      const { start, width } = boundsOf(id);
      const end = start + width;

      // Left edge: visible when camera >= start - (HALF - 1).
      expect(isFrontVisible(id, start - HALF)).toBe(false);
      expect(isFrontVisible(id, start - HALF + 1)).toBe(true);
      expect(isFrontVisible(id, start - HALF + 0.49)).toBe(false);
      expect(isFrontVisible(id, start - HALF + 0.5)).toBe(true);

      // Right edge: visible when camera <= end + HALF - 1.
      expect(isFrontVisible(id, end + HALF - 1)).toBe(true);
      expect(isFrontVisible(id, end + HALF)).toBe(false);
      expect(isFrontVisible(id, end + HALF - 0.51)).toBe(true);
      expect(isFrontVisible(id, end + HALF - 0.5)).toBe(false);
    },
  );

  it("sees a building at one end of the line from the other end", () => {
    // junkyard starts at 0 in South City.
    expect(isFrontVisible("junkyard", LINE_LENGTH - HALF)).toBe(false);
    expect(isFrontVisible("junkyard", LINE_LENGTH - HALF + 1)).toBe(true);
    expect(isFrontVisible("junkyard", LINE_LENGTH - HALF + 0.49)).toBe(false);
    expect(isFrontVisible("junkyard", LINE_LENGTH - HALF + 0.5)).toBe(true);
  });
});
