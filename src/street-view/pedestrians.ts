import type { CityName } from "../rules/cities";
import type { Look, Pedestrian } from "../rules/pedestrians";
import { LANTERN, mapValues, tint } from "./palette";
import {
  clothes,
  dinnerJackets,
  eveningClothes,
  hairs,
  loudClothes,
  skins,
} from "./people-colours";
import { drawSprite, type Fill, type Sprite } from "./sprite";

type Part =
  | "skin"
  | "hair"
  | "beard"
  | "lips"
  | "eye"
  | "hat"
  | "top"
  | "topShade"
  | "bottom"
  | "bottomShade"
  | "shirt"
  | "tights"
  | "shoes"
  | "bag"
  | "accent";

const LETTERS: Sprite<Part>["colours"] = {
  s: "skin",
  k: "hair",
  h: "beard",
  m: "lips",
  e: "eye",
  c: "hat",
  t: "top",
  u: "topShade",
  b: "bottom",
  d: "bottomShade",
  v: "shirt",
  n: "tights",
  f: "shoes",
  a: "bag",
  g: "accent",
};

type Rows = readonly string[];

function repeat(row: string, times: number): string[] {
  return Array<string>(times).fill(row);
}

/** The pictures of the pedestrians, facing right; made for this project. */
const SHORT_HAIR = [
  "................",
  ".....kkkkkk.....",
  "....kkkkkkkk....",
  "....kkkkssss....",
  "....kkssesss....",
  "....ksssssss....",
  "....sshhhhmm....",
  ".....shhhhh.....",
  "......ssss......",
  "......ssss......",
];

const LONG_HAIR = [
  "................",
  ".....kkkkkk.....",
  "....kkkkkkkk....",
  "...kkkkkssss....",
  "...kkkssesss....",
  "...kkkssssss....",
  "...kkkshhhmm....",
  "...kkkshhhh.....",
  "...kkkssss......",
  "...kkkssss......",
];

/** These take the place of the first rows of a head. */
const MOHAWK = [
  "....k.kk.kk.....",
  "....kkkkkkkk....",
  "....skkkkkss....",
  "....ssssssss....",
];

const WOOLLEN_HAT = [
  "......cc........",
  ".....cccccc.....",
  "....cccccccc....",
  "....cccccccc....",
];

const HELMET = [
  ".....cccccc.....",
  "....cccccccc....",
  "....cccccccc....",
  "...cccccccccc...",
];

/** A body has 17 rows; stretch leaves out or repeats rows 5 and 6. */
const WORN_COAT = [
  "....tttttttt....",
  "...tttttttttt...",
  "...ttttttgttt...",
  "..tttuttttuttt..",
  ...repeat("..tttuttttuttt..", 5),
  "..tttubbttuttt..",
  "..tttubbttgttt..",
  "..tttuttttuttt..",
  "...sstttttuss...",
  "...tttttttttt...",
  "...ttttbbtttt...",
  "...ttttbbtttt...",
  "...tu.uttu.tt...",
];

const DUNGAREES = [
  ".....tbttbt.....",
  "....ttbttbtt....",
  "...tttbttbttt...",
  "...tttbbbbttt...",
  ...repeat("...ttubbbbutt...", 5),
  "...ttubddbutt...",
  "...ttubddbutt...",
  "...uuubbbbuuu...",
  "...sssbbbbsss...",
  ...repeat("....bbbbbbbb....", 4),
];

const PULLOVER = [
  ".....tttttt.....",
  "....tttttttt....",
  "...tttttttttt...",
  "...tttttttttt...",
  ...repeat("...ttuttttutt...", 6),
  "...uuuuttuuuu...",
  "...sssttttsss...",
  "....uuuuuuuu....",
  ...repeat("....bbbbbbbb....", 4),
];

const DRESS = [
  ".....tttttt.....",
  "....tttttttt....",
  "....tttttttt....",
  "....tuttttut....",
  ...repeat("....tuttttut....", 4),
  "....suuuuuus....",
  "....sttttttss...",
  "....stttttts....",
  "...tttttttttt...",
  "...tttttttttt...",
  "...ttuttttutt...",
  "..tttuttttuttt..",
  "..tttuttttuttt..",
  "..uuuuuuuuuuuu..",
];

const SUIT = [
  ".....ttvvtt.....",
  "....tttvgvtt....",
  "...ttttvgvttt...",
  "...tttttgtttt...",
  ...repeat("...ttuttttutt...", 6),
  "...ttuttttutt...",
  "...ttuttttutt...",
  "...ssutttttss...",
  "..aaaatttttt....",
  ".aaaaaaadddd....",
  ".aaaaaaadddd....",
  ".aaaaaaadddd....",
];

const COSTUME = [
  ".....ttvvtt.....",
  "....tttvvttt....",
  "....ttttvttt....",
  "...atttttttt....",
  ...repeat("...atuttttut....", 5),
  "...atuttttuts...",
  "..aaaauttttts...",
  "..aaaautttt.....",
  "..aaaabbbbbb....",
  "....bbbbbbbb....",
  "....bbbbbbbb....",
  "....bbbbbbbb....",
  "....dddddddd....",
];

const STUDDED_JACKET = [
  "....ttvvvvtt....",
  "...gttvvvvttg...",
  "...gttvvvvttg...",
  "...sstvvvvtss...",
  ...repeat("...sstvvvvtss...", 5),
  "...sstvggvtss...",
  "...ggtvvvvtgg...",
  "...sstttttsss...",
  "....gggggggg....",
  "....bbbbbbbb....",
  "....bbdbbbbb....",
  "....bbdbbdbb....",
  "....bbbbbdbb....",
];

const SHORT_SKIRT = [
  "....ttvvvvtt....",
  "...tttvvvvttt...",
  "...tttvvvvttt...",
  "...ttuvvvvutt...",
  ...repeat("...ttuvvvvutt...", 4),
  "...uuuvvvvuuu...",
  "...sssvvvvsss...",
  "....gggggggg....",
  "....bbbbbbbb....",
  "....bbbbbbbb....",
  "...bbbbbbbbbb...",
  "...dddddddddd...",
  "....nnnnnnnn....",
  "....nnnnnnnn....",
];

const OPEN_SHIRT = [
  "....tttssttt....",
  "...ttttssgttt...",
  "...ttttsgtttt...",
  "...tttttstttt...",
  ...repeat("...ttuttttutt...", 6),
  "...uuuttttuuu...",
  "...sssttttsss...",
  "....ggggagggg...",
  ...repeat("....bbbbbbbb....", 4),
];

const PARTY_DRESS = [
  ".....tsssst.....",
  "....sttssttss...",
  "....stttttts....",
  "....sttttttss...",
  ...repeat("....stttttts....", 4),
  "....sggggggs....",
  "....stttttts....",
  "...sttttttttss..",
  "...tttttttttt...",
  "...ttuttttutt...",
  "...ttuttttutt...",
  "..tttuttttuttt..",
  "..tttuttttuttt..",
  "..gugugugugugu..",
];

const PARTY_JACKET = [
  ".....tvvvvt.....",
  "....ttvvvvtt....",
  "...tttvvvvttt...",
  "...tttvvvvttt...",
  ...repeat("...ttuvvvvutt...", 6),
  "...ttuvvvvutt...",
  "...ttuggggutt...",
  "...ssuuuuuuss...",
  ...repeat("....uuuuuuuu....", 4),
];

const EVENING_GOWN = [
  "....gggggggg....",
  "....sttttttss...",
  "....sttttttss...",
  "....stttttts....",
  ...repeat("....vttttttv....", 4),
  "....vggggggv....",
  "....vttttttv....",
  "....sttttttsa...",
  "....ttttttttaa..",
  "...tttuttttt....",
  "...tttuttuttt...",
  "...tttuttuttt...",
  "...tttuttuttt...",
  "...tttuttuttt...",
];

const DINNER_JACKET = [
  ".....tvggvt.....",
  "....ttuvvutt....",
  "...tttuvvuttt...",
  "...tttuvvuttt...",
  "...ttttuuuttt...",
  ...repeat("...ttuttttutt...", 5),
  "...ttuttttutt...",
  "...ttuttttutt...",
  "...sstttttsss...",
  "....tttttttt....",
  ...repeat("....bbbbbbbb....", 3),
];

interface Legs {
  readonly together: Rows;
  readonly apart: Rows;
}

/** Legs have 8 rows; stretch leaves out or repeats rows 2 and 3. */
const TROUSERS: Legs = {
  together: [
    "....bbbbbbbb....",
    ...repeat(".....bbbbbb.....", 5),
    ".....ffffff.....",
    ".....ffffffff...",
  ],
  apart: [
    "....bbbbbbbb....",
    "...bbbb.bbbb....",
    "...bbb...bbb....",
    "..bbbb...bbbb...",
    "..bbb.....bbb...",
    ".ffbb.....bbb...",
    ".fff......fff...",
    "..ff......fffff.",
  ],
};

const BARE: Legs = {
  together: [
    ...repeat(".....nnnnn......", 6),
    ".....fffff......",
    ".....ffffff.....",
  ],
  apart: [
    ".....nnnnnn.....",
    "....nnn.nnn.....",
    "....nn...nn.....",
    "...nnn...nnn....",
    "...nn.....nn....",
    "..fnn.....nn....",
    "..fff.....ff....",
    "...f......ffff..",
  ],
};

const HIGH_BOOTS: Legs = {
  together: [
    ".....nnnnnn.....",
    ...repeat(".....ffffff.....", 6),
    ".....fffffff....",
  ],
  apart: [
    "....nnnn.nnn....",
    "....fff..fff....",
    "...fff...fff....",
    "...fff...ffff...",
    "..fff.....fff...",
    "..fff.....fff...",
    "..fff.....fff...",
    "...ff.....fffff.",
  ],
};

const GOWN: Legs = {
  together: [
    "...tttuttuttt...",
    "...tttuttuttt...",
    "...tttuttuttt...",
    "...tttuttuttt...",
    "..ttttuttutttt..",
    "..ttttuttutttt..",
    "..gggggggggggg..",
    ".....fff.fff....",
  ],
  apart: [
    "...tttuttuttt...",
    "...tttuttuttt...",
    "..ttttuttuttt...",
    "..ttttuttutttt..",
    ".tttttuttutttt..",
    ".ttttuttttutttt.",
    ".gggggggggggggg.",
    "...ff......fff..",
  ],
};

interface Outfit {
  readonly body: Rows;
  readonly legs: Legs;
  readonly tops: readonly string[];
  readonly bottoms?: readonly string[];
  /** What differs from the usual colours; the rest of the letters fall back to them. */
  readonly letters?: Sprite<Part>["colours"];
  /** Colours of a part that does not come from a list. */
  readonly fixed?: Partial<Record<Part, string>>;
}

type Outfits = Readonly<Record<Look["sex"], Outfit>>;

const DARK_TROUSERS = "#5b4048";
/** The trousers belong to the jacket, a shirt can have the second colour. */
const SUIT_TROUSERS: Sprite<Part>["colours"] = {
  ...LETTERS,
  b: "topShade",
  d: "topShade",
};

const bold: Outfits = {
  woman: {
    body: SHORT_SKIRT,
    legs: HIGH_BOOTS,
    tops: loudClothes,
    bottoms: loudClothes,
    fixed: { tights: "#6e4a63", shoes: "#9c2f4a" },
  },
  man: {
    body: OPEN_SHIRT,
    legs: TROUSERS,
    tops: loudClothes,
    bottoms: loudClothes,
  },
};

const party: Outfits = {
  woman: { body: PARTY_DRESS, legs: BARE, tops: loudClothes },
  man: {
    body: PARTY_JACKET,
    legs: TROUSERS,
    tops: clothes,
    bottoms: loudClothes,
    letters: { ...SUIT_TROUSERS, v: "bottom" },
  },
};

const elegant: Outfits = {
  woman: { body: EVENING_GOWN, legs: GOWN, tops: eveningClothes },
  man: {
    body: DINNER_JACKET,
    legs: TROUSERS,
    tops: dinnerJackets,
    fixed: { bottom: DARK_TROUSERS, accent: "#8f2438" },
  },
};

/** The higher the level of the city, the more elegant. */
const nightlife: Readonly<Record<CityName, Outfits>> = {
  "South City": bold,
  "West City": party,
  "East City": party,
  "North City": elegant,
};

function both(outfit: Outfit): Outfits {
  return { woman: outfit, man: outfit };
}

const outfits: Readonly<
  Record<Exclude<Look["appearance"], "nightlife">, Outfits>
> = {
  homeless: both({
    body: WORN_COAT,
    legs: TROUSERS,
    tops: ["#7d7a5c", "#86705c", "#7a7472"],
    bottoms: ["#6f6350", "#6a5a58"],
    fixed: { hat: "#a85f3c" },
  }),
  blueCollar: both({
    body: DUNGAREES,
    legs: TROUSERS,
    tops: clothes,
    bottoms: ["#6f8a8c", "#8f7a52", "#77805a"],
    fixed: { hat: "#f0c22e" },
  }),
  casual: {
    woman: {
      body: DRESS,
      legs: BARE,
      tops: clothes,
      bottoms: clothes,
      letters: { ...LETTERS, n: "bottom" },
    },
    man: { body: PULLOVER, legs: TROUSERS, tops: clothes, bottoms: clothes },
  },
  business: {
    woman: { body: COSTUME, legs: BARE, tops: clothes, bottoms: clothes },
    man: {
      body: SUIT,
      legs: TROUSERS,
      tops: clothes,
      letters: SUIT_TROUSERS,
      fixed: { accent: "#c23b2e" },
    },
  },
  punk: both({
    body: STUDDED_JACKET,
    legs: TROUSERS,
    tops: ["#6e4a63", "#7a3f3a", "#5f6b45"],
    bottoms: loudClothes,
    fixed: { accent: "#dfe3e6" },
  }),
};

function pick(list: readonly string[], value: number): string {
  return list[Math.floor(value * list.length)];
}

function headOf({ appearance, hasHelmet, isLongHaired }: Look): Rows {
  const head = isLongHaired ? LONG_HAIR : SHORT_HAIR;
  const cover =
    appearance === "punk"
      ? MOHAWK
      : appearance === "homeless"
        ? WOOLLEN_HAT
        : hasHelmet
          ? HELMET
          : [];
  return [...cover, ...head.slice(cover.length)];
}

/** Makes a picture taller by repeating a row or shorter by leaving out rows from there on. */
function stretch(rows: Rows, from: number, by: number): Rows {
  return by >= 0
    ? [...rows.slice(0, from), ...repeat(rows[from], by), ...rows.slice(from)]
    : [...rows.slice(0, from), ...rows.slice(from - by)];
}

const SHADE = [0.78, 0.78, 0.78] as const;

function coloursOf(look: Look, outfit: Outfit): Record<Part, string> {
  const { tops, bottoms = tops, fixed } = outfit;
  const isPunk = look.appearance === "punk";
  const skin = pick(skins, look.skin);
  const hair = pick(isPunk ? loudClothes : hairs, look.hair);
  const top = pick(tops, look.top);
  const bottom = pick(bottoms, look.bottom);
  const beard = look.isBearded ? hair : skin;
  return {
    skin,
    hair,
    beard,
    lips: look.sex === "woman" ? "#b8323c" : beard,
    eye: "#2b211c",
    hat: hair,
    top,
    topShade: tint(top, SHADE),
    bottom,
    bottomShade: tint(bottom, SHADE),
    shirt: "#f6ecd2",
    tights: skin,
    shoes: "#4a3430",
    bag: "#6d4326",
    accent: "#f0cf5a",
    ...fixed,
  };
}

/** Way in pixels after which the legs change. */
const STRIDE = 8;

/** Draws a pedestrian with its middle at x and its feet above bottom. */
export function drawPedestrian(
  fill: Fill,
  { x: position, facing, tallerPixels, look }: Pedestrian,
  isDay: boolean,
  x: number,
  bottom: number,
): void {
  const { appearance, city, sex } = look;
  const styles =
    appearance === "nightlife" ? nightlife[city] : outfits[appearance];
  const outfit = styles[sex];
  const { body, legs, letters = LETTERS } = outfit;
  const isApart = Math.floor(position / STRIDE) % 2 === 0;
  const tallerBody = Math.trunc(tallerPixels / 2);
  const rows = [
    ...headOf(look),
    ...stretch(body, 5, tallerBody),
    ...stretch(
      isApart ? legs.apart : legs.together,
      2,
      tallerPixels - tallerBody,
    ),
  ];
  const colours = coloursOf(look, outfit);
  const seen = isDay
    ? colours
    : mapValues(colours, (colour) => tint(colour, LANTERN));
  const isMirrored = facing === "left";
  drawSprite(fill, { rows, colours: letters }, seen, x, bottom, isMirrored);
}
