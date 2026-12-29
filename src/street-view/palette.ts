import type { BuildingId } from "../rules/map";

interface WallColours {
  readonly wall: string;
  /** Lines between the bricks and edge of the roof. */
  readonly trim: string;
}

export interface Palette {
  readonly walls: Readonly<Record<BuildingId, WallColours>>;
  readonly sky: string;
  readonly hills: string;
  readonly grass: string;
  readonly fence: string;
  readonly yard: string;
  readonly yardWall: string;
  readonly pavement: string;
  readonly joint: string;
  readonly kerb: string;
  readonly road: string;
  readonly glass: string;
  readonly frame: string;
  readonly door: string;
  /** The light in a doorway that can be entered. */
  readonly doorLight: string;
  readonly sign: string;
  readonly signText: string;
  readonly hair: string;
  readonly cap: string;
  readonly skin: string;
  readonly scarf: string;
  readonly coat: string;
  readonly coatShade: string;
  readonly trousers: string;
  readonly boots: string;
  readonly coin: string;
  readonly coinShade: string;
  readonly banknote: string;
  readonly banknoteInk: string;
  readonly bottle: string;
  readonly bottleLabel: string;
}

export const daytime: Palette = {
  walls: {
    warehouse: { wall: "#8b5145", trim: "#74423a" },
    bakery: { wall: "#c79a63", trim: "#ab8252" },
    blueFlats: { wall: "#6c819c", trim: "#5a6d86" },
    laundry: { wall: "#a9b39a", trim: "#8f9982" },
    hardware: { wall: "#9a6a3c", trim: "#825830" },
    cafe: { wall: "#b56b55", trim: "#9b5946" },
    greenFlats: { wall: "#6f8d70", trim: "#5c775d" },
    tailor: { wall: "#93799b", trim: "#7c6584" },
    pharmacy: { wall: "#c4b98f", trim: "#a99f78" },
    garage: { wall: "#80858a", trim: "#6c7075" },
    fishmonger: { wall: "#6b9a9e", trim: "#598286" },
    redFlats: { wall: "#9d4f4a", trim: "#85403c" },
    books: { wall: "#a5834f", trim: "#8c6e41" },
    clinic: { wall: "#c9c4b8", trim: "#aeaa9f" },
    radios: { wall: "#75719b", trim: "#625e85" },
    florist: { wall: "#b38597", trim: "#9a7081" },
    depot: { wall: "#7d6a58", trim: "#695848" },
    shoes: { wall: "#b98a4a", trim: "#9e743c" },
    greyFlats: { wall: "#898592", trim: "#74707d" },
    grocer: { wall: "#7f9a5c", trim: "#6a824b" },
  },
  sky: "#9fc9e8",
  hills: "#7fa08c",
  grass: "#6f9a4a",
  fence: "#8a6a48",
  yard: "#8f8778",
  yardWall: "#6e675b",
  pavement: "#c3bcae",
  joint: "#a39c8e",
  kerb: "#87817a",
  road: "#4d4b50",
  glass: "#3f5a6b",
  frame: "#e9e2d0",
  door: "#4a3527",
  doorLight: "#ffe9a8",
  sign: "#26323f",
  signText: "#f3e3b0",
  hair: "#2b211c",
  cap: "#51606b",
  skin: "#e2ab83",
  scarf: "#c23b2e",
  coat: "#8c5a2f",
  coatShade: "#64401f",
  trousers: "#3d4a63",
  boots: "#1d1a1a",
  coin: "#f5c838",
  coinShade: "#a87d17",
  banknote: "#a5dc8f",
  banknoteInk: "#2f6a35",
  bottle: "#e0954f",
  bottleLabel: "#f6ecd2",
};

type Tint = readonly [red: number, green: number, blue: number];

/** Moonlight takes most of the red and green away. */
const MOONLIGHT: Tint = [0.3, 0.34, 0.55];
/** Character and items stay easier to see than the street. */
const LANTERN: Tint = [0.7, 0.7, 0.8];

function tint(colour: string, factors: Tint): string {
  const parts = factors.map((factor, index) => {
    const value = parseInt(colour.slice(1 + 2 * index, 3 + 2 * index), 16);
    return Math.round(value * factor)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${parts.join("")}`;
}

function moonlit({ walls, ...colours }: Palette): Palette {
  const dark = (colour: string) => tint(colour, MOONLIGHT);
  return {
    ...mapValues(colours, dark),
    walls: mapValues(walls, ({ wall, trim }) => ({
      wall: dark(wall),
      trim: dark(trim),
    })),
  };
}

function mapValues<K extends string, V>(
  values: Readonly<Record<K, V>>,
  change: (value: V) => V,
): Record<K, V> {
  const entries = Object.entries<V>(values).map(([key, value]) => [
    key,
    change(value),
  ]);
  return Object.fromEntries(entries) as Record<K, V>;
}

export const night: Palette = {
  ...moonlit(daytime),
  sky: "#10142e",
  doorLight: "#f0cd78",
  hair: tint(daytime.hair, LANTERN),
  cap: tint(daytime.cap, LANTERN),
  skin: tint(daytime.skin, LANTERN),
  scarf: tint(daytime.scarf, LANTERN),
  coat: tint(daytime.coat, LANTERN),
  coatShade: tint(daytime.coatShade, LANTERN),
  trousers: tint(daytime.trousers, LANTERN),
  boots: tint(daytime.boots, LANTERN),
  coin: tint(daytime.coin, LANTERN),
  coinShade: tint(daytime.coinShade, LANTERN),
  banknote: tint(daytime.banknote, LANTERN),
  banknoteInk: tint(daytime.banknoteInk, LANTERN),
  bottle: tint(daytime.bottle, LANTERN),
  bottleLabel: tint(daytime.bottleLabel, LANTERN),
};
