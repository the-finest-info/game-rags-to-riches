import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkConfig, type Config } from "../config/config";
import { seededRandom } from "../testing/random";
import { cities, type DoorwayKind } from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
} from "./game";
import { doorwayAt } from "./map";
import { isOver } from "./survival";
import type { TimeState } from "./time";

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function deliveredWithoutEnemies(): Config {
  const file = checkConfig(
    JSON.parse(readFileSync("public/config.json", "utf8")),
  );
  const nobody = { dayChancePercent: 0, nightChancePercent: 0 };
  return {
    ...file,
    robber: { ...file.robber, ...nobody },
    police: { ...file.police, ...nobody },
    taxCollector: { ...file.taxCollector, ...nobody },
  };
}

function doorwayX(place: DoorwayKind): number {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const { x, doorway } of buildings) {
      if (doorway?.place === place) {
        const door = cityStart + x + doorway.x + 5;
        expect(doorwayAt(door)?.place).toBe(place);
        return door;
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${place}`);
}

function gameAt(
  place: DoorwayKind,
  time: TimeState,
  player: Partial<PlayerState>,
  config: Config,
): GameState {
  const start = startGame(config, seededRandom());
  return {
    ...start,
    time,
    character: { ...start.character, x: doorwayX(place) },
    player: { ...start.player, bottles: 0, ...player },
  };
}

describe("a meal on the way home", () => {
  it("saves the evening after a day at the high school with the delivered configuration", () => {
    const delivered = deliveredWithoutEnemies();
    const random = seededRandom();
    const until = (state: GameState, isDone: (now: GameState) => boolean) => {
      for (let i = 0; i < 100_000 && !isDone(state) && !isOver(state); i++) {
        state = step(state, none, delivered, random);
      }
      return state;
    };
    const isOut = ({ character }: GameState) =>
      character.activity.kind === "standing";
    const isEvening = ({ time }: GameState) => time.hour >= 20;
    const goIn = (state: GameState) =>
      until(step(state, enter, delivered, random), isOut);

    // Same little rest as in rooms.test.ts: as at the start of a game, after one hour.
    const morning = gameAt(
      "highSchool",
      at(1, 8),
      {
        food: 100,
        rest: delivered.start.rest - 100 / delivered.runDown.fullRestHours,
        alcohol: 0,
        moneyCents: delivered.restaurant.priceCents,
      },
      delivered,
    );
    const learned = goIn(morning);
    expect(learned.time).toMatchObject({ day: 1, hour: 15 });
    expect(learned.player.diplomaSteps).toBe(1);

    // Without food the game ends before 8 pm.
    const tooLate = until(learned, isEvening);
    expect(isOver(tooLate)).toBe(true);
    expect(tooLate.time.hour).toBe(19);

    // With one meal at a restaurant the character reaches 8 pm.
    const atRestaurant: GameState = {
      ...learned,
      character: { ...learned.character, x: doorwayX("restaurant") },
    };
    const fed = goIn(atRestaurant);
    expect(fed.player.moneyCents).toBe(0);
    expect(fed.player.rest).toBeGreaterThan(
      learned.player.rest + delivered.restaurant.rest - 1,
    );
    const evening = until(fed, isEvening);
    expect(isOver(evening)).toBe(false);
    expect(evening.time.hour).toBe(20);
  });
});
