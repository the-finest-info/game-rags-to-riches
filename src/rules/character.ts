import type { Config } from "../config/config";
import type { Actions, GameState } from "./game";
import { handOver, itemWithinReach } from "./items";
import { START_X, wrap } from "./map";

export type Direction = "left" | "right";

export interface PickingUp {
  readonly kind: "pickingUp";
  readonly elapsedMs: number;
  readonly durationMs: number;
  /** Null as soon as the item is handed over. */
  readonly itemId: number | null;
}

export interface CharacterState {
  /** Middle of the character, with fractions. */
  readonly x: number;
  readonly facing: Direction;
  readonly activity:
    { readonly kind: "standing" } | { readonly kind: "walking" } | PickingUp;
}

export function startCharacter(): CharacterState {
  return { x: START_X, facing: "right", activity: { kind: "standing" } };
}

function walkOrStand(
  { x, facing }: CharacterState,
  walk: Direction | null,
  config: Config,
  stepMs: number,
): CharacterState {
  if (walk === null) {
    return { x, facing, activity: { kind: "standing" } };
  }
  const way = (config.walking.speedPixelsPerSecond * stepMs) / 1000;
  return {
    x: wrap(x + (walk === "right" ? way : -way)),
    facing: walk,
    activity: { kind: "walking" },
  };
}

export function stepCharacter(
  state: GameState,
  actions: Actions,
  config: Config,
  stepMs: number,
): GameState {
  const { character } = state;
  const { activity } = character;
  const goOn = (from: GameState): GameState => ({
    ...from,
    character: walkOrStand(character, actions.walk, config, stepMs),
  });

  if (activity.kind === "pickingUp") {
    const { durationMs } = activity;
    const elapsedMs = activity.elapsedMs + stepMs;
    let { itemId } = activity;
    let next = state;
    // Before the end is checked, because half and end can fall into one step.
    if (itemId !== null && elapsedMs >= durationMs / 2) {
      next = handOver(next, itemId, config);
      itemId = null;
    }
    if (elapsedMs >= durationMs) {
      return goOn(next);
    }
    return {
      ...next,
      character: { ...character, activity: { ...activity, elapsedMs, itemId } },
    };
  }

  const item = actions.presses.has("pickUp")
    ? itemWithinReach(state, config)
    : undefined;
  if (item) {
    const pickingUp: PickingUp = {
      kind: "pickingUp",
      elapsedMs: 0,
      durationMs: config.pickUp.durationSeconds * 1000,
      itemId: item.id,
    };
    return { ...state, character: { ...character, activity: pickingUp } };
  }
  return goOn(state);
}
