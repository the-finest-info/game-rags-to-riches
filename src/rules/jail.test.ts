import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState, Direction } from "./character";
import { CELL_X, cities, type CityName } from "./cities";
import type { Enemy } from "./enemies";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { doorwayAt, JAIL_X, START_X, wrap } from "./map";
import { isStreetVisible } from "./news";
import { isOver, isWon } from "./survival";
import type { TimeState } from "./time";

const JAIL_STEPS = (config.jail.durationSeconds * 1000) / STEP_MS;

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const pickUp: Actions = { walk: null, presses: new Set(["pickUp"]) };
const leave: Actions = { walk: null, presses: new Set(["leave"]) };
const right: Actions = { walk: "right", presses: new Set() };
const left: Actions = { walk: "left", presses: new Set() };
const newGame: Actions = { walk: null, presses: new Set(["newGame"]) };

const MONDAY = 1;
const TUESDAY = 2;

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function cityStart(name: CityName): number {
  let start = 0;
  for (const city of cities) {
    if (city.name === name) {
      return start;
    }
    start += city.length + city.openLand.length;
  }
  throw new Error(`there is no ${name}`);
}

function game({
  x = 2000,
  facing = "left" as Direction,
  activity = { kind: "standing" } as CharacterState["activity"],
  time = at(MONDAY, 12),
  player = {} as Partial<PlayerState>,
  enemies = [] as readonly Enemy[],
  items = [] as GameState["items"],
  using = config,
} = {}): GameState {
  const start = startGame(using, seededRandom());
  return {
    ...start,
    time,
    character: { x: wrap(x), facing, activity },
    items,
    player: {
      ...start.player,
      moneyCents: 1200,
      bankCents: 5000,
      bottles: 2,
      tickets: 2,
      bones: 2,
      food: 80,
      rest: 80,
      alcohol: 0,
      haircutUntilDay: 1,
      ...player,
    },
    enemies,
  };
}

function play(
  state: GameState,
  actions: Actions,
  steps = 1,
  using = config,
): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, using, random);
  }
  return state;
}

describe("the jail on the map", () => {
  const [south] = cities;

  it("replaces greenFlats with jail in South City without a doorway and derives JAIL_X from CELL_X", () => {
    expect(south.length).toBe(4920);
    const jail = south.buildings.find(({ id }) => id === "jail");
    expect(jail).toBeDefined();
    expect(jail?.doorway).toBeUndefined();
    expect(
      south.buildings.some(({ id }) => (id as string) === "greenFlats"),
    ).toBe(false);

    let end = 0;
    for (const building of south.buildings) {
      expect(building.x, building.id).toBeGreaterThanOrEqual(end);
      end = building.x + building.width;
    }
    expect(end).toBeLessThanOrEqual(south.length);

    if (!jail) {
      throw new Error("jail missing");
    }
    expect(CELL_X).toBeGreaterThan(0);
    expect(CELL_X).toBeLessThan(jail.width);
    expect(JAIL_X).toBe(jail.x + CELL_X);
    expect(doorwayAt(JAIL_X)).toBeUndefined();

    // Nobody can enter the jail by themselves.
    for (let x = jail.x; x < jail.x + jail.width; x += 12) {
      const outside = game({ x });
      expect(play(outside, enter, 1).character.activity).toEqual({
        kind: "standing",
      });
    }
  });
});

describe("caught by the police", () => {
  it.each<CityName>(["South City", "West City", "East City", "North City"])(
    "brings the character from %s to the jail in South City, keeping belongings and clearing enemies",
    (name) => {
      const x = cityStart(name) + 1000;
      const base = game({
        x,
        facing: "left",
        player: {
          moneyCents: 1234,
          bankCents: 50000,
          bottles: 3,
          tickets: 2,
          bones: 4,
          haircutUntilDay: 1,
        },
        enemies: [
          {
            kind: "police",
            x: x - 5,
            facing: "right",
            mode: "chasing",
            chasedMs: 0,
          },
          {
            kind: "robber",
            x: x + 80,
            facing: "left",
            mode: "chasing",
            chasedMs: 0,
          },
        ],
      });
      const withSalary: GameState = {
        ...base,
        player: {
          ...base.player,
          career: { ...base.player.career, job: "packer", salaryCents: 5000 },
        },
      };

      const jailed = play(withSalary, none, 1);
      expect(jailed.character).toEqual({
        x: JAIL_X,
        facing: "right",
        activity: {
          kind: "jailed",
          elapsedMs: 0,
          durationMs: config.jail.durationSeconds * 1000,
        },
      });
      expect(isStreetVisible(jailed)).toBe(true);
      expect(jailed.enemies).toEqual([]);
      expect(jailed.news.items).toEqual([{ kind: "jailed" }]);
      expect(jailed.player.moneyCents).toBe(1234);
      expect(jailed.player.bankCents).toBe(50000);
      expect(jailed.player.bottles).toBe(3);
      expect(jailed.player.tickets).toBe(2);
      expect(jailed.player.bones).toBe(4);
      expect(jailed.player.career.salaryCents).toBe(5000);
    },
  );

  it("interrupts picking up and buying a ticket without taking the item or money", () => {
    // Interrupted pick-up before halfway leaves item on street.
    const picking = game({
      x: 2000,
      items: [{ id: 12, kind: "coin", x: 2000 }],
      enemies: [
        {
          kind: "police",
          x: 1995,
          facing: "right",
          mode: "chasing",
          chasedMs: 0,
        },
      ],
    });
    const caughtPicking = play(picking, pickUp, 1);
    expect(caughtPicking.character.activity.kind).toBe("jailed");
    expect(caughtPicking.items).toEqual([{ id: 12, kind: "coin", x: 2000 }]);
    expect(caughtPicking.player.moneyCents).toBe(1200);

    // Interrupted ticket purchase leaves ticket unbought and cash untouched.
    const [south] = cities;
    const windowX = south.station.x + south.station.window.x + 10;
    const buying = game({
      x: windowX,
      player: { moneyCents: 500, tickets: 0 },
      enemies: [
        {
          kind: "police",
          x: windowX - 5,
          facing: "right",
          mode: "chasing",
          chasedMs: 0,
        },
      ],
    });
    const caughtBuying = play(buying, enter, 1);
    expect(caughtBuying.character.activity.kind).toBe("jailed");
    expect(caughtBuying.player.moneyCents).toBe(500);
    expect(caughtBuying.player.tickets).toBe(0);
  });

  it("leaves a player with a haircut alone", () => {
    const shaven = game({
      x: 2000,
      player: { haircutUntilDay: 5 },
      enemies: [
        {
          kind: "police",
          x: 1995,
          facing: "right",
          mode: "chasing",
          chasedMs: 0,
        },
      ],
    });
    const after = play(shaven, none, 1);
    expect(after.character.activity).toEqual({ kind: "standing" });
    expect(after.character.x).toBe(2000);
    expect(after.enemies[0].mode).toBe("leaving");
    expect(after.enemies[0].facing).toBe("left");
  });
});

describe("the stay in jail, its end and the time passing there", () => {
  const jailedState = (overrides: Parameters<typeof game>[0] = {}): GameState =>
    game({
      x: JAIL_X,
      facing: "right",
      activity: {
        kind: "jailed",
        elapsedMs: 0,
        durationMs: config.jail.durationSeconds * 1000,
      },
      ...overrides,
    });

  it("cannot be shortened, ends at JAIL_X, and walks at once with a held direction", () => {
    const start = jailedState();
    // Pressing controls during jail has no effect and does not shorten the stay.
    let state = play(start, enter, 1);
    state = play(state, leave, 1);
    state = play(state, pickUp, 1);
    state = play(state, newGame, 1);
    state = play(state, right, JAIL_STEPS - 5);
    expect(state.character.activity).toEqual({
      kind: "jailed",
      elapsedMs: config.jail.durationSeconds * 1000 - STEP_MS,
      durationMs: config.jail.durationSeconds * 1000,
    });
    expect(state.character.x).toBe(JAIL_X);

    // Ends standing when no direction is held.
    const stood = play(state, none, 1);
    expect(stood.character).toEqual({
      x: JAIL_X,
      facing: "right",
      activity: { kind: "standing" },
    });

    // Ends walking in the same step when a direction is held.
    const walked = play(state, left, 1);
    expect(walked.character.activity).toEqual({ kind: "walking" });
    expect(walked.character.facing).toBe("left");
    expect(walked.character.x).toBeCloseTo(
      JAIL_X - (config.walking.speedPixelsPerSecond * STEP_MS) / 1000,
      6,
    );
  });

  it("advances the clock, runs down food and rest, pays interest at 7 am, and sends no enemies while jailed", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 10,
        fullRestHours: 20,
        fullAlcoholHours: 5,
      },
      bank: { ...config.bank, interestPercent: 10 },
      police: {
        ...config.police,
        dayChancePercent: 100,
        nightChancePercent: 100,
      },
      robber: {
        ...config.robber,
        dayChancePercent: 100,
        nightChancePercent: 100,
      },
    };
    const start = jailedState({
      time: at(MONDAY, 6, config.time.nightHourSeconds * 1000 - 1000),
      player: {
        moneyCents: 500,
        bankCents: 10000,
        food: 50,
        rest: 50,
        alcohol: 20,
        haircutUntilDay: 1,
      },
      using: draining,
    });

    // 1 s finishes hour 6 (0.25 h at night = 4 s/h), then 4 s in hour 7 (0.4 h by day = 10 s/h).
    const released = play(start, none, JAIL_STEPS, draining);
    expect(released.time).toMatchObject({
      day: TUESDAY,
      hour: 7,
      elapsedMs: 4000,
    });
    expect(released.character.activity).toEqual({ kind: "standing" });
    expect(released.player.bankCents).toBe(11000);
    expect(released.player.food).toBeLessThan(50);
    expect(released.player.rest).toBeLessThan(50);
    expect(released.player.alcohol).toBeLessThan(20);
    expect(released.enemies).toEqual([]);
  });

  it("can end the game (loss or win) while in jail and restarts cleanly with newGame", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 1,
        fullRestHours: 1e300,
        fullAlcoholHours: 1e300,
      },
    };
    // Food 10 empties in 0.1 h = 1 s of daytime, well inside the 5 s jail stay.
    const starving = jailedState({
      player: { food: 10, rest: 80, alcohol: 0 },
      using: draining,
    });
    const dead = play(starving, right, JAIL_STEPS, draining);
    expect(isOver(dead)).toBe(true);
    expect(dead.character.activity.kind).toBe("jailed");
    expect(dead.character.x).toBe(JAIL_X);
    expect(dead.time).toMatchObject({
      day: MONDAY,
      hour: 12,
      elapsedMs: 1000,
    });

    // New game starts back at START_X, standing, with no enemies.
    const fresh = step(dead, newGame, draining, seededRandom());
    expect(fresh.character.x).toBe(START_X);
    expect(fresh.character.activity).toEqual({ kind: "standing" });
    expect(fresh.enemies).toEqual([]);

    // Winning by 7 am interest in jail ends the game there.
    const winConfig: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    const almostRich = jailedState({
      time: at(MONDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
      player: { moneyCents: 0, bankCents: 10000 },
      using: winConfig,
    });
    const won = play(almostRich, right, 1, winConfig);
    expect(isWon(won, winConfig)).toBe(true);
    expect(won.character.activity.kind).toBe("jailed");
    expect(won.character.x).toBe(JAIL_X);
  });
});
