import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { cities, type SchoolKind } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import { VIEW_WIDTH } from "../rules/map";
import { realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { coveredPlaces, doorAt, readText } from "../testing/street";
import { recordingSurface } from "../testing/surface";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const middle = VIEW_WIDTH / 2;

function draw(
  x: number,
  character: Partial<GameState["character"]> = {},
  time: number | Partial<GameState["time"]> = 12,
  config = testConfig,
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
  });
  return recording;
}

function schoolBuilding(school: SchoolKind) {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const building of buildings) {
      if (building.doorway?.place === school) {
        return {
          ...building,
          doorway: building.doorway,
          start: cityStart + building.x,
        };
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${school}`);
}

/** Draws a school front without the character covering it, centred so boards and doorway are visible. */
function drawSchool(
  school: SchoolKind,
  hour: number,
  config: Config = testConfig,
) {
  const { start, width, doorway } = schoolBuilding(school);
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
        place: school,
        traded: false,
        refusal: null,
      },
    },
    hour,
    config,
  );
  const left = Math.max(middle + (start - camera), 0);
  const doorLeft = middle + (start + doorway.x - camera);
  const isDay = hour >= 7 && hour < 20;
  /** Where something covers the front at its door, right of it or above it. */
  const covered = () =>
    coveredPlaces(recording, school, middle + start - camera, doorway.x, isDay);
  return { recording, left, doorLeft, covered, isDay };
}

describe("school and college fronts and boards", () => {
  it.each([12, 22])(
    "shows the sign and boards of the high school at %d o'clock",
    (hour) => {
      const { recording, left, doorLeft, isDay } = drawSchool(
        "highSchool",
        hour,
      );
      const band = (top: number, bottom: number) =>
        readText(recording, { left, right: doorLeft, top, bottom }, isDay);

      expect(band(0, GROUND_Y - 80)).toBe("");
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual("MON-FRI 8AM-9AM");
      expect(band(GROUND_Y - 62, GROUND_Y - 47)).toEqual("HIGH SCHOOL");
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual("FREE");
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual("TO 3PM");
    },
  );

  it.each([12, 22])(
    "shows the sign, diploma board and offer boards of the college at %d o'clock",
    (hour) => {
      const { recording, left, doorLeft, isDay } = drawSchool("college", hour);
      const band = (top: number, bottom: number) =>
        readText(recording, { left, right: doorLeft, top, bottom }, isDay);

      expect(band(0, GROUND_Y - 80)).toEqual("HIGH SCHOOL");
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual("MON-FRI 10AM-11AM");
      expect(band(GROUND_Y - 62, GROUND_Y - 47)).toEqual("COLLEGE");
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual("BUSINESS");
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual("$21 TO 6PM");
    },
  );

  it.each([12, 22])(
    "fits the longest configured texts inside each front and left of its door at %d o'clock",
    (hour) => {
      const wide: Config = {
        ...testConfig,
        highSchool: {
          ...testConfig.highSchool,
          startsAt: 10,
          hours: 2,
          onTimeHours: 1,
        },
        college: {
          ...testConfig.college,
          startsAt: 10,
          hours: 2,
          onTimeHours: 1,
          priceCents: 99999,
          title: "WWWWWWWWWWWWWW",
        },
      };
      for (const school of ["highSchool", "college"] as const) {
        const { recording, left, doorLeft, covered, isDay } = drawSchool(
          school,
          hour,
          wide,
        );
        const band = (top: number, bottom: number) =>
          readText(recording, { left, right: doorLeft, top, bottom }, isDay);
        expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual("MON-FRI 10AM-11AM");
        if (school === "highSchool") {
          expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual("TO 12PM");
        } else {
          expect(band(0, GROUND_Y - 80)).toEqual("HIGH SCHOOL");
          expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual("WWWWWWWWWWWWWW");
          expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual("$999.99 TO 12PM");
        }

        expect(covered()).toEqual([]);
      }
    },
  );

  it("formats midnight and post-midnight end hours on the boards", () => {
    const midnight: Config = {
      ...testConfig,
      highSchool: { ...testConfig.highSchool, startsAt: 16, hours: 8 },
      college: {
        ...testConfig.college,
        startsAt: 20,
        hours: 6,
        priceCents: 2050,
      },
    };
    const high = drawSchool("highSchool", 12, midnight);
    expect(
      readText(
        high.recording,
        {
          left: high.left,
          right: high.doorLeft,
          top: GROUND_Y - 27,
          bottom: GROUND_Y - 12,
        },
        high.isDay,
      ),
    ).toEqual("TO 12AM");

    const college = drawSchool("college", 12, midnight);
    expect(
      readText(
        college.recording,
        {
          left: college.left,
          right: college.doorLeft,
          top: GROUND_Y - 27,
          bottom: GROUND_Y - 12,
        },
        college.isDay,
      ),
    ).toEqual("$20.50 TO 2AM");
  });

  it("shows open and closed doors for both schools", () => {
    const doorColour = (school: SchoolKind, day: number, hour: number) => {
      const { start, doorway } = schoolBuilding(school);
      const doorMid = start + doorway.x + doorway.width / 2;
      const recording = draw(doorMid - 50, {}, { day, hour });
      return doorAt(recording, middle + 38);
    };
    expect([
      doorColour("highSchool", 1, 7),
      doorColour("highSchool", 1, 8),
      doorColour("highSchool", 1, 9),
      doorColour("highSchool", 6, 8),
    ]).toEqual(["closed", "open", "closed", "closed"]);
    expect([
      doorColour("college", 1, 9),
      doorColour("college", 1, 10),
      doorColour("college", 1, 11),
      doorColour("college", 6, 10),
    ]).toEqual(["closed", "open", "closed", "closed"]);
  });

  it.each(["highSchool", "college"] as const)(
    "fills the street with the single dark colour while learning at %s",
    (school) => {
      const { start } = schoolBuilding(school);
      const recording = draw(start + 100, {
        activity: {
          kind: "working",
          job: school,
          elapsedMs: 500,
          durationMs: 2000,
        },
      });
      expect(recording.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
      const colours = new Set(recording.picture().split(","));
      expect(colours.size).toBe(1);
      expect([...colours][0]).toMatch(/^#([0-2].){3}$/);
    },
  );
});
