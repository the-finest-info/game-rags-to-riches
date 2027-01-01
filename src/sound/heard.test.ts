import { describe, expect, it } from "vitest";
import type { CharacterState } from "../rules/character";
import { type GameState, startGame } from "../rules/game";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { loopsOf, soundsBetween } from "./heard";

function baseState(): GameState {
  return startGame(config, seededRandom());
}

function withActivity(
  state: GameState,
  activity: CharacterState["activity"],
): GameState {
  return { ...state, character: { ...state.character, activity } };
}

function lostState(state: GameState): GameState {
  return {
    ...state,
    player: { ...state.player, food: 0, alcohol: 0 },
  };
}

function wonState(state: GameState): GameState {
  return {
    ...state,
    player: { ...state.player, moneyCents: config.goal.moneyCents },
  };
}

describe("loopsOf (US-12.1)", () => {
  it("has steps at share 1 while walking", () => {
    const walking = withActivity(baseState(), { kind: "walking" });
    expect(loopsOf(walking, config)).toEqual(new Map([["steps", 1]]));
  });

  it("has no steps when not walking", () => {
    const activities: readonly CharacterState["activity"][] = [
      { kind: "standing" },
      { kind: "pickingUp", itemId: 1, elapsedMs: 0, durationMs: 600 },
      { kind: "entering", elapsedMs: 0, durationMs: 1000, place: "foodShop" },
      {
        kind: "inside",
        elapsedMs: 0,
        durationMs: 2000,
        place: "foodShop",
        traded: false,
        refusal: null,
      },
      { kind: "boarding", elapsedMs: 0, durationMs: 1000, to: "West City" },
      { kind: "riding", elapsedMs: 0, durationMs: 1500, to: "West City" },
      { kind: "buying", elapsedMs: 0, durationMs: 1000 },
      { kind: "sleeping", elapsedMs: 0, durationMs: 2000, restPerHour: 5 },
      { kind: "reading", place: "petrol" },
      { kind: "working", job: "packer", elapsedMs: 0, durationMs: 2000 },
      { kind: "banking", amount: 5, walk: null },
      { kind: "jailed", elapsedMs: 0, durationMs: 5000 },
    ];
    for (const activity of activities) {
      expect(loopsOf(withActivity(baseState(), activity), config).size).toBe(0);
    }
  });

  it("is empty once the game has ended, even if walking", () => {
    const walking = withActivity(baseState(), { kind: "walking" });
    expect(loopsOf(lostState(walking), config).size).toBe(0);
    expect(loopsOf(wonState(walking), config).size).toBe(0);
  });
});

describe("soundsBetween (US-12.1)", () => {
  it("is empty without a state before, or if the state before had already ended", () => {
    const start = baseState();
    expect(soundsBetween(null, start, config)).toEqual([]);
    expect(soundsBetween(null, lostState(start), config)).toEqual([]);
    expect(soundsBetween(null, wonState(start), config)).toEqual([]);

    expect(soundsBetween(lostState(start), lostState(start), config)).toEqual(
      [],
    );
    expect(soundsBetween(wonState(start), wonState(start), config)).toEqual([]);
    // New game started after an ended game.
    expect(soundsBetween(lostState(start), start, config)).toEqual([]);
    expect(soundsBetween(wonState(start), start, config)).toEqual([]);
  });

  it("plays game-over when the game is lost in this step and not when still alive", () => {
    const before = baseState();
    expect(soundsBetween(before, lostState(before), config)).toEqual([
      "game-over",
    ]);

    const lostByRest: GameState = {
      ...before,
      player: { ...before.player, rest: 0, alcohol: 0 },
    };
    expect(soundsBetween(before, lostByRest, config)).toEqual(["game-over"]);

    // Alcohol still keeps the character alive.
    const aliveWithAlcohol: GameState = {
      ...before,
      player: { ...before.player, food: 0, alcohol: 1 },
    };
    expect(soundsBetween(before, aliveWithAlcohol, config)).toEqual([]);
  });

  it("plays fanfare when the goal is reached and not one cent below", () => {
    const before = baseState();
    expect(soundsBetween(before, wonState(before), config)).toEqual([
      "fanfare",
    ]);

    const almostWon: GameState = {
      ...before,
      player: { ...before.player, moneyCents: config.goal.moneyCents - 1 },
    };
    expect(soundsBetween(before, almostWon, config)).toEqual([]);
  });
});
