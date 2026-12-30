import { describe, expect, it } from "vitest";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities } from "./cities";
import { type GameState, startGame, step } from "./game";
import {
  arrivalAt,
  cityAt,
  distance,
  doorwayAt,
  LINE_LENGTH,
  START_X,
  stationPlaceAt,
  VIEW_WIDTH,
  wrap,
} from "./map";

const [south] = cities;

/** Each station with its city and its position on the line. */
const stations = cities.map(({ name, station }, index) => ({
  ...station,
  name,
  start: cities
    .slice(0, index)
    .reduce(
      (sum, { length, openLand }) => sum + length + openLand.length,
      station.x,
    ),
}));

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

  it("changes at every edge of a city", () => {
    let start = 0;
    for (const city of cities) {
      const end = start + city.length;
      expect(cityAt(start - 0.1)).toBeUndefined();
      expect(cityAt(start)).toBe(city);
      expect(cityAt(end - 0.1)).toBe(city);
      expect(cityAt(end)).toBeUndefined();
      start = end + city.openLand.length;
    }
    expect(start).toBe(LINE_LENGTH);
  });

  it("finds the city again across the end of the line", () => {
    expect(cityAt(LINE_LENGTH)?.name).toBe("South City");
  });
});

describe("doorwayAt", () => {
  const building = south.buildings.find(({ id }) => id === "nightStore");
  if (!building?.doorway) {
    throw new Error("the night store has no doorway");
  }
  const { doorway } = building;
  const start = building.x + doorway.x;
  const end = start + doorway.width;
  const found = {
    buildingId: "nightStore",
    place: "allNightStore",
    middle: (start + end) / 2,
  };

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
    const closed = south.buildings.find(({ id }) => id === "greenFlats");
    if (!closed) {
      throw new Error("there are no green flats");
    }
    expect(closed.doorway).toBeUndefined();
    for (let x = closed.x; x < closed.x + closed.width; x++) {
      expect(doorwayAt(x)).toBeUndefined();
    }
    expect(doorwayAt(south.length + 10)).toBeUndefined();
  });
});

describe("stationPlaceAt", () => {
  it.each(stations)("finds window and open doors in $name", (city) => {
    const { name, start, window, doors } = city;
    const edges = (left: number, width: number) => [
      stationPlaceAt(left - 0.1),
      stationPlaceAt(left),
      stationPlaceAt(left + width - 0.1),
      stationPlaceAt(left + width),
    ];
    const none = undefined;
    const booth = { kind: "window" };
    expect(edges(start + window.x, window.width)).toEqual([
      none,
      booth,
      booth,
      none,
    ]);
    for (const { to, x, width } of doors) {
      const middle = start + x + width / 2;
      const door = to === name ? none : { kind: "door", to, middle };
      expect(edges(start + x, width), to).toEqual([none, door, door, none]);
    }
  });

  it.each(stations)("finds nothing beside the station in $name", (city) => {
    expect(stationPlaceAt(city.start - 1)).toBeUndefined();
    expect(stationPlaceAt(city.start + city.width)).toBeUndefined();
  });

  it("finds nothing on open land", () => {
    expect(stationPlaceAt(south.length + 10)).toBeUndefined();
  });

  it("finds a place again beyond the ends of the line", () => {
    const [{ start, doors }] = stations;
    const x = start + doors[0].x;
    const door = stationPlaceAt(x);
    expect(door).toMatchObject({ kind: "door", to: "North City" });
    expect(stationPlaceAt(x + LINE_LENGTH)).toEqual(door);
    expect(stationPlaceAt(x - LINE_LENGTH)).toEqual(door);
  });
});

describe("arrivalAt", () => {
  it.each(stations)("is the middle of the own door in $name", (station) => {
    const door = station.doors.find(({ to }) => to === station.name);
    const { x = NaN, width = NaN } = door ?? {};
    expect(arrivalAt(station.name)).toBe(station.start + x + width / 2);
    expect(cityAt(arrivalAt(station.name))?.name).toBe(station.name);
  });
});

describe("the map", () => {
  it("joins the four cities in their order", () => {
    expect(cities.map(({ name }) => name)).toEqual([
      "South City",
      "West City",
      "East City",
      "North City",
    ]);
  });

  it("has two signs on each open land that name the cities beside it", () => {
    cities.forEach(({ name, openLand }, index) => {
      const next = cities[(index + 1) % cities.length].name;
      expect(openLand.signs).toHaveLength(2);
      const [first, second] = openLand.signs;
      for (const sign of openLand.signs) {
        expect(sign).toMatchObject({ left: name, right: next });
      }
      // Near either end, but whole on the open land.
      expect(first.x).toBeGreaterThan(55);
      expect(first.x).toBeLessThan(openLand.length / 3);
      expect(second.x).toBeGreaterThan((openLand.length * 2) / 3);
      expect(second.x).toBeLessThan(openLand.length - 55);
    });
  });

  it("gives every building a name of its own", () => {
    const ids = cities.flatMap(({ buildings }) =>
      buildings.map(({ id }) => id),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has the required places in every city", () => {
    const places = cities.map(({ buildings }) =>
      buildings.flatMap(({ doorway }) => (doorway ? [doorway.place] : [])),
    );
    expect(places).toEqual([
      [
        "junkyard",
        "butcher",
        "foodShop",
        "allNightStore",
        "hostel",
        "restaurant",
        "pawnShop",
        "wineShop",
        "soupKitchen",
        "hostel",
        "allNightStore",
      ],
      [
        "petrol",
        "snackBar",
        "barber",
        "liquorStore",
        "restaurant",
        "highSchool",
        "westRooms",
        "pawnShop",
        "westFlat",
        "carpets",
        "allNightSnackBar",
        "danceHall",
        "bar",
      ],
      [
        "college",
        "restaurant",
        "library",
        "hostel",
        "allNightSnackBar",
        "theatre",
        "eastRooms",
      ],
      [
        "packer",
        "clerk",
        "bank",
        "director",
        "manager",
        "restaurant",
        "northLoft",
        "allNightSnackBar",
        "restaurant",
      ],
    ]);
  });

  it("has the butcher between the junkyard and the food shop", () => {
    const first = south.buildings.slice(0, 3);
    expect(first.map(({ doorway }) => doorway?.place)).toEqual([
      "junkyard",
      "butcher",
      "foodShop",
    ]);
  });

  /** The left edges of the doorways, from the start of the city. */
  const doorsOf = ({ buildings }: (typeof cities)[number]) =>
    buildings.flatMap(({ x, doorway }) =>
      doorway ? [{ ...doorway, x: x + doorway.x }] : [],
    );

  it.each([
    ["South City", 3],
    ["West City", 3],
    ["East City", 4],
  ])("has no way in %s longer than %d pictures to a place", (name, most) => {
    const city = cities.find((candidate) => candidate.name === name) ?? south;
    expect(city.name).toBe(name);
    const ends = [0, ...doorsOf(city).map(({ x }) => x), city.length];
    ends.slice(1).forEach((x, index) => {
      expect(x - ends[index], `way to ${x}`).toBeLessThanOrEqual(
        most * VIEW_WIDTH,
      );
    });
  });

  it("has food at night near everywhere but in North City", () => {
    let start = 0;
    const open: number[] = [];
    const streets: { name: string; from: number; to: number }[] = [];
    for (const city of cities) {
      for (const { place, x } of doorsOf(city)) {
        if (place === "allNightStore" || place === "allNightSnackBar") {
          open.push(start + x);
        }
      }
      streets.push({ name: city.name, from: start, to: start + city.length });
      start += city.length + city.openLand.length;
    }
    const names = ["South City", "West City", "East City"];
    const checked = streets.filter(({ name }) => names.includes(name));
    expect(checked).toHaveLength(3);
    for (const { name, from, to } of checked) {
      for (let x = from; x <= to; x++) {
        const way = Math.min(...open.map((at) => Math.abs(distance(x, at))));
        expect(way, `${name}, ${x}`).toBeLessThanOrEqual(8 * VIEW_WIDTH);
      }
    }
  });

  it("has a store open all night near the start and near West City", () => {
    const [first, second, ...others] = doorsOf(south)
      .filter(({ place }) => place === "allNightStore")
      .map(({ x }) => x);
    expect(others).toEqual([]);
    expect(Math.abs(first - START_X)).toBeLessThanOrEqual(VIEW_WIDTH);
    expect(south.length - second).toBeLessThanOrEqual(VIEW_WIDTH);
  });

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

  it("makes every place wide enough and keeps its doorway inside", () => {
    for (const { buildings } of cities) {
      for (const { id, width: limit, doorway } of buildings) {
        if (doorway) {
          const { x, width } = doorway;
          expect(limit, id).toBeGreaterThanOrEqual(200);
          expect(x, id).toBeGreaterThanOrEqual(0);
          expect(width, id).toBeGreaterThan(0);
          expect(x + width, id).toBeLessThanOrEqual(limit);
        }
      }
    }
  });

  it("keeps the length of the cities", () => {
    expect(cities.map(({ length }) => length)).toEqual([
      4920, 4920, 4920, 4920,
    ]);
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

  it("places the station between two buildings", () => {
    for (const { buildings, station } of cities) {
      const end = station.x + station.width;
      const left = buildings.filter(({ x }) => x < station.x);
      const right = buildings.filter(({ x }) => x >= station.x);
      expect(left.length).toBeGreaterThan(0);
      expect(right.length).toBeGreaterThan(0);
      for (const { x, width } of left) {
        expect(x + width).toBeLessThanOrEqual(station.x);
      }
      for (const { x } of right) {
        expect(x).toBeGreaterThanOrEqual(end);
      }
    }
  });

  it("gives every station four doors and a window from left to right", () => {
    for (const { doors, window, width } of stations) {
      expect(doors.map(({ to }) => to)).toEqual([
        "North City",
        "East City",
        "South City",
        "West City",
      ]);
      let end = 0;
      for (const part of [...doors, window]) {
        expect(part.x).toBeGreaterThan(end);
        expect(part.width).toBeGreaterThan(0);
        end = part.x + part.width;
      }
      expect(end).toBeLessThanOrEqual(width);
    }
  });
});

describe("a walk around the whole line", () => {
  it.each([
    ["right", ["South", "", "West", "", "East", "", "North", "", "South"]],
    ["left", ["South", "", "North", "", "East", "", "West", "", "South"]],
  ] as const)("to the %s ends where it began", (walk, expected) => {
    const steps = 2000;
    const config = {
      ...testConfig,
      // A step lasts 10 ms.
      walking: { speedPixelsPerSecond: (LINE_LENGTH / steps) * 100 },
    };
    const random = seededRandom();
    let state: GameState = startGame(config, random);
    const names = ["South"];
    for (let i = 0; i < steps; i++) {
      state = step(state, { walk, presses: new Set() }, config, random);
      const name = cityAt(state.character.x)?.name.replace(" City", "") ?? "";
      if (name !== names.at(-1)) {
        names.push(name);
      }
    }
    expect(names).toEqual(expected);
    expect(state.character.x).toBeCloseTo(START_X);
  });
});
