import type { Config } from "../config/config";
import type { Direction } from "./character";
import type { City, CityName } from "./cities";
import type { GameState, Random } from "./game";
import { cityAt, distance, EDGE, wrap } from "./map";
import { isStreetVisible } from "./news";

const APPEARANCES = [
  "homeless",
  "blueCollar",
  "casual",
  "business",
  "nightlife",
  "punk",
] as const;
export type Appearance = (typeof APPEARANCES)[number];

export interface Look {
  readonly appearance: Appearance;
  /** Where the pedestrian has appeared. */
  readonly city: CityName;
  readonly sex: "woman" | "man";
  /** Men only. */
  readonly isBearded: boolean;
  /** Blue-collar only. */
  readonly hasHelmet: boolean;
  /** Each 0 inclusive to 1 exclusive; the view takes a variant or a colour with it. */
  readonly outfit: number;
  readonly hairStyle: number;
  readonly beardStyle: number;
  readonly hatStyle: number;
  readonly skin: number;
  readonly hair: number;
  readonly top: number;
  readonly bottom: number;
}

/** A harmless figure; only its position ever changes. */
export interface Pedestrian {
  /** Middle on the line, with fractions. */
  readonly x: number;
  readonly facing: Direction;
  readonly speedPixelsPerSecond: number;
  /** How far the feet are below the line of the character in the picture, one of DEPTHS. */
  readonly depth: number;
  /** Negative if shorter than the character. */
  readonly tallerPixels: number;
  readonly look: Look;
}

export const DEPTHS: readonly number[] = [-12, -6, 3, 6];

const GROUPS = {
  "South City": "southPedestrians",
  "West City": "westPedestrians",
  "East City": "eastPedestrians",
  "North City": "northPedestrians",
} as const satisfies Record<CityName, keyof Config>;

const LONG_HAIR_CHANCE = { woman: 0.7, man: 0.2 };
const BEARD_CHANCE = 0.35;
const HELMET_CHANCE = 0.4;

function chooseAppearance(
  city: City,
  config: Config,
  random: Random,
): Appearance {
  const shares = config[GROUPS[city.name]];
  let rest = random() * 100;
  for (const appearance of APPEARANCES) {
    rest -= shares[appearance];
    if (rest < 0) {
      return appearance;
    }
  }
  // The shares add up to 100.
  throw new Error(`no appearance for ${city.name}`);
}

function createLook(city: City, config: Config, random: Random): Look {
  const appearance = chooseAppearance(city, config, random);
  const sex = random() < 0.5 ? "woman" : "man";
  return {
    appearance,
    city: city.name,
    sex,
    isLongHaired: random() < LONG_HAIR_CHANCE[sex],
    isBearded: sex === "man" && random() < BEARD_CHANCE,
    hasHelmet: appearance === "blueCollar" && random() < HELMET_CHANCE,
    skin: random(),
    hair: random(),
    top: random(),
    bottom: random(),
  };
}

/** Lets one come in by chance at an edge of the picture where the city has room for it. */
function arrive(
  state: GameState,
  config: Config,
  random: Random,
  stepMs: number,
): Pedestrian | undefined {
  const { character, pedestrians, time } = state;
  const { arrivalSeconds, heightPixels, ...speed } = config.pedestrians;
  const openCityAt = (x: number): City | undefined => {
    const city = cityAt(x);
    return city &&
      pedestrians.length < config[GROUPS[city.name]].perHour[time.hour]
      ? city
      : undefined;
  };
  const left = wrap(character.x - EDGE);
  const right = wrap(character.x + EDGE);
  if (
    (!openCityAt(left) && !openCityAt(right)) ||
    random() >= stepMs / (arrivalSeconds * 1000)
  ) {
    return undefined;
  }
  const isFromLeft = random() < 0.5;
  const x = isFromLeft ? left : right;
  const city = openCityAt(x);
  if (!city) {
    return undefined;
  }
  const { slowestPixelsPerSecond: slowest, fastestPixelsPerSecond: fastest } =
    speed;
  return {
    x,
    facing: isFromLeft ? "right" : "left",
    speedPixelsPerSecond: slowest + random() * (fastest - slowest),
    depth: DEPTHS[Math.floor(random() * DEPTHS.length)],
    tallerPixels: Math.floor(random() * (2 * heightPixels + 1)) - heightPixels,
    look: createLook(city, config, random),
  };
}

/** Moves the pedestrians, whatever else happens on the street. */
export function stepPedestrians(
  state: GameState,
  config: Config,
  random: Random,
  stepMs: number,
): GameState {
  if (!isStreetVisible(state)) {
    return state.pedestrians.length === 0
      ? state
      : { ...state, pedestrians: [] };
  }
  const pedestrians = state.pedestrians
    .map((pedestrian): Pedestrian => {
      const { x, facing, speedPixelsPerSecond } = pedestrian;
      const way = (speedPixelsPerSecond * stepMs) / 1000;
      return { ...pedestrian, x: wrap(x + (facing === "right" ? way : -way)) };
    })
    .filter(({ x }) => Math.abs(distance(state.character.x, x)) <= EDGE);
  const moved: GameState = { ...state, pedestrians };
  const newcomer = arrive(moved, config, random, stepMs);
  return newcomer
    ? { ...moved, pedestrians: [...pedestrians, newcomer] }
    : moved;
}
