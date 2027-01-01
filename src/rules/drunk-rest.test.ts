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
import { doorwayAt, JAIL_X } from "./map";
import { runDown } from "./survival";
import type { TimeState } from "./time";

const ENTER = (config.doorway.enterDurationSeconds * 1000) / STEP_MS;
const SLEEP = (config.sleep.durationSeconds * 1000) / STEP_MS;
const JAIL = (config.jail.durationSeconds * 1000) / STEP_MS;
const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };

const draining: Config = {
  ...config,
  runDown: {
    fullFoodHours: 20,
    fullRestHours: 10,
    fullAlcoholHours: 5,
  },
};

const base = startGame(draining, seededRandom()).player;

const playerWith = (changes: Partial<PlayerState>): PlayerState => ({
  ...base,
  food: 80,
  rest: 80,
  alcohol: 0,
  ...changes,
});

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function gameAt(
  place: DoorwayKind,
  time: TimeState,
  player: Partial<PlayerState>,
  using: Config = draining,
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
          player: { ...start.player, ...player },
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
  using: Config = draining,
): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, using, random);
  }
  return state;
}

describe("rest while drunk in runDown", () => {
  it("keeps rest unchanged while alcohol stays above drunk.aboveAlcohol, while food and alcohol fall", () => {
    const above = draining.drunk.aboveAlcohol;
    // 1 hour takes 20 alcohol, 5 food, 10 rest; stays at or above aboveAlcohol.
    const stillDrunk = runDown(
      playerWith({ alcohol: above + 40 }),
      1,
      draining,
    );
    expect(stillDrunk.rest).toBe(80);
    expect(stillDrunk.food).toBeCloseTo(75);
    expect(stillDrunk.alcohol).toBeCloseTo(above + 20);

    const reachesLevel = runDown(
      playerWith({ alcohol: above + 20 }),
      1,
      draining,
    );
    expect(reachesLevel.rest).toBe(80);
    expect(reachesLevel.food).toBeCloseTo(75);
    expect(reachesLevel.alcohol).toBeCloseTo(above);
  });

  it("lets rest fall at drunk.aboveAlcohol and below it", () => {
    const above = draining.drunk.aboveAlcohol;
    for (const alcohol of [above, above / 2, 0]) {
      const after = runDown(playerWith({ alcohol }), 1, draining);
      expect(after.rest).toBeCloseTo(70);
      expect(after.food).toBeCloseTo(75);
      expect(after.alcohol).toBe(0);
    }
  });

  it.each([0, draining.drunk.aboveAlcohol])(
    "counts only the sober part when the drink wears off (aboveAlcohol %d), alike in one call and many short ones",
    (aboveAlcohol) => {
      const rules: Config = { ...draining, drunk: { aboveAlcohol } };
      // 20 above the level takes 1 hour to wear off; of 3 hours, 2 are sober.
      const start = playerWith({
        food: 80,
        rest: 80,
        alcohol: aboveAlcohol + 20,
      });
      const once = runDown(start, 3, rules);
      expect(once.rest).toBeCloseTo(60);
      expect(once.food).toBeCloseTo(65);
      expect(once.alcohol).toBe(0);

      let many = start;
      for (let i = 0; i < 300; i++) {
        many = runDown(many, 0.01, rules);
      }
      expect(many.rest).toBeCloseTo(once.rest, 6);
      expect(many.food).toBeCloseTo(once.food, 6);
      expect(many.alcohol).toBeCloseTo(once.alcohol, 6);
    },
  );
});

describe("rest while drunk in step, jail and sleep", () => {
  it.each([0, draining.drunk.aboveAlcohol])(
    "matches runDown when played with step() across wearing off (aboveAlcohol %d)",
    (aboveAlcohol) => {
      const rules: Config = { ...draining, drunk: { aboveAlcohol } };
      const hourSteps = (rules.time.daytimeHourSeconds * 1000) / STEP_MS;
      const start = startGame(rules, seededRandom());
      const state: GameState = {
        ...start,
        time: at(1, 10),
        player: {
          ...start.player,
          food: 80,
          rest: 80,
          alcohol: aboveAlcohol + 20,
        },
      };

      // After 1 hour the alcohol has just reached aboveAlcohol: rest has not fallen.
      const atLevel = play(state, none, hourSteps, rules);
      expect(atLevel.player.rest).toBeCloseTo(80, 6);
      expect(atLevel.player.alcohol).toBeCloseTo(aboveAlcohol, 6);

      // Two more sober hours: rest falls by 20, matching a single runDown of 3 hours.
      const afterThree = play(atLevel, none, 2 * hourSteps, rules);
      const expected = runDown(state.player, 3, rules);
      expect(afterThree.player.rest).toBeCloseTo(expected.rest, 6);
      expect(afterThree.player.food).toBeCloseTo(expected.food, 6);
      expect(afterThree.player.alcohol).toBeCloseTo(expected.alcohol, 6);
    },
  );

  it("handles the hours in jail of a drunk character", () => {
    const start = startGame(draining, seededRandom());
    const jailed = (alcohol: number): GameState => ({
      ...start,
      time: at(1, 12),
      character: {
        x: JAIL_X,
        facing: "right",
        activity: {
          kind: "jailed",
          elapsedMs: 0,
          durationMs: draining.jail.durationSeconds * 1000,
        },
      },
      player: {
        ...start.player,
        food: 15,
        rest: 30,
        alcohol,
      },
    });

    const sober = play(jailed(0), none, JAIL, draining);
    const drunk = play(jailed(90), none, JAIL, draining);
    const wearsOff = play(jailed(30), none, JAIL, draining);

    const expectedRest = Math.min(30 + draining.jail.rest, 100);
    const expectedFood = Math.min(15 + draining.jail.food, 100);
    const alcoholLoss =
      (100 * draining.jail.hours) / draining.runDown.fullAlcoholHours;

    expect(sober.player.rest).toBe(expectedRest);
    expect(drunk.player.rest).toBe(expectedRest);
    expect(wearsOff.player.rest).toBe(expectedRest);
    expect(drunk.player.food).toBe(expectedFood);
    expect(drunk.player.alcohol).toBeCloseTo(90 - alcoholLoss, 6);
    expect(wearsOff.player.alcohol).toBe(0);
  });

  it("brings the same rest from sleep for a drunk character as for a sober one", () => {
    const sleep = (state: GameState) =>
      play(
        play(play(state, enter, 1, draining), none, ENTER, draining),
        none,
        SLEEP,
        draining,
      );

    // Night sleep at a hostel.
    const soberNight = sleep(
      gameAt("hostel", at(1, 20), {
        moneyCents: draining.hostel.priceCents,
        food: 90,
        rest: 10,
        alcohol: 0,
      }),
    );
    const drunkNight = sleep(
      gameAt("hostel", at(1, 20), {
        moneyCents: draining.hostel.priceCents,
        food: 90,
        rest: 10,
        alcohol: 80,
      }),
    );
    // While entering, the sober one loses a tiny bit of rest; compare from the moment sleep starts.
    const soberAtBed = play(
      play(
        gameAt("hostel", at(1, 20), {
          moneyCents: draining.hostel.priceCents,
          food: 90,
          rest: 10,
          alcohol: 0,
        }),
        enter,
        1,
        draining,
      ),
      none,
      ENTER,
      draining,
    );
    const drunkAtBed = play(
      play(
        gameAt("hostel", at(1, 20), {
          moneyCents: draining.hostel.priceCents,
          food: 90,
          rest: 10,
          alcohol: 80,
        }),
        enter,
        1,
        draining,
      ),
      none,
      ENTER,
      draining,
    );
    expect(drunkNight.player.rest - drunkAtBed.player.rest).toBeCloseTo(
      soberNight.player.rest - soberAtBed.player.rest,
      6,
    );
    expect(drunkNight.player.alcohol).toBe(0);

    // Daytime nap in a rented room.
    const soberNap = sleep(
      gameAt("westRooms", at(2, 12), {
        roomUntilDay: { westRooms: 8 },
        food: 90,
        rest: 10,
        alcohol: 0,
      }),
    );
    const drunkNap = sleep(
      gameAt("westRooms", at(2, 12), {
        roomUntilDay: { westRooms: 8 },
        food: 90,
        rest: 10,
        alcohol: 90,
      }),
    );
    const soberAtNap = play(
      play(
        gameAt("westRooms", at(2, 12), {
          roomUntilDay: { westRooms: 8 },
          food: 90,
          rest: 10,
          alcohol: 0,
        }),
        enter,
        1,
        draining,
      ),
      none,
      ENTER,
      draining,
    );
    const drunkAtNap = play(
      play(
        gameAt("westRooms", at(2, 12), {
          roomUntilDay: { westRooms: 8 },
          food: 90,
          rest: 10,
          alcohol: 90,
        }),
        enter,
        1,
        draining,
      ),
      none,
      ENTER,
      draining,
    );
    expect(drunkNap.player.rest - drunkAtNap.player.rest).toBeCloseTo(
      soberNap.player.rest - soberAtNap.player.rest,
      6,
    );
    expect(drunkNap.player.alcohol).toBeCloseTo(
      drunkAtNap.player.alcohol -
        (100 * draining.sleep.napHours) / draining.runDown.fullAlcoholHours,
      6,
    );
  });
});
