import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkConfig, type Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities, type DoorwayKind, type SchoolKind } from "./cities";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import { distance, doorwayAt } from "./map";
import { isOpen, openingHours } from "./places";
import type { TimeState } from "./time";

const MONDAY = 1;
const FRIDAY = 5;
const SATURDAY = 6;
const SUNDAY = 7;

const at = (day: number, hour: number): TimeState => ({
  day,
  hour,
  elapsedMs: 0,
  playedMs: 0,
});

function doorsOf(place: DoorwayKind, cityName?: string): number[] {
  const positions: number[] = [];
  let cityStart = 0;
  for (const { name, buildings, length, openLand } of cities) {
    if (!cityName || name === cityName) {
      for (const { x, doorway } of buildings) {
        if (doorway?.place === place) {
          positions.push(cityStart + x + doorway.x + doorway.width / 2);
        }
      }
    }
    cityStart += length + openLand.length;
  }
  return positions;
}

describe("openingHours and isOpen for schools", () => {
  it("returns startsAt, onTimeHours later modulo 24, and five days", () => {
    expect(openingHours("highSchool", testConfig)).toEqual({
      opensAt: 8,
      closesAt: 9,
      openDays: 5,
    });
    expect(openingHours("college", testConfig)).toEqual({
      opensAt: 10,
      closesAt: 11,
      openDays: 5,
    });

    const late: Config = {
      ...testConfig,
      college: {
        ...testConfig.college,
        startsAt: 22,
        hours: 6,
        onTimeHours: 4,
      },
    };
    expect(openingHours("college", late)).toEqual({
      opensAt: 22,
      closesAt: 2,
      openDays: 5,
    });
  });

  it("opens Monday to Friday during the on-time span only", () => {
    expect(isOpen("highSchool", at(MONDAY, 7), testConfig)).toBe(false);
    expect(isOpen("highSchool", at(MONDAY, 8), testConfig)).toBe(true);
    expect(isOpen("highSchool", at(MONDAY, 9), testConfig)).toBe(false);
    expect(isOpen("highSchool", at(FRIDAY, 8), testConfig)).toBe(true);
    expect(isOpen("highSchool", at(SATURDAY, 8), testConfig)).toBe(false);
    expect(isOpen("highSchool", at(SUNDAY, 8), testConfig)).toBe(false);
    expect(isOpen("highSchool", at(MONDAY + 7, 8), testConfig)).toBe(true);

    expect(isOpen("college", at(MONDAY, 9), testConfig)).toBe(false);
    expect(isOpen("college", at(MONDAY, 10), testConfig)).toBe(true);
    expect(isOpen("college", at(MONDAY, 11), testConfig)).toBe(false);
    expect(isOpen("college", at(SATURDAY, 10), testConfig)).toBe(false);
  });

  it("handles an on-time span that crosses midnight", () => {
    const late: Config = {
      ...testConfig,
      college: {
        ...testConfig.college,
        startsAt: 22,
        hours: 6,
        onTimeHours: 4,
      },
    };
    expect(isOpen("college", at(FRIDAY, 21), late)).toBe(false);
    expect(isOpen("college", at(FRIDAY, 22), late)).toBe(true);
    expect(isOpen("college", at(FRIDAY, 1), late)).toBe(true);
    expect(isOpen("college", at(FRIDAY, 2), late)).toBe(false);
    expect(isOpen("college", at(SATURDAY, 22), late)).toBe(false);
  });
});

describe("schools on the map", () => {
  it("places highSchool in West City and college at the left end of East City", () => {
    const west = cities.find(({ name }) => name === "West City");
    const east = cities.find(({ name }) => name === "East City");
    const highSchool = west?.buildings.find(({ id }) => id === "highSchool");
    const college = east?.buildings.find(({ id }) => id === "college");

    expect(highSchool?.doorway?.place).toBe("highSchool");
    expect(college?.doorway?.place).toBe("college");
    expect(college?.x).toBe(0);
    expect(east?.buildings[0].id).toBe("college");

    expect(doorsOf("highSchool")).toHaveLength(1);
    expect(doorsOf("highSchool", "West City")).toHaveLength(1);
    expect(doorsOf("college")).toHaveLength(1);
    expect(doorsOf("college", "East City")).toHaveLength(1);

    const allIds = cities.flatMap(({ buildings }) =>
      buildings.map(({ id }) => id),
    );
    expect(allIds).not.toContain("tiles");
    expect(allIds).not.toContain("school");

    for (const school of ["highSchool", "college"] as const) {
      const [door] = doorsOf(school);
      expect(doorwayAt(door)?.place).toBe(school);
    }
  });
});

describe("ways on foot with the delivered configuration", () => {
  const file = checkConfig(
    JSON.parse(readFileSync("public/config.json", "utf8")),
  );
  const nobody = { dayChancePercent: 0, nightChancePercent: 0 };
  /** Without enemies: only the length of the way counts here. */
  const delivered: Config = {
    ...file,
    robber: { ...file.robber, ...nobody },
    police: { ...file.police, ...nobody },
    taxCollector: { ...file.taxCollector, ...nobody },
  };

  function reachesOnTime(fromX: number, school: SchoolKind): boolean {
    const [target] = doorsOf(school);
    const random = seededRandom();
    const start = startGame(delivered, random);
    let state: GameState = {
      ...start,
      time: { day: MONDAY, hour: 7, elapsedMs: 0, playedMs: 0 },
      character: { ...start.character, x: fromX },
      player: {
        ...start.player,
        food: 100,
        rest: 100,
        alcohol: 0,
        moneyCents: delivered.college.priceCents,
        diplomaSteps: school === "college" ? delivered.highSchool.steps : 0,
      },
    };
    const { startsAt, onTimeHours } = delivered[school];
    const deadlineHour = startsAt + onTimeHours;
    const maxSteps =
      Math.ceil(
        ((deadlineHour - 7) * delivered.time.daytimeHourSeconds * 1000) /
          STEP_MS,
      ) + 200;

    for (let i = 0; i < maxSteps; i++) {
      const { activity, x } = state.character;
      if (activity.kind === "working" && activity.job === school) {
        return true;
      }
      if (state.time.hour >= deadlineHour && activity.kind !== "entering") {
        return false;
      }
      const atDoor = doorwayAt(x)?.place === school;
      let actions: Actions = { walk: null, presses: new Set() };
      if (!atDoor) {
        actions = {
          walk: distance(x, target) >= 0 ? "right" : "left",
          presses: new Set(),
        };
      } else if (
        activity.kind === "standing" &&
        isOpen(school, state.time, delivered)
      ) {
        actions = { walk: null, presses: new Set(["enter"]) };
      }
      state = step(state, actions, delivered, random);
    }
    return false;
  }

  it("reaches the high school on foot from a house with rooms in West City", () => {
    const roomDoors = [
      ...doorsOf("westRooms", "West City"),
      ...doorsOf("westFlat", "West City"),
    ];
    expect(roomDoors.length).toBeGreaterThan(0);
    expect(roomDoors.some((x) => reachesOnTime(x, "highSchool"))).toBe(true);
  });

  it("reaches the college on foot from the hostel in East City", () => {
    const hostelDoors = doorsOf("hostel", "East City");
    expect(hostelDoors.length).toBeGreaterThan(0);
    expect(hostelDoors.some((x) => reachesOnTime(x, "college"))).toBe(true);
  });
});
