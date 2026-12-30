import type { BuildingId } from "../rules/cities";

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
  /** The walls of the subway stations. */
  readonly station: string;
  readonly stationTrim: string;
  /** The dark behind an open door of the subway, and the edges of the steps in it. */
  readonly stairwell: string;
  readonly stairs: string;
  /** The heap behind the fence of the junkyard and the dog in front of it. */
  readonly scrap: string;
  readonly scrapShade: string;
  readonly dog: string;
  readonly bone: string;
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
  /** The enemies. */
  readonly robber: string;
  readonly mask: string;
  readonly uniform: string;
  readonly uniformShade: string;
  readonly suit: string;
  readonly suitShade: string;
  /** Club and briefcase. */
  readonly leather: string;
  /** All that is white on them. */
  readonly gloves: string;
}

export const daytime: Palette = {
  walls: {
    junkyard: { wall: "#6f5a45", trim: "#574634" },
    butcher: { wall: "#6d844f", trim: "#5b7040" },
    bakery: { wall: "#9b784d", trim: "#856540" },
    nightStore: { wall: "#7a816f", trim: "#676e5e" },
    blueFlats: { wall: "#6c819c", trim: "#5a6d86" },
    jail: { wall: "#7d8189", trim: "#696d75" },
    pharmacy: { wall: "#c4b98f", trim: "#a99f78" },
    cafe: { wall: "#b56b55", trim: "#9b5946" },
    garage: { wall: "#80858a", trim: "#6c7075" },
    pawnShop: { wall: "#907798", trim: "#7a6381" },
    books: { wall: "#a5834f", trim: "#8c6e41" },
    wines: { wall: "#75719b", trim: "#625e85" },
    clinic: { wall: "#c9c4b8", trim: "#aeaa9f" },
    soupKitchen: { wall: "#5c8488", trim: "#4d7073" },
    florist: { wall: "#b38597", trim: "#9a7081" },
    redFlats: { wall: "#9d4f4a", trim: "#85403c" },
    depot: { wall: "#7d6a58", trim: "#695848" },
    greyFlats: { wall: "#898592", trim: "#74707d" },
    cornerStore: { wall: "#7f8a5a", trim: "#6b754b" },
    hardware: { wall: "#9a6a3c", trim: "#825830" },

    petrol: { wall: "#b9584c", trim: "#9d4b41" },
    burgers: { wall: "#9d7a3b", trim: "#866832" },
    brownFlats: { wall: "#84664f", trim: "#705743" },
    barber: { wall: "#6d808c", trim: "#5d6d77" },
    cinema: { wall: "#8f3f4c", trim: "#7a3641" },
    liquor: { wall: "#7a5f8f", trim: "#68517a" },
    noodles: { wall: "#578879", trim: "#4b7467" },
    highSchool: { wall: "#a9724f", trim: "#906143" },
    motel: { wall: "#917963", trim: "#7b6754" },
    gym: { wall: "#6d7f66", trim: "#5d6c57" },
    pawnbroker: { wall: "#5381ad", trim: "#466e93" },
    dryCleaner: { wall: "#b8a9c0", trim: "#9c90a3" },
    whiteFlats: { wall: "#7f7d76", trim: "#6c6a64" },
    carpets: { wall: "#96543a", trim: "#804731" },
    hotDogs: { wall: "#9a5a62", trim: "#834b52" },
    danceHall: { wall: "#6a4a72", trim: "#5a3f61" },
    owlBar: { wall: "#5a5688", trim: "#4c4974" },
    sandFlats: { wall: "#b99c70", trim: "#9d855f" },
    keys: { wall: "#6f7d8c", trim: "#5e6a77" },

    college: { wall: "#a65f49", trim: "#8d513e" },
    grill: { wall: "#748458", trim: "#62714a" },
    library: { wall: "#7a6440", trim: "#685536" },
    copies: { wall: "#8d8fae", trim: "#787a94" },
    dorms: { wall: "#93604e", trim: "#7d5242" },
    laboratory: { wall: "#a8b4b6", trim: "#8f999b" },
    museum: { wall: "#c0b7a4", trim: "#a39c8b" },
    paper: { wall: "#7492a8", trim: "#637c8f" },
    bikes: { wall: "#5d8f92", trim: "#4f7a7c" },
    snacks: { wall: "#a67244", trim: "#8d623a" },
    theatre: { wall: "#7d3f58", trim: "#6a364b" },
    glasses: { wall: "#6a9c86", trim: "#5a8572" },
    music: { wall: "#80689a", trim: "#6d5883" },
    brickFlats: { wall: "#a25442", trim: "#8a4738" },
    sportsHall: { wall: "#83909a", trim: "#6f7a83" },
    teaRoom: { wall: "#b77f86", trim: "#9c6c72" },
    yellowFlats: { wall: "#c6a659", trim: "#a88d4c" },

    tower: { wall: "#76869a", trim: "#647283" },
    insurance: { wall: "#80796b", trim: "#6c665a" },
    bank: { wall: "#6b7480", trim: "#59616b" },
    steakHouse: { wall: "#4c8696", trim: "#407280" },
    printers: { wall: "#82705f", trim: "#6e5f51" },
    cityHall: { wall: "#c4bca8", trim: "#a7a08f" },
    tobacco: { wall: "#8a5f3a", trim: "#755131" },
    steel: { wall: "#6b7076", trim: "#5b5f64" },
    furs: { wall: "#a07c8a", trim: "#886975" },
    news: { wall: "#90867a", trim: "#7a7268" },
    watches: { wall: "#5f7e6d", trim: "#516b5d" },
    glassTower: { wall: "#5f8090", trim: "#516d7a" },
    shipping: { wall: "#5c6f92", trim: "#4e5e7c" },
    gallery: { wall: "#c2a5a0", trim: "#a58c88" },
    lawyers: { wall: "#7e5a50", trim: "#6b4c44" },
    dentist: { wall: "#9db5a8", trim: "#859a8f" },
    stoneFlats: { wall: "#817d76", trim: "#6e6a65" },
    tradeHall: { wall: "#8a7350", trim: "#756244" },
    canteen: { wall: "#6f8060", trim: "#5e6d51" },
    nightDiner: { wall: "#96604f", trim: "#7f5143" },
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
  station: "#4f7478",
  stationTrim: "#426265",
  stairwell: "#1c2226",
  stairs: "#b9c2c0",
  scrap: "#b09a80",
  scrapShade: "#a28c73",
  dog: "#2a2220",
  bone: "#f7f0dc",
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
  robber: "#1c1b20",
  mask: "#4a4852",
  uniform: "#2f4fa3",
  uniformShade: "#1f3673",
  suit: "#8b9097",
  suitShade: "#5c6169",
  leather: "#5b321a",
  gloves: "#f6ecd2",
};

export type Tint = readonly [red: number, green: number, blue: number];

/** Moonlight takes most of the red and green away. */
const MOONLIGHT: Tint = [0.3, 0.34, 0.55];
/** Character, items and the texts of signs stay easier to see than the street. */
export const LANTERN: Tint = [0.7, 0.7, 0.8];

export function tint(colour: string, factors: Tint): string {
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

export function mapValues<K extends string, V>(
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
  stairs: tint(daytime.stairs, LANTERN),
  scrap: tint(daytime.scrap, LANTERN),
  scrapShade: tint(daytime.scrapShade, LANTERN),
  bone: tint(daytime.bone, LANTERN),
  signText: tint(daytime.signText, LANTERN),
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
  robber: tint(daytime.robber, LANTERN),
  mask: tint(daytime.mask, LANTERN),
  uniform: tint(daytime.uniform, LANTERN),
  uniformShade: tint(daytime.uniformShade, LANTERN),
  suit: tint(daytime.suit, LANTERN),
  suitShade: tint(daytime.suitShade, LANTERN),
  leather: tint(daytime.leather, LANTERN),
  gloves: tint(daytime.gloves, LANTERN),
};
