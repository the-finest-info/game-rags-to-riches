// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { KEYS } from "../input/keyboard";
import type { CharacterState } from "../rules/character";
import { type GameState, type PlayerState, startGame } from "../rules/game";
import type { Refusal } from "../rules/jobs";
import { type NewsItem, tell } from "../rules/news";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createNewsView } from "./news-view";
import { createProfileView } from "./profile-view";
import { createStatusView } from "./status-view";

describe("createStatusView for school and college", () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement("div");
  });

  const text = (selector: string) =>
    container.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();

  function stateWith(
    player: Partial<PlayerState> = {},
    config: Config = testConfig,
  ): GameState {
    const start = startGame(config, seededRandom());
    return { ...start, player: { ...start.player, ...player } };
  }

  it("shows steps reached and needed for high school and college", () => {
    const view = createStatusView(container, KEYS, testConfig);
    view.update(stateWith());
    expect(text(".high-school")).toBe("High school 0/5");
    expect(text(".college")).toBe("College 0/3");

    view.update(stateWith({ diplomaSteps: 2, degreeSteps: 1 }));
    expect(text(".high-school")).toBe("High school 2/5");
    expect(text(".college")).toBe("College 1/3");
  });

  it("uses the configured numbers of steps and shows steps above them as they are", () => {
    const custom: Config = {
      ...testConfig,
      highSchool: { ...testConfig.highSchool, steps: 7 },
      college: { ...testConfig.college, steps: 4 },
    };
    const view = createStatusView(container, KEYS, custom);
    view.update(stateWith({ diplomaSteps: 9, degreeSteps: 6 }, custom));
    expect(text(".high-school")).toBe("High school 9/7");
    expect(text(".college")).toBe("College 6/4");
  });

  it.each([
    [0, "College 1/3"],
    [1, "College 1/3, 1 day"],
    [4, "College 1/3, 4 days"],
    [5, "College 1/3, 5 days"],
  ])("shows %d college days this week as %s", (collegeDays, expected) => {
    const view = createStatusView(container, KEYS, testConfig);
    view.update(
      stateWith({
        degreeSteps: 1,
        learned: { onDay: { highSchool: 0, college: 1 }, collegeDays },
      }),
    );
    expect(text(".college")).toBe(expected);
  });

  it("leaves unchanged school elements alone", () => {
    const view = createStatusView(container, KEYS, testConfig);
    const first = stateWith({
      diplomaSteps: 2,
      degreeSteps: 1,
      learned: { onDay: { highSchool: 0, college: 1 }, collegeDays: 1 },
    });
    view.update(first);
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    view.update(first);
    expect(changes.takeRecords()).toEqual([]);

    view.update({
      ...first,
      player: {
        ...first.player,
        learned: { ...first.player.learned, collegeDays: 2 },
      },
    });
    const targets = changes.takeRecords().map(({ target }) => target);
    expect(new Set(targets)).toEqual(
      new Set([container.querySelector(".college .value")]),
    );
  });
});

describe("createNewsView for school and college", () => {
  let container: HTMLElement;
  let view: ReturnType<typeof createNewsView>;

  beforeEach(() => {
    container = document.createElement("div");
    view = createNewsView(container, testConfig);
  });

  const lines = () =>
    [...container.children].map(({ textContent }) => textContent);

  function stateWith(
    items: readonly NewsItem[],
    activity: CharacterState["activity"] = { kind: "standing" },
    player: Partial<PlayerState> = {},
  ): GameState {
    const start = startGame(testConfig, seededRandom());
    let state: GameState = {
      ...start,
      character: { ...start.character, activity },
      player: { ...start.player, food: 50, rest: 50, alcohol: 0, ...player },
    };
    for (const item of items) {
      state = tell(state, item);
    }
    return state;
  }

  it.each<[Refusal, string]>([
    ["late", "Too late or too early: look at the hours."],
    ["noHaircut", "Not without a haircut."],
    ["drunk", "Not while you are drunk."],
    ["noDiploma", "You need the high school diploma."],
    ["noMoney", "You do not have the money."],
    ["learnedToday", "Come back tomorrow."],
    ["hasDiploma", "You have the diploma already."],
    ["hasDegree", "You have the degree already."],
  ])("shows refusal %s as %s", (reason, expected) => {
    view.update(stateWith([{ kind: "refused", reasons: [reason] }]));
    expect(lines()).toEqual([expected]);
  });

  it.each<[NewsItem, string]>([
    [
      { kind: "learned", school: "highSchool" },
      "You have the high school diploma!",
    ],
    [{ kind: "learned", school: "college" }, "You have the college degree!"],
    [{ kind: "week", counts: true }, "This week at college counts."],
    [{ kind: "week", counts: false }, "This week at college does not count."],
  ])("shows %j as %s", (item, expected) => {
    view.update(stateWith([item]));
    expect([...container.children].map(({ tagName }) => tagName)).toEqual([
      "P",
    ]);
    expect(lines()).toEqual([expected]);
  });

  it("shows week and learned together in order", () => {
    view.update(
      stateWith([
        { kind: "week", counts: true },
        { kind: "learned", school: "college" },
      ]),
    );
    expect(lines()).toEqual([
      "This week at college counts.",
      "You have the college degree!",
    ]);
  });

  it.each(["highSchool", "college"] as const)(
    "hides news while learning at %s",
    (school) => {
      const activity: CharacterState["activity"] = {
        kind: "working",
        job: school,
        elapsedMs: 0,
        durationMs: 2000,
      };
      view.update(stateWith([{ kind: "week", counts: true }], activity));
      expect(container.childNodes).toHaveLength(0);
    },
  );

  it("uses the updated shared refusal texts in the job profile as well", () => {
    const profileContainer = document.createElement("div");
    const profile = createProfileView(profileContainer, KEYS, testConfig);
    const start = startGame(testConfig, seededRandom());
    profile.update({
      ...start,
      time: { ...start.time, hour: 17 },
      character: {
        ...start.character,
        activity: { kind: "reading", place: "petrol" },
      },
      player: { ...start.player, haircutUntilDay: 1, alcohol: 25 },
    });
    const shown = [...profileContainer.children].map(
      ({ textContent }) => textContent,
    );
    expect(shown.slice(3, 6)).toEqual([
      "Too late or too early: look at the hours.",
      "Not without a haircut.",
      "Not while you are drunk.",
    ]);
  });
});
