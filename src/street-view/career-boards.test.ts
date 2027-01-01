import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { CAREER } from "../rules/career";
import { type CareerJob, cities } from "../rules/cities";
import { type GameState, type PlayerState, startGame } from "../rules/game";
import { VIEW_WIDTH } from "../rules/map";
import { realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { coveredPlaces, doorAt, readText } from "../testing/street";
import { recordingSurface } from "../testing/surface";
import { names } from "./fronts";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const middle = VIEW_WIDTH / 2;

function draw(
  x: number,
  character: Partial<GameState["character"]> = {},
  time: number | Partial<GameState["time"]> = 12,
  config = testConfig,
  career: Partial<PlayerState["career"]> = {},
) {
  const recording = recordingSurface();
  const state = startGame(config, seededRandom());
  createStreetView(recording.surface, config, realArtwork()).draw({
    ...state,
    time: {
      ...state.time,
      ...(typeof time === "number" ? { hour: time } : time),
    },
    character: { ...state.character, x, ...character },
    player: {
      ...state.player,
      career: { ...state.player.career, ...career },
    },
  });
  return recording;
}

function jobBuilding(job: CareerJob) {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const building of buildings) {
      if (building.doorway?.place === job) {
        return {
          ...building,
          doorway: building.doorway,
          start: cityStart + building.x,
        };
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${job}`);
}

function drawJob(
  job: CareerJob,
  hour: number,
  config: Config = testConfig,
  career: Partial<PlayerState["career"]> = {},
  day = 1,
) {
  const { id, start, width, doorway } = jobBuilding(job);
  const camera = Math.round(
    width <= VIEW_WIDTH ? start + width / 2 : start + doorway.x - 60,
  );
  const recording = draw(
    camera,
    {
      activity: {
        kind: "inside",
        elapsedMs: 0,
        durationMs: 1000,
        place: job,
        traded: false,
        refusal: null,
      },
    },
    { day, hour },
    config,
    career,
  );
  const left = Math.max(middle + (start - camera), 0);
  const doorLeft = middle + (start + doorway.x - camera);
  const isDay = hour >= 7 && hour < 20;
  /** Where something covers the front at its door, right of it or above it. */
  const covered = () =>
    coveredPlaces(recording, id, middle + start - camera, doorway.x, isDay);
  return { recording, left, doorLeft, covered, isDay };
}

describe("regular job fronts and boards", () => {
  it("gives every regular job front a sign", () => {
    for (const job of CAREER) {
      const { id } = jobBuilding(job);
      expect(names[id], id).toBeTruthy();
    }
  });

  const expectedBoards: Record<
    CareerJob,
    {
      readonly conditions: readonly string[];
      readonly offer: readonly string[];
    }
  > = {
    packer: {
      conditions: ["HIGH SCHOOL"],
      offer: ["PACKER", "$50 TO 3PM"],
    },
    clerk: {
      conditions: ["HIGH SCHOOL", "3 DAYS PACKER"],
      offer: ["CLERK", "$100 TO 4PM"],
    },
    manager: {
      conditions: ["COLLEGE", "4 DAYS CLERK"],
      offer: ["MANAGER", "$1000 TO 5PM"],
    },
    director: {
      conditions: ["COLLEGE", "5 DAYS MANAGER"],
      offer: ["DIRECTOR", "$5000 TO 6PM"],
    },
  };

  it.each(CAREER.flatMap((job) => [12, 22].map((hour) => ({ job, hour }))))(
    "shows the boards of $job at $hour o'clock",
    ({ job, hour }) => {
      const { recording, left, doorLeft, isDay } = drawJob(job, hour);
      const band = (top: number, bottom: number) =>
        readText(recording, { left, right: doorLeft, top, bottom }, isDay);

      const { conditions, offer } = expectedBoards[job];
      const shownConditions = [
        band(0, GROUND_Y - 97),
        band(GROUND_Y - 97, GROUND_Y - 80),
      ].filter((text) => text !== "");
      expect(shownConditions).toEqual(conditions);
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual("MON-FRI 8AM-9AM");
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(offer[0]);
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(offer[1]);
    },
  );

  it("writes singular 1 DAY and omits the second line when daysBefore is 0", () => {
    const oneDay: Config = {
      ...testConfig,
      clerk: { ...testConfig.clerk, daysBefore: 1 },
    };
    const { recording, left, doorLeft, isDay } = drawJob("clerk", 12, oneDay);
    const band = (top: number, bottom: number) =>
      readText(recording, { left, right: doorLeft, top, bottom }, isDay);
    expect([
      band(0, GROUND_Y - 97),
      band(GROUND_Y - 97, GROUND_Y - 80),
    ]).toEqual(["HIGH SCHOOL", "1 DAY PACKER"]);

    const zeroDays: Config = {
      ...testConfig,
      clerk: { ...testConfig.clerk, daysBefore: 0 },
    };
    const noSecond = drawJob("clerk", 12, zeroDays);
    const bandZero = (top: number, bottom: number) =>
      readText(
        noSecond.recording,
        {
          left: noSecond.left,
          right: noSecond.doorLeft,
          top: top,
          bottom: bottom,
        },
        noSecond.isDay,
      );
    expect(bandZero(0, GROUND_Y - 97)).toBe("");
    expect(bandZero(GROUND_Y - 97, GROUND_Y - 80)).toEqual("HIGH SCHOOL");
  });

  it.each([12, 22])(
    "shows BLOCKED TO MONDAY while a job is blocked at %d o'clock",
    (hour) => {
      const blocked = {
        blockedUntilDay: { packer: 0, clerk: 8, manager: 0, director: 0 },
      };
      const whileBlocked = drawJob("clerk", hour, testConfig, blocked, 2);
      const band = (top: number, bottom: number) =>
        readText(
          whileBlocked.recording,
          {
            left: whileBlocked.left,
            right: whileBlocked.doorLeft,
            top: top,
            bottom: bottom,
          },
          whileBlocked.isDay,
        );
      expect(band(0, GROUND_Y - 97)).toBe("");
      expect(band(GROUND_Y - 97, GROUND_Y - 80)).toEqual("BLOCKED TO MONDAY");

      // Once Monday arrives (day 8), the normal condition board returns.
      const unblocked = drawJob("clerk", hour, testConfig, blocked, 8);
      expect(
        readText(
          unblocked.recording,
          {
            left: unblocked.left,
            right: unblocked.doorLeft,
            top: GROUND_Y - 97,
            bottom: GROUND_Y - 80,
          },
          unblocked.isDay,
        ),
      ).toEqual("3 DAYS PACKER");
    },
  );

  it.each([12, 22])(
    "fits the longest titles, pay and hours inside the front and left of the door at %d o'clock",
    (hour) => {
      const wide: Config = {
        ...testConfig,
        manager: { ...testConfig.manager, title: "WWWWWWWWW" },
        director: {
          ...testConfig.director,
          startsAt: 10,
          hours: 2,
          title: "VVVVVVVVV",
          payCents: 9999999,
          daysBefore: 99,
        },
        regularWork: { ...testConfig.regularWork, onTimeHours: 1 },
      };
      const { recording, left, doorLeft, covered, isDay } = drawJob(
        "director",
        hour,
        wide,
      );
      const band = (top: number, bottom: number) =>
        readText(recording, { left, right: doorLeft, top, bottom }, isDay);
      expect(band(0, GROUND_Y - 97)).toEqual("COLLEGE");
      expect(band(GROUND_Y - 97, GROUND_Y - 80)).toEqual("99 DAYS WWWWWWWWW");
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual("MON-FRI 10AM-11AM");
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual("VVVVVVVVV");
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual("$99999.99 TO 12PM");

      expect(covered()).toEqual([]);
    },
  );

  it("shows open and closed doors and dark street while working a regular job", () => {
    const { start, doorway } = jobBuilding("packer");
    const doorMid = start + doorway.x + doorway.width / 2;
    const doorColour = (day: number, hour: number) =>
      doorAt(draw(doorMid - 50, {}, { day, hour }), middle + 38);
    expect([
      doorColour(1, 7),
      doorColour(1, 8),
      doorColour(1, 9),
      doorColour(6, 8),
    ]).toEqual(["closed", "open", "closed", "closed"]);

    const dark = draw(doorMid, {
      activity: {
        kind: "working",
        job: "packer",
        elapsedMs: 500,
        durationMs: 2000,
      },
    });
    expect(dark.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
    const colours = new Set(dark.picture().split(","));
    expect(colours.size).toBe(1);
    expect([...colours][0]).toMatch(/^#([0-2].){3}$/);
  });
});
