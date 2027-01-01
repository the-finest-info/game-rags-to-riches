import { describe, expect, it } from "vitest";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities, type PlaceKind } from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { doorwayAt } from "./map";
import { hasHaircut, type ShopKind, trade } from "./trades";

const start = startGame(config, seededRandom());

/** What changes for a player with these belongings; nothing if there is no trade. */
function changes(place: ShopKind, player: Partial<PlayerState>) {
  const before = {
    ...start.player,
    moneyCents: 0,
    bottles: 0,
    tickets: 0,
    bones: 0,
    ...player,
  };
  const after = trade(place, { ...start, player: before }, config);
  return (
    after &&
    Object.fromEntries(
      Object.entries(after).filter(
        ([key, value]) => before[key as keyof PlayerState] !== value,
      ),
    )
  );
}

describe("trade", () => {
  it.each(["allNightStore", "foodShop", "wineShop", "liquorStore"] as const)(
    "first sells all bottles in the %s",
    (place) => {
      const player = { moneyCents: 1000, bottles: 3 };
      expect(changes(place, player)).toEqual({ moneyCents: 1060, bottles: 0 });
      expect(changes(place, { bottles: 1 })).toEqual({
        moneyCents: 20,
        bottles: 0,
      });
    },
  );

  it.each([
    ["allNightStore", 100, 20, 6],
    ["foodShop", 110, 15, 7],
    ["snackBar", 120, 25, 8],
    ["allNightSnackBar", 130, 30, 9],
    ["restaurant", 400, 90, 23],
  ] as const)("sells food in the %s", (place, price, food, rest) => {
    const player = { moneyCents: price, food: 5, rest: 5 };
    expect(changes(place, player)).toEqual({
      moneyCents: 0,
      food: 5 + food,
      rest: 5 + rest,
    });
    expect(changes(place, { moneyCents: price - 1 })).toBeUndefined();
  });

  it.each([
    ["wineShop", 200, 40],
    ["liquorStore", 210, 45],
    ["bar", 220, 50],
  ] as const)("sells alcohol in the %s", (place, price, gain) => {
    const player = { moneyCents: price, alcohol: 5 };
    expect(changes(place, player)).toEqual({
      moneyCents: 0,
      alcohol: 5 + gain,
    });
    expect(changes(place, { moneyCents: price - 1 })).toBeUndefined();
  });

  it.each(["snackBar", "allNightSnackBar", "restaurant", "bar"] as const)(
    "takes no bottles in the %s",
    (place) => {
      expect(changes(place, { bottles: 3 })).toBeUndefined();
      const bought = changes(place, { bottles: 3, moneyCents: 1000 });
      expect(bought).toBeDefined();
      expect(bought).not.toHaveProperty("bottles");
    },
  );

  it("fills the values up to 100 only and trades also when they are full", () => {
    const player = { moneyCents: 1000, food: 90, rest: 90, alcohol: 90 };
    expect(changes("restaurant", player)).toMatchObject({
      food: 100,
      rest: 100,
    });
    expect(changes("bar", player)).toMatchObject({ alcohol: 100 });
    const full = { moneyCents: 1000, food: 100, rest: 100, alcohol: 100 };
    expect(changes("restaurant", full)).toEqual({ moneyCents: 600 });
    expect(changes("bar", full)).toEqual({ moneyCents: 780 });
  });

  it("fills the food for free in the soup kitchen", () => {
    expect(changes("soupKitchen", { food: 5 })).toEqual({ food: 100 });
    // Full food does not prevent the trade.
    expect(changes("soupKitchen", { food: 100 })).toEqual({});
  });

  it("buys one ticket in the pawn shop", () => {
    expect(changes("pawnShop", { tickets: 3 })).toEqual({
      tickets: 2,
      moneyCents: 170,
    });
    expect(changes("pawnShop", { moneyCents: 1000 })).toBeUndefined();
  });
});

describe("the butcher and the junkyard", () => {
  it("sell bones", () => {
    expect(changes("butcher", { moneyCents: 140, bones: 2 })).toEqual({
      moneyCents: 0,
      bones: 6,
    });
    expect(changes("butcher", { moneyCents: 139 })).toBeUndefined();
    // The butcher buys nothing.
    expect(changes("butcher", { bottles: 2, tickets: 2 })).toBeUndefined();
  });

  it("swap one bone for bottles", () => {
    expect(changes("junkyard", { bones: 2, bottles: 1 })).toEqual({
      bones: 1,
      bottles: 4,
    });
    expect(changes("junkyard", { bones: 1, bottles: 2 })).toEqual({
      bones: 0,
      bottles: 5,
    });
  });

  it("give bottles only up to the limit", () => {
    expect(changes("junkyard", { bones: 1, bottles: 4 })).toEqual({
      bones: 0,
      bottles: 5,
    });
    expect(changes("junkyard", { bones: 1, bottles: 5 })).toBeUndefined();
    // The limit has been lowered since.
    expect(changes("junkyard", { bones: 1, bottles: 6 })).toBeUndefined();
  });

  it("do nothing without a bone", () => {
    const player = { moneyCents: 1000, bottles: 1 };
    expect(changes("junkyard", player)).toBeUndefined();
  });
});

describe("the haircut", () => {
  const onDay = (day: number, haircutUntilDay: number): GameState => ({
    ...start,
    time: { ...start.time, day },
    player: { ...start.player, moneyCents: 1000, haircutUntilDay },
  });

  it("costs money", () => {
    expect(changes("barber", { moneyCents: 420 })).toEqual({
      moneyCents: 0,
      haircutUntilDay: 4,
    });
    expect(changes("barber", { moneyCents: 419 })).toBeUndefined();
  });

  it("lasts for the configured days with the one of the visit", () => {
    const haircutUntilDay = trade(
      "barber",
      onDay(5, 1),
      config,
    )?.haircutUntilDay;
    expect(haircutUntilDay).toBe(8);
    const days = [5, 6, 7, 8, 9].map((day) => hasHaircut(onDay(day, 8)));
    expect(days).toEqual([true, true, true, false, false]);
  });

  it("begins anew with a visit before it ends", () => {
    expect(trade("barber", onDay(6, 8), config)?.haircutUntilDay).toBe(9);
  });

  it("wears off at 7 am", () => {
    const early = {
      ...onDay(7, 8),
      time: { day: 7, hour: 6, elapsedMs: 3990, playedMs: 0 },
    };
    expect(hasHaircut(early)).toBe(true);
    const none: Actions = { walk: null, presses: new Set() };
    const morning = step(early, none, config, seededRandom());
    expect(morning.time.hour).toBe(7);
    expect(hasHaircut(morning)).toBe(false);
  });

  it("is there at the start only if configured", () => {
    const startWith = (haircutDays: number) => {
      const changed = { ...config, start: { ...config.start, haircutDays } };
      return startGame(changed, seededRandom());
    };
    expect(hasHaircut(startWith(0))).toBe(false);
    const { time, player } = startWith(2);
    const days = [1, 2, 3].map((day) =>
      hasHaircut({ ...start, time: { ...time, day }, player }),
    );
    expect(days).toEqual([true, true, false]);
  });
});

describe("a visit to a shop", () => {
  const ENTER = 1000 / STEP_MS;
  const INSIDE = 2000 / STEP_MS;
  const none: Actions = { walk: null, presses: new Set() };
  const enter: Actions = { walk: null, presses: new Set(["enter"]) };

  /** The character at the first place of a kind in South City. */
  function gameAt(place: PlaceKind, hour: number, elapsedMs = 0): GameState {
    const [building] = cities[0].buildings.filter(
      ({ doorway }) => doorway?.place === place,
    );
    const x = building.x + (building.doorway?.x ?? NaN) + 5;
    expect(doorwayAt(x)?.place).toBe(place);
    return {
      ...start,
      items: [],
      time: { day: 1, hour, elapsedMs, playedMs: 0 },
      character: { ...start.character, x },
    };
  }

  function play(state: GameState, actions: Actions, steps = 1): GameState {
    const random = seededRandom();
    for (let i = 0; i < steps; i++) {
      state = step(state, actions, config, random);
    }
    return state;
  }

  it("trades when the character is in, not before and only once", () => {
    const game = gameAt("allNightStore", 7);
    const goingIn = play(play(game, enter), none, ENTER - 1);
    expect(goingIn.player).toEqual(game.player);
    const inside = play(goingIn, none);
    expect(inside.player).toMatchObject({ moneyCents: 220, bottles: 0 });
    expect(inside.character.activity).toMatchObject({
      traded: true,
      refusal: null,
    });
    const out = play(inside, none, INSIDE);
    expect(out.character.activity.kind).toBe("standing");
    expect(out.player).toEqual(inside.player);
  });

  it("trades only once, whatever is pressed until the visit ends", () => {
    const game = gameAt("allNightStore", 7);
    const out = play(game, enter, 1 + ENTER + INSIDE);
    expect(out.character.activity.kind).toBe("standing");
    expect(out.player).toEqual({
      ...game.player,
      moneyCents: 220,
      bottles: 0,
    });
  });

  it("buys on the next visit", () => {
    let state = gameAt("allNightStore", 7);
    for (let visit = 0; visit < 2; visit++) {
      state = play(play(state, enter), none, ENTER + INSIDE);
    }
    expect(state.player).toMatchObject({ moneyCents: 120, food: 45 });
  });

  it("changes nothing without the money", () => {
    const game = gameAt("restaurant", 7);
    const inside = play(play(game, enter), none, ENTER);
    expect(inside.character.activity).toMatchObject({
      kind: "inside",
      place: "restaurant",
      traded: false,
      refusal: "noMoney",
    });
    expect(inside.player).toEqual(game.player);
    const out = play(inside, none, INSIDE);
    expect(out.character.activity.kind).toBe("standing");
    expect(out.player).toEqual(game.player);
  });

  it("does not begin while the place is closed", () => {
    const game = gameAt("foodShop", 8);
    const after = play(game, enter);
    expect(after.character).toEqual(game.character);
    const walking = play(game, { ...enter, walk: "left" });
    expect(walking.character.activity.kind).toBe("walking");
    expect(walking.character.x).toBeLessThan(game.character.x);
    expect(play(gameAt("foodShop", 9), enter).character.activity.kind).toBe(
      "entering",
    );
  });

  it("goes on when the place closes meanwhile", () => {
    // The hour ends while the character goes in.
    const game = gameAt("foodShop", 16, 9500);
    const inside = play(play(game, enter), none, ENTER);
    expect(inside.time.hour).toBe(17);
    expect(inside.player).toMatchObject({ moneyCents: 220, bottles: 0 });
    const out = play(inside, none, INSIDE);
    expect(play(out, enter).character.activity.kind).toBe("standing");
  });
});
