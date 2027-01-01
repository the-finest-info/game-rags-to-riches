// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { CharacterState } from "../rules/character";
import { type GameState, type PlayerState, startGame } from "../rules/game";
import { tell } from "../rules/news";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createNewsView } from "./news-view";

let container: HTMLElement;
let view: ReturnType<typeof createNewsView>;

beforeEach(() => {
  container = document.createElement("div");
  view = createNewsView(container, testConfig);
});

function gameWith(
  reasons: readonly (
    "late" | "noHaircut" | "drunk" | "doneToday" | "hardDone"
  )[],
  activity: CharacterState["activity"] = { kind: "standing" },
  player: Partial<PlayerState> = {},
): GameState {
  const start = startGame(testConfig, seededRandom());
  const state: GameState = {
    ...start,
    character: { ...start.character, activity },
    player: { ...start.player, food: 50, rest: 50, alcohol: 0, ...player },
  };
  return reasons.length > 0 ? tell(state, { kind: "refused", reasons }) : state;
}

const lines = () =>
  [...container.children].map(({ textContent }) => textContent);

describe("createNewsView", () => {
  it.each([
    ["late", "Too late or too early: look at the hours."],
    ["noHaircut", "Not without a haircut."],
    ["drunk", "Not while you are drunk."],
    ["doneToday", "You have done this job today."],
    ["hardDone", "One hard job a day is enough."],
  ] as const)("shows %s as a paragraph", (reason, text) => {
    view.update(gameWith([reason]));
    expect([...container.children].map(({ tagName }) => tagName)).toEqual([
      "P",
    ]);
    expect(lines()).toEqual([text]);
  });

  it("shows several reasons and several news items in order", () => {
    const first = gameWith(["late", "noHaircut"]);
    const both = tell(first, {
      kind: "refused",
      reasons: ["drunk", "doneToday", "hardDone"],
    });
    view.update(both);
    expect(lines()).toEqual([
      "Too late or too early: look at the hours.",
      "Not without a haircut.",
      "Not while you are drunk.",
      "You have done this job today.",
      "One hard job a day is enough.",
    ]);
  });

  it("is empty without news and clears when news expire", () => {
    view.update(gameWith([]));
    expect(container.childNodes).toHaveLength(0);
    view.update(gameWith(["drunk"]));
    expect(lines()).toEqual(["Not while you are drunk."]);
    view.update(gameWith([]));
    expect(container.childNodes).toHaveLength(0);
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
    { kind: "buying", ...timed },
    { kind: "boarding", ...timed, to: "West City" },
  ])("shows news while $kind", (activity) => {
    view.update(gameWith(["noHaircut"], activity));
    expect(lines()).toEqual(["Not without a haircut."]);
  });

  it.each<CharacterState["activity"]>([
    { kind: "riding", ...timed, to: "West City" },
    { kind: "sleeping", ...timed, restPerHour: 5 },
    { kind: "reading", place: "petrol" },
    { kind: "working", ...timed, job: "washCars" },
  ])("is empty while the street is hidden during $kind", (activity) => {
    view.update(gameWith(["noHaircut"]));
    expect(lines()).toHaveLength(1);
    view.update(gameWith(["noHaircut"], activity));
    expect(container.childNodes).toHaveLength(0);
  });

  it("is empty when the game is over", () => {
    view.update(gameWith(["noHaircut"]));
    expect(lines()).toHaveLength(1);
    view.update(gameWith(["noHaircut"], { kind: "standing" }, { food: 0 }));
    expect(container.childNodes).toHaveLength(0);
  });

  it("leaves an unchanged message alone", () => {
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    const state = gameWith(["drunk"]);
    view.update(gameWith([]));
    expect(changes.takeRecords()).toEqual([]);
    view.update(state);
    expect(changes.takeRecords()).not.toEqual([]);
    view.update({ ...state, news: { ...state.news, shownMs: 1000 } });
    expect(changes.takeRecords()).toEqual([]);
  });

  it("is read by screen readers and takes no focus", () => {
    for (const state of [gameWith([]), gameWith(["late"])]) {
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
