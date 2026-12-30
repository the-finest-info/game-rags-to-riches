import { describe, expect, it } from "vitest";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { NO_CAREER } from "./career";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import { LINE_LENGTH, START_X } from "./map";

const left: Actions = { walk: "left", presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const none: Actions = { walk: null, presses: new Set() };

function play(state: GameState, actions: Actions, ms: number): GameState {
  const random = seededRandom();
  for (let time = 0; time < ms; time += STEP_MS) {
    state = step(state, actions, config, random);
  }
  return state;
}

describe("startGame", () => {
  it("lets the character stand in South City, facing right", () => {
    expect(startGame(config, seededRandom()).character).toEqual({
      x: START_X,
      facing: "right",
      activity: { kind: "standing" },
    });
  });
});

describe("startGame with the start values", () => {
  it("gives the player what the configuration says", () => {
    const { haircutDays, ...belongings } = config.start;
    expect(startGame(config, seededRandom()).player).toEqual({
      ...belongings,
      haircutUntilDay: 1 + haircutDays,
      roomUntilDay: {},
      jobsDone: { day: 1, jobs: [] },
      learned: { onDay: { highSchool: 0, college: 0 }, collegeDays: 0 },
      career: NO_CAREER,
    });
  });

  it("begins on day 1 at 7 am", () => {
    expect(startGame(config, seededRandom()).time).toMatchObject({
      day: 1,
      hour: 7,
    });
  });
});

describe("step", () => {
  it("walks at the configured speed", () => {
    expect(
      play(startGame(config, seededRandom()), right, 1000).character.x,
    ).toBeCloseTo(START_X + 50);
    expect(
      play(startGame(config, seededRandom()), left, 1000).character.x,
    ).toBeCloseTo(START_X - 50);
  });

  it("walks at full speed in the first step", () => {
    const { character } = step(
      startGame(config, seededRandom()),
      right,
      config,
      seededRandom(),
    );
    expect(character.x).toBeCloseTo(START_X + 0.5);
    expect(character.activity).toEqual({ kind: "walking" });
  });

  it("turns and walks at full speed after a change of direction", () => {
    const before = play(startGame(config, seededRandom()), right, 500);
    const after = step(before, left, config, seededRandom());
    expect(after.character.x).toBeCloseTo(before.character.x - 0.5);
    expect(after.character.facing).toBe("left");
  });

  it("stops at once and keeps facing the same way", () => {
    const walked = play(startGame(config, seededRandom()), left, 500);
    const { character } = step(walked, none, config, seededRandom());
    expect(character).toEqual({
      x: walked.character.x,
      facing: "left",
      activity: { kind: "standing" },
    });
  });

  it("stays on the line when walking across its end", () => {
    const start = startGame(config, seededRandom());
    const atEnd: GameState = {
      ...start,
      character: { ...start.character, x: LINE_LENGTH - 0.25 },
    };
    const across = step(atEnd, right, config, seededRandom());
    expect(across.character.x).toBeCloseTo(0.25);
    expect(step(across, left, config, seededRandom()).character.x).toBeCloseTo(
      LINE_LENGTH - 0.25,
    );
  });

  it("leaves its input unchanged", () => {
    const state = startGame(config, seededRandom());
    const copy = structuredClone(state);
    step(state, right, config, seededRandom());
    expect(state).toEqual(copy);
  });

  it("gives the same state for the same start and actions", () => {
    const game = () =>
      play(play(startGame(config, seededRandom()), right, 700), left, 330);
    expect(game()).toEqual(game());
  });

  it("lets the clock go on while the character walks and while it stands", () => {
    const { daytimeHourSeconds } = config.time;
    for (const actions of [none, left]) {
      const { time } = play(
        startGame(config, seededRandom()),
        actions,
        daytimeHourSeconds * 1000,
      );
      expect(time.hour).toBe(8);
    }
  });

  it("walks as fast at night as in the daytime", () => {
    const start = startGame(config, seededRandom());
    const night: GameState = { ...start, time: { ...start.time, hour: 22 } };
    expect(play(night, right, 1000).character.x).toBe(
      play(start, right, 1000).character.x,
    );
  });

  it("plays a whole day in the sum of its hours, each time the same", () => {
    const { daytimeHourSeconds, nightHourSeconds } = config.time;
    const half = ((13 * daytimeHourSeconds + 11 * nightHourSeconds) * 1000) / 2;
    const day = () =>
      play(play(startGame(config, seededRandom()), right, half), none, half);
    const first = day();
    expect(first.time).toEqual({
      day: 2,
      hour: 7,
      elapsedMs: 0,
      playedMs: 2 * half,
    });
    expect(first.player).toEqual(startGame(config, seededRandom()).player);
    expect(day()).toEqual(first);
  });
});
