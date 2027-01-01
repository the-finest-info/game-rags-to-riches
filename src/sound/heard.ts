import type { SoundName } from "../assets/sounds";
import type { Config } from "../config/config";
import type { GameState } from "../rules/game";

/** The loops that are heard in a state, each with the share of its loudness, above 0 to 1 (TS-13.2). */
export function loopsOf(
  state: GameState,
  config: Config,
): ReadonlyMap<SoundName, number> {
  void [state, config];
  throw new Error("not yet written");
}

/** The single sounds that a step makes. */
export function soundsBetween(
  before: GameState | null,
  after: GameState,
  config: Config,
): readonly SoundName[] {
  void [before, after, config];
  throw new Error("not yet written");
}
