import type { BuildingId } from "../rules/map";

/** How the front of a building looks; its colours are in the palette. */
export interface Front {
  readonly height: number;
  /** A shop has a sign and a large window; a building without a sign has small windows only. */
  readonly sign?: string;
}

export const fronts: Readonly<Record<BuildingId, Front>> = {
  warehouse: { height: 96, sign: "STORAGE" },
  bakery: { height: 84, sign: "BREAD" },
  blueFlats: { height: 112 },
  laundry: { height: 78, sign: "LAUNDRY" },
  hardware: { height: 90, sign: "TOOLS" },
  cafe: { height: 82, sign: "COFFEE" },
  greenFlats: { height: 108 },
  tailor: { height: 88, sign: "TAILOR" },
  pharmacy: { height: 94, sign: "PHARMACY" },
  garage: { height: 72, sign: "REPAIRS" },
  fishmonger: { height: 80, sign: "FISH" },
  redFlats: { height: 114 },
  books: { height: 86, sign: "BOOKS" },
  clinic: { height: 100, sign: "CLINIC" },
  radios: { height: 84, sign: "RADIOS" },
  florist: { height: 76, sign: "FLOWERS" },
  depot: { height: 98, sign: "BUS DEPOT" },
  shoes: { height: 82, sign: "SHOES" },
  greyFlats: { height: 110 },
  grocer: { height: 86, sign: "FRUIT" },
};
