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
};
