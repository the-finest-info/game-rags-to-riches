import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState, Direction } from "./character";
import { CELL_X, cities, type CityName } from "./cities";
import { type Enemy, leaveJail } from "./enemies";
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
import { nightsLeft } from "./rooms";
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
            hasChased: true,
          },
          {
            kind: "taxCollector",
            x: x + 80,
            facing: "left",
            mode: "chasing",
            chasedMs: 0,
            hasChased: true,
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
          hasChased: true,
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
          hasChased: true,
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
          hasChased: true,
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

describe("the stay in jail, its end and the hours skipped there", () => {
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

  it("cannot be shortened, holds the clock still, then skips jail.hours and raises food and rest up to 100", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 10,
        fullRestHours: 10,
        fullAlcoholHours: 10,
      },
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
      time: at(MONDAY, 12, 2000),
      player: { food: 15, rest: 30, alcohol: 50, moneyCents: 500 },
      using: draining,
    });

    // Pressing controls during jail has no effect; clock and values stand still until the end.
    let state = play(start, enter, 1, draining);
    state = play(state, leave, 1, draining);
    state = play(state, pickUp, 1, draining);
    state = play(state, newGame, 1, draining);
    state = play(state, right, JAIL_STEPS - 5, draining);
    expect(state.character.activity).toEqual({
      kind: "jailed",
      elapsedMs: config.jail.durationSeconds * 1000 - STEP_MS,
      durationMs: config.jail.durationSeconds * 1000,
    });
    expect(state.character.x).toBe(JAIL_X);
    expect(state.time).toMatchObject({
      day: MONDAY,
      hour: 12,
      elapsedMs: 2000,
    });
    expect(state.player.food).toBe(15);
    expect(state.player.rest).toBe(30);
    expect(state.player.alcohol).toBe(50);
    expect(state.enemies).toEqual([]);

    // Ends standing when no direction is held; skips 4 hours, adds food/rest, runs down alcohol.
    const stood = play(state, none, 1, draining);
    expect(stood.character).toEqual({
      x: JAIL_X,
      facing: "right",
      activity: { kind: "standing" },
    });
    expect(stood.time).toMatchObject({ day: MONDAY, hour: 16 });
    expect(stood.time.elapsedMs).toBeCloseTo(2000, 6);
    expect(stood.player.food).toBe(95);
    expect(stood.player.rest).toBe(80);
    expect(stood.player.alcohol).toBeCloseTo(10, 6);
    expect(stood.enemies).toEqual([]);

    // Ends walking in the same step when a direction is held.
    const walked = play(state, left, 1, draining);
    expect(walked.character.activity).toEqual({ kind: "walking" });
    expect(walked.character.facing).toBe("left");
    expect(walked.character.x).toBeCloseTo(
      JAIL_X - (config.walking.speedPixelsPerSecond * STEP_MS) / 1000,
      6,
    );

    // Caps food and rest at 100 and alcohol at 0.
    const capped = leaveJail(
      jailedState({
        player: { food: 50, rest: 70, alcohol: 20 },
        using: draining,
      }),
      draining,
      seededRandom(),
    );
    expect(capped.player.food).toBe(100);
    expect(capped.player.rest).toBe(100);
    expect(capped.player.alcohol).toBe(0);
  });

  it("skips across midnight and 7 am with interest, new items, expired rooms and missed work, sending no enemies", () => {
    const withEvents: Config = {
      ...config,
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

    // Across midnight: 22:00 + 4 h = 2:00 on the same day.
    const midnight = jailedState({
      time: at(MONDAY, 22, 1000),
      using: withEvents,
    });
    const afterMidnight = play(midnight, none, JAIL_STEPS, withEvents);
    expect(afterMidnight.time).toMatchObject({
      day: MONDAY,
      hour: 2,
      elapsedMs: 1000,
    });
    expect(afterMidnight.enemies).toEqual([]);

    // Across 7 am: 5:00 (half of 4 s night hour) + 4 h = day 2, 9:00 (half of 10 s day hour).
    const morning = jailedState({
      time: at(MONDAY, 5, 2000),
      items: [{ id: 999, kind: "coin", x: 500 }],
      player: {
        bankCents: 10000,
        roomUntilDay: { westRooms: 2 },
      },
      using: withEvents,
    });
    const afterMorning = play(morning, none, JAIL_STEPS, withEvents);
    expect(afterMorning.time).toMatchObject({
      day: TUESDAY,
      hour: 9,
      elapsedMs: 5000,
    });
    expect(afterMorning.player.bankCents).toBe(11000);
    expect(nightsLeft("westRooms", afterMorning)).toBe(0);
    expect(afterMorning.items.some(({ id }) => id === 999)).toBe(false);
    expect(afterMorning.items.length).toBeGreaterThan(0);
    expect(afterMorning.enemies).toEqual([]);

    // Missed regular working day during jail: packer is late at 9 am (jailed 7 am -> 11 am).
    const baseWorker = jailedState({
      time: at(MONDAY, 7, 0),
      using: withEvents,
    });
    const worker: GameState = {
      ...baseWorker,
      player: {
        ...baseWorker.player,
        career: { ...baseWorker.player.career, job: "packer" },
      },
    };
    const afterWorkHour = play(worker, none, JAIL_STEPS, withEvents);
    expect(afterWorkHour.time).toMatchObject({
      day: MONDAY,
      hour: 11,
      elapsedMs: 0,
    });
    expect(afterWorkHour.player.career.missedDays).toBe(1);
    expect(afterWorkHour.news.items).toContainEqual({
      kind: "missedDay",
      days: 1,
    });
  });

  it("handles winning by interest and losing when alcohol wears off at the end of jail, without moving on a held key", () => {
    // Winning by 7 am interest at the end of jail stops a held direction.
    const winConfig: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    const almostRich = jailedState({
      time: at(MONDAY, 5),
      player: { moneyCents: 0, bankCents: 10000 },
      using: winConfig,
    });
    const won = play(almostRich, right, JAIL_STEPS, winConfig);
    expect(isWon(won, winConfig)).toBe(true);
    expect(won.time).toMatchObject({ day: TUESDAY, hour: 9, elapsedMs: 0 });
    expect(won.player.bankCents).toBe(11000);
    expect(won.character.activity).toEqual({ kind: "standing" });
    expect(won.character.x).toBe(JAIL_X);

    // Losing at the end of jail (jail.food = 0, entered alive only on alcohol):
    // game does not end during jail, ends at release without paying interest or walking.
    const noFoodJail: Config = {
      ...config,
      runDown: {
        fullFoodHours: 1e300,
        fullRestHours: 1e300,
        fullAlcoholHours: 10,
      },
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
      jail: { ...config.jail, food: 0 },
    };
    const drunkEmpty = jailedState({
      time: at(MONDAY, 5),
      player: {
        moneyCents: 0,
        bankCents: 10000,
        food: 0,
        rest: 80,
        alcohol: 20,
      },
      using: noFoodJail,
    });
    const stillInJail = play(drunkEmpty, none, JAIL_STEPS - 1, noFoodJail);
    expect(isOver(stillInJail)).toBe(false);

    const dead = play(stillInJail, right, 1, noFoodJail);
    expect(isOver(dead)).toBe(true);
    expect(isWon(dead, noFoodJail)).toBe(false);
    expect(dead.player.bankCents).toBe(10000);
    expect(dead.character.activity).toEqual({ kind: "standing" });
    expect(dead.character.x).toBe(JAIL_X);

    // New game starts back at START_X, standing, with no enemies.
    const fresh = step(dead, newGame, noFoodJail, seededRandom());
    expect(fresh.character.x).toBe(START_X);
    expect(fresh.character.activity).toEqual({ kind: "standing" });
    expect(fresh.enemies).toEqual([]);
  });
});
