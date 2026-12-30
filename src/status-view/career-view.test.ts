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
import { createStatusView } from "./status-view";

describe("createStatusView job line", () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement("div");
  });

  const jobText = () =>
    container.querySelector(".job")?.textContent?.replace(/\s+/g, " ").trim();

  function stateWith(
    career: Partial<PlayerState["career"]> = {},
    config: Config = testConfig,
  ): GameState {
    const start = startGame(config, seededRandom());
    return {
      ...start,
      player: {
        ...start.player,
        career: { ...start.player.career, ...career },
      },
    };
  }

  it("shows No job without a regular job", () => {
    const view = createStatusView(container, KEYS, testConfig);
    view.update(stateWith());
    expect(jobText()).toBe("No job");
  });

  it("shows title, days with next daysBefore, missed days and unpaid salary", () => {
    const view = createStatusView(container, KEYS, testConfig);
    view.update(
      stateWith({
        job: "packer",
        daysWorked: { packer: 2, clerk: 0, manager: 0, director: 0 },
        missedDays: 1,
        salaryCents: 15000,
      }),
    );
    expect(jobText()).toBe("PACKER 2/3 days, 1 missed, $150.00 due");

    // Unit follows the last number shown: 1/3 uses "days", 2/1 uses "day".
    view.update(
      stateWith({
        job: "packer",
        daysWorked: { packer: 1, clerk: 0, manager: 0, director: 0 },
        missedDays: 0,
        salaryCents: 0,
      }),
    );
    expect(jobText()).toBe("PACKER 1/3 days, 0 missed, $0.00 due");

    const oneDayNext: Config = {
      ...testConfig,
      clerk: { ...testConfig.clerk, daysBefore: 1 },
    };
    const holder = document.createElement("div");
    const customView = createStatusView(holder, KEYS, oneDayNext);
    customView.update(
      stateWith(
        {
          job: "packer",
          daysWorked: { packer: 2, clerk: 0, manager: 0, director: 0 },
          missedDays: 0,
          salaryCents: 10000,
        },
        oneDayNext,
      ),
    );
    expect(holder.querySelector(".job")?.textContent).toBe(
      "PACKER 2/1 day, 0 missed, $100.00 due",
    );
  });

  it("leaves out the slash for the last job and when the next job has daysBefore 0", () => {
    const view = createStatusView(container, KEYS, testConfig);
    view.update(
      stateWith({
        job: "director",
        daysWorked: { packer: 0, clerk: 0, manager: 0, director: 1 },
        missedDays: 0,
        salaryCents: 0,
      }),
    );
    expect(jobText()).toBe("DIRECTOR 1 day, 0 missed, $0.00 due");

    view.update(
      stateWith({
        job: "director",
        daysWorked: { packer: 0, clerk: 0, manager: 0, director: 2 },
        missedDays: 1,
        salaryCents: 1000000,
      }),
    );
    expect(jobText()).toBe("DIRECTOR 2 days, 1 missed, $10,000.00 due");

    const noDaysBefore: Config = {
      ...testConfig,
      packer: { ...testConfig.packer, title: "LOADER" },
      clerk: { ...testConfig.clerk, daysBefore: 0 },
    };
    const other = document.createElement("div");
    const otherView = createStatusView(other, KEYS, noDaysBefore);
    otherView.update(
      stateWith(
        {
          job: "packer",
          daysWorked: { packer: 1, clerk: 0, manager: 0, director: 0 },
          missedDays: 0,
          salaryCents: 5000,
        },
        noDaysBefore,
      ),
    );
    expect(other.querySelector(".job")?.textContent).toBe(
      "LOADER 1 day, 0 missed, $50.00 due",
    );
  });

  it("leaves the job element untouched when nothing changes", () => {
    const view = createStatusView(container, KEYS, testConfig);
    const state = stateWith({ job: "packer", salaryCents: 5000 });
    view.update(state);
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    view.update(state);
    expect(changes.takeRecords()).toEqual([]);

    view.update(stateWith({ job: "packer", salaryCents: 10000 }));
    const targets = changes.takeRecords().map(({ target }) => target);
    expect(new Set(targets)).toEqual(
      new Set([container.querySelector(".job")]),
    );
  });
});

describe("createNewsView for regular jobs", () => {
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
    config: Config = testConfig,
  ): GameState {
    const start = startGame(config, seededRandom());
    let state: GameState = {
      ...start,
      character: { ...start.character, activity },
      player: { ...start.player, food: 50, rest: 50, alcohol: 0 },
    };
    for (const item of items) {
      state = tell(state, item);
    }
    return state;
  }

  it.each<[Refusal, string]>([
    ["noDegree", "You need the college degree."],
    ["fewDays", "You need more days in the job before."],
    ["workedToday", "No more regular work today."],
    ["blocked", "This job is blocked until Monday."],
  ])("shows refusal %s as %s", (reason, expected) => {
    view.update(stateWith([{ kind: "refused", reasons: [reason] }]));
    expect(lines()).toEqual([expected]);
  });

  it.each<[NewsItem, string]>([
    [{ kind: "missedDay", days: 1 }, "You missed work: 1 day this week."],
    [{ kind: "missedDay", days: 2 }, "You missed work: 2 days this week."],
    [
      { kind: "dismissed", reason: "drunk", job: "packer" },
      "You are fired as PACKER: you were drunk.",
    ],
    [
      { kind: "dismissed", reason: "missedDays", job: "clerk" },
      "You are fired as CLERK: too many missed days.",
    ],
    [{ kind: "paid", cents: 15000 }, "Your salary: $150.00."],
    [{ kind: "paid", cents: 500000 }, "Your salary: $5,000.00."],
    [{ kind: "nextJob", job: "clerk" }, "You can work as CLERK now."],
    [{ kind: "nextJob", job: "director" }, "You can work as DIRECTOR now."],
  ])("shows %j as %s", (item, expected) => {
    view.update(stateWith([item]));
    expect(lines()).toEqual([expected]);
  });

  it("uses the configured job titles in dismissed and nextJob news", () => {
    const custom: Config = {
      ...testConfig,
      packer: { ...testConfig.packer, title: "LOADER" },
      clerk: { ...testConfig.clerk, title: "ANALYST" },
    };
    const customView = createNewsView(container, custom);
    customView.update(
      stateWith(
        [
          { kind: "dismissed", reason: "drunk", job: "packer" },
          { kind: "nextJob", job: "clerk" },
        ],
        { kind: "standing" },
        custom,
      ),
    );
    expect(lines()).toEqual([
      "You are fired as LOADER: you were drunk.",
      "You can work as ANALYST now.",
    ]);
  });

  it("hides news while working a regular job", () => {
    const activity: CharacterState["activity"] = {
      kind: "working",
      job: "packer",
      elapsedMs: 0,
      durationMs: 2000,
    };
    view.update(stateWith([{ kind: "paid", cents: 5000 }], activity));
    expect(container.childNodes).toHaveLength(0);
  });
});
