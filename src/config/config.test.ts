import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { testConfig as valid } from "../testing/config";
import { checkConfig, ConfigError, loadConfig } from "./config";

function problemsOf(json: unknown): readonly string[] {
  try {
    checkConfig(json);
  } catch (error) {
    if (error instanceof ConfigError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

const FOOD = [
  "allNightStore",
  "foodShop",
  "snackBar",
  "allNightSnackBar",
  "restaurant",
] as const;
const ALCOHOL = ["wineShop", "liquorStore", "bar"] as const;
const ROOMS = ["westRooms", "westFlat", "eastRooms", "northLoft"] as const;
const PLACES = [
  ...FOOD,
  ...ALCOHOL,
  "soupKitchen",
  "pawnShop",
  "barber",
  "butcher",
  "junkyard",
  "hostel",
  ...ROOMS,
] as const;

/** Expects one problem for each wrong value of a key and for a missing one. */
function checkKey(
  group: keyof typeof valid,
  key: string,
  wrong: readonly unknown[],
  expected: string,
) {
  for (const value of [...wrong, undefined]) {
    const json = { ...valid, [group]: { ...valid[group], [key]: value } };
    const problems = problemsOf(json);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`${group}.${key}`);
    expect(problems[0]).toContain(value === undefined ? "missing" : expected);
  }
}

describe("checkConfig", () => {
  it("returns the values of a valid file", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it("names a missing value", () => {
    expect(problemsOf({ ...valid, walking: {} })).toEqual([
      "walking.speedPixelsPerSecond is missing",
    ]);
  });

  it.each([["fast"], [null], [true], [0], [-1], [Infinity], [NaN]])(
    "refuses %s as a walking speed",
    (value) => {
      const problems = problemsOf({
        ...valid,
        walking: { speedPixelsPerSecond: value },
      });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(
        "walking.speedPixelsPerSecond must be a number greater than 0",
      );
    },
  );

  it.each([
    ["time", "daytimeHourSeconds", [0, -1, "1"], "greater than 0"],
    ["time", "nightHourSeconds", [0, -1, "1"], "greater than 0"],
    ["pickUp", "durationSeconds", [0, -1, "1"], "greater than 0"],
    ["pickUp", "reachPixels", [0, -1, "1"], "greater than 0"],
    ["doorway", "enterDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["doorway", "insideDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["subway", "ticketPriceCents", [0, 100000, 0.5, "1"], "from 1 to 99999"],
    ["subway", "purchaseDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["subway", "rideDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["bottles", "carryLimit", [-1, 0.5, "1"], "at least 0"],
    ["items", "coinCents", [0, 0.5, "1"], "at least 1"],
    ["items", "banknoteCents", [0, 0.5, "1"], "at least 1"],
    ["start", "moneyCents", [-1, 0.5, "1"], "whole number"],
    ["start", "bottles", [-1, 0.5, "1"], "whole number"],
    ["start", "tickets", [-1, 0.5, "1"], "whole number"],
    ["start", "food", [-1, 101, "1"], "from 0 to 100"],
    ["start", "rest", [-1, 101, "1"], "from 0 to 100"],
    ["start", "alcohol", [-1, 101, "1"], "from 0 to 100"],
    ["start", "bones", [-1, 0.5, "1"], "whole number"],
    ["start", "haircutDays", [-1, 0.5, "1"], "whole number"],
    ["sleep", "durationSeconds", [0, -1, "1"], "greater than 0"],
    ["sleep", "foodLeft", [-1, 101, "1"], "from 0 to 100"],
    ["sleep", "napHours", [0, 12, 0.5, "1"], "from 1 to 11"],
    ["drunk", "aboveAlcohol", [-1, 101, "1"], "from 0 to 100"],
    ["runDown", "fullFoodHours", [0, -1, "1"], "greater than 0"],
    ["runDown", "fullRestHours", [0, -1, "1"], "greater than 0"],
    ["runDown", "fullAlcoholHours", [0, -1, "1"], "greater than 0"],
    ["barber", "haircutDays", [0, 0.5, "1"], "at least 1"],
    ["butcher", "bones", [0, 100, 0.5, "1"], "from 1 to 99"],
    ["junkyard", "bottles", [0, 100, 0.5, "1"], "from 1 to 99"],
    ["bottles", "refundCents", [0, 100000, 0.5, "1"], "from 1 to 99999"],
    ["pawnShop", "ticketCents", [0, 100000, 0.5, "1"], "from 1 to 99999"],
  ] as const)("checks %s.%s", (group, key, wrong, expected) => {
    checkKey(group, key, wrong, expected);
  });

  it.each([1, 11])("allows %d hours of sleep in the daytime", (napHours) => {
    const sleep = { ...valid.sleep, napHours };
    expect(problemsOf({ ...valid, sleep })).toEqual([]);
  });

  it.each(PLACES)("checks the opening hours of %s", (place) => {
    checkKey(place, "opensAt", [-1, 24, 0.5, "1"], "from 0 to 23");
    checkKey(place, "closesAt", [-1, 24, 0.5, "1"], "from 0 to 23");
    checkKey(place, "openDays", [0, 8, 0.5, "1"], "from 1 to 7");
  });

  it.each([
    ...FOOD,
    ...ALCOHOL,
    "barber",
    "butcher",
    "hostel",
    ...ROOMS,
  ] as const)("checks the price of %s", (place) => {
    checkKey(place, "priceCents", [0, 100000, 0.5, "1"], "from 1 to 99999");
  });

  it("checks what food and drinks bring", () => {
    const wrong = [0, 100.5, "1"];
    for (const place of FOOD) {
      checkKey(place, "food", wrong, "greater than 0 and at most 100");
    }
    for (const place of ALCOHOL) {
      checkKey(place, "alcohol", wrong, "greater than 0 and at most 100");
    }
  });

  it.each(["hostel", ...ROOMS] as const)("checks the rest in %s", (place) => {
    const expected = "greater than 0 and at most 100";
    checkKey(place, "restPerHour", [0, 100.5, "1"], expected);
  });

  it("allows the first and the last hour, one day and small gains", () => {
    const hours = { opensAt: 23, closesAt: 0, openDays: 1 };
    const snackBar = { ...hours, priceCents: 99999, food: 0.5, rest: 0 };
    const bar = { ...hours, priceCents: 1, alcohol: 100 };
    expect(problemsOf({ ...valid, snackBar, bar })).toEqual([]);
  });

  it("allows empty pockets and full or empty meters", () => {
    const start = {
      moneyCents: 0,
      bottles: 0,
      tickets: 0,
      food: 0,
      rest: 100,
      alcohol: 0,
      bones: 0,
      haircutDays: 0,
      diplomaSteps: 0,
      degreeSteps: 0,
      bankCents: 0,
    };
    expect(problemsOf({ ...valid, start })).toEqual([]);
  });

  it.each([1, 99999])("allows a ticket for %d cents", (ticketPriceCents) => {
    const subway = { ...valid.subway, ticketPriceCents };
    expect(problemsOf({ ...valid, subway })).toEqual([]);
  });

  it("refuses more bottles at the start than the player can carry", () => {
    const bottles = { ...valid.bottles, carryLimit: 2 };
    const start = { ...valid.start, bottles: 3 };
    expect(problemsOf({ ...valid, bottles, start })).toEqual([
      "start.bottles must not exceed bottles.carryLimit, but is 3",
    ]);
    expect(
      problemsOf({ ...valid, bottles, start: { ...start, bottles: 2 } }),
    ).toEqual([]);
  });

  it("names a missing group", () => {
    expect(problemsOf({ ...valid, walking: undefined })).toEqual([
      "walking is missing",
    ]);
  });

  it.each([[5], ["x"], [null], [[]]])("refuses %j as a group", (group) => {
    expect(problemsOf({ ...valid, walking: group })).toEqual([
      "walking must be a group of values",
    ]);
  });

  it.each([[5], [null], [[]]])("refuses %j as a file", (json) => {
    expect(problemsOf(json)).toEqual(["the file must be a group of values"]);
  });

  it("ignores unknown keys", () => {
    const json = {
      ...valid,
      walking: { ...valid.walking, old: "x" },
      gone: 1,
    };
    expect(checkConfig(json)).toEqual(valid);
  });

  it("collects all problems", () => {
    const json = {
      ...valid,
      walking: { speedPixelsPerSecond: "fast" },
      time: undefined,
      start: { ...valid.start, food: 101 },
    };
    expect(problemsOf(json)).toEqual([
      'walking.speedPixelsPerSecond must be a number greater than 0, but is "fast"',
      "time is missing",
      "start.food must be a number from 0 to 100, but is 101",
    ]);
  });
});

describe("loadConfig", () => {
  it("loads the file and asks the server whether it has changed", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(valid)));
    await expect(loadConfig(fetch)).resolves.toEqual(valid);
    expect(fetch).toHaveBeenCalledWith("config.json", { cache: "no-cache" });
  });

  it.each([
    ["the server refuses it", async () => new Response("", { status: 404 })],
    ["the network fails", async () => Promise.reject(new TypeError("offline"))],
    ["it is no JSON", async () => new Response("{ walking")],
  ])("throws a ConfigError when %s", async (_, fetch) => {
    await expect(loadConfig(fetch)).rejects.toBeInstanceOf(ConfigError);
  });
});

describe("the delivered file", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("lets the player carry five bottles", () => {
    expect(checkConfig(json).bottles.carryLimit).toBe(5);
  });

  it("sells a ticket for two dollars", () => {
    expect(checkConfig(json).subway.ticketPriceCents).toBe(200);
  });

  it("opens the places as required", () => {
    const config = checkConfig(json);
    const hours = PLACES.map((place) => {
      const { opensAt, closesAt, openDays } = config[place];
      return [place, opensAt, closesAt, openDays];
    });
    expect(hours).toEqual([
      ["allNightStore", 0, 0, 7],
      ["foodShop", 9, 17, 5],
      ["snackBar", 7, 22, 7],
      ["allNightSnackBar", 0, 0, 7],
      ["restaurant", 7, 22, 7],
      ["wineShop", 9, 17, 5],
      ["liquorStore", 0, 0, 7],
      ["bar", 20, 7, 7],
      ["soupKitchen", 11, 15, 7],
      ["pawnShop", 9, 17, 5],
      ["barber", 9, 20, 7],
      ["butcher", 9, 17, 5],
      ["junkyard", 0, 0, 7],
      ["hostel", 20, 7, 7],
      ...ROOMS.map((room) => [room, 0, 0, 7]),
    ]);
  });

  it("has the required prices", () => {
    const config = checkConfig(json);
    const prices = [...FOOD, ...ALCOHOL].map(
      (place) => config[place].priceCents,
    );
    expect(prices).toEqual([100, 100, 100, 100, 400, 200, 200, 200]);
    expect(config.bottles.refundCents).toBe(20);
    expect(config.pawnShop.ticketCents).toBe(200);
  });

  it("has the required haircut, bones and bottles", () => {
    const { barber, butcher, junkyard, start } = checkConfig(json);
    expect(barber).toMatchObject({ priceCents: 400, haircutDays: 4 });
    expect(butcher).toMatchObject({ priceCents: 100, bones: 5 });
    expect(junkyard.bottles).toBe(5);
    expect(start).toMatchObject({ bones: 1, haircutDays: 0 });
  });

  it("lets the player sleep as required", () => {
    const config = checkConfig(json);
    const { hostel, westRooms, sleep } = config;
    expect(sleep.napHours).toBe(4);
    expect(hostel.priceCents).toBe(200);
    expect(ROOMS.map((room) => config[room].priceCents)).toEqual([
      1000, 2000, 2000, 4000,
    ]);
    // A night has 11 hours and fills the rest completely.
    expect(11 * hostel.restPerHour).toBeGreaterThanOrEqual(100);
    expect(10 * hostel.restPerHour).toBeLessThan(100);
    expect(westRooms.restPerHour).toBe(hostel.restPerHour);
    for (const cheap of ROOMS) {
      for (const dear of ROOMS) {
        if (config[cheap].priceCents < config[dear].priceCents) {
          expect(config[cheap].restPerHour).toBeLessThan(
            config[dear].restPerHour,
          );
        }
      }
    }
  });

  it("makes a meal bring more than four snacks", () => {
    const { restaurant, ...config } = checkConfig(json);
    for (const place of FOOD) {
      if (place !== "restaurant") {
        expect(4 * config[place].food).toBeLessThan(restaurant.food);
      }
    }
  });

  it("has a shorter hour at night than in the daytime", () => {
    const { time } = checkConfig(json);
    expect(time.nightHourSeconds).toBeLessThan(time.daytimeHourSeconds);
  });
});
