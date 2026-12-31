import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { type GameState, startGame, STEP_MS } from "./game";
import { skipHours, stepTime, type TimeState } from "./time";

function at(day: number, hour: number, elapsedMs = 0, playedMs = 0): TimeState {
  return { day, hour, elapsedMs, playedMs };
}

function gameAt(time: TimeState, config = testConfig): GameState {
  const state = startGame(config, seededRandom());
  return { ...state, time };
}

describe("skipHours", () => {
  it("advances whole hours without changing played time or player values", () => {
    const config: Config = {
      ...testConfig,
      runDown: { fullFoodHours: 10, fullRestHours: 10, fullAlcoholHours: 10 },
    };
    const state = gameAt(at(1, 12, 0, 1234), config);
    const copy = structuredClone(state);
    const after = skipHours(state, 3, config, seededRandom());
    expect(state).toEqual(copy);
    expect(after.time).toEqual(at(1, 15, 0, 1234));
    expect(after.player).toEqual(state.player);
    expect(after.items).toEqual(state.items);
  });

  it("changes nothing for zero hours", () => {
    const state = gameAt(at(1, 12, 2500, 700));
    const after = skipHours(state, 0, testConfig, seededRandom());
    expect(after.time).toEqual(state.time);
    expect(after.items).toEqual(state.items);
  });

  it("advances fractional hours inside daytime and night", () => {
    const day = skipHours(
      gameAt(at(1, 12, 0)),
      2.5,
      testConfig,
      seededRandom(),
    );
    expect(day.time).toEqual(at(1, 14, 5000));

    const part = skipHours(
      gameAt(at(1, 12, 7500)),
      0.5,
      testConfig,
      seededRandom(),
    );
    expect(part.time).toEqual(at(1, 13, 2500));

    const exact = skipHours(
      gameAt(at(1, 12, 5000)),
      0.5,
      testConfig,
      seededRandom(),
    );
    expect(exact.time).toEqual(at(1, 13, 0));

    const night = skipHours(
      gameAt(at(1, 21, 1000)),
      1.5,
      testConfig,
      seededRandom(),
    );
    expect(night.time).toEqual(at(1, 22, 3000));
  });

  it("keeps the passed part of the hour across 8 pm and 7 am", () => {
    // 5000 ms is half of a 10 s daytime hour, which becomes 2000 ms of a 4 s night hour.
    const evening = skipHours(
      gameAt(at(1, 18, 5000)),
      3,
      testConfig,
      seededRandom(),
    );
    expect(evening.time).toEqual(at(1, 21, 2000));

    const eveningFrac = skipHours(
      gameAt(at(1, 19, 7500)),
      0.5,
      testConfig,
      seededRandom(),
    );
    expect(eveningFrac.time).toEqual(at(1, 20, 1000));

    // 1000 ms is a quarter of a 4 s night hour, which becomes 2500 ms of a 10 s daytime hour.
    const morning = skipHours(
      gameAt(at(1, 5, 1000)),
      3,
      testConfig,
      seededRandom(),
    );
    expect(morning.time).toEqual(at(2, 8, 2500));
  });

  it("keeps the same day across midnight and starts a new day at 7 am", () => {
    const midnight = skipHours(
      gameAt(at(1, 22, 0)),
      4,
      testConfig,
      seededRandom(),
    );
    expect(midnight.time).toEqual(at(1, 2, 0));
    expect(midnight.items).toEqual(gameAt(at(1, 22, 0)).items);

    const state = gameAt(at(1, 5, 0));
    const skipped = skipHours(state, 2, testConfig, seededRandom(5));
    let stepped = state;
    const random = seededRandom(5);
    for (let passed = 0; passed < 2 * 4000; passed += STEP_MS) {
      stepped = stepTime(stepped, testConfig, random, STEP_MS);
    }
    expect(skipped.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
    expect(skipped.items).toEqual(stepped.items);
    expect(skipped.nextItemId).toBe(stepped.nextItemId);
    expect(skipped.items).not.toEqual(state.items);
  });

  it("passes 7 am for every day skipped", () => {
    const state = gameAt(at(1, 12, 0));
    const after = skipHours(state, 48, testConfig, seededRandom(3));
    expect(after.time).toEqual(at(3, 12, 0));
    const { southItems, westItems, eastItems, northItems } = testConfig;
    const perDay = [southItems, westItems, eastItems, northItems]
      .flatMap((numbers) => Object.values(numbers))
      .reduce((sum, number) => sum + number, 0);
    expect(after.nextItemId).toBe(state.nextItemId + 2 * perDay);
  });

  it("counts a rounding error of less than a billionth of an hour as a full one", () => {
    const snapped = skipHours(
      gameAt(at(1, 12, 0)),
      1 - 1e-10,
      testConfig,
      seededRandom(),
    );
    expect(snapped.time).toEqual(at(1, 13, 0));

    const fromHalf = skipHours(
      gameAt(at(1, 12, 5000)),
      0.5 - 1e-10,
      testConfig,
      seededRandom(),
    );
    expect(fromHalf.time).toEqual(at(1, 13, 0));

    const atMorning = skipHours(
      gameAt(at(1, 5, 0)),
      2 - 1e-10,
      testConfig,
      seededRandom(2),
    );
    expect(atMorning.time).toEqual(at(2, 7, 0));

    const short = skipHours(
      gameAt(at(1, 12, 0)),
      1 - 1e-6,
      testConfig,
      seededRandom(),
    );
    expect(short.time.hour).toBe(12);
    expect(short.time.elapsedMs).toBeGreaterThan(9999);
    expect(short.time.elapsedMs).toBeLessThan(10000);
  });
});
