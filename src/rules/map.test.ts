import { describe, expect, it } from "vitest";
import {
  cities,
  cityAt,
  distance,
  doorwayAt,
  LINE_LENGTH,
  START_X,
  VIEW_WIDTH,
  wrap,
} from "./map";

const [south] = cities;

describe("wrap", () => {
  it.each([
    [0, 0],
    [12.5, 12.5],
    [LINE_LENGTH, 0],
    [LINE_LENGTH + 3, 3],
    [-1, LINE_LENGTH - 1],
    [-2 * LINE_LENGTH - 1, LINE_LENGTH - 1],
    [-1e-17, 0],
  ])("brings %d to %d", (x, expected) => {
    expect(wrap(x)).toBe(expected);
  });
});

describe("distance", () => {
  it("is positive to the right and negative to the left", () => {
    expect(distance(100, 130)).toBe(30);
    expect(distance(130, 100)).toBe(-30);
  });

  it("takes the shorter way across the end of the line", () => {
    expect(distance(LINE_LENGTH - 10, 20)).toBe(30);
    expect(distance(20, LINE_LENGTH - 10)).toBe(-30);
  });
});

describe("cityAt", () => {
  it("finds South City from its first to its last pixel", () => {
    expect(cityAt(0)?.name).toBe("South City");
    expect(cityAt(south.length - 1)?.name).toBe("South City");
  });

  it("finds no city on open land", () => {
    expect(cityAt(south.length)).toBeUndefined();
    expect(cityAt(LINE_LENGTH - 1)).toBeUndefined();
  });

  it("finds the city again across the end of the line", () => {
    expect(cityAt(LINE_LENGTH)?.name).toBe("South City");
  });
});

describe("doorwayAt", () => {
  const building = south.buildings.find(({ id }) => id === "blueFlats");
  if (!building?.doorway) {
    throw new Error("the blue flats have no doorway");
  }
  const { doorway } = building;
  const start = building.x + doorway.x;
  const end = start + doorway.width;
  const found = { buildingId: "blueFlats", middle: (start + end) / 2 };

  it("finds a doorway from its start up to but not including its end", () => {
    expect(doorwayAt(start - 0.1)).toBeUndefined();
    expect(doorwayAt(start)).toEqual(found);
    expect(doorwayAt(end - 0.1)).toEqual(found);
    expect(doorwayAt(end)).toBeUndefined();
  });

  it("finds it again across the end of the line", () => {
    expect(doorwayAt(start + LINE_LENGTH)).toEqual(found);
    expect(doorwayAt(start - LINE_LENGTH)).toEqual(found);
  });

  it("finds nothing at a closed door and on open land", () => {
    const closed = south.buildings.find(({ id }) => id === "laundry");
    if (!closed) {
      throw new Error("there is no laundry");
    }
    expect(closed.doorway).toBeUndefined();
    for (let x = closed.x; x < closed.x + closed.width; x++) {
      expect(doorwayAt(x)).toBeUndefined();
    }
    expect(doorwayAt(south.length + 10)).toBeUndefined();
  });
});

describe("the map", () => {
  it("starts the character in South City", () => {
    expect(cityAt(START_X)).toBe(south);
  });

  it("makes a city with its open land 15 to 17 screens long", () => {
    for (const city of cities) {
      const screens = (city.length + city.openLand.length) / VIEW_WIDTH;
      expect(screens).toBeGreaterThanOrEqual(15);
      expect(screens).toBeLessThanOrEqual(17);
    }
  });

  it("makes open land one to two screens long", () => {
    for (const { openLand } of cities) {
      expect(openLand.length).toBeGreaterThanOrEqual(VIEW_WIDTH);
      expect(openLand.length).toBeLessThanOrEqual(2 * VIEW_WIDTH);
    }
  });

  it("has a doorway in South City and each one inside its building", () => {
    const doorways = south.buildings.flatMap(({ width, doorway }) =>
      doorway ? [{ ...doorway, limit: width }] : [],
    );
    expect(doorways.length).toBeGreaterThan(0);
    for (const { x, width, limit } of doorways) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(width).toBeGreaterThan(0);
      expect(x + width).toBeLessThanOrEqual(limit);
    }
  });

  it("places the buildings side by side within the city", () => {
    for (const city of cities) {
      let end = 0;
      for (const building of city.buildings) {
        expect(building.x).toBeGreaterThanOrEqual(end);
        end = building.x + building.width;
      }
      expect(end).toBeLessThanOrEqual(city.length);
    }
  });
});
