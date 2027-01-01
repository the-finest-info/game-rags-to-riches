import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { AMOUNTS, payInterest, startBanking, stepBanking } from "./bank";
import type { CharacterState } from "./character";
import { type CareerJob, cities, type DoorwayKind } from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { doorwayAt, VIEW_WIDTH } from "./map";
import { isStreetVisible } from "./news";
import { isOpen } from "./places";
import { isOver } from "./survival";
import type { TimeState } from "./time";

const ENTER = (config.doorway.enterDurationSeconds * 1000) / STEP_MS;
const WORK = (config.work.durationSeconds * 1000) / STEP_MS;
const SLEEP = (config.sleep.durationSeconds * 1000) / STEP_MS;

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const pickUp: Actions = { walk: null, presses: new Set(["pickUp"]) };
const leave: Actions = { walk: null, presses: new Set(["leave"]) };
const left: Actions = { walk: "left", presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };

const MONDAY = 1;
const TUESDAY = 2;
const SATURDAY = 6;
const SUNDAY = 7;

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function doorOf(place: DoorwayKind): number {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const { x, doorway } of buildings) {
      if (doorway?.place === place) {
        const position = cityStart + x + doorway.x + doorway.width / 2;
        expect(doorwayAt(position)?.place).toBe(place);
        return position;
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${place}`);
}

function gameAt(
  place: DoorwayKind,
  time: TimeState,
  player: Partial<PlayerState> = {},
  activity: CharacterState["activity"] = { kind: "standing" },
  using = config,
): GameState {
  const start = startGame(using, seededRandom());
  return {
    ...start,
    time,
    character: { ...start.character, x: doorOf(place), activity },
    player: {
      ...start.player,
      moneyCents: 2000000,
      bankCents: 2000000,
      food: 90,
      rest: 90,
      alcohol: 0,
      ...player,
    },
  };
}

function play(
  state: GameState,
  actions: Actions,
  steps = 1,
  using = config,
  random = seededRandom(),
): GameState {
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, using, random);
  }
  return state;
}

function enterBank(
  state: GameState,
  during: Actions = none,
  using = config,
): GameState {
  return play(play(state, enter, 1, using), during, ENTER, using);
}

describe("the map with the bank", () => {
  const north = cities.find(({ name }) => name === "North City");
  if (!north) {
    throw new Error("there is no North City");
  }

  it("places the bank only in North City, between insurance and the station", () => {
    const bankCities = cities
      .filter(({ buildings }) =>
        buildings.some(({ doorway }) => doorway?.place === "bank"),
      )
      .map(({ name }) => name);
    expect(bankCities).toEqual(["North City"]);

    const insurance = north.buildings.find(({ id }) => id === "insurance");
    const bank = north.buildings.find(
      ({ doorway }) => doorway?.place === "bank",
    );
    if (!insurance || !bank?.doorway) {
      throw new Error("insurance or bank is missing");
    }
    expect(bank.id).toBe("bank");
    expect(bank.width).toBeGreaterThanOrEqual(200);
    expect(bank.x).toBeGreaterThanOrEqual(insurance.x + insurance.width);
    expect(bank.x + bank.width).toBeLessThanOrEqual(north.station.x);

    const doorMid = bank.x + bank.doorway.x + bank.doorway.width / 2;
    const distanceToStation = north.station.x - doorMid;
    expect(distanceToStation).toBeGreaterThan(0);
    expect(distanceToStation).toBeLessThanOrEqual(60);
    expect(distanceToStation).toBeLessThanOrEqual(VIEW_WIDTH);
  });

  it("keeps North City free of overlaps, unchanged in length, and regular jobs in range", () => {
    expect(north.length).toBe(4920);
    let end = 0;
    for (const building of north.buildings) {
      expect(building.x, building.id).toBeGreaterThanOrEqual(end);
      end = building.x + building.width;
      if (building.doorway) {
        expect(building.width, building.id).toBeGreaterThanOrEqual(200);
      }
    }
    expect(end).toBeLessThanOrEqual(north.length);

    const jobs: readonly CareerJob[] = [
      "packer",
      "clerk",
      "manager",
      "director",
    ];
    for (const job of jobs) {
      const building = north.buildings.find(
        ({ doorway }) => doorway?.place === job,
      );
      if (!building?.doorway) {
        throw new Error(`missing ${job}`);
      }
      const doorX = building.x + building.doorway.x;
      expect(doorX, job).toBeGreaterThanOrEqual(230);
      expect(doorX, job).toBeLessThanOrEqual(1470);
    }
  });
});

describe("startGame and isOpen for the bank", () => {
  it("initialises bankCents from config.start", () => {
    expect(startGame(config, seededRandom()).player.bankCents).toBe(0);
    const rich: Config = {
      ...config,
      start: { ...config.start, bankCents: 12345 },
    };
    expect(startGame(rich, seededRandom()).player.bankCents).toBe(12345);
  });

  it.each([
    [MONDAY, 8, false],
    [MONDAY, 9, true],
    [MONDAY, 19, true],
    [MONDAY, 20, false],
    [SATURDAY, 9, true],
    [SUNDAY, 19, true],
    [SUNDAY, 20, false],
  ])(
    "isOpen of the bank on day %d at %d o'clock is %s",
    (day, hour, expected) => {
      expect(isOpen("bank", at(day, hour), config)).toBe(expected);
    },
  );

  it("respects configured bank opening days and hours", () => {
    const weekdayBank: Config = {
      ...config,
      bank: { ...config.bank, opensAt: 10, closesAt: 16, openDays: 5 },
    };
    expect(isOpen("bank", at(MONDAY, 9), weekdayBank)).toBe(false);
    expect(isOpen("bank", at(MONDAY, 10), weekdayBank)).toBe(true);
    expect(isOpen("bank", at(MONDAY, 16), weekdayBank)).toBe(false);
    expect(isOpen("bank", at(SATURDAY, 12), weekdayBank)).toBe(false);

    const alwaysOpen: Config = {
      ...config,
      bank: { ...config.bank, opensAt: 0, closesAt: 0, openDays: 7 },
    };
    expect(isOpen("bank", at(SUNDAY, 3), alwaysOpen)).toBe(true);
  });

  it("refuses entry when the bank is closed and starts banking when open", () => {
    const closed = gameAt("bank", at(MONDAY, 8));
    expect(play(closed, enter).character.activity.kind).toBe("standing");

    const open = gameAt("bank", at(MONDAY, 9));
    const entered = enterBank(open);
    expect(entered.character.activity).toEqual({
      kind: "banking",
      amount: AMOUNTS.length - 1,
      walk: null,
    });
    expect(isStreetVisible(entered)).toBe(false);
  });
});

describe("AMOUNTS, startBanking and choosing amounts", () => {
  it("defines the fixed amounts in cents up to Infinity and starts at the last one", () => {
    expect(AMOUNTS).toEqual([100, 1000, 10000, 100000, 1000000, Infinity]);
    expect(startBanking(null)).toEqual({
      kind: "banking",
      amount: 5,
      walk: null,
    });
    expect(startBanking("left")).toEqual({
      kind: "banking",
      amount: 5,
      walk: "left",
    });
  });

  it("steps through every amount down and up, stopping at both ends", () => {
    let state = enterBank(gameAt("bank", at(MONDAY, 12)));
    const visitedDown: number[] = [];
    for (let i = 0; i < AMOUNTS.length + 2; i++) {
      state = play(state, left);
      if (state.character.activity.kind !== "banking") {
        throw new Error("expected banking");
      }
      visitedDown.push(state.character.activity.amount);
      state = play(state, none);
    }
    expect(visitedDown).toEqual([4, 3, 2, 1, 0, 0, 0, 0]);

    const visitedUp: number[] = [];
    for (let i = 0; i < AMOUNTS.length + 2; i++) {
      state = play(state, right);
      if (state.character.activity.kind !== "banking") {
        throw new Error("expected banking");
      }
      visitedUp.push(state.character.activity.amount);
      state = play(state, none);
    }
    expect(visitedUp).toEqual([1, 2, 3, 4, 5, 5, 5, 5]);
  });

  it("moves only once while a direction is held, and ignores a direction held since before the counter", () => {
    // Direction held since before the counter opens.
    const enteredHoldingLeft = enterBank(gameAt("bank", at(MONDAY, 12)), left);
    expect(enteredHoldingLeft.character.activity).toEqual({
      kind: "banking",
      amount: 5,
      walk: "left",
    });
    const stillHolding = play(enteredHoldingLeft, left, 5);
    expect(stillHolding.character.activity).toEqual({
      kind: "banking",
      amount: 5,
      walk: "left",
    });

    // Releasing and pressing left again moves to index 4, then holding stays at 4.
    const released = play(stillHolding, none);
    expect(released.character.activity).toEqual({
      kind: "banking",
      amount: 5,
      walk: null,
    });
    const movedOnce = play(released, left, 5);
    expect(movedOnce.character.activity).toEqual({
      kind: "banking",
      amount: 4,
      walk: "left",
    });

    // Switching straight from left to right steps right once.
    const switchedRight = play(movedOnce, right, 3);
    expect(switchedRight.character.activity).toEqual({
      kind: "banking",
      amount: 5,
      walk: "right",
    });
  });
});

describe("paying in, taking out and leaving", () => {
  it.each([
    [0, 100],
    [1, 1000],
    [2, 10000],
    [3, 100000],
    [4, 1000000],
    [5, 2500000],
  ])("pays in and takes out amount index %d (%d cents)", (index, moved) => {
    const start = gameAt(
      "bank",
      at(MONDAY, 12),
      { moneyCents: 2500000, bankCents: 500000 },
      { kind: "banking", amount: index, walk: null },
    );
    const total = start.player.moneyCents + start.player.bankCents;

    const paidIn = stepBanking(
      start,
      { kind: "banking", amount: index, walk: null },
      enter,
    );
    expect(paidIn.player.moneyCents).toBe(2500000 - moved);
    expect(paidIn.player.bankCents).toBe(500000 + moved);
    expect(paidIn.player.moneyCents + paidIn.player.bankCents).toBe(total);

    const fromRichBank = {
      ...start,
      player: { ...start.player, moneyCents: 0, bankCents: 2500000 },
    };
    const takenOut = stepBanking(
      fromRichBank,
      { kind: "banking", amount: index, walk: null },
      pickUp,
    );
    const movedOut = index === 5 ? 2500000 : moved;
    expect(takenOut.player.moneyCents).toBe(movedOut);
    expect(takenOut.player.bankCents).toBe(2500000 - movedOut);
    expect(takenOut.player.moneyCents + takenOut.player.bankCents).toBe(
      2500000,
    );
  });

  it("moves all that is there when less than the chosen amount, and does nothing with nothing", () => {
    const small = gameAt(
      "bank",
      at(MONDAY, 12),
      { moneyCents: 350, bankCents: 125 },
      { kind: "banking", amount: 2, walk: null },
    );
    const paidAll = play(small, enter);
    expect(paidAll.player.moneyCents).toBe(0);
    expect(paidAll.player.bankCents).toBe(475);

    // Nothing left in cash: paying in again does nothing.
    const paidNone = play(paidAll, enter);
    expect(paidNone.player.moneyCents).toBe(0);
    expect(paidNone.player.bankCents).toBe(475);

    // Less in bank than chosen $100: takes out all $4.75.
    const tookAll = play(paidNone, pickUp);
    expect(tookAll.player.moneyCents).toBe(475);
    expect(tookAll.player.bankCents).toBe(0);

    // Nothing left in bank: taking out again does nothing.
    const tookNone = play(tookAll, pickUp);
    expect(tookNone.player.moneyCents).toBe(475);
    expect(tookNone.player.bankCents).toBe(0);
  });

  it("runs paying in first then taking out when both are pressed in one step, keeping the sum", () => {
    const start = gameAt(
      "bank",
      at(MONDAY, 12),
      { moneyCents: 2000, bankCents: 5000 },
      { kind: "banking", amount: 2, walk: null },
    );
    const both: Actions = {
      walk: null,
      presses: new Set(["enter", "pickUp"]),
    };
    // Pay in min(10000, 2000) = 2000 -> cash 0, bank 7000;
    // then take out min(10000, 7000) = 7000 -> cash 7000, bank 0.
    const after = play(start, both);
    expect(after.player.moneyCents).toBe(7000);
    expect(after.player.bankCents).toBe(0);
    expect(after.player.moneyCents + after.player.bankCents).toBe(7000);

    // With plenty in both, $100 in and $100 out leaves both unchanged.
    const plenty = gameAt(
      "bank",
      at(MONDAY, 12),
      { moneyCents: 50000, bankCents: 50000 },
      { kind: "banking", amount: 2, walk: null },
    );
    const afterPlenty = play(plenty, both);
    expect(afterPlenty.player.moneyCents).toBe(50000);
    expect(afterPlenty.player.bankCents).toBe(50000);
  });

  it("uses the newly chosen amount when direction and press occur in the same step", () => {
    const start = gameAt(
      "bank",
      at(MONDAY, 12),
      { moneyCents: 2500000, bankCents: 0 },
      { kind: "banking", amount: 5, walk: null },
    );
    // Left changes amount from Infinity (5) to $10,000 (4), and enter pays in $10,000.
    const after = play(start, { walk: "left", presses: new Set(["enter"]) });
    expect(after.character.activity).toEqual({
      kind: "banking",
      amount: 4,
      walk: "left",
    });
    expect(after.player.moneyCents).toBe(1500000);
    expect(after.player.bankCents).toBe(1000000);
  });

  it("leaves the counter at the same door, moves with a held direction, ignores banking presses on leave, and resets amount next visit", () => {
    const start = enterBank(
      gameAt("bank", at(MONDAY, 12), { moneyCents: 5000, bankCents: 5000 }),
    );
    const chosen = play(start, left);
    const doorX = chosen.character.x;

    // Leave ignores enter and pickUp in the same step.
    const leftStill = play(chosen, {
      walk: null,
      presses: new Set(["leave", "enter", "pickUp"]),
    });
    expect(leftStill.character.activity).toEqual({ kind: "standing" });
    expect(leftStill.character.x).toBe(doorX);
    expect(leftStill.player.moneyCents).toBe(5000);
    expect(leftStill.player.bankCents).toBe(5000);

    // Re-entering starts with everything chosen again.
    const secondVisit = enterBank(leftStill);
    expect(secondVisit.character.activity).toEqual({
      kind: "banking",
      amount: AMOUNTS.length - 1,
      walk: null,
    });

    // Leaving with a held direction walks in the same step.
    const leftWalking = play(secondVisit, {
      walk: "right",
      presses: new Set(["leave", "enter"]),
    });
    expect(leftWalking.character.activity).toEqual({ kind: "walking" });
    expect(leftWalking.character.facing).toBe("right");
    expect(leftWalking.character.x).toBeCloseTo(
      doorX + (config.walking.speedPixelsPerSecond * STEP_MS) / 1000,
      6,
    );
    expect(leftWalking.player.moneyCents).toBe(5000);
    expect(leftWalking.player.bankCents).toBe(5000);
  });

  it("never pays for a shop with money in the bank", () => {
    const broke = gameAt("foodShop", at(MONDAY, 12), {
      moneyCents: 0,
      bankCents: 50000,
      bottles: 0,
      food: 40,
    });
    const inside = play(play(broke, enter), none, ENTER);
    expect(inside.character.activity).toMatchObject({
      kind: "inside",
      place: "foodShop",
      traded: false,
      refusal: "noMoney",
    });
    expect(inside.player.bankCents).toBe(50000);
    expect(inside.player.food).toBe(40);
  });
});

describe("time, closing time and game over at the bank counter", () => {
  it("advances the clock and runs down values at the counter, and stays open past closing time until leaving", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 10,
        fullRestHours: 20,
        fullAlcoholHours: 5,
      },
    };
    const atCounter = gameAt(
      "bank",
      at(MONDAY, 19, 9990),
      { moneyCents: 1000, bankCents: 0, food: 50, rest: 50, alcohol: 10 },
      { kind: "banking", amount: 5, walk: null },
      draining,
    );
    // Crosses 8 pm closing time.
    const pastClosing = play(atCounter, none, 1, draining);
    expect(pastClosing.time).toMatchObject({
      day: MONDAY,
      hour: 20,
      elapsedMs: 0,
    });
    expect(pastClosing.player.food).toBeLessThan(50);
    expect(pastClosing.player.rest).toBeLessThan(50);
    expect(pastClosing.player.alcohol).toBeLessThan(10);
    expect(pastClosing.character.activity.kind).toBe("banking");

    // Still able to pay in after closing, then leave, then cannot re-enter.
    const paid = play(pastClosing, enter, 1, draining);
    expect(paid.player.moneyCents).toBe(0);
    expect(paid.player.bankCents).toBe(1000);
    const out = play(paid, leave, 1, draining);
    expect(out.character.activity.kind).toBe("standing");
    expect(play(out, enter, 1, draining).character.activity.kind).toBe(
      "standing",
    );
  });

  it("ends the game at the counter when food runs out, ignoring a deposit in the last step", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 10,
        fullRestHours: 1e300,
        fullAlcoholHours: 1e300,
      },
    };
    // 10 ms out of 10000 ms is 0.001 h -> takes 0.01 food.
    const dying = gameAt(
      "bank",
      at(MONDAY, 12),
      { moneyCents: 1000, bankCents: 0, food: 0.005, rest: 80, alcohol: 0 },
      { kind: "banking", amount: 5, walk: null },
      draining,
    );
    const after = play(dying, enter, 1, draining);
    expect(isOver(after)).toBe(true);
    expect(after.player.food).toBe(0);
    expect(after.player.moneyCents).toBe(1000);
    expect(after.player.bankCents).toBe(0);
  });
});

describe("daily interest", () => {
  it("pays interest at 7 am on the street, compounds over two days, and never pays at another hour", () => {
    const tenPercent: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 10 },
    };
    for (let hour = 0; hour < 24; hour++) {
      if (hour === 7) {
        continue;
      }
      const other = gameAt(
        "bank",
        at(MONDAY, hour),
        { bankCents: 10000 },
        { kind: "standing" },
        tenPercent,
      );
      expect(
        payInterest(other, tenPercent).player.bankCents,
        `hour ${hour}`,
      ).toBe(10000);
    }

    // Cross 7 am to Day 2 on the street.
    const beforeDay2 = gameAt(
      "foodShop",
      at(MONDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
      { moneyCents: 500, bankCents: 10000 },
      { kind: "standing" },
      tenPercent,
    );
    const day2 = play(beforeDay2, none, 1, tenPercent);
    expect(day2.time).toMatchObject({ day: TUESDAY, hour: 7, elapsedMs: 0 });
    expect(day2.player.bankCents).toBe(11000);
    expect(day2.player.moneyCents).toBe(500);

    // Cross 7 am to Day 3: interest earns interest itself.
    const beforeDay3: GameState = {
      ...day2,
      time: at(TUESDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
    };
    const day3 = play(beforeDay3, none, 1, tenPercent);
    expect(day3.time).toMatchObject({ day: 3, hour: 7, elapsedMs: 0 });
    expect(day3.player.bankCents).toBe(12100);
  });

  it("rounds interest down, handles 0.57% without float loss, and handles 0% and empty bank", () => {
    const rate057: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 0.57 },
    };
    // 10000 * 0.57 / 100 = 57 exactly (naive float is 56.99999999999999).
    expect(
      payInterest(
        gameAt(
          "bank",
          at(TUESDAY, 7),
          { bankCents: 10000 },
          undefined,
          rate057,
        ),
        rate057,
      ).player.bankCents,
    ).toBe(10057);
    // 100 * 0.57 / 100 = 0.57 -> 0; 200 * 0.57 / 100 = 1.14 -> 1.
    expect(
      payInterest(
        gameAt("bank", at(TUESDAY, 7), { bankCents: 100 }, undefined, rate057),
        rate057,
      ).player.bankCents,
    ).toBe(100);
    expect(
      payInterest(
        gameAt("bank", at(TUESDAY, 7), { bankCents: 200 }, undefined, rate057),
        rate057,
      ).player.bankCents,
    ).toBe(201);

    const threePercent: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 3 },
    };
    // 33 * 3% = 0.99 -> 0; 34 * 3% = 1.02 -> 1.
    expect(
      payInterest(
        gameAt(
          "bank",
          at(TUESDAY, 7),
          { bankCents: 33 },
          undefined,
          threePercent,
        ),
        threePercent,
      ).player.bankCents,
    ).toBe(33);
    expect(
      payInterest(
        gameAt(
          "bank",
          at(TUESDAY, 7),
          { bankCents: 34 },
          undefined,
          threePercent,
        ),
        threePercent,
      ).player.bankCents,
    ).toBe(35);

    const zeroRate: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 0 },
    };
    expect(
      payInterest(
        gameAt(
          "bank",
          at(TUESDAY, 7),
          { bankCents: 50000 },
          undefined,
          zeroRate,
        ),
        zeroRate,
      ).player.bankCents,
    ).toBe(50000);

    expect(
      payInterest(gameAt("bank", at(TUESDAY, 7), { bankCents: 0 }), config)
        .player.bankCents,
    ).toBe(0);
  });

  it("pays interest in sleep across 7 am and at work across 7 am", () => {
    const sleeping = gameAt(
      "hostel",
      at(MONDAY, 22),
      { bankCents: 10000, food: 80, rest: 50, alcohol: 0 },
      {
        kind: "sleeping",
        elapsedMs: 0,
        durationMs: config.sleep.durationSeconds * 1000,
        restPerHour: 5,
      },
    );
    const awake = play(sleeping, none, SLEEP);
    expect(awake.time).toMatchObject({ day: TUESDAY, hour: 7, elapsedMs: 0 });
    expect(awake.player.bankCents).toBe(10200);

    const earlyJob: Config = {
      ...config,
      sweepFloors: { ...config.sweepFloors, opensAt: 5, closesAt: 7, hours: 3 },
    };
    const working = gameAt(
      "danceHall",
      at(MONDAY, 5),
      { moneyCents: 0, bankCents: 10000, food: 80, rest: 80, alcohol: 0 },
      {
        kind: "working",
        job: "sweepFloors",
        elapsedMs: 0,
        durationMs: earlyJob.work.durationSeconds * 1000,
      },
      earlyJob,
    );
    const done = play(working, none, WORK, earlyJob);
    expect(done.time).toMatchObject({ day: TUESDAY, hour: 8, elapsedMs: 0 });
    expect(done.player.bankCents).toBe(10200);
    expect(done.player.moneyCents).toBe(earlyJob.sweepFloors.payCents);
  });

  it("does not pay interest when the game is over", () => {
    const dead = gameAt("bank", at(TUESDAY, 7), {
      bankCents: 10000,
      food: 0,
      alcohol: 0,
    });
    expect(payInterest(dead, config).player.bankCents).toBe(10000);
  });
});
