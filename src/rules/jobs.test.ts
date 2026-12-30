import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState } from "./character";
import { cities } from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { refusals } from "./jobs";
import { doorwayAt } from "./map";
import { isOver } from "./survival";
import { stepTime, type TimeState } from "./time";

type JobPlace = "petrol" | "carpets" | "danceHall" | "library" | "theatre";

const ENTER = (config.doorway.enterDurationSeconds * 1000) / STEP_MS;
const WORK = (config.work.durationSeconds * 1000) / STEP_MS;
const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const leave: Actions = { walk: null, presses: new Set(["leave"]) };
const both: Actions = { walk: null, presses: new Set(["enter", "leave"]) };

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function doorOf(place: JobPlace): number {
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

const readyPlayer: Partial<PlayerState> = {
  moneyCents: 200,
  food: 80,
  rest: 80,
  alcohol: 0,
  haircutUntilDay: 10,
};

function gameAt(
  place: JobPlace,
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
    player: { ...start.player, ...readyPlayer, ...player },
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

function enterAndRead(
  state: GameState,
  using = config,
  random = seededRandom(),
): GameState {
  return play(play(state, enter, 1, using, random), none, ENTER, using, random);
}

describe("startGame", () => {
  it("starts on day 1 with no jobs done", () => {
    const start = startGame(config, seededRandom());
    expect(start.player.jobsDone).toEqual({ day: 1, jobs: [] });
  });
});

describe("refusals", () => {
  it("returns no refusals when all conditions hold", () => {
    const state = gameAt("petrol", at(1, 12), {
      alcohol: config.drunk.aboveAlcohol,
      haircutUntilDay: 2,
    });
    expect(refusals("petrol", state, config)).toEqual([]);
  });

  it("refuses late when the place is closed", () => {
    expect(refusals("petrol", gameAt("petrol", at(1, 11)), config)).toEqual([
      "late",
    ]);
    expect(refusals("petrol", gameAt("petrol", at(1, 17)), config)).toEqual([
      "late",
    ]);
  });

  it("refuses noHaircut when the haircut has expired", () => {
    const state = gameAt("petrol", at(3, 12), { haircutUntilDay: 3 });
    expect(refusals("petrol", state, config)).toEqual(["noHaircut"]);
  });

  it("refuses drunk above the alcohol level", () => {
    const state = gameAt("petrol", at(1, 12), {
      alcohol: config.drunk.aboveAlcohol + 0.001,
    });
    expect(refusals("petrol", state, config)).toEqual(["drunk"]);
  });

  it("refuses doneToday on the same day and leaves out hardDone", () => {
    const easy = gameAt("petrol", at(2, 12), {
      jobsDone: { day: 2, jobs: ["washCars"] },
    });
    expect(refusals("petrol", easy, config)).toEqual(["doneToday"]);

    const hard = gameAt("carpets", at(2, 8), {
      jobsDone: { day: 2, jobs: ["carryCarpets"] },
    });
    expect(refusals("carpets", hard, config)).toEqual(["doneToday"]);

    const nextDay = gameAt("petrol", at(3, 12), {
      jobsDone: { day: 2, jobs: ["washCars"] },
    });
    expect(refusals("petrol", nextDay, config)).toEqual([]);
  });

  it("refuses hardDone for a second hard job on the same day, not for an easy one", () => {
    const done = { jobsDone: { day: 1, jobs: ["carryCarpets"] as const } };
    expect(
      refusals("theatre", gameAt("theatre", at(1, 12), done), config),
    ).toEqual(["hardDone"]);
    expect(
      refusals("petrol", gameAt("petrol", at(1, 12), done), config),
    ).toEqual([]);
    expect(
      refusals("theatre", gameAt("theatre", at(2, 12), done), config),
    ).toEqual([]);
  });

  it("returns all applicable refusals in order", () => {
    const done = gameAt("carpets", at(2, 15), {
      haircutUntilDay: 2,
      alcohol: 25,
      jobsDone: { day: 2, jobs: ["carryCarpets"] },
    });
    expect(refusals("carpets", done, config)).toEqual([
      "late",
      "noHaircut",
      "drunk",
      "doneToday",
    ]);

    const secondHard = gameAt("theatre", at(2, 16), {
      haircutUntilDay: 2,
      alcohol: 25,
      jobsDone: { day: 2, jobs: ["carryCarpets"] },
    });
    expect(refusals("theatre", secondHard, config)).toEqual([
      "late",
      "noHaircut",
      "drunk",
      "hardDone",
    ]);
  });
});

describe("entering and reading the profile", () => {
  it("does not enter when closed, and enters to read when open even if refused", () => {
    const closed = gameAt("petrol", at(1, 11));
    expect(play(closed, enter).character.activity.kind).toBe("standing");

    const open = gameAt("petrol", at(1, 12), {
      haircutUntilDay: 0,
      alcohol: 50,
    });
    const goingIn = play(play(open, enter), none, ENTER - 1);
    expect(goingIn.character.activity.kind).toBe("entering");
    const reading = play(goingIn, none);
    expect(reading.character.activity).toEqual({
      kind: "reading",
      place: "petrol",
    });
  });

  it("stays in reading while time goes on and ignores walk and pickUp", () => {
    const runConfig: Config = {
      ...config,
      runDown: { fullFoodHours: 50, fullRestHours: 100, fullAlcoholHours: 20 },
    };
    const reading = gameAt(
      "petrol",
      at(1, 12),
      { food: 80, rest: 70, alcohol: 0 },
      { kind: "reading", place: "petrol" },
      runConfig,
    );
    const later = play(
      reading,
      { walk: "right", presses: new Set(["pickUp"]) },
      500,
      runConfig,
    );
    expect(later.character.activity).toEqual({
      kind: "reading",
      place: "petrol",
    });
    expect(later.character.x).toBe(reading.character.x);
    expect(later.time.elapsedMs).toBe(5000);
    expect(later.player.food).toBeCloseTo(79, 8);
    expect(later.player.rest).toBeCloseTo(69.5, 8);
  });

  it("leaves reading on leave and walks in the same step if a direction is held", () => {
    const reading = gameAt(
      "petrol",
      at(1, 12),
      {},
      { kind: "reading", place: "petrol" },
    );
    const stood = play(reading, leave);
    expect(stood.character).toEqual({
      ...reading.character,
      activity: { kind: "standing" },
    });

    const walked = play(reading, {
      walk: "left",
      presses: new Set(["leave"]),
    });
    expect(walked.character.activity.kind).toBe("walking");
    expect(walked.character.x).toBeCloseTo(reading.character.x - 0.5);
  });

  it("lets leave win over enter in the same step", () => {
    const reading = gameAt(
      "petrol",
      at(1, 12),
      {},
      { kind: "reading", place: "petrol" },
    );
    const after = play(reading, both);
    expect(after.character.activity.kind).toBe("standing");
  });

  it("does not take the job from a press on the step entering finishes", () => {
    const open = gameAt("petrol", at(1, 12));
    const goingIn = play(play(open, enter), none, ENTER - 1);
    const reading = play(goingIn, enter);
    expect(reading.character.activity).toEqual({
      kind: "reading",
      place: "petrol",
    });
    // Still reading when no new press arrives (as when enter is held since the street).
    expect(play(reading, none, 50).character.activity).toEqual({
      kind: "reading",
      place: "petrol",
    });
  });

  it("takes at the first and last moment, and refuses once closing time passes while reading", () => {
    const first = enterAndRead(gameAt("petrol", at(1, 12, 0)));
    expect(play(first, enter).character.activity).toEqual({
      kind: "working",
      job: "washCars",
      elapsedMs: 0,
      durationMs: 2000,
    });

    // At 16:59.980, one step moves to 16:59.990 (still hour 16, open).
    const lastOpen = gameAt(
      "petrol",
      at(1, 16, 9980),
      {},
      { kind: "reading", place: "petrol" },
    );
    expect(play(lastOpen, enter).character.activity.kind).toBe("working");

    // At 16:59.990, one step crosses into hour 17 (closed).
    const justClosed = gameAt(
      "petrol",
      at(1, 16, 9990),
      {},
      { kind: "reading", place: "petrol" },
    );
    const refused = play(justClosed, enter);
    expect(refused.time).toMatchObject({ day: 1, hour: 17, elapsedMs: 0 });
    expect(refused.character.activity).toEqual({
      kind: "reading",
      place: "petrol",
    });
    expect(refusals("petrol", refused, config)).toEqual(["late"]);
  });

  it("refuses if the haircut expires while reading", () => {
    const early: Config = {
      ...config,
      washCars: { ...config.washCars, opensAt: 5, closesAt: 9 },
    };
    const reading = gameAt(
      "petrol",
      at(1, 6, 3990),
      { haircutUntilDay: 2 },
      { kind: "reading", place: "petrol" },
      early,
    );
    const afterMorning = play(reading, enter, 1, early);
    expect(afterMorning.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
    expect(afterMorning.character.activity).toEqual({
      kind: "reading",
      place: "petrol",
    });
    expect(refusals("petrol", afterMorning, early)).toEqual(["noHaircut"]);
  });

  it("allows taking once alcohol wears off while reading", () => {
    const sobering: Config = {
      ...config,
      runDown: {
        fullFoodHours: 1e300,
        fullRestHours: 1e300,
        fullAlcoholHours: 10,
      },
    };
    const drunk = gameAt(
      "petrol",
      at(1, 12, 0),
      { alcohol: 15 },
      { kind: "reading", place: "petrol" },
      sobering,
    );
    expect(play(drunk, enter, 1, sobering).character.activity.kind).toBe(
      "reading",
    );
    // Half an hour (5000 ms in daytime) lowers alcohol by 5% to 10%; one step more for the rounding.
    const sober = play(drunk, none, 501, sobering);
    expect(refusals("petrol", sober, sobering)).toEqual([]);
    expect(play(sober, enter, 1, sobering).character.activity.kind).toBe(
      "working",
    );
  });
});

describe("working and its effects", () => {
  const everything: Actions = {
    walk: "left",
    presses: new Set(["enter", "leave", "pickUp"]),
  };

  it("freezes clock and player during work and ignores keys until it ends", () => {
    const reading = enterAndRead(gameAt("petrol", at(1, 12)));
    const working = play(reading, enter);
    expect(working.character.activity).toEqual({
      kind: "working",
      job: "washCars",
      elapsedMs: 0,
      durationMs: 2000,
    });

    const almost = play(working, everything, WORK - 1);
    expect(almost.character.activity.kind).toBe("working");
    expect(almost.time).toEqual(working.time);
    expect(almost.player).toEqual(working.player);
    expect(almost.items).toEqual(working.items);
    expect(almost.character.x).toBe(working.character.x);
  });

  it("pays, updates values and skips the clock from a full hour, middle of an hour and across 8 pm", () => {
    const runConfig: Config = {
      ...config,
      runDown: { fullFoodHours: 50, fullRestHours: 100, fullAlcoholHours: 20 },
      washCars: { ...config.washCars, opensAt: 12, closesAt: 19 },
    };
    const work = (time: TimeState, player: Partial<PlayerState> = {}) => {
      const start = gameAt(
        "petrol",
        time,
        player,
        { kind: "working", job: "washCars", elapsedMs: 0, durationMs: 2000 },
        runConfig,
      );
      return play(start, none, WORK, runConfig);
    };

    // Full hour: 12:00 + 3 h = 15:00; food -18, rest -16, alcohol -15 (from 10 -> 0), pay +900.
    const full = work(at(1, 12, 0), { food: 80, rest: 70, alcohol: 10 });
    expect(full.time).toEqual(at(1, 15, 0));
    expect(full.player.moneyCents).toBe(1100);
    expect(full.player.food).toBeCloseTo(62, 8);
    expect(full.player.rest).toBeCloseTo(54, 8);
    expect(full.player.alcohol).toBe(0);
    expect(full.player.jobsDone).toEqual({ day: 1, jobs: ["washCars"] });
    expect(full.character.activity.kind).toBe("standing");

    // Middle of an hour: 12:00 + 2500 ms -> 15:00 + 2500 ms.
    const mid = work(at(1, 12, 2500), { alcohol: 0 });
    expect(mid.time).toEqual(at(1, 15, 2500));

    // Across 8 pm: 18:00 + 5000 ms (half daytime hour) + 3 h -> 21:00 + 2000 ms (half night hour).
    const evening = work(at(1, 18, 5000), { alcohol: 0 });
    expect(evening.time).toEqual(at(1, 21, 2000));
  });

  it("takes full hours when begun late and moves in the last step if a direction is held", () => {
    const start = gameAt(
      "petrol",
      at(1, 16, 0),
      {},
      { kind: "working", job: "washCars", elapsedMs: 0, durationMs: 2000 },
    );
    const done = play(start, { walk: "right", presses: new Set() }, WORK);
    expect(done.time).toEqual(at(1, 19, 0));
    expect(done.character.activity.kind).toBe("walking");
    expect(done.character.x).toBeCloseTo(start.character.x + 0.5);
  });

  it("takes nothing when food or rest of a job is configured as 0", () => {
    const easy: Config = {
      ...config,
      washCars: { ...config.washCars, food: 0, rest: 0 },
    };
    const start = gameAt(
      "petrol",
      at(1, 12, 0),
      { food: 5, rest: 5, alcohol: 0 },
      { kind: "working", job: "washCars", elapsedMs: 0, durationMs: 2000 },
      easy,
    );
    const done = play(start, none, WORK, easy);
    expect(isOver(done)).toBe(false);
    expect(done.player.food).toBe(5);
    expect(done.player.rest).toBe(5);
    expect(done.player.moneyCents).toBe(1100);
  });

  it("skips across 7 am with new items, pays even if the haircut expires, and counts on the day work began", () => {
    const nightJob: Config = {
      ...config,
      washCars: { ...config.washCars, opensAt: 4, closesAt: 7, hours: 4 },
    };
    const start = gameAt(
      "petrol",
      at(1, 5, 0),
      { haircutUntilDay: 2 },
      { kind: "working", job: "washCars", elapsedMs: 0, durationMs: 2000 },
      nightJob,
    );
    const done = play(start, none, WORK, nightJob, seededRandom(4));
    let outside = start;
    const random = seededRandom(4);
    for (let passed = 0; passed < 2 * 4000 + 2 * 10000; passed += STEP_MS) {
      outside = stepTime(outside, nightJob, random, STEP_MS);
    }
    expect(done.time).toMatchObject({ day: 2, hour: 9, elapsedMs: 0 });
    expect(done.items).toEqual(outside.items);
    expect(done.nextItemId).toBe(outside.nextItemId);
    expect(done.player.moneyCents).toBe(1100);
    expect(done.player.jobsDone).toEqual({ day: 1, jobs: ["washCars"] });
  });
});

describe("daily limits and shared jobs", () => {
  function doJob(
    state: GameState,
    place: JobPlace,
    hour: number,
    day = state.time.day,
    using = config,
  ): GameState {
    const positioned: GameState = {
      ...state,
      time: at(day, hour),
      character: {
        ...state.character,
        x: doorOf(place),
        activity: { kind: "standing" },
      },
    };
    const reading = enterAndRead(positioned, using);
    const working = play(reading, enter, 1, using);
    if (working.character.activity.kind !== "working") {
      return working;
    }
    return play(working, none, WORK, using);
  }

  it("allows each easy job once and one hard job a day, then all again after 7 am", () => {
    const start = gameAt("danceHall", at(1, 9), { food: 100, rest: 100 });
    const afterSweep = doJob(start, "danceHall", 9);
    expect(afterSweep.player.moneyCents).toBe(800);
    expect(afterSweep.player.jobsDone).toEqual({
      day: 1,
      jobs: ["sweepFloors"],
    });

    // Same easy job twice on day 1 is refused.
    const secondSweep = doJob(afterSweep, "danceHall", 11);
    expect(secondSweep.character.activity).toEqual({
      kind: "reading",
      place: "danceHall",
    });
    expect(refusals("danceHall", secondSweep, config)).toEqual(["doneToday"]);

    // Another easy job and one hard job still work on day 1.
    const afterWash = doJob(afterSweep, "petrol", 12);
    expect(afterWash.player.moneyCents).toBe(1700);
    const afterCarpets = doJob(
      { ...afterWash, player: { ...afterWash.player, food: 100, rest: 100 } },
      "carpets",
      8,
    );
    expect(afterCarpets.player.moneyCents).toBe(3700);

    // Second hard job on day 1 is refused with hardDone.
    const secondHard = doJob(afterCarpets, "theatre", 12);
    expect(secondHard.character.activity).toEqual({
      kind: "reading",
      place: "theatre",
    });
    expect(refusals("theatre", secondHard, config)).toEqual(["hardDone"]);

    // On day 2 after 7 am, both easy and hard jobs can be done again.
    const dayTwo = {
      ...afterCarpets,
      player: { ...afterCarpets.player, food: 100, rest: 100 },
    };
    const sweepAgain = doJob(dayTwo, "danceHall", 9, 2);
    expect(sweepAgain.player.jobsDone).toEqual({
      day: 2,
      jobs: ["sweepFloors"],
    });
    const hardAgain = doJob(sweepAgain, "theatre", 12, 2);
    expect(hardAgain.player.jobsDone).toEqual({
      day: 2,
      jobs: ["sweepFloors", "buildStages"],
    });
  });

  it("treats the same job offered at two places as done at both", () => {
    const shared: Config = {
      ...config,
      workplaces: { ...config.workplaces, library: "washCars" },
    };
    const start = gameAt(
      "petrol",
      at(1, 12),
      { food: 100, rest: 100 },
      { kind: "standing" },
      shared,
    );
    const doneAtPetrol = doJob(start, "petrol", 12, 1, shared);
    expect(doneAtPetrol.player.moneyCents).toBe(1100);
    const atLibrary = doJob(doneAtPetrol, "library", 15, 1, shared);
    expect(atLibrary.character.activity).toEqual({
      kind: "reading",
      place: "library",
    });
    expect(refusals("library", atLibrary, shared)).toEqual(["doneToday"]);
  });
});

describe("the end of the game at work", () => {
  const alcoholConfig: Config = {
    ...config,
    runDown: {
      fullFoodHours: 1e300,
      fullRestHours: 1e300,
      fullAlcoholHours: 20,
    },
  };

  function finishWork(
    place: JobPlace,
    job: "washCars" | "carryCarpets",
    time: TimeState,
    player: Partial<PlayerState>,
    using = alcoholConfig,
    actions: Actions = { walk: "right", presses: new Set() },
  ): GameState {
    const start = gameAt(
      place,
      time,
      player,
      { kind: "working", job, elapsedMs: 0, durationMs: 2000 },
      using,
    );
    return play(start, actions, WORK, using);
  }

  it("ends by food at the moment food runs out without pay or jobsDone", () => {
    // carryCarpets: 6 h, food 45, rest 42. Food 15 runs out after 2 h (rest falls by 14).
    const after = finishWork("carpets", "carryCarpets", at(1, 8), {
      food: 15,
      rest: 80,
      alcohol: 0,
    });
    expect(isOver(after)).toBe(true);
    expect(after.time).toEqual(at(1, 10, 0));
    expect(after.player.food).toBe(0);
    expect(after.player.rest).toBeCloseTo(66, 8);
    expect(after.player.moneyCents).toBe(200);
    expect(after.player.jobsDone).toEqual({ day: 1, jobs: [] });
    expect(after.character.activity.kind).toBe("standing");
  });

  it("ends by rest at the moment rest runs out", () => {
    // carryCarpets: 6 h, food 45, rest 42. Rest 21 runs out after 3 h (food falls by 22.5).
    const after = finishWork("carpets", "carryCarpets", at(1, 8), {
      food: 80,
      rest: 21,
      alcohol: 0,
    });
    expect(isOver(after)).toBe(true);
    expect(after.time).toEqual(at(1, 11, 0));
    expect(after.player.food).toBeCloseTo(57.5, 8);
    expect(after.player.rest).toBe(0);
    expect(after.player.moneyCents).toBe(200);
    expect(after.player.jobsDone).toEqual({ day: 1, jobs: [] });
    expect(after.character.activity.kind).toBe("standing");
  });

  it("ends at a fractional hour when food runs out mid-hour", () => {
    // washCars: 3 h, food 18, rest 16. Food 9 runs out after 1.5 h.
    const after = finishWork("petrol", "washCars", at(1, 12), {
      food: 9,
      rest: 50,
      alcohol: 0,
    });
    expect(isOver(after)).toBe(true);
    expect(after.time).toEqual(at(1, 13, 5000));
    expect(after.player.food).toBe(0);
    expect(after.player.rest).toBeCloseTo(42, 8);
  });

  it("waits for alcohol that lasts longer than food, or survives if alcohol lasts past the end", () => {
    // Food 6 runs out at 1 h, alcohol 10 (5%/h) runs out at 2 h.
    const died = finishWork("petrol", "washCars", at(1, 12), {
      food: 6,
      rest: 50,
      alcohol: 10,
    });
    expect(isOver(died)).toBe(true);
    expect(died.time).toEqual(at(1, 14, 0));
    expect(died.player.food).toBe(0);
    expect(died.player.alcohol).toBe(0);
    expect(died.player.rest).toBeCloseTo(50 - (16 * 2) / 3, 8);
    expect(died.player.moneyCents).toBe(200);
    expect(died.player.jobsDone).toEqual({ day: 1, jobs: [] });

    // Alcohol lasts 10 h (1%/h), so at 3 h alcohol is 7 and the player survives and gets paid.
    const longAlcohol: Config = {
      ...alcoholConfig,
      runDown: { ...alcoholConfig.runDown, fullAlcoholHours: 100 },
    };
    const alive = finishWork(
      "petrol",
      "washCars",
      at(1, 12),
      { food: 6, rest: 50, alcohol: 10 },
      longAlcohol,
    );
    expect(isOver(alive)).toBe(false);
    expect(alive.time).toEqual(at(1, 15, 0));
    expect(alive.player.food).toBe(0);
    expect(alive.player.rest).toBeCloseTo(34, 8);
    expect(alive.player.alcohol).toBeCloseTo(7, 8);
    expect(alive.player.moneyCents).toBe(1100);
    expect(alive.player.jobsDone).toEqual({ day: 1, jobs: ["washCars"] });
  });

  it("ends when food runs out when job takes 0 food and alcohol wears off", () => {
    const noFoodJob: Config = {
      ...alcoholConfig,
      washCars: { ...alcoholConfig.washCars, food: 0 },
    };
    const after = finishWork(
      "petrol",
      "washCars",
      at(1, 12),
      { food: 0, rest: 50, alcohol: 10 },
      noFoodJob,
    );
    expect(isOver(after)).toBe(true);
    expect(after.time).toEqual(at(1, 14, 0));
    expect(after.player.food).toBe(0);
    expect(after.player.alcohol).toBe(0);
    expect(after.player.moneyCents).toBe(200);
  });

  it("ends when a value hits 0 or below EMPTY_BELOW right at the end of work", () => {
    for (const food of [18, 18 + 1e-10]) {
      const dead = finishWork("petrol", "washCars", at(1, 12), {
        food,
        rest: 50,
        alcohol: 0,
      });
      expect(isOver(dead)).toBe(true);
      expect(dead.time).toEqual(at(1, 15, 0));
      expect(dead.player.food).toBe(0);
      expect(dead.player.rest).toBeCloseTo(34, 8);
      expect(dead.player.moneyCents).toBe(200);
      expect(dead.player.jobsDone).toEqual({ day: 1, jobs: [] });
      expect(dead.character.activity.kind).toBe("standing");
    }

    const alive = finishWork("petrol", "washCars", at(1, 12), {
      food: 18 + 1e-6,
      rest: 50,
      alcohol: 0,
    });
    expect(isOver(alive)).toBe(false);
    expect(alive.player.food).toBeGreaterThan(0);
    expect(alive.player.moneyCents).toBe(1100);
    expect(alive.player.jobsDone).toEqual({ day: 1, jobs: ["washCars"] });
  });
});
