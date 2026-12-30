import { describe, expect, it } from "vitest";
import { testConfig } from "../testing/config";
import { cities } from "./cities";
import { doorwayAt } from "./map";
import { isOpen, openingHours } from "./places";

const JOB_PLACES = [
  "petrol",
  "carpets",
  "danceHall",
  "library",
  "theatre",
] as const;

const SHOPS = [
  "allNightStore",
  "foodShop",
  "wineShop",
  "liquorStore",
  "bar",
  "snackBar",
  "allNightSnackBar",
  "restaurant",
  "soupKitchen",
  "pawnShop",
  "barber",
  "butcher",
  "junkyard",
  "hostel",
  "westRooms",
  "westFlat",
  "eastRooms",
  "northLoft",
] as const;

const at = (day: number, hour: number) => ({
  day,
  hour,
  elapsedMs: 0,
  playedMs: 0,
});

describe("openingHours", () => {
  it.each(SHOPS)("returns the hours of %s", (place) => {
    const { opensAt, closesAt, openDays } = testConfig[place];
    expect(openingHours(place, testConfig)).toMatchObject({
      opensAt,
      closesAt,
      openDays,
    });
  });

  it.each(JOB_PLACES)("returns the hours of the job offered at %s", (place) => {
    const job = testConfig[testConfig.workplaces[place]];
    expect(openingHours(place, testConfig)).toMatchObject({
      opensAt: job.opensAt,
      closesAt: job.closesAt,
      openDays: job.openDays,
    });
  });

  it("follows another job assigned to a place", () => {
    const config = {
      ...testConfig,
      workplaces: {
        ...testConfig.workplaces,
        petrol: "carryCarpets" as const,
        library: "carryCarpets" as const,
      },
    };
    const expected = { opensAt: 8, closesAt: 11, openDays: 7 };
    expect(openingHours("petrol", config)).toMatchObject(expected);
    expect(openingHours("library", config)).toMatchObject(expected);
  });
});

describe("isOpen for irregular places of work", () => {
  it.each([
    ["petrol", 11, 12, 16, 17],
    ["carpets", 7, 8, 10, 11],
    ["danceHall", 8, 9, 11, 12],
    ["library", 9, 10, 15, 16],
    ["theatre", 11, 12, 14, 15],
  ] as const)(
    "opens and closes %s by its job's hours",
    (place, before, first, last, closed) => {
      expect(isOpen(place, at(1, before), testConfig)).toBe(false);
      expect(isOpen(place, at(1, first), testConfig)).toBe(true);
      expect(isOpen(place, at(1, last), testConfig)).toBe(true);
      expect(isOpen(place, at(1, closed), testConfig)).toBe(false);
      expect(isOpen(place, at(7, first), testConfig)).toBe(true);
    },
  );

  it("respects openDays and overnight hours of the job", () => {
    const config = {
      ...testConfig,
      washCars: {
        ...testConfig.washCars,
        opensAt: 22,
        closesAt: 4,
        openDays: 5,
      },
    };
    expect(isOpen("petrol", at(5, 21), config)).toBe(false);
    expect(isOpen("petrol", at(5, 22), config)).toBe(true);
    expect(isOpen("petrol", at(5, 3), config)).toBe(true);
    expect(isOpen("petrol", at(5, 4), config)).toBe(false);
    expect(isOpen("petrol", at(6, 22), config)).toBe(false);
    expect(isOpen("petrol", at(8, 22), config)).toBe(true);
  });

  it("uses the hours of a reassigned job", () => {
    const config = {
      ...testConfig,
      workplaces: { ...testConfig.workplaces, petrol: "carryCarpets" as const },
    };
    expect(isOpen("petrol", at(1, 8), config)).toBe(true);
    expect(isOpen("petrol", at(1, 12), config)).toBe(false);
  });
});

describe("places of work on the map", () => {
  it("puts irregular places of work in West and East City only", () => {
    const jobPlaces = new Set<string>(JOB_PLACES);
    const byCity = cities.map(({ name, buildings }) => [
      name,
      buildings.flatMap(({ doorway }) =>
        doorway && jobPlaces.has(doorway.place) ? [doorway.place] : [],
      ),
    ]);
    expect(byCity).toEqual([
      ["South City", []],
      ["West City", ["petrol", "carpets", "danceHall"]],
      ["East City", ["library", "theatre"]],
      ["North City", []],
    ]);
  });

  it.each(JOB_PLACES)(
    "gives %s its own doorway found by doorwayAt",
    (place) => {
      let cityStart = 0;
      const found: { buildingId: string; middle: number }[] = [];
      for (const { buildings, length, openLand } of cities) {
        for (const { id, x, doorway } of buildings) {
          if (doorway?.place === place) {
            const middle = cityStart + x + doorway.x + doorway.width / 2;
            found.push({ buildingId: id, middle });
          }
        }
        cityStart += length + openLand.length;
      }
      expect(found).toHaveLength(1);
      expect(found[0].buildingId).toBe(place);
      expect(doorwayAt(found[0].middle)).toEqual({
        buildingId: place,
        place,
        middle: found[0].middle,
      });
    },
  );
});
