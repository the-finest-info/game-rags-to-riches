import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities, type DoorwayKind } from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { doorwayAt } from "./map";
import { isOver } from "./survival";
import type { TimeState } from "./time";

const ENTER = (config.doorway.enterDurationSeconds * 1000) / STEP_MS;
const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };

const FOOD_PLACES = [
  "allNightStore",
  "foodShop",
  "snackBar",
  "allNightSnackBar",
  "restaurant",
] as const;

const DRINK_PLACES = ["bar", "wineShop", "liquorStore"] as const;

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function gameAt(
  place: DoorwayKind,
  time: TimeState,
  player: Partial<PlayerState> = {},
  using: Config = config,
): GameState {
  const start = startGame(using, seededRandom());
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const { x, doorway } of buildings) {
      if (doorway?.place === place) {
        const door = cityStart + x + doorway.x + 5;
        expect(doorwayAt(door)?.place).toBe(place);
        return {
          ...start,
          time,
          character: { ...start.character, x: door },
          player: { ...start.player, bottles: 0, ...player },
        };
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${place}`);
}

function play(
  state: GameState,
  actions: Actions,
  steps = 1,
  using: Config = config,
): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, using, random);
  }
  return state;
}

function enterPlace(state: GameState, using: Config = config): GameState {
  return play(play(state, enter, 1, using), none, ENTER, using);
}

describe("rest from food", () => {
  it.each(FOOD_PLACES)(
    "raises food and rest by the configured gain at %s in the moment of the trade",
    (place) => {
      const offer = config[place];
      const start = gameAt(place, at(1, offer.opensAt), {
        moneyCents: offer.priceCents,
        food: 5,
        rest: 10,
      });

      const goingIn = play(play(start, enter), none, ENTER - 1);
      expect(goingIn.character.activity.kind).toBe("entering");
      expect(goingIn.player.food).toBe(5);
      expect(goingIn.player.rest).toBe(10);
      expect(goingIn.player.moneyCents).toBe(offer.priceCents);

      const inside = play(goingIn, none);
      expect(inside.character.activity.kind).toBe("inside");
      expect(inside.player.moneyCents).toBe(0);
      expect(inside.player.food).toBe(5 + offer.food);
      expect(inside.player.rest).toBe(10 + offer.rest);
    },
  );

  it.each(FOOD_PLACES)(
    "caps food and rest at 100 at %s, also when only one is full",
    (place) => {
      const offer = config[place];
      const time = at(1, offer.opensAt);

      const bothNearFull = enterPlace(
        gameAt(place, time, {
          moneyCents: offer.priceCents,
          food: 99,
          rest: 99,
        }),
      );
      expect(bothNearFull.player.food).toBe(100);
      expect(bothNearFull.player.rest).toBe(100);

      const foodFull = enterPlace(
        gameAt(place, time, {
          moneyCents: offer.priceCents,
          food: 100,
          rest: 50,
        }),
      );
      expect(foodFull.player.food).toBe(100);
      expect(foodFull.player.rest).toBe(50 + offer.rest);

      const restFull = enterPlace(
        gameAt(place, time, {
          moneyCents: offer.priceCents,
          food: 5,
          rest: 100,
        }),
      );
      expect(restFull.player.food).toBe(5 + offer.food);
      expect(restFull.player.rest).toBe(100);
    },
  );

  it.each(FOOD_PLACES)(
    "brings no rest at %s when rest is configured as 0",
    (place) => {
      const offer = config[place];
      const noRest: Config = {
        ...config,
        [place]: { ...offer, rest: 0 },
      };
      const inside = enterPlace(
        gameAt(
          place,
          at(1, offer.opensAt),
          { moneyCents: offer.priceCents, food: 5, rest: 20 },
          noRest,
        ),
        noRest,
      );
      expect(inside.player.moneyCents).toBe(0);
      expect(inside.player.food).toBe(5 + offer.food);
      expect(inside.player.rest).toBe(20);
    },
  );

  it.each(FOOD_PLACES)(
    "brings no food or rest at %s without enough money",
    (place) => {
      const offer = config[place];
      const inside = enterPlace(
        gameAt(place, at(1, offer.opensAt), {
          moneyCents: offer.priceCents - 1,
          food: 5,
          rest: 20,
        }),
      );
      expect(inside.player.moneyCents).toBe(offer.priceCents - 1);
      expect(inside.player.food).toBe(5);
      expect(inside.player.rest).toBe(20);
    },
  );

  it.each(["allNightStore", "foodShop"] as const)(
    "brings no rest at %s when bottles are sold instead",
    (place) => {
      const offer = config[place];
      const inside = enterPlace(
        gameAt(place, at(1, offer.opensAt), {
          moneyCents: offer.priceCents,
          bottles: 2,
          food: 5,
          rest: 20,
        }),
      );
      expect(inside.player.bottles).toBe(0);
      expect(inside.player.moneyCents).toBe(
        offer.priceCents + 2 * config.bottles.refundCents,
      );
      expect(inside.player.food).toBe(5);
      expect(inside.player.rest).toBe(20);
    },
  );

  it("brings no rest at the soup kitchen", () => {
    const inside = enterPlace(
      gameAt("soupKitchen", at(1, config.soupKitchen.opensAt), {
        moneyCents: 0,
        food: 10,
        rest: 20,
      }),
    );
    expect(inside.player.food).toBe(100);
    expect(inside.player.rest).toBe(20);
  });

  it("saves the game with a meal in the last moment when no rest is left", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 100,
        fullRestHours: 10,
        fullAlcoholHours: 10,
      },
    };
    const stepHours = STEP_MS / (draining.time.daytimeHourSeconds * 1000);
    const restPerStep = (100 * stepHours) / draining.runDown.fullRestHours;
    // Enough rest to reach the last step of entering, where stepTime empties it.
    const startRest = (ENTER + 0.5) * restPerStep;

    const withMoney = gameAt(
      "restaurant",
      at(1, draining.restaurant.opensAt),
      {
        moneyCents: draining.restaurant.priceCents,
        food: 80,
        rest: startRest,
        alcohol: 0,
      },
      draining,
    );
    const goingIn = play(
      play(withMoney, enter, 1, draining),
      none,
      ENTER - 1,
      draining,
    );
    expect(goingIn.character.activity.kind).toBe("entering");
    expect(isOver(goingIn)).toBe(false);
    expect(goingIn.player.rest).toBeGreaterThan(0);
    expect(goingIn.player.rest).toBeLessThan(restPerStep);

    const saved = play(goingIn, none, 1, draining);
    expect(isOver(saved)).toBe(false);
    expect(saved.character.activity.kind).toBe("inside");
    expect(saved.player.rest).toBe(draining.restaurant.rest);

    const withoutMoney = gameAt(
      "restaurant",
      at(1, draining.restaurant.opensAt),
      {
        moneyCents: draining.restaurant.priceCents - 1,
        food: 80,
        rest: startRest,
        alcohol: 0,
      },
      draining,
    );
    const lost = enterPlace(withoutMoney, draining);
    expect(isOver(lost)).toBe(true);
    expect(lost.player.rest).toBe(0);
  });

  it.each(DRINK_PLACES)("brings no rest when buying a drink at %s", (place) => {
    const offer = config[place];
    const inside = enterPlace(
      gameAt(place, at(1, offer.opensAt), {
        moneyCents: offer.priceCents,
        food: 50,
        rest: 20,
        alcohol: 0,
      }),
    );
    expect(inside.player.moneyCents).toBe(0);
    expect(inside.player.alcohol).toBe(offer.alcohol);
    expect(inside.player.rest).toBe(20);
  });
});
