import type { Config } from "../config/config";
import { START_X, wrap } from "./map";

export type Direction = "left" | "right";

export interface CharacterState {
  /** Middle of the character, with fractions. */
  readonly x: number;
  readonly facing: Direction;
  readonly activity:
    { readonly kind: "standing" } | { readonly kind: "walking" };
}

export function startCharacter(): CharacterState {
  return { x: START_X, facing: "right", activity: { kind: "standing" } };
}

export function stepCharacter(
  character: CharacterState,
  walk: Direction | null,
  config: Config,
  stepMs: number,
): CharacterState {
  if (walk === null) {
    return { ...character, activity: { kind: "standing" } };
  }
  const way = (config.walking.speedPixelsPerSecond * stepMs) / 1000;
  return {
    x: wrap(character.x + (walk === "right" ? way : -way)),
    facing: walk,
    activity: { kind: "walking" },
  };
}
