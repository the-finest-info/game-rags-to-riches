// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { KEYS } from "../input/keyboard";
import { AMOUNTS } from "../rules/bank";
import type { CharacterState } from "../rules/character";
import { type GameState, type PlayerState, startGame } from "../rules/game";
import { tell } from "../rules/news";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createBankView } from "./bank-view";
import { createEndView } from "./end-view";
import { createNewsView } from "./news-view";
import { createProfileView } from "./profile-view";
import { createStatusView } from "./status-view";

function stateWith(
  player: Partial<PlayerState> = {},
  {
    activity = { kind: "standing" } as CharacterState["activity"],
    day = 1,
    hour = 12,
    config = testConfig,
  } = {},
): GameState {
  const start = startGame(config, seededRandom());
  return {
    ...start,
    time: { ...start.time, day, hour },
    character: { ...start.character, activity },
    player: {
      ...start.player,
      moneyCents: 1200,
      bankCents: 34000,
      food: 80,
      rest: 80,
      alcohol: 0,
      ...player,
    },
  };
}

describe("createBankView", () => {
  let container: HTMLElement;
  let view: ReturnType<typeof createBankView>;

  beforeEach(() => {
    container = document.createElement("div");
    view = createBankView(container, KEYS, testConfig);
  });

  const lines = () =>
    [...container.children].map(({ textContent }) => textContent);

  it("shows all lines of the counter for every selectable amount", () => {
    const expected = [
      "← $1.00 →",
      "← $10.00 →",
      "← $100.00 →",
      "← $1,000.00 →",
      "← $10,000.00 →",
      "← everything →",
    ];
    expect(expected).toHaveLength(AMOUNTS.length);

    expected.forEach((amountLine, index) => {
      view.update(
        stateWith(
          { moneyCents: 1200, bankCents: 34000 },
          { activity: { kind: "banking", amount: index, walk: null } },
        ),
      );
      expect([...container.children].map(({ tagName }) => tagName)).toEqual([
        "P",
        "P",
        "P",
        "P",
        "P",
        "P",
        "P",
      ]);
      expect(lines()).toEqual([
        "Bank",
        "Cash $12.00",
        "In the bank $340.00",
        "2% interest every day",
        amountLine,
        "↑ pay in, Space take out",
        "↓ leave",
      ]);
    });
  });

  it("formats configured fractional and zero interest rates and large balances", () => {
    for (const [interestPercent, expectedRate] of [
      [3, "3% interest every day"],
      [0.5, "0.5% interest every day"],
      [0.57, "0.57% interest every day"],
      [0, "0% interest every day"],
    ] as const) {
      const config: Config = {
        ...testConfig,
        bank: { ...testConfig.bank, interestPercent },
      };
      const custom = createBankView(container, KEYS, config);
      custom.update(
        stateWith(
          { moneyCents: 123456, bankCents: 98765432 },
          {
            activity: { kind: "banking", amount: 5, walk: null },
            config,
          },
        ),
      );
      expect(lines()[1]).toBe("Cash $1,234.56");
      expect(lines()[2]).toBe("In the bank $987,654.32");
      expect(lines()[3]).toBe(expectedRate);
    }
  });

  const timed = { elapsedMs: 0, durationMs: 1000 };
  it.each<CharacterState["activity"]>([
    { kind: "standing" },
    { kind: "walking" },
    { kind: "pickingUp", ...timed, itemId: null },
    { kind: "entering", ...timed, place: "bank" },
    {
      kind: "inside",
      ...timed,
      place: "foodShop",
      traded: false,
      refusal: null,
    },
    { kind: "working", ...timed, job: "washCars" },
    { kind: "sleeping", ...timed, restPerHour: 5 },
    { kind: "reading", place: "petrol" },
    { kind: "buying", ...timed },
    { kind: "boarding", ...timed, to: "North City" },
    { kind: "riding", ...timed, to: "North City" },
  ])("is empty while $kind", (activity) => {
    view.update(
      stateWith({}, { activity: { kind: "banking", amount: 5, walk: null } }),
    );
    expect(lines()).toHaveLength(7);
    view.update(stateWith({}, { activity }));
    expect(container.childNodes).toHaveLength(0);
  });

  it("is empty when the game is lost or won while banking", () => {
    const banking = { kind: "banking" as const, amount: 5, walk: null };
    view.update(stateWith({}, { activity: banking }));
    expect(lines()).toHaveLength(7);

    view.update(stateWith({ food: 0, alcohol: 0 }, { activity: banking }));
    expect(container.childNodes).toHaveLength(0);

    view.update(
      stateWith(
        { moneyCents: testConfig.goal.moneyCents, bankCents: 0 },
        { activity: banking },
      ),
    );
    expect(container.childNodes).toHaveLength(0);
  });

  it("has role status, takes no focus, and leaves an unchanged counter alone", () => {
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    const state = stateWith(
      {},
      { activity: { kind: "banking", amount: 2, walk: null } },
    );
    view.update(state);
    expect(container.getAttribute("role")).toBe("status");
    expect(container.hidden).toBe(false);
    expect(container.querySelector("a, button, input, [tabindex]")).toBeNull();
    expect(changes.takeRecords()).not.toEqual([]);

    view.update({ ...state, time: { ...state.time, elapsedMs: 500 } });
    expect(changes.takeRecords()).toEqual([]);
  });
});

describe("createStatusView cash and bank lines", () => {
  it("labels cash as Cash and shows Bank below it", () => {
    const container = document.createElement("div");
    const view = createStatusView(container, KEYS, testConfig);
    view.update(stateWith({ moneyCents: 1200, bankCents: 34000 }));

    const money = container.querySelector(".money");
    const bank = container.querySelector(".bank");
    expect(money?.textContent).toBe("Cash $12.00");
    expect(bank?.textContent).toBe("Bank $340.00");

    const children = [...container.children];
    expect(children.indexOf(bank!)).toBe(children.indexOf(money!) + 1);

    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    view.update(stateWith({ moneyCents: 1200, bankCents: 34000 }));
    expect(changes.takeRecords()).toEqual([]);

    view.update(stateWith({ moneyCents: 1200, bankCents: 100000000 }));
    expect(bank?.textContent).toBe("Bank $1,000,000.00");
    const targets = changes.takeRecords().map(({ target }) => target);
    expect(targets.every((node) => bank?.contains(node))).toBe(true);
  });
});

describe("won game in end, news and profile views", () => {
  it("shows the victory message with singular and plural days, and prefers Game over if also lost", () => {
    const container = document.createElement("div");
    const view = createEndView(container, KEYS, testConfig);
    const lines = () =>
      [...container.children].map(({ textContent }) => textContent);

    view.update(
      stateWith({ moneyCents: 100000000, bankCents: 0 }, { day: 1, hour: 7 }),
    );
    expect(lines()).toEqual([
      "You are rich!",
      "You own $1,000,000.00 after 1 day.",
      "Day 1, Monday, 7:00 am",
      "Press N for a new game.",
    ]);

    view.update(
      stateWith(
        { moneyCents: 50025, bankCents: 100000000 },
        { day: 140, hour: 18 },
      ),
    );
    expect(lines()).toEqual([
      "You are rich!",
      "You own $1,000,500.25 after 140 days.",
      "Day 140, Sunday, 6:00 pm",
      "Press N for a new game.",
    ]);

    // Lost and rich at the same time: Game over, not You are rich!.
    view.update(
      stateWith(
        { moneyCents: 100000000, bankCents: 0, food: 0, alcohol: 0 },
        { day: 5, hour: 12 },
      ),
    );
    expect(lines()[0]).toBe("Game over");

    // Empty again after a new game.
    view.update(stateWith({ moneyCents: 200, bankCents: 0 }));
    expect(container.childNodes).toHaveLength(0);
  });

  it("hides news when won or while banking, and hides the job profile when won", () => {
    const newsEl = document.createElement("div");
    const newsView = createNewsView(newsEl, testConfig);
    const withNews = tell(stateWith({ moneyCents: 200, bankCents: 0 }), {
      kind: "paid",
      cents: 5000,
    });
    newsView.update(withNews);
    expect(newsEl.children).toHaveLength(1);

    // Hidden while banking.
    newsView.update({
      ...withNews,
      character: {
        ...withNews.character,
        activity: { kind: "banking", amount: 5, walk: null },
      },
    });
    expect(newsEl.childNodes).toHaveLength(0);

    // Hidden when won.
    newsView.update({
      ...withNews,
      player: { ...withNews.player, bankCents: testConfig.goal.moneyCents },
    });
    expect(newsEl.childNodes).toHaveLength(0);

    const profileEl = document.createElement("div");
    const profileView = createProfileView(profileEl, KEYS, testConfig);
    const reading = stateWith(
      { moneyCents: 200, bankCents: 0, haircutUntilDay: 5 },
      { activity: { kind: "reading", place: "petrol" }, hour: 12 },
    );
    profileView.update(reading);
    expect(profileEl.children.length).toBeGreaterThan(0);

    profileView.update({
      ...reading,
      player: { ...reading.player, moneyCents: testConfig.goal.moneyCents },
    });
    expect(profileEl.childNodes).toHaveLength(0);
  });
});
