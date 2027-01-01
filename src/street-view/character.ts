import type { Config } from "../config/config";
import type { CharacterState } from "../rules/character";
import type { GameState } from "../rules/game";
import { isDrunk } from "../rules/survival";
import { hasHaircut } from "../rules/trades";
import { frameAt, type Layer, type Stage } from "./figure";
import { standOn } from "./surface";

const STANDING = ["character/body", "character/hair"] as const;
const WALKING = ["character/walk", "character/walk-hair"] as const;

/** The position of the character, a column of the sheets STANDING. */
function positionOf({ activity }: CharacterState): string {
  switch (activity.kind) {
    case "pickingUp": {
      const done = activity.elapsedMs / activity.durationMs;
      return done >= 0.25 && done < 0.75 ? "bent" : "halfBent";
    }
    case "entering":
    case "boarding":
    case "buying":
      return "back";
    default:
      return "stand";
  }
}

/** How far the head of a drunk character is off its feet, in pixels. */
const SWAY = 2;
const STAGGER = 4;
/** Time after which it leans to the other side. */
const SWAY_MS = 400;

function leanOf(
  { time, character, player }: GameState,
  config: Config,
): number {
  if (!isDrunk(player, config)) {
    return 0;
  }
  const far = character.activity.kind === "walking" ? STAGGER : SWAY;
  return Math.floor(time.playedMs / SWAY_MS) % 2 === 0 ? far : -far;
}

/** Draws the character with its middle at x and its feet above y. */
export function drawCharacter(
  { surface, artwork, figures, isDay }: Stage,
  state: GameState,
  config: Config,
  x: number,
  y: number,
): void {
  const { character } = state;
  const isWalking = character.activity.kind === "walking";
  const [body, hair] = isWalking ? WALKING : STANDING;
  const layers: readonly Layer[] = [
    { sheet: body, row: 0 },
    { sheet: hair, row: hasHaircut(state) ? "shaven" : "unkempt" },
  ];
  const picture = figures.picture(layers, {
    frame: isWalking
      ? frameAt(artwork, WALKING, character.x)
      : positionOf(character),
    isMirrored: character.facing === "left",
    tallerPixels: 0,
    lean: leanOf(state, config),
    isDay,
  });
  standOn(surface, picture, x, y);
}
