import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState } from "./character";
import { cities, type DoorwayKind, type SchoolKind } from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { doorwayAt } from "./map";
import { goToSchool, passSchoolHour, schoolRefusals } from "./school";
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

/** The time of the game without the clock of the animations. */
const clock = (day: number, hour: number, elapsedMs = 0) => ({
  day,
  hour,
  elapsedMs,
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

const readyPlayer: Partial<PlayerState> = {
  moneyCents: 5000,
  food: 90,
  rest: 90,
  alcohol: 0,
  haircutUntilDay: 0,
};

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

/** Enters a school doorway and completes entering. */
function enterSchool(
  state: GameState,
  using = config,
  random = seededRandom(),
): GameState {
  return play(play(state, enter, 1, using, random), none, ENTER, using, random);
}

/** Attends one full day of school on the given day at its starting hour. */
function attendDay(
  state: GameState,
  school: SchoolKind,
  day: number,
  using = config,
): GameState {
  const positioned: GameState = {
    ...state,
    time: at(day, using[school].startsAt),
    character: {
      ...state.character,
      x: doorOf(school),
      activity: { kind: "standing" },
    },
    player: { ...state.player, food: 90, rest: 90, alcohol: 0 },
  };
  const entered = enterSchool(positioned, using);
  expect(entered.character.activity.kind).toBe("working");
  return play(entered, none, WORK, using);
}

describe("startGame for school and college", () => {
  it("initialises learned state and reads starting steps from config", () => {
    const start = startGame(config, seededRandom());
    expect(start.player.diplomaSteps).toBe(0);
    expect(start.player.degreeSteps).toBe(0);
    expect(start.player.learned).toEqual({
      onDay: { highSchool: 0, college: 0 },
      collegeDays: 0,
    });

    const educated: Config = {
      ...config,
      start: { ...config.start, diplomaSteps: 5, degreeSteps: 3 },
    };
    const withSteps = startGame(educated, seededRandom());
    expect(withSteps.player.diplomaSteps).toBe(5);
    expect(withSteps.player.degreeSteps).toBe(3);
    expect(withSteps.player.learned).toEqual({
      onDay: { highSchool: 0, college: 0 },
      collegeDays: 0,
    });
  });

  it("resets learned state and restores starting steps on a new game", () => {
    const custom: Config = {
      ...config,
      start: { ...config.start, diplomaSteps: 2, degreeSteps: 1 },
    };
    const dead = gameAt(
      "college",
      at(WEDNESDAY, 10),
      {
        food: 0,
        alcohol: 0,
        diplomaSteps: 5,
        degreeSteps: 2,
        learned: { onDay: { highSchool: 1, college: 2 }, collegeDays: 2 },
      },
      { kind: "standing" },
      custom,
    );
    const again = play(
      dead,
      { walk: null, presses: new Set(["newGame"]) },
      1,
      custom,
    );
    expect(again.player.diplomaSteps).toBe(2);
    expect(again.player.degreeSteps).toBe(1);
    expect(again.player.learned).toEqual({
      onDay: { highSchool: 0, college: 0 },
      collegeDays: 0,
    });
  });
});

describe("schoolRefusals", () => {
  it("allows learning without a haircut when sober and on time", () => {
    const high = gameAt("highSchool", at(MONDAY, 8), {
      moneyCents: 0,
      haircutUntilDay: 0,
      alcohol: config.drunk.aboveAlcohol,
    });
    expect(schoolRefusals("highSchool", high, config)).toEqual([]);

    const college = gameAt("college", at(MONDAY, 10), {
      diplomaSteps: config.highSchool.steps,
      moneyCents: config.college.priceCents,
      haircutUntilDay: 0,
      alcohol: config.drunk.aboveAlcohol,
    });
    expect(schoolRefusals("college", college, config)).toEqual([]);
  });

  it("refuses late outside the on-time hours and on weekends", () => {
    expect(
      schoolRefusals("highSchool", gameAt("highSchool", at(MONDAY, 7)), config),
    ).toEqual(["late"]);
    expect(
      schoolRefusals("highSchool", gameAt("highSchool", at(MONDAY, 9)), config),
    ).toEqual(["late"]);
    expect(
      schoolRefusals(
        "highSchool",
        gameAt("highSchool", at(SATURDAY, 8)),
        config,
      ),
    ).toEqual(["late"]);
    expect(
      schoolRefusals(
        "college",
        gameAt("college", at(MONDAY, 11), {
          diplomaSteps: config.highSchool.steps,
        }),
        config,
      ),
    ).toEqual(["late"]);
  });

  it("refuses drunk above the configured alcohol level", () => {
    const drunk = { alcohol: config.drunk.aboveAlcohol + 0.001 };
    expect(
      schoolRefusals(
        "highSchool",
        gameAt("highSchool", at(MONDAY, 8), drunk),
        config,
      ),
    ).toEqual(["drunk"]);
    expect(
      schoolRefusals(
        "college",
        gameAt("college", at(MONDAY, 10), {
          ...drunk,
          diplomaSteps: config.highSchool.steps,
        }),
        config,
      ),
    ).toEqual(["drunk"]);
  });

  it("refuses noDiploma at the college until diplomaSteps reaches highSchool.steps", () => {
    const almost = gameAt("college", at(MONDAY, 10), {
      diplomaSteps: config.highSchool.steps - 1,
    });
    expect(schoolRefusals("college", almost, config)).toEqual(["noDiploma"]);

    const enough = gameAt("college", at(MONDAY, 10), {
      diplomaSteps: config.highSchool.steps,
    });
    expect(schoolRefusals("college", enough, config)).toEqual([]);
  });

  it("refuses noMoney at the college with one cent less than the price, not with exact money", () => {
    const oneCentLess = gameAt("college", at(MONDAY, 10), {
      diplomaSteps: config.highSchool.steps,
      moneyCents: config.college.priceCents - 1,
    });
    expect(schoolRefusals("college", oneCentLess, config)).toEqual(["noMoney"]);

    const exact = gameAt("college", at(MONDAY, 10), {
      diplomaSteps: config.highSchool.steps,
      moneyCents: config.college.priceCents,
    });
    expect(schoolRefusals("college", exact, config)).toEqual([]);
  });

  it("refuses learnedToday only for the same school on the same day", () => {
    const highSameDay = gameAt("highSchool", at(TUESDAY, 8), {
      learned: { onDay: { highSchool: TUESDAY, college: 0 }, collegeDays: 0 },
    });
    expect(schoolRefusals("highSchool", highSameDay, config)).toEqual([
      "learnedToday",
    ]);

    const highNextDay = gameAt("highSchool", at(WEDNESDAY, 8), {
      learned: { onDay: { highSchool: TUESDAY, college: 0 }, collegeDays: 0 },
    });
    expect(schoolRefusals("highSchool", highNextDay, config)).toEqual([]);

    const collegeOtherSchool = gameAt("college", at(TUESDAY, 10), {
      diplomaSteps: config.highSchool.steps,
      learned: { onDay: { highSchool: TUESDAY, college: 0 }, collegeDays: 0 },
    });
    expect(schoolRefusals("college", collegeOtherSchool, config)).toEqual([]);

    const collegeSameDay = gameAt("college", at(TUESDAY, 10), {
      diplomaSteps: config.highSchool.steps,
      learned: { onDay: { highSchool: 0, college: TUESDAY }, collegeDays: 1 },
    });
    expect(schoolRefusals("college", collegeSameDay, config)).toEqual([
      "learnedToday",
    ]);
  });

  it("returns all applicable refusals in order", () => {
    const high = gameAt("highSchool", at(TUESDAY, 9), {
      alcohol: 25,
      learned: { onDay: { highSchool: TUESDAY, college: 0 }, collegeDays: 0 },
    });
    expect(schoolRefusals("highSchool", high, config)).toEqual([
      "late",
      "drunk",
      "learnedToday",
    ]);

    const college = gameAt("college", at(TUESDAY, 12), {
      alcohol: 25,
      diplomaSteps: 0,
      moneyCents: 0,
      learned: { onDay: { highSchool: 0, college: TUESDAY }, collegeDays: 1 },
    });
    expect(schoolRefusals("college", college, config)).toEqual([
      "late",
      "drunk",
      "noDiploma",
      "noMoney",
      "learnedToday",
    ]);
  });

  it("lets hasDiploma and hasDegree leave out every other refusal", () => {
    for (const diplomaSteps of [
      config.highSchool.steps,
      config.highSchool.steps + 2,
    ]) {
      const high = gameAt("highSchool", at(TUESDAY, 9), {
        diplomaSteps,
        alcohol: 25,
        learned: { onDay: { highSchool: TUESDAY, college: 0 }, collegeDays: 0 },
      });
      expect(schoolRefusals("highSchool", high, config)).toEqual([
        "hasDiploma",
      ]);
    }

    for (const degreeSteps of [
      config.college.steps,
      config.college.steps + 2,
    ]) {
      const college = gameAt("college", at(TUESDAY, 12), {
        diplomaSteps: 0,
        degreeSteps,
        alcohol: 25,
        moneyCents: 0,
        learned: { onDay: { highSchool: 0, college: TUESDAY }, collegeDays: 1 },
      });
      expect(schoolRefusals("college", college, config)).toEqual(["hasDegree"]);
    }
  });
});

describe("entering a school and goToSchool", () => {
  it("does not enter when closed, and gives a quick visit with news when refused", () => {
    const closed = gameAt("highSchool", at(MONDAY, 9));
    expect(play(closed, enter).character.activity.kind).toBe("standing");
    expect(play(closed, enter).news.items).toEqual([]);

    const refused = gameAt("college", at(MONDAY, 10), {
      diplomaSteps: 0,
      moneyCents: config.college.priceCents - 1,
      alcohol: 25,
    });
    const inside = enterSchool(refused);
    expect(inside.character.activity).toEqual({
      kind: "inside",
      elapsedMs: 0,
      durationMs: config.doorway.insideDurationSeconds * 1000,
      place: "college",
      traded: false,
      refusal: "drunk",
    });
    expect(inside.player.moneyCents).toBe(config.college.priceCents - 1);
    expect(inside.news).toEqual({
      items: [{ kind: "refused", reasons: ["drunk", "noDiploma", "noMoney"] }],
      shownMs: 0,
    });

    const out = play(inside, none, INSIDE);
    expect(out.character.activity.kind).toBe("standing");
  });

  it("begins working on time in the first and last moment, and refuses when entering ends too late", () => {
    const first = enterSchool(gameAt("highSchool", at(MONDAY, 8, 0)));
    expect(first.character.activity).toEqual({
      kind: "working",
      job: "highSchool",
      elapsedMs: 0,
      durationMs: config.work.durationSeconds * 1000,
    });

    // Pressing enter takes 1 step (10 ms) + 100 entering steps (1000 ms) = 1010 ms.
    // Starting at 8980 ms ends at 9990 ms (still hour 8, open).
    const lastOnTime = enterSchool(gameAt("highSchool", at(MONDAY, 8, 8980)));
    expect(lastOnTime.time).toMatchObject({ day: MONDAY, hour: 8 });
    expect(lastOnTime.character.activity.kind).toBe("working");

    // Starting at 8990 ms ends at 10000 ms -> hour 9, elapsedMs 0 (closed).
    const tooLate = enterSchool(
      gameAt("college", at(MONDAY, 10, 8990), {
        diplomaSteps: config.highSchool.steps,
        moneyCents: config.college.priceCents,
      }),
    );
    expect(tooLate.time).toMatchObject({ day: MONDAY, hour: 11, elapsedMs: 0 });
    expect(tooLate.character.activity).toMatchObject({
      kind: "inside",
      place: "college",
      traded: false,
      refusal: "late",
    });
    expect(tooLate.player.moneyCents).toBe(config.college.priceCents);
    expect(tooLate.news.items).toEqual([
      { kind: "refused", reasons: ["late"] },
    ]);
  });

  it("checks alcohol when entering finishes, not when it starts", () => {
    const sobering: Config = {
      ...config,
      runDown: {
        fullFoodHours: 1e300,
        fullRestHours: 1e300,
        fullAlcoholHours: 10,
      },
    };
    // 1000 ms is 0.1 daytime hour -> alcohol drops by 1% from 10.5 to 9.5 (below aboveAlcohol 10).
    const state = gameAt(
      "highSchool",
      at(MONDAY, 8, 0),
      { alcohol: 10.5 },
      { kind: "standing" },
      sobering,
    );
    const entered = enterSchool(state, sobering);
    expect(entered.character.activity.kind).toBe("working");
  });

  it("charges the college price when working begins, and allows exact money", () => {
    const exact = gameAt("college", at(MONDAY, 10), {
      diplomaSteps: config.highSchool.steps,
      moneyCents: config.college.priceCents,
    });
    const working = goToSchool("college", exact, config);
    expect(working.character.activity).toEqual({
      kind: "working",
      job: "college",
      elapsedMs: 0,
      durationMs: config.work.durationSeconds * 1000,
    });
    expect(working.player.moneyCents).toBe(0);
  });
});

describe("finishing a day of learning", () => {
  it("takes full food and rest, skips to the end of the day from mid-hour, and raises diplomaSteps", () => {
    const runConfig: Config = {
      ...config,
      runDown: {
        fullFoodHours: 1e300,
        fullRestHours: 1e300,
        fullAlcoholHours: 20,
      },
    };
    // Begun at 8:30 (halfway through hour 8); 6.5 hours left until 15:00.
    const start = gameAt(
      "highSchool",
      at(MONDAY, 8, 5000),
      { food: 80, rest: 70, alcohol: 10, moneyCents: 300 },
      {
        kind: "working",
        job: "highSchool",
        elapsedMs: 0,
        durationMs: config.work.durationSeconds * 1000,
      },
      runConfig,
    );
    const after = play(
      start,
      { walk: "right", presses: new Set() },
      WORK,
      runConfig,
    );
    expect(after.time).toMatchObject(clock(MONDAY, 15, 0));
    expect(after.player.food).toBeCloseTo(80 - config.highSchool.food, 8);
    expect(after.player.rest).toBeCloseTo(70 - config.highSchool.rest, 8);
    expect(after.player.alcohol).toBe(0);
    expect(after.player.moneyCents).toBe(300);
    expect(after.player.diplomaSteps).toBe(1);
    expect(after.player.learned.onDay.highSchool).toBe(MONDAY);
    expect(after.news.items).toEqual([]);
    expect(after.character.activity.kind).toBe("walking");
  });

  it("tells learned on the last high school step and refuses high school afterwards", () => {
    const start = gameAt("highSchool", at(MONDAY, 8), {
      diplomaSteps: config.highSchool.steps - 1,
    });
    const after = attendDay(start, "highSchool", MONDAY);
    expect(after.player.diplomaSteps).toBe(config.highSchool.steps);
    expect(after.news).toEqual({
      items: [{ kind: "learned", school: "highSchool" }],
      shownMs: 0,
    });

    const nextDay = gameAt("highSchool", at(TUESDAY, 8), {
      diplomaSteps: after.player.diplomaSteps,
    });
    const refused = enterSchool(nextDay);
    expect(refused.character.activity.kind).toBe("inside");
    expect(refused.news.items).toEqual([
      { kind: "refused", reasons: ["hasDiploma"] },
    ]);
  });

  it("counts non-consecutive high school days towards the diploma", () => {
    let state = gameAt("highSchool", at(MONDAY, 8));
    state = attendDay(state, "highSchool", MONDAY);
    state = attendDay(state, "highSchool", WEDNESDAY);
    state = attendDay(state, "highSchool", MONDAY + 7);
    expect(state.player.diplomaSteps).toBe(3);
  });

  it("lets the player attend both schools on one day if the hours allow it", () => {
    const chained: Config = {
      ...config,
      highSchool: {
        ...config.highSchool,
        startsAt: 8,
        hours: 2,
        onTimeHours: 1,
        steps: 1,
      },
      college: {
        ...config.college,
        startsAt: 10,
        hours: 2,
        onTimeHours: 1,
      },
    };
    const start = gameAt(
      "highSchool",
      at(MONDAY, 8),
      {},
      { kind: "standing" },
      chained,
    );
    const graduated = attendDay(start, "highSchool", MONDAY, chained);
    expect(graduated.time).toMatchObject(clock(MONDAY, 10, 0));
    expect(graduated.player.diplomaSteps).toBe(1);

    const afterCollege = attendDay(graduated, "college", MONDAY, chained);
    expect(afterCollege.time).toMatchObject(clock(MONDAY, 12, 0));
    expect(afterCollege.player.learned).toEqual({
      onDay: { highSchool: MONDAY, college: MONDAY },
      collegeDays: 1,
    });
  });

  it("allows an irregular job on the same day as school", () => {
    const afterSchool = attendDay(
      gameAt("highSchool", at(MONDAY, 8)),
      "highSchool",
      MONDAY,
    );
    expect(afterSchool.time).toMatchObject(clock(MONDAY, 15, 0));
    const atPetrol: GameState = {
      ...afterSchool,
      character: {
        ...afterSchool.character,
        x: doorOf("petrol"),
        activity: { kind: "standing" },
      },
      player: { ...afterSchool.player, food: 90, rest: 90, haircutUntilDay: 5 },
    };
    const reading = play(play(atPetrol, enter), none, ENTER);
    expect(reading.character.activity).toEqual({
      kind: "reading",
      place: "petrol",
    });
    const working = play(reading, enter);
    expect(working.character.activity).toMatchObject({
      kind: "working",
      job: "washCars",
    });
    const done = play(working, none, WORK);
    expect(done.time).toMatchObject({ day: MONDAY, hour: 18 });
    expect(done.player.diplomaSteps).toBe(1);
    expect(done.player.jobsDone).toEqual({ day: MONDAY, jobs: ["washCars"] });
  });
});

describe("end of the game while learning", () => {
  it("ends during high school without raising diplomaSteps or telling learned", () => {
    const start = gameAt("highSchool", at(MONDAY, 8), {
      diplomaSteps: config.highSchool.steps - 1,
      food: config.highSchool.food / 2,
      rest: 90,
      alcohol: 0,
    });
    const working = enterSchool(start);
    const after = play(working, none, WORK);
    expect(isOver(after)).toBe(true);
    // Half of the time from 8:00 and 1010 ms, when it was in, to 15:00.
    expect(after.time).toMatchObject(clock(MONDAY, 11, 5505));
    expect(after.player.food).toBe(0);
    expect(after.player.diplomaSteps).toBe(config.highSchool.steps - 1);
    expect(after.player.learned.onDay.highSchool).toBe(0);
    expect(after.news.items).toEqual([]);
  });

  it("ends during college with the price paid, without a day, and without counting Friday's week", () => {
    const start = gameAt("college", at(FRIDAY, 10), {
      diplomaSteps: config.highSchool.steps,
      degreeSteps: 0,
      moneyCents: config.college.priceCents,
      food: config.college.food,
      rest: 90,
      alcohol: 0,
      learned: { onDay: { highSchool: 0, college: THURSDAY }, collegeDays: 4 },
    });
    const working = enterSchool(start);
    expect(working.player.moneyCents).toBe(0);

    // Food hits 0 right at 18:00; the game ends, so neither the day nor the week counts.
    const after = play(working, none, WORK);
    expect(isOver(after)).toBe(true);
    expect(after.time).toMatchObject(clock(FRIDAY, 18, 0));
    expect(after.player.moneyCents).toBe(0);
    expect(after.player.learned.collegeDays).toBe(4);
    expect(after.player.learned.onDay.college).toBe(THURSDAY);
    expect(after.player.degreeSteps).toBe(0);
    expect(after.news.items).toEqual([]);
  });
});

describe("college weeks, Friday and Monday 7 am", () => {
  function collegeStudent(
    player: Partial<PlayerState> = {},
    using = config,
  ): GameState {
    return gameAt(
      "college",
      at(MONDAY, using.college.startsAt),
      {
        diplomaSteps: using.highSchool.steps,
        moneyCents: 100000,
        ...player,
      },
      { kind: "standing" },
      using,
    );
  }

  /** Steps across the college end hour on Friday from 10 ms before it. */
  function passFridayEnd(state: GameState, using = config): GameState {
    const endHour = (using.college.startsAt + using.college.hours) % 24;
    const prevHour = (endHour + 23) % 24;
    const hourMs =
      (prevHour >= 7 && prevHour < 20
        ? using.time.daytimeHourSeconds
        : using.time.nightHourSeconds) * 1000;
    const before: GameState = {
      ...state,
      time: at(FRIDAY, prevHour, hourMs - STEP_MS),
      character: { ...state.character, activity: { kind: "standing" } },
      player: { ...state.player, food: 90, rest: 90, alcohol: 0 },
    };
    return play(before, none, 1, using);
  }

  it("counts a week with five days attended on Friday evening", () => {
    let state = collegeStudent();
    for (const day of [MONDAY, TUESDAY, WEDNESDAY, THURSDAY]) {
      state = attendDay(state, "college", day);
    }
    expect(state.player.learned.collegeDays).toBe(4);
    expect(state.player.degreeSteps).toBe(0);
    expect(state.news.items).toEqual([]);

    const afterFriday = attendDay(state, "college", FRIDAY);
    expect(afterFriday.time).toMatchObject(clock(FRIDAY, 18, 0));
    expect(afterFriday.player.learned.collegeDays).toBe(5);
    expect(afterFriday.player.degreeSteps).toBe(1);
    expect(afterFriday.news).toEqual({
      items: [{ kind: "week", counts: true }],
      shownMs: 0,
    });
  });

  it("counts a week begun on Tuesday (4 days) and rejects one begun on Wednesday (3 days)", () => {
    let fromTue = collegeStudent();
    for (const day of [TUESDAY, WEDNESDAY, THURSDAY, FRIDAY]) {
      fromTue = attendDay(fromTue, "college", day);
    }
    expect(fromTue.player.degreeSteps).toBe(1);
    expect(fromTue.news.items).toEqual([{ kind: "week", counts: true }]);

    let fromWed = collegeStudent();
    for (const day of [WEDNESDAY, THURSDAY, FRIDAY]) {
      fromWed = attendDay(fromWed, "college", day);
    }
    expect(fromWed.player.degreeSteps).toBe(0);
    expect(fromWed.news.items).toEqual([{ kind: "week", counts: false }]);
  });

  it("evaluates on Friday evening when Friday is missed, with 4, 3 and 0 days", () => {
    const four = passFridayEnd(
      collegeStudent({
        learned: {
          onDay: { highSchool: 0, college: THURSDAY },
          collegeDays: 4,
        },
      }),
    );
    expect(four.player.degreeSteps).toBe(1);
    expect(four.news.items).toEqual([{ kind: "week", counts: true }]);

    const three = passFridayEnd(
      collegeStudent({
        learned: {
          onDay: { highSchool: 0, college: WEDNESDAY },
          collegeDays: 3,
        },
      }),
    );
    expect(three.player.degreeSteps).toBe(0);
    expect(three.news.items).toEqual([{ kind: "week", counts: false }]);

    const zero = passFridayEnd(collegeStudent());
    expect(zero.player.degreeSteps).toBe(0);
    expect(zero.news.items).toEqual([]);
  });

  it("follows configured college.missedDays", () => {
    const strict: Config = {
      ...config,
      college: { ...config.college, missedDays: 0 },
    };
    const four = passFridayEnd(
      collegeStudent(
        {
          learned: {
            onDay: { highSchool: 0, college: THURSDAY },
            collegeDays: 4,
          },
        },
        strict,
      ),
      strict,
    );
    expect(four.player.degreeSteps).toBe(0);
    expect(four.news.items).toEqual([{ kind: "week", counts: false }]);

    const lenient: Config = {
      ...config,
      college: { ...config.college, missedDays: 4 },
    };
    const one = attendDay(
      collegeStudent({}, lenient),
      "college",
      FRIDAY,
      lenient,
    );
    expect(one.player.degreeSteps).toBe(1);
    expect(one.news.items).toEqual([{ kind: "week", counts: true }]);
  });

  it("tells week then learned when the last college week reaches the degree, and never again", () => {
    const lastWeek = collegeStudent({
      degreeSteps: config.college.steps - 1,
      learned: { onDay: { highSchool: 0, college: THURSDAY }, collegeDays: 4 },
    });
    const graduated = passFridayEnd(lastWeek);
    expect(graduated.player.degreeSteps).toBe(config.college.steps);
    expect(graduated.news.items).toEqual([
      { kind: "week", counts: true },
      { kind: "learned", school: "college" },
    ]);

    // Calling passSchoolHour when the player already has the degree neither raises steps nor tells learned.
    const already: GameState = {
      ...graduated,
      time: at(FRIDAY, 18),
      news: { items: [], shownMs: 0 },
    };
    const repeated = passSchoolHour(already, config);
    expect(repeated.player.degreeSteps).toBe(config.college.steps);
    expect(repeated.news.items).toEqual([{ kind: "week", counts: true }]);
  });

  it("evaluates on Friday after midnight when the college day ends past midnight", () => {
    const nightCollege: Config = {
      ...config,
      college: { ...config.college, startsAt: 20, hours: 6 },
    };
    // 2 am on day 5 is still Friday (7 am to 7 am).
    const student = collegeStudent(
      {
        learned: {
          onDay: { highSchool: 0, college: THURSDAY },
          collegeDays: 4,
        },
      },
      nightCollege,
    );
    const thuTwoAm = passSchoolHour(
      { ...student, time: at(THURSDAY, 2) },
      nightCollege,
    );
    expect(thuTwoAm.player.degreeSteps).toBe(0);

    const friTwoAm = passFridayEnd(student, nightCollege);
    expect(friTwoAm.time).toMatchObject(clock(FRIDAY, 2, 0));
    expect(friTwoAm.player.degreeSteps).toBe(1);
    expect(friTwoAm.news.items).toEqual([{ kind: "week", counts: true }]);

    const satTwoAm = passSchoolHour(
      { ...student, time: at(SATURDAY, 2) },
      nightCollege,
    );
    expect(satTwoAm.player.degreeSteps).toBe(0);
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
  ])("counts on Friday during $kind and never twice", (activity) => {
    const before: GameState = {
      ...collegeStudent({
        learned: {
          onDay: { highSchool: 0, college: THURSDAY },
          collegeDays: 4,
        },
      }),
      time: at(FRIDAY, 17, 9990),
      character: { x: doorOf("petrol"), facing: "right", activity },
    };
    const atSix = play(before, none, 1);
    expect(atSix.time).toMatchObject({ day: FRIDAY, hour: 18, elapsedMs: 0 });
    expect(atSix.player.degreeSteps).toBe(1);
    expect(atSix.news.items).toEqual([{ kind: "week", counts: true }]);

    // Another hour passes without counting a second time.
    const later = play(atSix, none, 1000);
    expect(later.player.degreeSteps).toBe(1);
  });

  it("counts on Friday while working an irregular job across 6 pm, and never twice", () => {
    const working: GameState = {
      ...collegeStudent({
        learned: {
          onDay: { highSchool: 0, college: THURSDAY },
          collegeDays: 4,
        },
      }),
      time: at(FRIDAY, 16, 0),
      character: {
        x: doorOf("petrol"),
        facing: "right",
        activity: {
          kind: "working",
          job: "washCars",
          elapsedMs: 0,
          durationMs: config.work.durationSeconds * 1000,
        },
      },
    };
    const after = play(working, none, WORK);
    expect(after.time).toMatchObject(clock(FRIDAY, 19, 0));
    expect(after.player.degreeSteps).toBe(1);
    expect(after.news.items).toEqual([{ kind: "week", counts: true }]);
    expect(play(after, none, 1000).player.degreeSteps).toBe(1);
  });

  it("counts on Friday while sleeping across the college end hour", () => {
    const eveningCollege: Config = {
      ...config,
      college: { ...config.college, startsAt: 14, hours: 8 },
    };
    const sleeping: GameState = {
      ...collegeStudent(
        {
          learned: {
            onDay: { highSchool: 0, college: THURSDAY },
            collegeDays: 4,
          },
        },
        eveningCollege,
      ),
      time: at(FRIDAY, 20, 0),
      character: {
        x: doorOf("hostel"),
        facing: "right",
        activity: {
          kind: "sleeping",
          elapsedMs: 0,
          durationMs: config.sleep.durationSeconds * 1000,
          restPerHour: 5,
        },
      },
    };
    const awake = play(sleeping, none, SLEEP, eveningCollege);
    expect(awake.time).toMatchObject(clock(SATURDAY, 7, 0));
    expect(awake.player.degreeSteps).toBe(1);
    expect(awake.news).toEqual({
      items: [{ kind: "week", counts: true }],
      shownMs: 0,
    });
  });

  it("resets collegeDays on Monday at 7 am on the street, in sleep and across work, not on other days", () => {
    const withDays = (day: number, hour: number, elapsedMs: number) => ({
      ...collegeStudent({
        learned: {
          onDay: { highSchool: 0, college: WEDNESDAY },
          collegeDays: 3,
        },
      }),
      time: at(day, hour, elapsedMs),
    });

    // Saturday and Sunday mornings keep collegeDays.
    expect(
      play(withDays(FRIDAY, 6, 3990), none, 1).player.learned.collegeDays,
    ).toBe(3);
    expect(
      play(withDays(SATURDAY, 6, 3990), none, 1).player.learned.collegeDays,
    ).toBe(3);
    // Monday morning resets it.
    const mondayStreet = play(withDays(SUNDAY, 6, 3990), none, 1);
    expect(mondayStreet.time).toMatchObject(clock(MONDAY + 7, 7, 0));
    expect(mondayStreet.player.learned.collegeDays).toBe(0);

    // Sleeping over Monday 7 am resets it.
    const sleeping: GameState = {
      ...withDays(SUNDAY, 22, 0),
      character: {
        x: doorOf("hostel"),
        facing: "right",
        activity: {
          kind: "sleeping",
          elapsedMs: 0,
          durationMs: config.sleep.durationSeconds * 1000,
          restPerHour: 5,
        },
      },
    };
    const mondayAwake = play(sleeping, none, SLEEP);
    expect(mondayAwake.time).toMatchObject(clock(MONDAY + 7, 7, 0));
    expect(mondayAwake.player.learned.collegeDays).toBe(0);

    // Working over Monday 7 am resets it.
    const overnight: Config = {
      ...config,
      washCars: { ...config.washCars, opensAt: 22, closesAt: 6, hours: 10 },
    };
    const working: GameState = {
      ...collegeStudent(
        {
          learned: {
            onDay: { highSchool: 0, college: WEDNESDAY },
            collegeDays: 3,
          },
        },
        overnight,
      ),
      time: at(SUNDAY, 23, 0),
      character: {
        x: doorOf("petrol"),
        facing: "right",
        activity: {
          kind: "working",
          job: "washCars",
          elapsedMs: 0,
          durationMs: overnight.work.durationSeconds * 1000,
        },
      },
    };
    const mondayAfterWork = play(working, none, WORK, overnight);
    expect(mondayAfterWork.time).toMatchObject(clock(MONDAY + 7, 9, 0));
    expect(mondayAfterWork.player.learned.collegeDays).toBe(0);
  });

  it("does not add up college days across two weeks", () => {
    let state = collegeStudent();
    state = attendDay(state, "college", MONDAY);
    state = attendDay(state, "college", TUESDAY);
    state = passFridayEnd(state);
    expect(state.player.degreeSteps).toBe(0);
    expect(state.news.items).toEqual([{ kind: "week", counts: false }]);

    // Monday 7 am of week 2 clears collegeDays.
    const week2 = play(
      {
        ...state,
        time: at(SUNDAY, 6, 3990),
        news: { items: [], shownMs: 0 },
      },
      none,
      1,
    );
    expect(week2.player.learned.collegeDays).toBe(0);

    let afterTwo = attendDay(week2, "college", MONDAY + 7);
    afterTwo = attendDay(afterTwo, "college", TUESDAY + 7);
    expect(afterTwo.player.learned.collegeDays).toBe(2);
    const week2Friday = play(
      {
        ...afterTwo,
        time: at(FRIDAY + 7, 17, 9990),
        character: { ...afterTwo.character, activity: { kind: "standing" } },
        player: { ...afterTwo.player, food: 90, rest: 90 },
      },
      none,
      1,
    );
    expect(week2Friday.player.degreeSteps).toBe(0);
    expect(week2Friday.news.items).toEqual([{ kind: "week", counts: false }]);
  });
});
