import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkConfig } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import {
  cities,
  type DoorwayKind,
  type PlaceKind,
  type RoomKind,
} from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import type { Item } from "./items";
import { doorwayAt } from "./map";
import { goToRoom, nightsLeft } from "./rooms";
import { isOver } from "./survival";
import type { TimeState } from "./time";

const start = startGame(config, seededRandom());
const ENTER = 1000 / STEP_MS;
const SLEEP = 2000 / STEP_MS;
const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function gameWith(time: TimeState, player: Partial<PlayerState>): GameState {
  return { ...start, time, player: { ...start.player, ...player } };
}

/** What a visit changes and whether the character sleeps. */
function visit(place: "hostel" | RoomKind, state: GameState) {
  const { character, player } = goToRoom(place, state, config);
  const { moneyCents, roomUntilDay } = player;
  return { kind: character.activity.kind, moneyCents, roomUntilDay };
}

describe("nightsLeft", () => {
  it("counts down to the day on which the room ends", () => {
    const left = [1, 2, 7, 8, 9].map((day) =>
      nightsLeft("westRooms", gameWith(at(day, 7), roomUntil(8))),
    );
    expect(left).toEqual([7, 6, 1, 0, 0]);
    expect(nightsLeft("westFlat", gameWith(at(1, 7), roomUntil(8)))).toBe(0);
  });
});

function roomUntil(day: number): Partial<PlayerState> {
  return { roomUntilDay: { westRooms: day } };
}

describe("going to a hostel", () => {
  it.each([20, 23, 0, 6])("costs money and lets sleep at %d", (hour) => {
    const state = gameWith(at(3, hour), { moneyCents: 180 });
    expect(visit("hostel", state)).toEqual({
      kind: "sleeping",
      moneyCents: 0,
      roomUntilDay: {},
    });
  });

  it("does nothing without the money or in the daytime", () => {
    const poor = gameWith(at(1, 20), { moneyCents: 179 });
    expect(visit("hostel", poor)).toMatchObject({
      kind: "inside",
      moneyCents: 179,
    });
    for (const hour of [7, 19]) {
      const day = gameWith(at(1, hour), { moneyCents: 1000 });
      expect(visit("hostel", day)).toMatchObject({
        kind: "inside",
        moneyCents: 1000,
      });
    }
  });
});

describe("going to a house with rooms", () => {
  it.each([
    ["westRooms", 1000],
    ["westFlat", 1900],
    ["eastRooms", 2100],
    ["northLoft", 4100],
  ] as const)("takes the rent of the %s for a week", (room, priceCents) => {
    const rich = { moneyCents: priceCents };
    const rented = { moneyCents: 0, roomUntilDay: { [room]: 10 } };
    expect(visit(room, gameWith(at(3, 12), rich))).toEqual({
      kind: "inside",
      ...rented,
    });
    expect(visit(room, gameWith(at(3, 20), rich))).toEqual({
      kind: "sleeping",
      ...rented,
    });
    for (const hour of [12, 20]) {
      const poor = gameWith(at(3, hour), { moneyCents: priceCents - 1 });
      expect(visit(room, poor)).toEqual({
        kind: "inside",
        moneyCents: priceCents - 1,
        roomUntilDay: {},
      });
    }
  });

  it.each([
    ["in the daytime", 12, "inside"],
    ["in the evening", 22, "sleeping"],
    ["after midnight", 3, "sleeping"],
  ])("gives seven nights if rented %s", (_, hour, first) => {
    const rich = gameWith(at(1, hour), { moneyCents: 1000 });
    const rented = goToRoom("westRooms", rich, config);
    expect(rented.character.activity.kind).toBe(first);
    expect(rented.player.moneyCents).toBe(0);

    const visitOn = (day: number, money: number) =>
      visit("westRooms", {
        ...rented,
        time: at(day, 20),
        player: { ...rented.player, moneyCents: money },
      });
    for (let day = first === "inside" ? 1 : 2; day <= 7; day++) {
      expect(visitOn(day, 0), `night ${day}`).toMatchObject({
        kind: "sleeping",
        moneyCents: 0,
      });
    }
    expect(visitOn(8, 0).kind).toBe("inside");
    expect(visitOn(8, 1000)).toEqual({
      kind: "sleeping",
      moneyCents: 0,
      roomUntilDay: { westRooms: 15 },
    });
  });

  it.each([7, 12, 19])(
    "lets sleep for nothing at %d in the daytime while there is a room",
    (hour) => {
      const state = gameWith(at(7, hour), {
        moneyCents: 5000,
        ...roomUntil(8),
      });
      expect(visit("westRooms", state)).toEqual({
        kind: "sleeping",
        moneyCents: 5000,
        ...roomUntil(8),
      });
    },
  );

  it("rents anew without sleep in the daytime after the last night", () => {
    const state = gameWith(at(8, 7), { moneyCents: 1000, ...roomUntil(8) });
    expect(visit("westRooms", state)).toEqual({
      kind: "inside",
      moneyCents: 0,
      ...roomUntil(15),
    });
  });

  it("allows rooms in several houses", () => {
    const state = gameWith(at(2, 12), { moneyCents: 5000, ...roomUntil(8) });
    expect(visit("northLoft", state)).toEqual({
      kind: "inside",
      moneyCents: 900,
      roomUntilDay: { westRooms: 8, northLoft: 9 },
    });
  });
});

describe("sleep in a bed", () => {
  function gameAt(place: DoorwayKind, time: TimeState, player = {}): GameState {
    let cityStart = 0;
    for (const { buildings, length, openLand } of cities) {
      for (const { x, doorway } of buildings) {
        if (doorway?.place === place) {
          const door = cityStart + x + doorway.x + 5;
          expect(doorwayAt(door)?.place).toBe(place);
          const character = { ...start.character, x: door };
          return { ...gameWith(time, player), character };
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
    random = seededRandom(),
    rules = config,
  ): GameState {
    for (let i = 0; i < steps; i++) {
      state = step(state, actions, rules, random);
    }
    return state;
  }

  const fallAsleep = (state: GameState, random = seededRandom()) =>
    play(play(state, enter, 1, random), none, ENTER, random);
  const everything: Actions = {
    walk: "left",
    presses: new Set(["enter", "pickUp"]),
  };

  it("begins when the character is in", () => {
    const game = gameAt("hostel", at(1, 20));
    const goingIn = play(play(game, enter), none, ENTER - 1);
    expect(goingIn.character.activity.kind).toBe("entering");
    expect(goingIn.player).toEqual(game.player);
    const asleep = play(goingIn, none);
    expect(asleep.character.activity).toEqual({
      kind: "sleeping",
      elapsedMs: 0,
      durationMs: 2000,
      restPerHour: 5,
    });
    expect(asleep.player.moneyCents).toBe(20);
  });

  it("stops the clock and lets no key have an effect", () => {
    const game = fallAsleep(gameAt("hostel", at(1, 6, 1500)));
    // Within reach, so that a pick-up would be possible.
    const items: Item[] = [{ id: 100, kind: "coin", x: game.character.x }];
    const asleep = { ...game, items };
    const late = play(asleep, everything, SLEEP - 1);
    expect(late.character.activity.kind).toBe("sleeping");
    expect(late.time).toEqual(asleep.time);
    expect(late.player).toEqual(asleep.player);
    expect(late.items).toEqual(asleep.items);
    expect(late.character.x).toBe(asleep.character.x);
  });

  it("ends at 7 am of the next day at the same door", () => {
    const asleep = fallAsleep(gameAt("hostel", at(1, 20)));
    const awake = play(asleep, none, SLEEP);
    const { playedMs } = asleep.time;
    expect(playedMs).toBeGreaterThan(0);
    expect(awake.time).toEqual({ day: 2, hour: 7, elapsedMs: 0, playedMs });
    expect(awake.character).toEqual({
      ...asleep.character,
      activity: { kind: "standing" },
    });
  });

  it("lets a held direction move the character in the same step", () => {
    const asleep = fallAsleep(gameAt("hostel", at(1, 20)));
    const awake = play(asleep, everything, SLEEP);
    expect(awake.character.activity.kind).toBe("walking");
    expect(awake.character.x).toBeCloseTo(asleep.character.x - 0.5);
  });

  // It takes 1010 ms to be in, and an hour of the night lasts 4000 ms.
  it.each([
    [20, 0, 11 - 1010 / 4000],
    [23, 0, 8 - 1010 / 4000],
    [2, 1990, 5 - 3000 / 4000],
    [6, 1990, 1 - 3000 / 4000],
  ])("brings rest for the hours slept from %d", (hour, elapsedMs, hours) => {
    const game = gameAt("hostel", at(1, hour, elapsedMs), { rest: 10 });
    const awake = play(fallAsleep(game), none, SLEEP);
    expect(awake.player.rest).toBeCloseTo(10 + 5 * hours);
    expect(awake.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
  });

  it("brings more rest in a dearer room, but at most 100", () => {
    const rent = { moneyCents: 5000, rest: 0 };
    const rest = (place: PlaceKind, player: Partial<PlayerState>) =>
      play(fallAsleep(gameAt(place, at(1, 20), player)), none, SLEEP).player
        .rest;
    expect(rest("westRooms", rent)).toBeCloseTo(5 * (11 - 1010 / 4000));
    expect(rest("northLoft", rent)).toBeCloseTo(8 * (11 - 1010 / 4000));
    expect(rest("northLoft", { ...rent, rest: 90 })).toBe(100);
  });

  it("does not happen if the morning comes first", () => {
    const game = gameAt("hostel", at(1, 6, 3500));
    const inside = fallAsleep(game);
    expect(inside.time).toMatchObject({ day: 2, hour: 7 });
    expect(inside.character.activity.kind).toBe("inside");
    expect(inside.player).toEqual(game.player);
  });

  it("changes the street like a night outside", () => {
    const game = gameAt("hostel", at(1, 20));
    const inBed = seededRandom(2);
    const awake = play(fallAsleep(game, inBed), none, SLEEP, inBed);
    const outside = play(game, none, (11 * 4000) / STEP_MS, seededRandom(2));
    const morning = { day: 2, hour: 7, elapsedMs: 0 };
    expect(outside.time).toMatchObject(morning);
    expect(awake.time).toMatchObject(morning);
    expect(awake.items).toEqual(outside.items);
    expect(awake.nextItemId).toBe(outside.nextItemId);
    const places = ({ items }: GameState) => items.map(({ x }) => x);
    expect(places(awake)).not.toEqual(places(game));
  });

  // An hour of the test configuration, in which a nap takes three hours.
  const DAY_HOUR = config.time.daytimeHourSeconds * 1000;
  const NIGHT_HOUR = config.time.nightHourSeconds * 1000;

  it("lasts some hours in the daytime and brings rest for them", () => {
    const game = gameAt("westRooms", at(2, 15, DAY_HOUR / 2), {
      ...roomUntil(8),
      rest: 10,
    });
    const asleep = fallAsleep(game);
    expect(play(asleep, everything, SLEEP - 1).time).toEqual(asleep.time);
    const awake = play(asleep, none, SLEEP);
    expect(awake.time).toMatchObject({ day: 2, hour: 18 });
    expect(awake.time.elapsedMs).toBeCloseTo(asleep.time.elapsedMs);
    expect(awake.player.rest).toBeCloseTo(10 + 5 * 3);
    expect(awake.player.moneyCents).toBe(game.player.moneyCents);
    expect(awake.player.roomUntilDay).toEqual(game.player.roomUntilDay);
    expect(awake.items).toEqual(game.items);
    expect(awake.character).toEqual({
      ...asleep.character,
      activity: { kind: "standing" },
    });
  });

  it("can go on until the morning after a nap into the night", () => {
    const asleep = fallAsleep(gameAt("westRooms", at(2, 19), roomUntil(8)));
    const part = asleep.time.elapsedMs / DAY_HOUR;
    const awake = play(asleep, none, SLEEP);
    expect(awake.time).toMatchObject({ day: 2, hour: 22 });
    // The hour at night is shorter, but the same part of it has passed.
    expect(awake.time.elapsedMs).toBeCloseTo(part * NIGHT_HOUR);
    const morning = play(fallAsleep(awake), none, SLEEP);
    expect(morning.time).toMatchObject({ day: 3, hour: 7, elapsedMs: 0 });
  });

  it("can be rented and used twice on the same day", () => {
    const rich = { moneyCents: 1000, rest: 10 };
    const rented = fallAsleep(gameAt("westRooms", at(2, 8), rich));
    expect(rented.character.activity.kind).toBe("inside");
    expect(rented.player).toMatchObject({ moneyCents: 0, rest: 10 });
    const out = play(rented, none, config.doorway.insideDurationSeconds * 100);
    expect(out.character.activity.kind).toBe("standing");
    const first = play(fallAsleep(out), none, SLEEP);
    expect(first.time).toMatchObject({ day: 2, hour: 11 });
    const second = play(fallAsleep(first), none, SLEEP);
    expect(second.time).toMatchObject({ day: 2, hour: 14 });
    expect(second.player.rest).toBeCloseTo(10 + 2 * 5 * 3);
    expect(second.player.roomUntilDay).toEqual({ westRooms: 9 });
  });

  it("lets a drink wear off during a nap", () => {
    const sober = {
      ...config,
      runDown: { ...config.runDown, fullAlcoholHours: 10 },
    };
    const asleep = goToRoom(
      "westRooms",
      gameWith(at(2, 15), { ...roomUntil(8), alcohol: 50 }),
      sober,
    );
    const awake = play(asleep, none, SLEEP, seededRandom(), sober);
    expect(awake.player.alcohol).toBeCloseTo(20);
  });

  it("takes food for a nap, but leaves the remainder", () => {
    const hungry = {
      ...config,
      runDown: { ...config.runDown, fullFoodHours: 10 },
    };
    const foodAfter = (food: number) => {
      const asleep = goToRoom(
        "westRooms",
        gameWith(at(2, 15), { ...roomUntil(8), food }),
        hungry,
      );
      return play(asleep, none, SLEEP, seededRandom(), hungry).player.food;
    };
    expect(foodAfter(90)).toBeCloseTo(60);
    expect(foodAfter(30)).toBe(10);
    expect(foodAfter(5)).toBe(5);
  });

  it("saves the evening after a day at school with the delivered file", () => {
    const file = checkConfig(
      JSON.parse(readFileSync("public/config.json", "utf8")),
    );
    // Jail would bring rest.
    const nobody = { dayChancePercent: 0, nightChancePercent: 0 };
    const delivered = {
      ...file,
      robber: { ...file.robber, ...nobody },
      police: { ...file.police, ...nobody },
      taxCollector: { ...file.taxCollector, ...nobody },
    };
    const random = seededRandom();
    const until = (state: GameState, isDone: (now: GameState) => boolean) => {
      for (let i = 0; i < 100_000 && !isDone(state) && !isOver(state); i++) {
        state = play(state, none, 1, random, delivered);
      }
      return state;
    };
    const isOut = ({ character }: GameState) =>
      character.activity.kind === "standing";
    const isEvening = ({ time }: GameState) => time.hour >= 20;

    // Has slept as little as at the start of a game, but has eaten.
    const morning = gameAt("highSchool", at(1, 8), {
      ...roomUntil(8),
      food: 100,
      rest: delivered.start.rest - 100 / delivered.runDown.fullRestHours,
      alcohol: 0,
    });
    const goIn = (state: GameState) =>
      until(play(state, enter, 1, random, delivered), isOut);
    const learned = goIn(morning);
    expect(learned.time).toMatchObject({ day: 1, hour: 15 });
    expect(learned.player.diplomaSteps).toBe(1);
    // Without sleep the game ends before a hostel opens.
    const tooLate = until(learned, isEvening);
    expect(isOver(tooLate)).toBe(true);
    expect(tooLate.time.hour).toBe(19);

    const { x } = gameAt("westRooms", learned.time).character;
    const atRoom = { ...learned, character: { ...learned.character, x } };
    const rested = goIn(atRoom);
    expect(rested.time).toMatchObject({ day: 1, hour: 19 });
    expect(rested.player.rest).toBeGreaterThan(learned.player.rest + 30);
    const evening = until(rested, isEvening);
    expect(isOver(evening)).toBe(false);
    expect(evening.time.hour).toBe(20);
  });
});
