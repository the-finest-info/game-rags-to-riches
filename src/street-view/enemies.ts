import type { Enemy, EnemyKind } from "../rules/enemies";
import type { Palette } from "./palette";
import { drawBoard } from "./parts";
import { drawSprite, type Fill, type Sprite } from "./sprite";

/** The pictures of the enemies, facing right; made for this project. */
const ROBBER = [
  "................",
  ".....nnnnnn.....",
  "....nnnnnnnn....",
  "....nnnnnnnn....",
  "....nnnsssss....",
  "...mmmmmwmwm....",
  "..mmnnmmmmmm....",
  "..m.nnnsssss....",
  "....nnnnnnn.....",
  "....nnnnnnn.....",
  "...nnnnnnnnn....",
  "..nnnnnnnnnn....",
  "..nnnnnnnnnnn...",
  "..nnnnnnnnnnnnn.",
  "..nnnmnnnnnnnnww",
  "..nnnmmnnnn.nnww",
  "..nnnmmnnnn.....",
  "..nnnmmnnnn.....",
  "..nnnmmnnnn.....",
  "..nnnmmnnnn.....",
  "..nnnmmnnnn.....",
  "..nnnmmnnnn.....",
  "..wwwnnnnnn.....",
  "..wwwnnnnnn.....",
  "....mmmmmmm.....",
  "....nnnnnnn.....",
  "....nnnnnnn.....",
];

const POLICE = [
  "....uuuuuuu.....",
  "...uuuuuuuu.....",
  "...uuuguuuu...a.",
  "...vvvvvvvvvv.a.",
  "....ksssssss..a.",
  "....kssskss...a.",
  "....ksssssss..a.",
  ".....ssssss...a.",
  ".....skkkss...a.",
  "......ssss...www",
  "....uuuuuuu..www",
  "...uuuuuuuuu.uu.",
  "..uuuuuuuuuuuuu.",
  "..uuuuuuuguuuu..",
  "..uuuvuuuuuuu...",
  "..uuuvuuuuu.....",
  "..uuuvuuuuu.....",
  "..uuuvuuguu.....",
  "..uuuvuuuuu.....",
  "..uuuvuuuuu.....",
  "..uuuvuuguu.....",
  "..uuuvuuuuu.....",
  "..wwwvvvvvv.....",
  "..sssvvgvvv.....",
  "....uuuuuuu.....",
  "....uuuuuuu.....",
  "....uuuuuuu.....",
];

const TAX_COLLECTOR = [
  "................",
  ".....iiiiii.....",
  ".....iiiiii.....",
  ".....jjjjjj.....",
  "...iiiiiiiiii...",
  "....ksssssss....",
  "....kskkskkk....",
  "....ksssssss....",
  ".....sssssss....",
  "......ssss......",
  "....iiiwwii.....",
  "...iiiiwrwii....",
  "..iiiiiwrwiii...",
  "..iiijiiriiii...",
  "..iiijiiriiii...",
  "..iiijiiiiiii...",
  "..iiijiiiiiii...",
  "..iiijiiiiiii...",
  "..iiijiiiiiii...",
  "..iiijiiiiiii...",
  "..iiijiiiijii...",
  "..iiijiiiijii...",
  "..wwwiiiiiwww...",
  "..sssiiwwwssswa.",
  "....iiiaaaaaaaaa",
  "....iiiaaaaaaaaa",
  "....iiiaaaaaaaaa",
];

const LEGS_TOGETHER = [
  "....pppppppp....",
  ".....pppppp.....",
  ".....pppppp.....",
  ".....pppppp.....",
  ".....pppppp.....",
  ".....pppppp.....",
  ".....bbbbbb.....",
  ".....bbbbbbbb...",
];

const LEGS_APART = [
  "....pppppppp....",
  "...pppp.pppp....",
  "...ppp...ppp....",
  "..pppp...pppp...",
  "..ppp.....ppp...",
  ".bbpp.....ppp...",
  ".bbb......bbb...",
  "..bb......bbbbb.",
];

const SHARED: Sprite["colours"] = {
  s: "skin",
  k: "hair",
  b: "boots",
  w: "bottleLabel",
};

const bodies: Readonly<Record<EnemyKind, Sprite>> = {
  robber: {
    rows: ROBBER,
    colours: { ...SHARED, n: "robber", m: "mask", p: "robber" },
  },
  police: {
    rows: POLICE,
    colours: {
      ...SHARED,
      u: "uniform",
      v: "uniformShade",
      p: "uniformShade",
      g: "coin",
      a: "leather",
    },
  },
  taxCollector: {
    rows: TAX_COLLECTOR,
    colours: {
      ...SHARED,
      i: "suit",
      j: "suitShade",
      p: "suitShade",
      r: "scarf",
      a: "leather",
    },
  },
};

/** Way in pixels after which the legs change. */
const STRIDE = 8;

/** Draws an enemy with its middle at x and its feet above y. */
export function drawEnemy(
  fill: Fill,
  { kind, x: position, facing }: Enemy,
  palette: Palette,
  x: number,
  y: number,
): void {
  const { rows, colours } = bodies[kind];
  const isApart = Math.floor(position / STRIDE) % 2 === 0;
  const sprite = {
    rows: [...rows, ...(isApart ? LEGS_APART : LEGS_TOGETHER)],
    colours,
  };
  drawSprite(fill, sprite, palette, x, y, facing === "left");
  if (kind === "taxCollector") {
    drawBoard(fill, palette, "TAX", x, y - sprite.rows.length - 16);
  }
}
