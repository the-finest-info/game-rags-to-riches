import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkConfig, type Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { CAREER } from "./career";
import { type CareerJob, cities, type City, type DoorwayKind } from "./cities";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import { cityAt, distance, doorwayAt, stationPlaceAt, VIEW_WIDTH } from "./map";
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

function cityStartOf(city: City): number {
  let start = 0;
  for (const current of cities) {
    if (current === city) {
      return start;
    }
    start += current.length + current.openLand.length;
  }
  throw new Error(`unknown city ${city.name}`);
}

function doorsOf(place: DoorwayKind, cityName?: string): number[] {
  const positions: number[] = [];
  for (const city of cities) {
    if (!cityName || city.name === cityName) {
      const start = cityStartOf(city);
      for (const { x, doorway } of city.buildings) {
        if (doorway?.place === place) {
          positions.push(start + x + doorway.x + doorway.width / 2);
        }
      }
    }
  }
  return positions;
}

describe("North City places and regular job openingHours", () => {
  const north = cities.find(({ name }) => name === "North City");
  if (!north) {
    throw new Error("there is no North City");
  }

  it("has the required places in order, with the four regular jobs around the station", () => {
    const places = north.buildings.flatMap(({ doorway }) =>
      doorway ? [doorway.place] : [],
    );
    expect(places).toEqual([
      "packer",
      "clerk",
      "bank",
      "director",
      "manager",
      "restaurant",
      "northLoft",
      "allNightSnackBar",
      "restaurant",
    ]);

    const expectedIds: Record<CareerJob, string> = {
      packer: "shipping",
      clerk: "insurance",
      manager: "tradeHall",
      director: "glassTower",
    };
    for (const job of CAREER) {
      const building = north.buildings.find(
        ({ doorway }) => doorway?.place === job,
      );
      expect(building?.id, job).toBe(expectedIds[job]);
      expect(doorsOf(job)).toHaveLength(1);
      const [door] = doorsOf(job);
      expect(doorwayAt(door)?.place).toBe(job);
      const inCity = (building?.x ?? 0) + (building?.doorway?.x ?? 0);
      expect(inCity, job).toBeGreaterThanOrEqual(230);
      expect(inCity, job).toBeLessThanOrEqual(1470);
    }

    const leftOfStation = north.buildings
      .filter(({ x }) => x < north.station.x)
      .flatMap(({ doorway }) => (doorway ? [doorway.place] : []));
    const rightOfStation = north.buildings
      .filter(({ x }) => x >= north.station.x + north.station.width)
      .flatMap(({ doorway }) => (doorway ? [doorway.place] : []));
    expect(leftOfStation).toEqual(["packer", "clerk", "bank"]);
    expect(rightOfStation.slice(0, 2)).toEqual(["director", "manager"]);
  });

  it("keeps every way between places in North City within four widths of the picture", () => {
    const doors = north.buildings.flatMap(({ x, doorway }) =>
      doorway ? [x + doorway.x] : [],
    );
    const ends = [0, ...doors, north.length];
    ends.slice(1).forEach((x, index) => {
      expect(x - ends[index], `way to ${x}`).toBeLessThanOrEqual(
        4 * VIEW_WIDTH,
      );
    });
  });

  it("has a 24-hour store or snack bar within eight widths everywhere in all four cities", () => {
    const open = [...doorsOf("allNightStore"), ...doorsOf("allNightSnackBar")];
    for (const city of cities) {
      const from = cityStartOf(city);
      const to = from + city.length;
      for (let x = from; x <= to; x++) {
        const way = Math.min(...open.map((pos) => Math.abs(distance(x, pos))));
        expect(way, `${city.name}, ${x}`).toBeLessThanOrEqual(8 * VIEW_WIDTH);
      }
    }
  });

  it("returns startsAt, regularWork.onTimeHours later modulo 24, and five days for regular jobs", () => {
    for (const job of CAREER) {
      expect(openingHours(job, testConfig)).toEqual({
        opensAt: testConfig[job].startsAt,
        closesAt:
          (testConfig[job].startsAt + testConfig.regularWork.onTimeHours) % 24,
        openDays: 5,
      });
    }

    const late: Config = {
      ...testConfig,
      packer: { ...testConfig.packer, startsAt: 22, hours: 6 },
      regularWork: { ...testConfig.regularWork, onTimeHours: 4 },
    };
    expect(openingHours("packer", late)).toEqual({
      opensAt: 22,
      closesAt: 2,
      openDays: 5,
    });
    expect(isOpen("packer", at(FRIDAY, 21), late)).toBe(false);
    expect(isOpen("packer", at(FRIDAY, 22), late)).toBe(true);
    expect(isOpen("packer", at(FRIDAY, 1), late)).toBe(true);
    expect(isOpen("packer", at(FRIDAY, 2), late)).toBe(false);
    expect(isOpen("packer", at(SATURDAY, 22), late)).toBe(false);
  });

  it("opens regular jobs Monday to Friday during the on-time span only", () => {
    expect(isOpen("packer", at(MONDAY, 7), testConfig)).toBe(false);
    expect(isOpen("packer", at(MONDAY, 8), testConfig)).toBe(true);
    expect(isOpen("packer", at(MONDAY, 9), testConfig)).toBe(false);
    expect(isOpen("director", at(FRIDAY, 8), testConfig)).toBe(true);
    expect(isOpen("director", at(SATURDAY, 8), testConfig)).toBe(false);
    expect(isOpen("director", at(SUNDAY, 8), testConfig)).toBe(false);
    expect(isOpen("director", at(MONDAY + 7, 8), testConfig)).toBe(true);
  });
});

describe("ways to regular jobs with the delivered configuration", () => {
  const delivered = checkConfig(
    JSON.parse(readFileSync("public/config.json", "utf8")),
  );

  function northDoorOf(cityName: string): number {
    const city = cities.find(({ name }) => name === cityName);
    if (!city) {
      throw new Error(`unknown city ${cityName}`);
    }
    const door = city.station.doors.find(({ to }) => to === "North City");
    if (!door) {
      throw new Error(`no North City door in ${cityName}`);
    }
    return cityStartOf(city) + city.station.x + door.x + door.width / 2;
  }

  function reachesJob(
    fromX: number,
    job: CareerJob,
    withTicket: boolean,
  ): boolean {
    const [target] = doorsOf(job);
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
        tickets: withTicket ? 1 : 0,
        haircutUntilDay: 10,
        diplomaSteps: delivered.highSchool.steps,
        degreeSteps: delivered.college.steps,
        career: {
          ...start.player.career,
          daysWorked: { packer: 99, clerk: 99, manager: 99, director: 99 },
        },
      },
    };
    const { startsAt } = delivered[job];
    const deadlineHour = startsAt + delivered.regularWork.onTimeHours;
    const maxSteps =
      Math.ceil(
        ((deadlineHour - 7) * delivered.time.daytimeHourSeconds * 1000) /
          STEP_MS,
      ) + 200;

    for (let i = 0; i < maxSteps; i++) {
      const { activity, x } = state.character;
      if (activity.kind === "working" && activity.job === job) {
        return true;
      }
      if (state.time.hour >= deadlineHour && activity.kind !== "entering") {
        return false;
      }
      const inNorth = cityAt(x)?.name === "North City";
      let actions: Actions = { walk: null, presses: new Set() };
      if (!inNorth) {
        const atStation = stationPlaceAt(x);
        if (atStation?.kind === "door" && atStation.to === "North City") {
          actions = { walk: null, presses: new Set(["enter"]) };
        } else {
          const cityName = cityAt(x)?.name;
          if (cityName) {
            const stationX = northDoorOf(cityName);
            actions = {
              walk: distance(x, stationX) >= 0 ? "right" : "left",
              presses: new Set(),
            };
          }
        }
      } else if (doorwayAt(x)?.place !== job) {
        actions = {
          walk: distance(x, target) >= 0 ? "right" : "left",
          presses: new Set(),
        };
      } else if (isOpen(job, state.time, delivered)) {
        actions = { walk: null, presses: new Set(["enter"]) };
      }
      state = step(state, actions, delivered, random);
    }
    return false;
  }

  it.each(CAREER)(
    "reaches %s on time from South, East and West City with a ticket and from North City on foot",
    (job) => {
      const southHostels = doorsOf("hostel", "South City");
      const eastHostels = doorsOf("hostel", "East City");
      const westRooms = [
        ...doorsOf("westRooms", "West City"),
        ...doorsOf("westFlat", "West City"),
      ];
      const northLofts = doorsOf("northLoft", "North City");

      expect(southHostels.some((x) => reachesJob(x, job, true))).toBe(true);
      expect(eastHostels.some((x) => reachesJob(x, job, true))).toBe(true);
      expect(westRooms.some((x) => reachesJob(x, job, true))).toBe(true);
      expect(northLofts.some((x) => reachesJob(x, job, false))).toBe(true);
    },
  );
});
