import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { CAREER, careerRefusals, goToWork, passCareerHour } from "./career";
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
import { doorwayAt } from "./map";
import { isOver } from "./survival";
import type { TimeState } from "./time";

const ENTER = (config.doorway.enterDurationSeconds * 1000) / STEP_MS;
const INSIDE = (config.doorway.insideDurationSeconds * 1000) / STEP_MS;
const WORK = (config.work.durationSeconds * 1000) / STEP_MS;
const SLEEP = (config.sleep.durationSeconds * 1000) / STEP_MS;

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };

const MONDAY = 1;
const TUESDAY = 2;
const WEDNESDAY = 3;
const THURSDAY = 4;
const FRIDAY = 5;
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

const emptyJobs: Record<CareerJob, number> = {
  packer: 0,
  clerk: 0,
  manager: 0,
  director: 0,
};

function gameAt(
  place: DoorwayKind,
  time: TimeState,
  player: Partial<PlayerState> = {},
  career: Partial<PlayerState["career"]> = {},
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
      moneyCents: 200,
      food: 90,
      rest: 90,
      alcohol: 0,
      haircutUntilDay: 30,
      diplomaSteps: using.highSchool.steps,
      degreeSteps: 0,
      ...player,
      career: { ...start.player.career, ...career },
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

function enterWork(
  state: GameState,
  using = config,
  random = seededRandom(),
): GameState {
  return play(play(state, enter, 1, using, random), none, ENTER, using, random);
}

/** Works one full day at the given regular job starting at its startsAt hour. */
function workDay(
  state: GameState,
  job: CareerJob,
  day: number,
  using = config,
): GameState {
  const positioned: GameState = {
    ...state,
    time: at(day, using[job].startsAt),
    character: {
      ...state.character,
      x: doorOf(job),
      activity: { kind: "standing" },
    },
    player: { ...state.player, food: 90, rest: 90, alcohol: 0 },
  };
  const entered = enterWork(positioned, using);
  expect(entered.character.activity.kind).toBe("working");
  return play(entered, none, WORK, using);
}

/** Steps across the given hour boundary from 10 ms before it. */
function crossHour(
  state: GameState,
  day: number,
  targetHour: number,
  using = config,
): GameState {
  const prevHour = (targetHour + 23) % 24;
  const hourMs =
    (prevHour >= 7 && prevHour < 20
      ? using.time.daytimeHourSeconds
      : using.time.nightHourSeconds) * 1000;
  const before: GameState = {
    ...state,
    time: at(day, prevHour, hourMs - STEP_MS),
    character: { ...state.character, activity: { kind: "standing" } },
    player: { ...state.player, food: 90, rest: 90, alcohol: 0 },
  };
  return play(before, none, 1, using);
}

describe("CAREER, startGame and new game", () => {
  it("lists the career jobs from first to last and starts with empty career", () => {
    expect(CAREER).toEqual(["packer", "clerk", "manager", "director"]);
    const start = startGame(config, seededRandom());
    expect(start.player.career).toEqual({
      job: null,
      daysWorked: emptyJobs,
      closedOnDay: 0,
      missedDays: 0,
      salaryCents: 0,
      blockedUntilDay: emptyJobs,
    });
  });

  it("allows starting directly with diploma and degree from config", () => {
    const educated: Config = {
      ...config,
      start: {
        ...config.start,
        haircutDays: 5,
        alcohol: 0,
        diplomaSteps: config.highSchool.steps,
        degreeSteps: config.college.steps,
      },
    };
    const start = startGame(educated, seededRandom());
    const atPacker: GameState = {
      ...start,
      time: at(MONDAY, 8),
      character: { ...start.character, x: doorOf("packer") },
    };
    expect(careerRefusals("packer", atPacker, educated)).toEqual([]);

    const atManager: GameState = {
      ...atPacker,
      character: { ...atPacker.character, x: doorOf("manager") },
      player: {
        ...atPacker.player,
        career: {
          ...atPacker.player.career,
          daysWorked: { ...emptyJobs, clerk: educated.manager.daysBefore },
        },
      },
    };
    expect(careerRefusals("manager", atManager, educated)).toEqual([]);
  });

  it("resets all career state on a new game", () => {
    const dead = gameAt(
      "packer",
      at(WEDNESDAY, 10),
      { food: 0, alcohol: 0 },
      {
        job: "clerk",
        daysWorked: { packer: 5, clerk: 2, manager: 1, director: 0 },
        closedOnDay: WEDNESDAY,
        missedDays: 1,
        salaryCents: 15000,
        blockedUntilDay: { ...emptyJobs, packer: 8 },
      },
    );
    const again = play(dead, { walk: null, presses: new Set(["newGame"]) });
    expect(again.player.career).toEqual({
      job: null,
      daysWorked: emptyJobs,
      closedOnDay: 0,
      missedDays: 0,
      salaryCents: 0,
      blockedUntilDay: emptyJobs,
    });
  });
});

describe("careerRefusals", () => {
  it("returns no refusals when every condition holds", () => {
    const packer = gameAt("packer", at(MONDAY, 8), {
      alcohol: config.drunk.aboveAlcohol,
      haircutUntilDay: TUESDAY,
    });
    expect(careerRefusals("packer", packer, config)).toEqual([]);

    const manager = gameAt(
      "manager",
      at(MONDAY, 8),
      { degreeSteps: config.college.steps },
      { daysWorked: { ...emptyJobs, clerk: config.manager.daysBefore } },
    );
    expect(careerRefusals("manager", manager, config)).toEqual([]);
  });

  it("refuses each single condition at its boundary", () => {
    expect(
      careerRefusals("packer", gameAt("packer", at(MONDAY, 7)), config),
    ).toEqual(["late"]);
    expect(
      careerRefusals("packer", gameAt("packer", at(MONDAY, 9)), config),
    ).toEqual(["late"]);
    expect(
      careerRefusals("packer", gameAt("packer", at(SATURDAY, 8)), config),
    ).toEqual(["late"]);

    expect(
      careerRefusals(
        "packer",
        gameAt("packer", at(TUESDAY, 8), { haircutUntilDay: TUESDAY }),
        config,
      ),
    ).toEqual(["noHaircut"]);

    expect(
      careerRefusals(
        "packer",
        gameAt("packer", at(MONDAY, 8), {
          alcohol: config.drunk.aboveAlcohol + 0.001,
        }),
        config,
      ),
    ).toEqual(["drunk"]);

    expect(
      careerRefusals(
        "packer",
        gameAt("packer", at(MONDAY, 8), {
          diplomaSteps: config.highSchool.steps - 1,
        }),
        config,
      ),
    ).toEqual(["noDiploma"]);

    expect(
      careerRefusals(
        "manager",
        gameAt(
          "manager",
          at(MONDAY, 8),
          { degreeSteps: config.college.steps - 1 },
          { daysWorked: { ...emptyJobs, clerk: config.manager.daysBefore } },
        ),
        config,
      ),
    ).toEqual(["noDegree"]);

    expect(
      careerRefusals(
        "clerk",
        gameAt(
          "clerk",
          at(MONDAY, 8),
          {},
          { daysWorked: { ...emptyJobs, packer: config.clerk.daysBefore - 1 } },
        ),
        config,
      ),
    ).toEqual(["fewDays"]);

    expect(
      careerRefusals(
        "packer",
        gameAt("packer", at(TUESDAY, 8), {}, { closedOnDay: TUESDAY }),
        config,
      ),
    ).toEqual(["workedToday"]);
    expect(
      careerRefusals(
        "packer",
        gameAt("packer", at(WEDNESDAY, 8), {}, { closedOnDay: TUESDAY }),
        config,
      ),
    ).toEqual([]);

    expect(
      careerRefusals(
        "packer",
        gameAt(
          "packer",
          at(FRIDAY, 8),
          {},
          { blockedUntilDay: { ...emptyJobs, packer: MONDAY + 7 } },
        ),
        config,
      ),
    ).toEqual(["blocked"]);
    expect(
      careerRefusals(
        "packer",
        gameAt(
          "packer",
          at(MONDAY + 7, 8),
          {},
          { blockedUntilDay: { ...emptyJobs, packer: MONDAY + 7 } },
        ),
        config,
      ),
    ).toEqual([]);
  });

  it("returns all applicable refusals in exact order", () => {
    const all = gameAt(
      "manager",
      at(TUESDAY, 9),
      {
        haircutUntilDay: TUESDAY,
        alcohol: 25,
        diplomaSteps: 0,
        degreeSteps: 0,
      },
      {
        closedOnDay: TUESDAY,
        blockedUntilDay: { ...emptyJobs, manager: MONDAY + 7 },
      },
    );
    expect(careerRefusals("manager", all, config)).toEqual([
      "late",
      "noHaircut",
      "drunk",
      "noDiploma",
      "noDegree",
      "fewDays",
      "workedToday",
      "blocked",
    ]);
  });
});

describe("entering, on-time boundaries and changing jobs", () => {
  it("does not enter when closed, and keeps the old job on refusal with news", () => {
    const closed = gameAt("packer", at(MONDAY, 9));
    expect(play(closed, enter).character.activity.kind).toBe("standing");
    expect(play(closed, enter).news.items).toEqual([]);

    const state = gameAt(
      "clerk",
      at(TUESDAY, 8),
      {},
      {
        job: "packer",
        missedDays: 1,
        salaryCents: 5000,
        daysWorked: { ...emptyJobs, packer: 1 },
      },
    );
    const refused = enterWork(state);
    expect(refused.character.activity).toMatchObject({
      kind: "inside",
      place: "clerk",
      traded: false,
      refusal: "fewDays",
    });
    expect(refused.player.career).toEqual(state.player.career);
    expect(refused.news).toEqual({
      items: [{ kind: "refused", reasons: ["fewDays"] }],
      shownMs: 0,
    });
    expect(play(refused, none, INSIDE).character.activity.kind).toBe(
      "standing",
    );
  });

  it("is on time in the first and last moment, and refused when entering ends too late", () => {
    const first = enterWork(gameAt("packer", at(MONDAY, 8, 0)));
    expect(first.character.activity).toEqual({
      kind: "working",
      job: "packer",
      elapsedMs: 0,
      durationMs: config.work.durationSeconds * 1000,
    });
    expect(first.player.career.job).toBe("packer");
    expect(first.player.career.closedOnDay).toBe(MONDAY);

    // 1 press step (10 ms) + 100 entering steps (1000 ms) = 1010 ms.
    const lastMoment = enterWork(gameAt("packer", at(MONDAY, 8, 8980)));
    expect(lastMoment.time).toMatchObject({ day: MONDAY, hour: 8 });
    expect(lastMoment.character.activity.kind).toBe("working");

    const tooLate = enterWork(gameAt("packer", at(MONDAY, 8, 8990)));
    expect(tooLate.time).toMatchObject({ day: MONDAY, hour: 9, elapsedMs: 0 });
    expect(tooLate.character.activity).toMatchObject({
      kind: "inside",
      place: "packer",
      traded: false,
      refusal: "late",
    });
    expect(tooLate.player.career.job).toBeNull();
    expect(tooLate.news.items).toEqual([
      { kind: "refused", reasons: ["late"] },
    ]);
  });

  it("finishes the first day from mid-hour with full food and rest loss and unpaid salary", () => {
    const start = gameAt(
      "packer",
      at(MONDAY, 8, 5000),
      { food: 80, rest: 70, moneyCents: 200 },
      { job: "packer", closedOnDay: MONDAY },
      {
        kind: "working",
        job: "packer",
        elapsedMs: 0,
        durationMs: config.work.durationSeconds * 1000,
      },
    );
    const after = play(start, { walk: "right", presses: new Set() }, WORK);
    expect(after.time).toMatchObject({ day: MONDAY, hour: 15, elapsedMs: 0 });
    expect(after.player.food).toBeCloseTo(80 - config.packer.food, 6);
    expect(after.player.rest).toBeCloseTo(70 - config.packer.rest, 6);
    expect(after.player.moneyCents).toBe(200);
    expect(after.player.career.daysWorked.packer).toBe(1);
    expect(after.player.career.salaryCents).toBe(config.packer.payCents);
    expect(after.character.activity.kind).toBe("walking");
  });

  it("allows changing up and down in a week without blocking the left job, and refuses a second regular job on one day", () => {
    const split: Config = {
      ...config,
      packer: { ...config.packer, startsAt: 8, hours: 1 },
      clerk: { ...config.clerk, startsAt: 9, hours: 1, daysBefore: 1 },
    };
    const start = gameAt(
      "packer",
      at(MONDAY, 8),
      {},
      {},
      { kind: "standing" },
      split,
    );
    const afterMon = workDay(start, "packer", MONDAY, split);
    expect(afterMon.time).toMatchObject({ day: MONDAY, hour: 9, elapsedMs: 0 });
    expect(afterMon.player.career.job).toBe("packer");

    // Trying clerk on the same day after packer is refused with workedToday.
    const sameDayClerk = enterWork(
      {
        ...afterMon,
        character: { ...afterMon.character, x: doorOf("clerk") },
      },
      split,
    );
    expect(sameDayClerk.character.activity.kind).toBe("inside");
    expect(sameDayClerk.player.career.job).toBe("packer");
    expect(sameDayClerk.news.items.at(-1)).toEqual({
      kind: "refused",
      reasons: ["workedToday"],
    });

    // Miss Tuesday as packer (missedDays becomes 1), then change up to clerk on Wednesday.
    const missedTue = crossHour(afterMon, TUESDAY, 9, split);
    expect(missedTue.player.career.missedDays).toBe(1);

    const wedClerk = workDay(missedTue, "clerk", WEDNESDAY, split);
    expect(wedClerk.player.career.job).toBe("clerk");
    expect(wedClerk.player.career.missedDays).toBe(0);
    expect(wedClerk.player.career.blockedUntilDay.packer).toBe(0);
    expect(wedClerk.player.career.salaryCents).toBe(
      split.packer.payCents + split.clerk.payCents,
    );

    // Change back down to packer on Thursday: allowed, not blocked, salary accumulates.
    const thuPacker = workDay(wedClerk, "packer", THURSDAY, split);
    expect(thuPacker.player.career.job).toBe("packer");
    expect(thuPacker.player.career.daysWorked.packer).toBe(2);
    expect(thuPacker.player.career.daysWorked.clerk).toBe(1);
    expect(thuPacker.player.career.salaryCents).toBe(
      2 * split.packer.payCents + split.clerk.payCents,
    );
  });

  it("refuses the same regular job twice on one day", () => {
    const done = gameAt(
      "packer",
      at(MONDAY, 8),
      {},
      { job: "packer", closedOnDay: MONDAY },
    );
    const second = goToWork("packer", done, config);
    expect(second.character.activity).toMatchObject({
      kind: "inside",
      place: "packer",
      traded: false,
      refusal: "workedToday",
    });
    expect(second.news.items).toEqual([
      { kind: "refused", reasons: ["workedToday"] },
    ]);
  });
});

describe("missed days, dismissal and blocked jobs", () => {
  it("counts one missed day, dismisses on the second, and resets missedDays on Monday 7 am", () => {
    const mon = workDay(gameAt("packer", at(MONDAY, 8)), "packer", MONDAY);
    // Miss Tuesday -> 1 missed day.
    const tue = crossHour(mon, TUESDAY, 9);
    expect(tue.player.career.job).toBe("packer");
    expect(tue.player.career.missedDays).toBe(1);
    expect(tue.news.items).toEqual([{ kind: "missedDay", days: 1 }]);

    // Work Wednesday -> still 1 missed day.
    const wed = workDay(
      { ...tue, news: { items: [], shownMs: 0 } },
      "packer",
      WEDNESDAY,
    );
    expect(wed.player.career.missedDays).toBe(1);

    // Miss Thursday -> 2nd missed day -> dismissed, paid, blocked until Monday 8, daysWorked kept.
    const thu = crossHour(wed, THURSDAY, 9);
    expect(thu.player.career.job).toBeNull();
    expect(thu.player.career.missedDays).toBe(0);
    expect(thu.player.career.salaryCents).toBe(0);
    expect(thu.player.moneyCents).toBe(200 + 2 * config.packer.payCents);
    expect(thu.player.career.daysWorked.packer).toBe(2);
    expect(thu.player.career.blockedUntilDay.packer).toBe(MONDAY + 7);
    expect(thu.news.items).toEqual([
      { kind: "dismissed", reason: "missedDays", job: "packer" },
      { kind: "paid", cents: 2 * config.packer.payCents },
    ]);
  });

  it("does not count weekends as missed and resets missedDays over the weekend (also without a job)", () => {
    const thu = workDay(gameAt("packer", at(THURSDAY, 8)), "packer", THURSDAY);
    const friMissed = crossHour(thu, FRIDAY, 9);
    expect(friMissed.player.career.missedDays).toBe(1);

    // Saturday and Sunday 9 am do not add missed days.
    const sat = crossHour(
      { ...friMissed, news: { items: [], shownMs: 0 } },
      SATURDAY,
      9,
    );
    expect(sat.player.career.missedDays).toBe(1);
    const sun = crossHour(sat, SUNDAY, 9);
    expect(sun.player.career.missedDays).toBe(1);

    // Monday 7 am resets missedDays to 0.
    const monMorning = crossHour(sun, SUNDAY, 7);
    expect(monMorning.time).toMatchObject({
      day: MONDAY + 7,
      hour: 7,
      elapsedMs: 0,
    });
    expect(monMorning.player.career.missedDays).toBe(0);

    // Missing Monday of week 2 is only 1 missed day, not a dismissal.
    const monMissed = crossHour(monMorning, MONDAY + 7, 9);
    expect(monMissed.player.career.job).toBe("packer");
    expect(monMissed.player.career.missedDays).toBe(1);

    // Also resets missedDays at Monday 7 am when job is null.
    const jobless = gameAt(
      "packer",
      at(MONDAY + 7, 7),
      {},
      { job: null, missedDays: 1 },
    );
    expect(passCareerHour(jobless, config).player.career.missedDays).toBe(0);
  });

  it("starts missedDays at 0 when taking a job on Wednesday or after a change", () => {
    const wed = workDay(
      gameAt("packer", at(WEDNESDAY, 8)),
      "packer",
      WEDNESDAY,
    );
    expect(wed.player.career.missedDays).toBe(0);
    const thu = crossHour(wed, THURSDAY, 9);
    expect(thu.player.career.job).toBe("packer");
    expect(thu.player.career.missedDays).toBe(1);

    // Change to clerk on Friday -> missedDays resets to 0.
    const withDays: GameState = {
      ...thu,
      player: {
        ...thu.player,
        career: {
          ...thu.player.career,
          daysWorked: { ...emptyJobs, packer: config.clerk.daysBefore },
        },
      },
    };
    const friClerk = workDay(withDays, "clerk", FRIDAY);
    expect(friClerk.player.career.job).toBe("clerk");
    expect(friClerk.player.career.missedDays).toBe(0);
  });

  const timed = { elapsedMs: 0, durationMs: 1000 };
  it.each<CharacterState["activity"]>([
    { kind: "standing" },
    { kind: "walking" },
    { kind: "pickingUp", elapsedMs: 0, durationMs: 600, itemId: null },
    { kind: "entering", ...timed, place: "foodShop" },
    {
      kind: "inside",
      ...timed,
      place: "foodShop",
      traded: false,
      refusal: null,
    },
    { kind: "buying", ...timed },
    { kind: "boarding", ...timed, to: "West City" },
    { kind: "riding", elapsedMs: 0, durationMs: 1500, to: "West City" },
    { kind: "reading", place: "petrol" },
  ])("counts a missed day during $kind", (activity) => {
    const before = gameAt(
      "petrol",
      at(TUESDAY, 8, 9990),
      {},
      { job: "packer", closedOnDay: MONDAY },
      activity,
    );
    const atNine = play(before, none, 1);
    expect(atNine.time).toMatchObject({ day: TUESDAY, hour: 9, elapsedMs: 0 });
    expect(atNine.player.career.missedDays).toBe(1);
    expect(atNine.news.items).toEqual([{ kind: "missedDay", days: 1 }]);
  });

  it("counts a missed day while working an irregular job and while sleeping", () => {
    const working = gameAt(
      "carpets",
      at(TUESDAY, 8, 0),
      {},
      { job: "packer", closedOnDay: MONDAY },
      {
        kind: "working",
        job: "carryCarpets",
        elapsedMs: 0,
        durationMs: config.work.durationSeconds * 1000,
      },
    );
    const afterWork = play(working, none, WORK);
    expect(afterWork.player.career.missedDays).toBe(1);
    expect(afterWork.news.items).toEqual([{ kind: "missedDay", days: 1 }]);

    const nightShift: Config = {
      ...config,
      packer: { ...config.packer, startsAt: 20, hours: 7 },
    };
    const sleeping = gameAt(
      "hostel",
      at(TUESDAY, 20, 0),
      {},
      { job: "packer", closedOnDay: MONDAY },
      {
        kind: "sleeping",
        elapsedMs: 0,
        durationMs: config.sleep.durationSeconds * 1000,
        restPerHour: 5,
      },
      nightShift,
    );
    const awake = play(sleeping, none, SLEEP, nightShift);
    expect(awake.player.career.missedDays).toBe(1);
    expect(awake.news.items).toEqual([{ kind: "missedDay", days: 1 }]);
  });

  it("dismisses drunk at the own job (blocking work for the day), not at another job or when closed", () => {
    const drunkOwn = gameAt(
      "packer",
      at(WEDNESDAY, 8),
      { alcohol: 25, moneyCents: 200 },
      { job: "packer", salaryCents: 10000, missedDays: 1 },
    );
    const fired = enterWork(drunkOwn);
    expect(fired.character.activity).toMatchObject({
      kind: "inside",
      place: "packer",
      traded: false,
      refusal: "drunk",
    });
    expect(fired.player.career.job).toBeNull();
    expect(fired.player.career.closedOnDay).toBe(WEDNESDAY);
    expect(fired.player.career.missedDays).toBe(0);
    expect(fired.player.career.salaryCents).toBe(0);
    expect(fired.player.moneyCents).toBe(10200);
    expect(fired.player.career.blockedUntilDay.packer).toBe(MONDAY + 7);
    expect(fired.news.items).toEqual([
      { kind: "dismissed", reason: "drunk", job: "packer" },
      { kind: "paid", cents: 10000 },
    ]);

    // Drunk at own job when closed: refused, not dismissed.
    const drunkClosed = gameAt(
      "packer",
      at(WEDNESDAY, 9),
      { alcohol: 25 },
      { job: "packer", salaryCents: 10000 },
    );
    const notFired = goToWork("packer", drunkClosed, config);
    expect(notFired.player.career.job).toBe("packer");
    expect(notFired.news.items).toEqual([
      { kind: "refused", reasons: ["late", "drunk"] },
    ]);

    // Drunk at another regular job: refused, keeps own job, other job not blocked.
    const drunkOther = gameAt(
      "clerk",
      at(WEDNESDAY, 8),
      { alcohol: 25 },
      {
        job: "packer",
        daysWorked: { ...emptyJobs, packer: config.clerk.daysBefore },
      },
    );
    const refusedOther = enterWork(drunkOther);
    expect(refusedOther.player.career.job).toBe("packer");
    expect(refusedOther.player.career.closedOnDay).toBe(0);
    expect(refusedOther.player.career.blockedUntilDay.clerk).toBe(0);
    expect(refusedOther.news.items).toEqual([
      { kind: "refused", reasons: ["drunk"] },
    ]);
  });

  it("blocks until next Monday after dismissal on Monday, Wednesday and Friday, and keeps two blocked in a week", () => {
    for (const day of [MONDAY, WEDNESDAY, FRIDAY]) {
      const state = gameAt(
        "packer",
        at(day, 8),
        { alcohol: 25 },
        { job: "packer" },
      );
      const fired = goToWork("packer", state, config);
      expect(fired.player.career.blockedUntilDay.packer, `day ${day}`).toBe(
        MONDAY + 7,
      );
    }

    // Two dismissals in one week keep both jobs blocked until Monday 8.
    const monFired = goToWork(
      "packer",
      gameAt(
        "packer",
        at(MONDAY, 8),
        { alcohol: 25 },
        { job: "packer", daysWorked: { ...emptyJobs, packer: 5 } },
      ),
      config,
    );
    const tueClerk = workDay(monFired, "clerk", TUESDAY);
    const wedFired = goToWork(
      "clerk",
      {
        ...tueClerk,
        time: at(WEDNESDAY, 8),
        player: { ...tueClerk.player, alcohol: 25 },
      },
      config,
    );
    expect(wedFired.player.career.blockedUntilDay).toEqual({
      packer: MONDAY + 7,
      clerk: MONDAY + 7,
      manager: 0,
      director: 0,
    });
  });
});

describe("salary, end of the game and nextJob", () => {
  it("pays salary on Friday after work, without work, and after a change, never twice and never 0", () => {
    // Worked Mon-Thu, works Friday -> paid at Friday 15:00 with Friday included.
    let state = gameAt("packer", at(MONDAY, 8));
    for (const day of [MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY]) {
      state = workDay(state, "packer", day);
    }
    expect(state.time).toMatchObject({ day: FRIDAY, hour: 15, elapsedMs: 0 });
    expect(state.player.moneyCents).toBe(200 + 5 * config.packer.payCents);
    expect(state.player.career.salaryCents).toBe(0);
    expect(state.news.items).toContainEqual({
      kind: "paid",
      cents: 5 * config.packer.payCents,
    });
    // Never paid twice.
    const later = play(state, none, 1000);
    expect(later.player.moneyCents).toBe(200 + 5 * config.packer.payCents);

    // Worked Mon-Thu, misses Friday -> paid at Friday 15:00 on the street.
    const missedFri = crossHour(
      gameAt(
        "packer",
        at(FRIDAY, 14),
        { moneyCents: 200 },
        { job: "packer", missedDays: 1, salaryCents: 20000 },
      ),
      FRIDAY,
      15,
    );
    expect(missedFri.player.moneyCents).toBe(20200);
    expect(missedFri.player.career.salaryCents).toBe(0);
    expect(missedFri.news.items).toEqual([{ kind: "paid", cents: 20000 }]);

    // After a change from packer to clerk, pays at clerk's end hour (16:00), not 15:00.
    const changed = gameAt(
      "clerk",
      at(FRIDAY, 14),
      { moneyCents: 200 },
      { job: "clerk", salaryCents: 25000 },
    );
    const atThree = crossHour(changed, FRIDAY, 15);
    expect(atThree.player.moneyCents).toBe(200);
    expect(atThree.player.career.salaryCents).toBe(25000);
    const atFour = crossHour(atThree, FRIDAY, 16);
    expect(atFour.player.moneyCents).toBe(25200);
    expect(atFour.player.career.salaryCents).toBe(0);
    expect(atFour.news.items).toEqual([{ kind: "paid", cents: 25000 }]);

    // Zero unpaid salary emits no paid news.
    const zero = crossHour(
      gameAt("packer", at(FRIDAY, 14), {}, { job: "packer", salaryCents: 0 }),
      FRIDAY,
      15,
    );
    expect(zero.news.items).toEqual([]);
  });

  it("runs missedDay before paid when on-time end and work end fall on the same Friday hour", () => {
    const oneHour: Config = {
      ...config,
      packer: { ...config.packer, startsAt: 8, hours: 1 },
      regularWork: { onTimeHours: 1, missedDays: 2 },
    };
    // 1st missed day on Friday 9 am -> missedDay then paid.
    const firstMiss = crossHour(
      gameAt(
        "packer",
        at(FRIDAY, 8),
        { moneyCents: 200 },
        {
          job: "packer",
          closedOnDay: THURSDAY,
          missedDays: 0,
          salaryCents: 15000,
        },
        { kind: "standing" },
        oneHour,
      ),
      FRIDAY,
      9,
      oneHour,
    );
    expect(firstMiss.player.moneyCents).toBe(15200);
    expect(firstMiss.player.career.salaryCents).toBe(0);
    expect(firstMiss.news.items).toEqual([
      { kind: "missedDay", days: 1 },
      { kind: "paid", cents: 15000 },
    ]);

    // 2nd missed day on Friday 9 am -> dismissed and paid once only.
    const secondMiss = crossHour(
      gameAt(
        "packer",
        at(FRIDAY, 8),
        { moneyCents: 200 },
        {
          job: "packer",
          closedOnDay: WEDNESDAY,
          missedDays: 1,
          salaryCents: 15000,
        },
        { kind: "standing" },
        oneHour,
      ),
      FRIDAY,
      9,
      oneHour,
    );
    expect(secondMiss.player.moneyCents).toBe(15200);
    expect(secondMiss.player.career.job).toBeNull();
    expect(secondMiss.news.items).toEqual([
      { kind: "dismissed", reason: "missedDays", job: "packer" },
      { kind: "paid", cents: 15000 },
    ]);
  });

  it("ends the game at work without adding a day, pay or Friday salary", () => {
    // Dies at exact end of Friday work (food = packer.food).
    const start = gameAt(
      "packer",
      at(FRIDAY, 8, 0),
      { food: config.packer.food, rest: 90, alcohol: 0, moneyCents: 200 },
      {
        job: "packer",
        closedOnDay: FRIDAY,
        daysWorked: { ...emptyJobs, packer: config.clerk.daysBefore - 1 },
        salaryCents: 10000,
      },
      {
        kind: "working",
        job: "packer",
        elapsedMs: 0,
        durationMs: config.work.durationSeconds * 1000,
      },
    );
    const after = play(start, none, WORK);
    expect(isOver(after)).toBe(true);
    expect(after.time).toMatchObject({ day: FRIDAY, hour: 15, elapsedMs: 0 });
    expect(after.player.career.daysWorked.packer).toBe(
      config.clerk.daysBefore - 1,
    );
    expect(after.player.career.salaryCents).toBe(10000);
    expect(after.player.moneyCents).toBe(200);
    expect(after.news.items).toEqual([]);
  });

  it("tells nextJob once when daysWorked reaches daysBefore, and after paid on Friday", () => {
    // clerk.daysBefore is 3 in testConfig.
    let state = gameAt("packer", at(WEDNESDAY, 8));
    state = workDay(state, "packer", WEDNESDAY);
    expect(state.news.items).toEqual([]);
    state = workDay(state, "packer", THURSDAY);
    expect(state.news.items).toEqual([]);

    // 3rd day falls on Friday -> paid first, then nextJob.
    const friday = workDay(state, "packer", FRIDAY);
    expect(friday.player.career.daysWorked.packer).toBe(3);
    expect(friday.news.items).toEqual([
      { kind: "paid", cents: 3 * config.packer.payCents },
      { kind: "nextJob", job: "clerk" },
    ]);

    // 4th day does not tell nextJob again.
    const monday = workDay(
      { ...friday, news: { items: [], shownMs: 0 } },
      "packer",
      MONDAY + 7,
    );
    expect(monday.player.career.daysWorked.packer).toBe(4);
    expect(monday.news.items).toEqual([]);

    // Last job (director) never tells nextJob.
    const director = workDay(
      gameAt(
        "director",
        at(MONDAY, 8),
        { degreeSteps: config.college.steps },
        { daysWorked: { ...emptyJobs, manager: config.director.daysBefore } },
      ),
      "director",
      MONDAY,
    );
    expect(director.news.items).toEqual([]);
  });
});
