import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import { LINE_LENGTH, START_X } from "./map";

const config: Config = { walking: { speedPixelsPerSecond: 50 } };
const left: Actions = { walk: "left" };
const right: Actions = { walk: "right" };
const none: Actions = { walk: null };

function play(state: GameState, actions: Actions, ms: number): GameState {
  for (let time = 0; time < ms; time += STEP_MS) {
    state = step(state, actions, config);
  }
  return state;
}

describe("startGame", () => {
  it("lets the character stand in South City, facing right", () => {
    expect(startGame().character).toEqual({
      x: START_X,
      facing: "right",
      activity: { kind: "standing" },
    });
  });
});

describe("step", () => {
  it("walks at the configured speed", () => {
    expect(play(startGame(), right, 1000).character.x).toBeCloseTo(
      START_X + 50,
    );
    expect(play(startGame(), left, 1000).character.x).toBeCloseTo(START_X - 50);
  });

  it("walks at full speed in the first step", () => {
    const { character } = step(startGame(), right, config);
    expect(character.x).toBeCloseTo(START_X + 0.5);
    expect(character.activity).toEqual({ kind: "walking" });
  });

  it("turns and walks at full speed after a change of direction", () => {
    const before = play(startGame(), right, 500);
    const after = step(before, left, config);
    expect(after.character.x).toBeCloseTo(before.character.x - 0.5);
    expect(after.character.facing).toBe("left");
  });

  it("stops at once and keeps facing the same way", () => {
    const walked = play(startGame(), left, 500);
    const { character } = step(walked, none, config);
    expect(character).toEqual({
      x: walked.character.x,
      facing: "left",
      activity: { kind: "standing" },
    });
  });

  it("stays on the line when walking across its end", () => {
    const start = startGame();
    const atEnd: GameState = {
      ...start,
      character: { ...start.character, x: LINE_LENGTH - 0.25 },
    };
    const across = step(atEnd, right, config);
    expect(across.character.x).toBeCloseTo(0.25);
    expect(step(across, left, config).character.x).toBeCloseTo(
      LINE_LENGTH - 0.25,
    );
  });

  it("leaves its input unchanged", () => {
    const state = startGame();
    const copy = structuredClone(state);
    step(state, right, config);
    expect(state).toEqual(copy);
  });

  it("gives the same state for the same start and actions", () => {
    const game = () => play(play(startGame(), right, 700), left, 330);
    expect(game()).toEqual(game());
  });
});
