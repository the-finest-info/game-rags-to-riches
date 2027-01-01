import type { SoundName } from "../assets/sounds";
import type { Config } from "../config/config";
import type { GameState } from "../rules/game";
import { hasEnded, isWon } from "../rules/survival";

/** The loops that are heard in a state, each with the share of its loudness, above 0 to 1 (TS-13.2). */
export function loopsOf(
  state: GameState,
  config: Config,
): ReadonlyMap<SoundName, number> {
  const loops = new Map<SoundName, number>();
  if (hasEnded(state, config)) {
    return loops;
  }
  if (state.character.activity.kind === "walking") {
    loops.set("steps", 1);
  }
  return loops;
}

/** The single sounds that a step makes. */
export function soundsBetween(
  before: GameState | null,
  after: GameState,
  config: Config,
): readonly SoundName[] {
  if (!before || hasEnded(before, config) || !hasEnded(after, config)) {
    return [];
  }
  return [isWon(after, config) ? "fanfare" : "game-over"];
}
