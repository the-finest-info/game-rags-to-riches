import { describe, expect, it } from "vitest";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState } from "./character";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import { isStreetVisible, tell } from "./news";

const none: Actions = { walk: null, presses: new Set() };
const DURATION = (config.news.durationSeconds * 1000) / STEP_MS;

function play(
  state: GameState,
  steps = 1,
  using = config,
  actions = none,
): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, using, random);
  }
  return state;
}

function withActivity(activity: CharacterState["activity"]): GameState {
  const start = startGame(config, seededRandom());
  return { ...start, character: { ...start.character, activity } };
}

describe("startGame and tell", () => {
  it("begins without news and shownMs 0", () => {
    const start = startGame(config, seededRandom());
    expect(start.news).toEqual({ items: [], shownMs: 0 });
  });

  it("adds news items in order and resets shownMs without mutating", () => {
    const start = startGame(config, seededRandom());
    const first = { kind: "refused", reasons: ["noHaircut"] } as const;
    const second = { kind: "refused", reasons: ["drunk", "late"] } as const;
    const one = tell(start, first);
    expect(start.news).toEqual({ items: [], shownMs: 0 });
    expect(one.news).toEqual({ items: [first], shownMs: 0 });

    const later = play(one, 100);
    expect(later.news.shownMs).toBe(1000);
    const two = tell(later, second);
    expect(later.news.items).toEqual([first]);
    expect(two.news).toEqual({ items: [first, second], shownMs: 0 });
  });
});

describe("isStreetVisible", () => {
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
  ])("is true while $kind", (activity) => {
    expect(isStreetVisible(withActivity(activity))).toBe(true);
  });

  it.each<CharacterState["activity"]>([
    { kind: "riding", ...timed, to: "West City" },
    { kind: "sleeping", ...timed, restPerHour: 5 },
    { kind: "reading", place: "petrol" },
    { kind: "working", ...timed, job: "washCars" },
  ])("is false while $kind", (activity) => {
    expect(isStreetVisible(withActivity(activity))).toBe(false);
  });
});

describe("news duration in step", () => {
  const first = { kind: "refused", reasons: ["noHaircut"] } as const;
  const second = { kind: "refused", reasons: ["drunk"] } as const;

  it("leaves news untouched when there are none", () => {
    const start = startGame(config, seededRandom());
    const after = play(start, 50);
    expect(after.news).toEqual({ items: [], shownMs: 0 });
  });

  it("shows one item until durationSeconds is reached and then clears it", () => {
    const withNews = tell(startGame(config, seededRandom()), first);
    const afterOne = play(withNews, 1);
    expect(afterOne.news).toEqual({ items: [first], shownMs: STEP_MS });

    const beforeEnd = play(withNews, DURATION - 1);
    expect(beforeEnd.news).toEqual({
      items: [first],
      shownMs: (DURATION - 1) * STEP_MS,
    });

    const atEnd = play(beforeEnd, 1);
    expect(atEnd.news).toEqual({ items: [], shownMs: 0 });
    expect(play(atEnd, 1).news).toEqual({ items: [], shownMs: 0 });
  });

  it("shows several items for the whole time after the last one arrives", () => {
    const one = tell(startGame(config, seededRandom()), first);
    const half = play(one, DURATION / 2);
    const two = tell(half, second);
    const almost = play(two, DURATION - 1);
    expect(almost.news).toEqual({
      items: [first, second],
      shownMs: (DURATION - 1) * STEP_MS,
    });
    expect(play(almost, 1).news).toEqual({ items: [], shownMs: 0 });
  });

  it("clears immediately when durationSeconds is shorter than one step", () => {
    const fast = { ...config, news: { durationSeconds: 0.005 } };
    const withNews = tell(startGame(fast, seededRandom()), first);
    expect(play(withNews, 1, fast).news).toEqual({ items: [], shownMs: 0 });
  });

  it.each<CharacterState["activity"]>([
    { kind: "riding", elapsedMs: 0, durationMs: 5000, to: "West City" },
    { kind: "sleeping", elapsedMs: 0, durationMs: 5000, restPerHour: 5 },
    { kind: "reading", place: "petrol" },
    { kind: "working", elapsedMs: 0, durationMs: 5000, job: "washCars" },
  ])("waits while the street is hidden during $kind", (activity) => {
    const hidden = tell(withActivity(activity), first);
    const after = play(hidden, DURATION);
    expect(after.news).toEqual({ items: [first], shownMs: 0 });
  });

  it("shows news for the full time after a ride ends", () => {
    const riding = tell(
      withActivity({
        kind: "riding",
        elapsedMs: 1490,
        durationMs: 1500,
        to: "West City",
      }),
      first,
    );
    // At the start of this step the character is still riding, so shownMs stays 0.
    const arrived = play(riding, 1);
    expect(arrived.character.activity.kind).toBe("standing");
    expect(arrived.news).toEqual({ items: [first], shownMs: 0 });

    const almost = play(arrived, DURATION - 1);
    expect(almost.news).toEqual({
      items: [first],
      shownMs: (DURATION - 1) * STEP_MS,
    });
    expect(play(almost, 1).news).toEqual({ items: [], shownMs: 0 });
  });

  it("keeps news unchanged after the game is over and clears on a new game", () => {
    const start = tell(startGame(config, seededRandom()), first);
    const over: GameState = {
      ...start,
      player: { ...start.player, food: 0, alcohol: 0 },
    };
    expect(play(over, 10).news).toEqual({ items: [first], shownMs: 0 });
    const again = play(over, 1, config, {
      walk: null,
      presses: new Set(["newGame"]),
    });
    expect(again.news).toEqual({ items: [], shownMs: 0 });
  });
});
