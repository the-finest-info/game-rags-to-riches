import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState } from "./character";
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
import { hasEnded, isOver, isWon } from "./survival";
import type { TimeState } from "./time";

const ENTER = (config.doorway.enterDurationSeconds * 1000) / STEP_MS;
const WORK = (config.work.durationSeconds * 1000) / STEP_MS;
const SLEEP = (config.sleep.durationSeconds * 1000) / STEP_MS;

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const pickUp: Actions = { walk: null, presses: new Set(["pickUp"]) };
const right: Actions = { walk: "right", presses: new Set() };
const newGame: Actions = { walk: null, presses: new Set(["newGame"]) };

const MONDAY = 1;
const TUESDAY = 2;
const FRIDAY = 5;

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

function game(
  player: Partial<PlayerState> = {},
  {
    place = "foodShop" as DoorwayKind,
    time = at(MONDAY, 12),
    activity = { kind: "standing" } as CharacterState["activity"],
    using = config,
  } = {},
): GameState {
  const start = startGame(using, seededRandom());
  return {
    ...start,
    time,
    character: { ...start.character, x: doorOf(place), activity },
    player: {
      ...start.player,
      moneyCents: 0,
      bankCents: 0,
      food: 80,
      rest: 80,
      alcohol: 0,
      haircutUntilDay: 30,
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

describe("isWon and hasEnded", () => {
  const goal = 10000;
  const lowGoal: Config = { ...config, goal: { moneyCents: goal } };

  it.each([
    [
      "cash alone, one cent short",
      { moneyCents: goal - 1, bankCents: 0 },
      false,
    ],
    ["cash alone, exact", { moneyCents: goal, bankCents: 0 }, true],
    [
      "bank alone, one cent short",
      { moneyCents: 0, bankCents: goal - 1 },
      false,
    ],
    ["bank alone, exact", { moneyCents: 0, bankCents: goal }, true],
    [
      "both together, one cent short",
      { moneyCents: 4000, bankCents: 5999 },
      false,
    ],
    ["both together, exact", { moneyCents: 4000, bankCents: 6000 }, true],
    ["above goal", { moneyCents: 7000, bankCents: 5000 }, true],
  ])("%s -> isWon is %s", (_, money, expected) => {
    const state = game(money, { using: lowGoal });
    expect(isWon(state, lowGoal)).toBe(expected);
    expect(hasEnded(state, lowGoal)).toBe(expected);
  });

  it("does not count unpaid regular-job salary", () => {
    const base = game(
      { moneyCents: goal - 1, bankCents: 0 },
      { using: lowGoal },
    );
    const withSalary: GameState = {
      ...base,
      player: {
        ...base.player,
        career: { ...base.player.career, job: "packer", salaryCents: 5000 },
      },
    };
    expect(isWon(withSalary, lowGoal)).toBe(false);
    expect(hasEnded(withSalary, lowGoal)).toBe(false);
  });

  it("treats death and goal together as lost, not won", () => {
    const deadAndRich = game(
      { moneyCents: goal, bankCents: 0, food: 0, alcohol: 0 },
      { using: lowGoal },
    );
    expect(isOver(deadAndRich)).toBe(true);
    expect(isWon(deadAndRich, lowGoal)).toBe(false);
    expect(hasEnded(deadAndRich, lowGoal)).toBe(true);

    // Alive via alcohol with 0 food still wins.
    const drunkAndRich = game(
      { moneyCents: goal, bankCents: 0, food: 0, alcohol: 10 },
      { using: lowGoal },
    );
    expect(isOver(drunkAndRich)).toBe(false);
    expect(isWon(drunkAndRich, lowGoal)).toBe(true);
  });
});

describe("reaching the goal through step", () => {
  it("wins by picking up money, and does not move on a held direction when half and end fall in one step", () => {
    const lowGoal: Config = { ...config, goal: { moneyCents: 1000 } };
    const start = game({ moneyCents: 990 }, { using: lowGoal });
    const withCoin: GameState = {
      ...start,
      items: [{ id: 99, kind: "coin", x: start.character.x }],
    };
    const picking = play(withCoin, pickUp, 1, lowGoal);
    const halfSteps = (lowGoal.pickUp.durationSeconds * 1000) / (2 * STEP_MS);
    const beforeHalf = play(picking, none, halfSteps - 1, lowGoal);
    expect(isWon(beforeHalf, lowGoal)).toBe(false);
    const atHalf = play(beforeHalf, none, 1, lowGoal);
    expect(isWon(atHalf, lowGoal)).toBe(true);
    expect(atHalf.player.moneyCents).toBe(1000);

    // Short pickup where half and end fall in one step: held direction must not move.
    const instantPick: Config = {
      ...lowGoal,
      pickUp: { durationSeconds: 0.01, reachPixels: 10 },
    };
    const oneStepPick = game(
      { moneyCents: 990 },
      {
        activity: {
          kind: "pickingUp",
          elapsedMs: 0,
          durationMs: 10,
          itemId: 99,
        },
        using: instantPick,
      },
    );
    const withItem: GameState = {
      ...oneStepPick,
      items: [{ id: 99, kind: "coin", x: oneStepPick.character.x }],
    };
    const won = play(withItem, right, 1, instantPick);
    expect(isWon(won, instantPick)).toBe(true);
    expect(won.character.x).toBe(withItem.character.x);
  });

  it("wins by selling bottles at a shop", () => {
    const lowGoal: Config = { ...config, goal: { moneyCents: 1000 } };
    const start = game(
      { moneyCents: 980, bottles: 1 },
      { place: "allNightStore", using: lowGoal },
    );
    const after = play(play(start, enter, 1, lowGoal), none, ENTER, lowGoal);
    expect(isWon(after, lowGoal)).toBe(true);
    expect(after.player.moneyCents).toBe(1000);
    expect(after.player.bottles).toBe(0);
  });

  it("wins by Friday salary on the street", () => {
    const lowGoal: Config = { ...config, goal: { moneyCents: 10000 } };
    const base = game(
      { moneyCents: 5000, bankCents: 0 },
      {
        time: at(FRIDAY, 14, config.time.daytimeHourSeconds * 1000 - STEP_MS),
        using: lowGoal,
      },
    );
    const beforePay: GameState = {
      ...base,
      player: {
        ...base.player,
        career: {
          ...base.player.career,
          job: "packer",
          closedOnDay: FRIDAY,
          salaryCents: 5000,
        },
      },
    };
    const paid = play(beforePay, right, 1, lowGoal);
    expect(isWon(paid, lowGoal)).toBe(true);
    expect(paid.player.moneyCents).toBe(10000);
    expect(paid.character.x).toBe(beforePay.character.x);
  });

  it("wins by daily interest at 7 am on the street", () => {
    const lowGoal: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    const before = game(
      { moneyCents: 0, bankCents: 10000 },
      {
        time: at(MONDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
        using: lowGoal,
      },
    );
    const won = play(before, right, 1, lowGoal);
    expect(isWon(won, lowGoal)).toBe(true);
    expect(won.time).toMatchObject({ day: TUESDAY, hour: 7, elapsedMs: 0 });
    expect(won.player.bankCents).toBe(11000);
    expect(won.character.x).toBe(before.character.x);
  });

  it("wins on waking up from sleep, without moving on a held direction", () => {
    const lowGoal: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    const sleeping = game(
      { moneyCents: 0, bankCents: 10000 },
      {
        place: "hostel",
        time: at(MONDAY, 22),
        activity: {
          kind: "sleeping",
          elapsedMs: 0,
          durationMs: config.sleep.durationSeconds * 1000,
          restPerHour: 5,
        },
        using: lowGoal,
      },
    );
    const awake = play(sleeping, right, SLEEP, lowGoal);
    expect(isWon(awake, lowGoal)).toBe(true);
    expect(awake.time).toMatchObject({ day: TUESDAY, hour: 7, elapsedMs: 0 });
    expect(awake.player.bankCents).toBe(11000);
    expect(awake.character.activity.kind).toBe("standing");
    expect(awake.character.x).toBe(sleeping.character.x);
  });

  it("wins at the end of work (irregular pay and across 7 am), without moving on a held direction", () => {
    const lowGoal: Config = { ...config, goal: { moneyCents: 1000 } };
    const working = game(
      { moneyCents: 400 },
      {
        place: "danceHall",
        time: at(MONDAY, 10),
        activity: {
          kind: "working",
          job: "sweepFloors",
          elapsedMs: 0,
          durationMs: config.work.durationSeconds * 1000,
        },
        using: lowGoal,
      },
    );
    const done = play(working, right, WORK, lowGoal);
    expect(isWon(done, lowGoal)).toBe(true);
    expect(done.time).toMatchObject({ day: MONDAY, hour: 12, elapsedMs: 0 });
    expect(done.player.moneyCents).toBe(1000);
    expect(done.character.activity.kind).toBe("standing");
    expect(done.character.x).toBe(working.character.x);

    // Interest arriving at 7 am during work counts at the end of the jump.
    const acrossMorning: Config = {
      ...config,
      sweepFloors: { ...config.sweepFloors, opensAt: 5, closesAt: 7, hours: 3 },
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    const nightWork = game(
      { moneyCents: 0, bankCents: 10000 },
      {
        place: "danceHall",
        time: at(MONDAY, 5),
        activity: {
          kind: "working",
          job: "sweepFloors",
          elapsedMs: 0,
          durationMs: acrossMorning.work.durationSeconds * 1000,
        },
        using: acrossMorning,
      },
    );
    const doneMorning = play(nightWork, right, WORK, acrossMorning);
    expect(isWon(doneMorning, acrossMorning)).toBe(true);
    expect(doneMorning.time).toMatchObject({
      day: TUESDAY,
      hour: 8,
      elapsedMs: 0,
    });
    expect(doneMorning.character.x).toBe(nightWork.character.x);
  });

  it("wins at the end of a day at school when Friday salary arrives during the jump, without moving", () => {
    const lowGoal: Config = { ...config, goal: { moneyCents: 10000 } };
    const base = game(
      { moneyCents: 5000, bankCents: 0, diplomaSteps: config.highSchool.steps },
      {
        place: "college",
        time: at(FRIDAY, 10),
        activity: {
          kind: "working",
          job: "college",
          elapsedMs: 0,
          durationMs: config.work.durationSeconds * 1000,
        },
        using: lowGoal,
      },
    );
    // Packer salary is paid at 3 pm during college (10 am to 6 pm) and counts at 6 pm.
    const atCollege: GameState = {
      ...base,
      player: {
        ...base.player,
        career: {
          ...base.player.career,
          job: "packer",
          closedOnDay: FRIDAY,
          salaryCents: 5000,
        },
      },
    };
    const afterCollege = play(atCollege, right, WORK, lowGoal);
    expect(isWon(afterCollege, lowGoal)).toBe(true);
    expect(afterCollege.time).toMatchObject({
      day: FRIDAY,
      hour: 18,
      elapsedMs: 0,
    });
    expect(afterCollege.player.moneyCents).toBe(10000);
    expect(afterCollege.character.activity.kind).toBe("standing");
    expect(afterCollege.character.x).toBe(atCollege.character.x);
  });

  it("stops before a shop trade when time wins the game on the last step of entering", () => {
    const lowGoal: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11200 },
    };
    // At 7 am bank grows from 10000 to 11000 (+ 200 cash = 11200).
    // If allNightStore traded (-100 cash for food), total would drop to 11100.
    const enteringShop = game(
      { moneyCents: 200, bankCents: 10000, bottles: 0, food: 50 },
      {
        place: "allNightStore",
        time: at(MONDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
        activity: {
          kind: "entering",
          elapsedMs: config.doorway.enterDurationSeconds * 1000 - STEP_MS,
          durationMs: config.doorway.enterDurationSeconds * 1000,
          place: "allNightStore",
        },
        using: lowGoal,
      },
    );
    const after = play(enteringShop, none, 1, lowGoal);
    expect(isWon(after, lowGoal)).toBe(true);
    expect(after.player.moneyCents).toBe(200);
    expect(after.player.bankCents).toBe(11000);
    expect(after.player.food).toBe(50);
    expect(after.character.activity.kind).toBe("entering");
  });

  it("stops stepTime at the winning hour when an hour is shorter than a step", () => {
    const fast: Config = {
      ...config,
      time: { daytimeHourSeconds: 0.004, nightHourSeconds: 0.004 },
      runDown: {
        fullFoodHours: 2,
        fullRestHours: 1e300,
        fullAlcoholHours: 1e300,
      },
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    // 10 ms covers 2.5 hours. Hour 6->7 takes 50 food (leaving 30) and wins via interest.
    // Continuing into hours 7->8->9 would empty food and turn the win into a loss.
    const before = game(
      { moneyCents: 0, bankCents: 10000, food: 80, rest: 80, alcohol: 0 },
      { time: at(MONDAY, 6, 0), using: fast },
    );
    const after = play(before, none, 1, fast);
    expect(isWon(after, fast)).toBe(true);
    expect(isOver(after)).toBe(false);
    expect(after.time).toMatchObject({ day: TUESDAY, hour: 7, elapsedMs: 0 });
    expect(after.player.food).toBeCloseTo(30, 6);
    expect(after.player.bankCents).toBe(11000);
  });
});

describe("death and victory in the same moment", () => {
  it("loses when food empties at 7 am alongside winning interest", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 10,
        fullRestHours: 1e300,
        fullAlcoholHours: 1e300,
      },
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    const before = game(
      { moneyCents: 0, bankCents: 10000, food: 0.01, rest: 80, alcohol: 0 },
      {
        time: at(MONDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
        using: draining,
      },
    );
    const after = play(before, none, 1, draining);
    expect(isOver(after)).toBe(true);
    expect(isWon(after, draining)).toBe(false);
    expect(after.player.bankCents).toBe(10000);
  });

  it("loses on waking up dead even when interest would reach the goal", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 1e300,
        fullRestHours: 1e300,
        fullAlcoholHours: 5,
      },
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11000 },
    };
    const sleeping = game(
      { moneyCents: 0, bankCents: 10000, food: 0, rest: 50, alcohol: 50 },
      {
        place: "hostel",
        time: at(MONDAY, 22),
        activity: {
          kind: "sleeping",
          elapsedMs: 0,
          durationMs: config.sleep.durationSeconds * 1000,
          restPerHour: 5,
        },
        using: draining,
      },
    );
    const awake = play(sleeping, none, SLEEP, draining);
    expect(isOver(awake)).toBe(true);
    expect(isWon(awake, draining)).toBe(false);
    expect(awake.player.bankCents).toBe(10000);
  });

  it("loses when food empties at the exact end of work whose pay would reach the goal", () => {
    const lowGoal: Config = { ...config, goal: { moneyCents: 1000 } };
    const working = game(
      { moneyCents: 400, food: config.sweepFloors.food, rest: 80, alcohol: 0 },
      {
        place: "danceHall",
        time: at(MONDAY, 10),
        activity: {
          kind: "working",
          job: "sweepFloors",
          elapsedMs: 0,
          durationMs: config.work.durationSeconds * 1000,
        },
        using: lowGoal,
      },
    );
    const after = play(working, none, WORK, lowGoal);
    expect(isOver(after)).toBe(true);
    expect(isWon(after, lowGoal)).toBe(false);
    expect(after.player.moneyCents).toBe(400);
  });
});

describe("after winning and starting a new game", () => {
  it("freezes the state for every action except newGame, and ignores newGame before winning", () => {
    const lowGoal: Config = {
      ...config,
      start: { ...config.start, bankCents: 500 },
      goal: { moneyCents: 10000 },
    };
    const ongoing = game(
      { moneyCents: 9999 },
      { time: at(FRIDAY, 15), using: lowGoal },
    );
    const notRestarted = play(ongoing, newGame, 1, lowGoal);
    expect(notRestarted.time.day).toBe(FRIDAY);
    expect(notRestarted.player.moneyCents).toBe(9999);

    const won = game(
      { moneyCents: 6000, bankCents: 4000 },
      { time: at(FRIDAY, 15, 250), using: lowGoal },
    );
    for (const actions of [
      none,
      right,
      enter,
      pickUp,
      { walk: "left" as const, presses: new Set(["leave" as const]) },
    ]) {
      const still = play(won, actions, 5, lowGoal);
      expect(still).toEqual(won);
    }

    const restarted = step(won, newGame, lowGoal, seededRandom());
    expect(restarted).toEqual(startGame(lowGoal, seededRandom()));
    expect(restarted.player.bankCents).toBe(500);
    expect(isWon(restarted, lowGoal)).toBe(false);
  });
});
