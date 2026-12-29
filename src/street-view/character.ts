import type { Config } from "../config/config";
import type { CharacterState } from "../rules/character";
import type { GameState } from "../rules/game";
import { isDrunk } from "../rules/survival";
import { hasHaircut } from "../rules/trades";
import type { Palette } from "./palette";
import { drawSprite, type Fill, type Sprite } from "./sprite";

/** The pictures of the character, facing right; made for this project. */
const COLOURS: Sprite["colours"] = {
  k: "hair",
  l: "hair",
  h: "hair",
  c: "cap",
  s: "skin",
  r: "scarf",
  o: "coat",
  d: "coatShade",
  t: "trousers",
  b: "boots",
};
/** Long hair (l) and beard (h) are off. */
const SHAVEN_COLOURS: typeof COLOURS = { ...COLOURS, l: undefined, h: "skin" };

const BODY = [
  ".....cccccc.....",
  "....cccccccc....",
  "....cccccccccc..",
  "....kksssssss...",
  "....lksssksss...",
  "....lhssssssss..",
  "....lhhssssss...",
  ".....hhhsshh....",
  ".....llhhhhl....",
  "....rrrrrrrr....",
  "...rrrrrrrr.....",
  "..drrooooooo....",
  "..dooooooooo....",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddooooo...",
  "..doooddddooo...",
  "..dooooossooo...",
  "..dooooossooo...",
  "..doooooooooo...",
  "..dddddddddoo...",
];

const LEGS_TOGETHER = [
  "....tttttttt....",
  ".....tttttt.....",
  ".....tttttt.....",
  ".....tttttt.....",
  ".....tttttt.....",
  ".....tttttt.....",
  ".....bbbbbb.....",
  ".....bbbbbbbb...",
];

const LEGS_APART = [
  "....tttttttt....",
  "...tttt.tttt....",
  "...ttt...ttt....",
  "..tttt...tttt...",
  "..ttt.....ttt...",
  ".bbtt.....ttt...",
  ".bbb......bbb...",
  "..bb......bbbbb.",
];

/** On the way down and up again. */
const HALF_BENT = [
  "............cccccc......",
  "...........cccccccc.....",
  "...........kkssscccc....",
  "...........lksskss......",
  "...........lhhssssss....",
  "...........lhhhsshh.....",
  "..........rrrhhhhh......",
  ".........rrrrrrr........",
  ".......oooooooooo.......",
  "......ooooooooooo.......",
  "......dooooddoooo.......",
  "......dooooodooooo......",
  "......doooooddoooo......",
  "......dooooooddooo......",
  "......doooooooddoo......",
  "......doooooooossoo.....",
  "......dooooooo.ss.......",
  "......ddddddddd.........",
  "........tttttt..........",
  "........tttttt..........",
  "........tttttt..........",
  "........tttttt..........",
  "........tttttt..........",
  "........tttttt..........",
  "........bbbbbb..........",
  "........bbbbbbbb........",
];

const BENT = [
  ".......ooooooo..........",
  "......oooooooooo........",
  "......doooooooooorr.....",
  "......dooooooooooorrcc..",
  "......dooooooooooorlccc.",
  "......dooooooooooo.lkccc",
  "......ddooooooooo..hsscc",
  ".......dddddddddo..hssss",
  "........tttttt.ddo..sss.",
  "........tttttt..do......",
  "........tttttt..do......",
  "........tttttt..do......",
  "........tttttt..do......",
  "........tttttt..do......",
  "........tttttt..do......",
  "........tttttt..do......",
  "........bbbbbb..ss......",
  "........bbbbbbbbss......",
];

/** From behind, the same from both sides. */
const BACK = [
  ".....cccccc.....",
  "....cccccccc....",
  "....cccccccc....",
  "....cccccccc....",
  "....kkkkkkkk....",
  "....lkkkkkkl....",
  "....lhhhhhhl....",
  ".....hhhhhh.....",
  ".....hhhhhh.....",
  "....rrrrrrrr....",
  "....rrrrrrrr....",
  "...oooooooooo...",
  "..oooooooooooo..",
  ...Array<string>(10).fill("..odoooooooodo.."),
  "..sdoooddooods..",
  "..sdoooddooods..",
  "...doooddoood...",
  "...dddddddddd...",
];

const BACK_LEGS = [
  "....tttttttt....",
  "....ttt..ttt....",
  "....ttt..ttt....",
  "....ttt..ttt....",
  "....ttt..ttt....",
  "....ttt..ttt....",
  "....bbb..bbb....",
  "....bbb..bbb....",
];

/** Way in pixels after which the legs change. */
const STRIDE = 8;

function characterPicture({ x, activity }: CharacterState): readonly string[] {
  if (activity.kind === "pickingUp") {
    const done = activity.elapsedMs / activity.durationMs;
    return done >= 0.25 && done < 0.75 ? BENT : HALF_BENT;
  }
  if (
    activity.kind === "entering" ||
    activity.kind === "boarding" ||
    activity.kind === "buying"
  ) {
    return [...BACK, ...BACK_LEGS];
  }
  const apart = activity.kind === "walking" && Math.floor(x / STRIDE) % 2 === 0;
  return [...BODY, ...(apart ? LEGS_APART : LEGS_TOGETHER)];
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
  fill: Fill,
  state: GameState,
  config: Config,
  palette: Palette,
  x: number,
  y: number,
): void {
  const { character } = state;
  const sprite = {
    rows: characterPicture(character),
    colours: hasHaircut(state) ? SHAVEN_COLOURS : COLOURS,
  };
  const isMirrored = character.facing === "left";
  const lean = leanOf(state, config);
  drawSprite(fill, sprite, palette, x, y, isMirrored, lean);
}
