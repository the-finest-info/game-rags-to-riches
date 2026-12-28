import type { CharacterState } from "../rules/character";
import type { Palette } from "./palette";

/** The pictures of the character, facing right; made for this project. */
const COLOURS: Readonly<Record<string, Exclude<keyof Palette, "walls">>> = {
  k: "hair",
  c: "cap",
  s: "skin",
  r: "scarf",
  o: "coat",
  d: "coatShade",
  t: "trousers",
  b: "boots",
};

const BODY = [
  ".....cccccc.....",
  "....cccccccc....",
  "....cccccccccc..",
  "....kksssssss...",
  "....kksssksss...",
  "....kkssssssss..",
  "....kkkssssss...",
  ".....kkksskk....",
  ".....kkkkkkk....",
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

/** Way in pixels after which the legs change. */
const STRIDE = 8;

const WIDTH = 16;

export function characterPicture({
  x,
  activity,
}: CharacterState): readonly string[] {
  const apart = activity.kind === "walking" && Math.floor(x / STRIDE) % 2 === 0;
  return [...BODY, ...(apart ? LEGS_APART : LEGS_TOGETHER)];
}

/** Draws the character with its middle at x and its feet above y. */
export function drawCharacter(
  fill: (
    colour: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ) => void,
  character: CharacterState,
  palette: Palette,
  x: number,
  y: number,
): void {
  const picture = characterPicture(character);
  picture.forEach((row, index) => {
    for (let column = 0; column < WIDTH; column++) {
      const colour = COLOURS[row[column]];
      if (colour) {
        const offset =
          character.facing === "right" ? column : WIDTH - 1 - column;
        fill(
          palette[colour],
          x - WIDTH / 2 + offset,
          y - picture.length + index,
          1,
          1,
        );
      }
    }
  });
}
