// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { KEYS } from "../input/keyboard";
import type { CharacterState } from "../rules/character";
import { type GameState, type PlayerState, startGame } from "../rules/game";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createProfileView } from "./profile-view";

type JobPlace = "petrol" | "carpets" | "danceHall" | "library" | "theatre";

let container: HTMLElement;
let view: ReturnType<typeof createProfileView>;

beforeEach(() => {
  container = document.createElement("div");
  view = createProfileView(container, KEYS, testConfig);
});

function readingGame(
  place: JobPlace,
  {
    hour = 12,
    day = 1,
    player = {} as Partial<PlayerState>,
    config = testConfig,
  } = {},
): GameState {
  const start = startGame(config, seededRandom());
  return {
    ...start,
    time: { ...start.time, day, hour },
    character: { ...start.character, activity: { kind: "reading", place } },
    player: {
      ...start.player,
      food: 80,
      rest: 80,
      alcohol: 0,
      haircutUntilDay: 10,
      ...player,
    },
  };
}

const lines = () =>
  [...container.children].map(({ textContent }) => textContent);

describe("createProfileView", () => {
  it("shows the profile of an easy job and a hard job without refusals", () => {
    view.update(readingGame("petrol"));
    expect([...container.children].map(({ tagName }) => tagName)).toEqual([
      "P",
      "P",
      "P",
      "P",
      "P",
    ]);
    expect(lines()).toEqual([
      "WASH CARS",
      "3 hours, $9.00, easy job",
      "Takes 18% food and 16% rest",
      "↑ take the job",
      "↓ leave",
    ]);

    view.update(readingGame("carpets", { hour: 8 }));
    expect(lines()).toEqual([
      "CARRY CARPETS",
      "6 hours, $20.00, hard job",
      "Takes 45% food and 42% rest",
      "↑ take the job",
      "↓ leave",
    ]);
  });

  it("writes a singular hour and formats cents as in the status view", () => {
    const config = {
      ...testConfig,
      sortBooks: {
        ...testConfig.sortBooks,
        hours: 1,
        payCents: 650,
        food: 0,
        rest: 11,
      },
    };
    const custom = createProfileView(container, KEYS, config);
    custom.update(readingGame("library", { hour: 10, config }));
    expect(lines()).toEqual([
      "SORT BOOKS",
      "1 hour, $6.50, easy job",
      "Takes 0% food and 11% rest",
      "↑ take the job",
      "↓ leave",
    ]);
  });

  it("follows workplaces configuration", () => {
    const config = {
      ...testConfig,
      workplaces: {
        ...testConfig.workplaces,
        petrol: "carryCarpets" as const,
      },
    };
    const custom = createProfileView(container, KEYS, config);
    custom.update(readingGame("petrol", { hour: 8, config }));
    expect(lines()[0]).toBe("CARRY CARPETS");
  });

  it.each<[string, JobPlace, number, Partial<PlayerState>, string]>([
    ["late", "petrol", 17, {}, "Too late or too early: look at the hours."],
    [
      "noHaircut",
      "petrol",
      12,
      { haircutUntilDay: 1 },
      "Not without a haircut.",
    ],
    ["drunk", "petrol", 12, { alcohol: 20 }, "Not while you are drunk."],
    [
      "doneToday",
      "petrol",
      12,
      { jobsDone: { day: 1, jobs: ["washCars"] } },
      "You have done this job today.",
    ],
    [
      "hardDone",
      "theatre",
      12,
      { jobsDone: { day: 1, jobs: ["carryCarpets"] } },
      "One hard job a day is enough.",
    ],
  ])("shows %s in place of the take key", (_, place, hour, player, text) => {
    view.update(readingGame(place, { hour, player }));
    expect(lines().slice(3)).toEqual([text, "↓ leave"]);
  });

  it("shows all applicable refusals in order", () => {
    view.update(
      readingGame("theatre", {
        hour: 16,
        player: {
          haircutUntilDay: 1,
          alcohol: 25,
          jobsDone: { day: 1, jobs: ["carryCarpets"] },
        },
      }),
    );
    expect(lines()).toEqual([
      "BUILD STAGES",
      "5 hours, $16.00, hard job",
      "Takes 36% food and 34% rest",
      "Too late or too early: look at the hours.",
      "Not without a haircut.",
      "Not while you are drunk.",
      "One hard job a day is enough.",
      "↓ leave",
    ]);
  });

  it("updates when time makes the job unavailable while reading", () => {
    view.update(readingGame("petrol", { hour: 16 }));
    expect(lines()[3]).toBe("↑ take the job");
    view.update(readingGame("petrol", { hour: 17 }));
    expect(lines()[3]).toBe("Too late or too early: look at the hours.");
  });

  const timed = { elapsedMs: 0, durationMs: 1000 };
  it.each<CharacterState["activity"]>([
    { kind: "standing" },
    { kind: "walking" },
    { kind: "pickingUp", ...timed, itemId: null },
    { kind: "entering", ...timed, place: "petrol" },
    {
      kind: "inside",
      ...timed,
      place: "foodShop",
      traded: false,
      refusal: null,
    },
    { kind: "working", ...timed, job: "washCars" },
    { kind: "sleeping", ...timed, restPerHour: 5 },
    { kind: "buying", ...timed },
    { kind: "boarding", ...timed, to: "West City" },
    { kind: "riding", ...timed, to: "West City" },
  ])("is empty while $kind", (activity) => {
    view.update(readingGame("petrol"));
    expect(lines()).toHaveLength(5);
    const state = readingGame("petrol");
    view.update({ ...state, character: { ...state.character, activity } });
    expect(container.childNodes).toHaveLength(0);
  });

  it("is empty when the game is over", () => {
    view.update(readingGame("petrol"));
    expect(lines()).toHaveLength(5);
    view.update(readingGame("petrol", { player: { food: 0, alcohol: 0 } }));
    expect(container.childNodes).toHaveLength(0);
  });

  it("leaves an unchanged profile alone", () => {
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    const state = readingGame("petrol");
    view.update({
      ...state,
      character: { ...state.character, activity: { kind: "standing" } },
    });
    expect(changes.takeRecords()).toEqual([]);
    view.update(state);
    expect(changes.takeRecords()).not.toEqual([]);
    view.update({ ...state, time: { ...state.time, elapsedMs: 500 } });
    expect(changes.takeRecords()).toEqual([]);
  });

  it("is read by screen readers and takes no focus", () => {
    for (const state of [
      startGame(testConfig, seededRandom()),
      readingGame("petrol"),
    ]) {
      view.update(state);
      expect(container.getAttribute("role")).toBe("status");
      expect(container.hidden).toBe(false);
      expect(container.getAttribute("aria-hidden")).toBeNull();
      expect(
        container.querySelector("a, button, input, [tabindex]"),
      ).toBeNull();
    }
  });
});
