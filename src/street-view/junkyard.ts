import type { CharacterState } from "../rules/character";
import type { Palette } from "./palette";
import { GROUND_Y } from "./parts";
import { drawSprite, type Fill, type Sprite } from "./sprite";

const FENCE_Y = GROUND_Y - 50;
/** Where the dog looks over the fence, from the left end of the junkyard. */
const DOG_X = 226;
/** The dog opens and shuts its mouth in this time. */
const BARK_MS = 400;

const COLOURS: Sprite["colours"] = { g: "dog", b: "bone" };

/** The pictures of the dog, which looks towards the gate; made for this project. */
const HEAD = [
  "......gg....gg....................",
  ".....gggg..gggg...................",
  ".....gggg..gggg...................",
  ".....ggggggggggg..................",
  "....ggggggggggggg.................",
  "...gggggggggggggggg...............",
  "...gggggggg..gggggg...............",
  "...gggggggg..ggggggggggg..........",
  "...ggggggggggggggggggggggggg......",
  "...gggggggggggggggggggggggggg.....",
  "...gggggggggggggggggggggggggg.....",
];

const MOUTH_SHUT = [
  "...gggggggggggggg.................",
  "...gggggggggggggggggggggggg.......",
  "....gggggggggggggggggggggg........",
  "....ggggggggggggggggg.............",
  "....ggggggggggggggg...............",
];

const MOUTH_OPEN = [
  "...ggggggggggggggg...g..g.g.......",
  "...gggggggggggggg.................",
  "...ggggggggggggggg................",
  "...gggggggggggggggggg.g..g........",
  "....gggggggggggggggggggggg........",
];

const MOUTH_WITH_BONE = [
  "...ggggggggggggggggbb......bb.....",
  "...gggggggggggggggbbbbbbbbbbbb....",
  "...ggggggggggggggggbb......bb.....",
  "....gggggggggggggggggggggg........",
  "....ggggggggggggggggg.............",
];

const NECK = [
  "...ggggggggggggggg................",
  "...gggggggggggggggg...............",
  "..gggggggggggggggggg..............",
  "..ggggggggggggggggggg.............",
];

/** The mouth of the dog while the character visits the junkyard; there is no dog otherwise. */
function mouthDuring(
  activity: CharacterState["activity"],
): readonly string[] | undefined {
  if (
    (activity.kind !== "entering" && activity.kind !== "inside") ||
    activity.place !== "junkyard"
  ) {
    return undefined;
  }
  if (activity.kind === "inside" && activity.traded) {
    return MOUTH_WITH_BONE;
  }
  return activity.elapsedMs % BARK_MS < BARK_MS / 2 ? MOUTH_OPEN : MOUTH_SHUT;
}

/** Draws the fence with the heap behind it, the dog and the posts for the boards. */
export function drawJunkyard(
  fill: Fill,
  palette: Palette,
  left: number,
  width: number,
  activity: CharacterState["activity"],
): void {
  // The heap gets smaller to its top.
  for (let i = 0; i < 9; i++) {
    const colour = i % 2 === 0 ? palette.scrap : palette.scrapShade;
    const half = 62 - i * 4 - (i % 3) * 3;
    fill(colour, left + DOG_X - half, FENCE_Y - 4 - i * 4, 2 * half, 4);
  }
  const mouth = mouthDuring(activity);
  if (mouth) {
    const rows = [...HEAD, ...mouth, ...NECK];
    const dog = { rows, colours: COLOURS };
    drawSprite(fill, dog, palette, left + DOG_X, FENCE_Y);
  }

  fill(palette.fence, left + 20, GROUND_Y - 80, 4, 80);
  fill(palette.fence, left + 70, GROUND_Y - 80, 4, 80);
  const { wall, trim } = palette.walls.junkyard;
  fill(wall, left, FENCE_Y, width, GROUND_Y - FENCE_Y);
  for (let x = 0; x < width; x += 16) {
    fill(trim, left + x, FENCE_Y, 1, GROUND_Y - FENCE_Y);
  }
  fill(trim, left, FENCE_Y, width, 2);
  fill(trim, left, GROUND_Y - 10, width, 2);
}
