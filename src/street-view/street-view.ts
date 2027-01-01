import type { Artwork, Picture } from "../assets/artwork";
import { atNight } from "../assets/night";
import { SHEETS } from "../assets/sheets";
import type { Config } from "../config/config";
import {
  type Building,
  cities,
  type City,
  type OpenLand,
  type Sign,
} from "../rules/cities";
import type { GameState } from "../rules/game";
import type { ItemKind } from "../rules/items";
import { distance, LINE_LENGTH, VIEW_WIDTH, wrap } from "../rules/map";
import { isStreetVisible } from "../rules/news";
import { isOpen } from "../rules/places";
import { isDaytime } from "../rules/time";
import { drawCharacter } from "./character";
import { drawEnemy } from "./enemies";
import { createFigures, type Stage } from "./figure";
import { textWidth } from "./font";
import { fronts } from "./fronts";
import { drawCell } from "./jail";
import { drawJunkyard } from "./junkyard";
import { daytime, night } from "./palette";
import { drawClosedDoor, drawDoorway, GROUND_Y, write } from "./parts";
import { boardsTop, drawPlaceBoards } from "./place";
import { drawPedestrian } from "./pedestrians";
import type { Fill } from "./sprite";
import { drawStation } from "./station";
import { standOn, type Surface, VIEW_HEIGHT } from "./surface";

const KERB_Y = 145;
const FEET_Y = 144;
/** What is seen while the street is not; it has neither day nor night. */
const DARK = "#0e0f14";
const MIDDLE = VIEW_WIDTH / 2;
/** How far outside the picture the middle of a visible item can be. */
const ITEM_MARGIN = 8;
const ITEMS = "street/items";
/** The same for figures; the tax collector has the widest picture. */
const FIGURE_MARGIN = 20;

/** Someone on the street, with the height of the feet in the picture. */
interface Figure {
  readonly feet: number;
  readonly draw: () => void;
}

export { VIEW_HEIGHT };

export interface StreetView {
  draw(state: GameState): void;
}

export function createStreetView(
  surface: Surface,
  config: Config,
  artwork: Artwork,
): StreetView {
  let palette = daytime;
  const fill: Fill = (...area) => surface.fill(...area);
  const figures = createFigures(artwork);

  const stageAt = (isDay: boolean): Stage => ({
    surface,
    artwork,
    figures,
    isDay,
  });

  const clips = {
    day: new Map<ItemKind, Picture>(),
    night: new Map<ItemKind, Picture>(),
  };
  /** Kept, because the surface prepares each picture that it does not know yet. */
  const itemClip = (kind: ItemKind, isDay: boolean): Picture => {
    const kept = isDay ? clips.day : clips.night;
    let clip = kept.get(kind);
    if (!clip) {
      clip = artwork.clip(ITEMS, 0, kind);
      if (!isDay) {
        clip = atNight(clip, SHEETS[ITEMS].light, artwork);
      }
      kept.set(kind, clip);
    }
    return clip;
  };

  /** Draws an object at every multiple of a distance that can be seen from left to right. */
  const repeat = (
    left: number,
    right: number,
    every: number,
    draw: (x: number) => void,
  ) => {
    const skipped = Math.max(0, Math.floor(-left / every));
    for (
      let x = left + skipped * every;
      x < Math.min(right, VIEW_WIDTH);
      x += every
    ) {
      draw(x);
    }
  };

  /** Two posts with a board that names the cities on both sides. */
  const drawSign = (middle: number, { left, right }: Sign) => {
    const toLeft = `← ${left.toUpperCase()}`;
    const toRight = `${right.toUpperCase()} →`;
    const width = Math.max(textWidth(toLeft, 2), textWidth(toRight, 2)) + 12;
    const x = middle - width / 2;
    const y = GROUND_Y - 72;
    fill(palette.fence, x + 14, y + 34, 4, 38);
    fill(palette.fence, x + width - 18, y + 34, 4, 38);
    fill(palette.sign, x, y, width, 34);
    write(fill, palette, toLeft, x + 6, y + 5);
    write(
      fill,
      palette,
      toRight,
      x + width - 6 - textWidth(toRight, 2),
      y + 19,
    );
  };

  const drawOpenLand = (left: number, { length, signs }: OpenLand) => {
    const right = left + length;
    repeat(left, right, 80, (x) => {
      // A hill of steps that rises and falls over the width of a section.
      for (let i = 0; i < 10; i++) {
        const height = 14 + Math.min(i, 9 - i) * 5;
        fill(palette.hills, x + i * 8, 104 - height, 8, height);
      }
    });
    fill(palette.grass, left, 100, length, GROUND_Y - 100);
    fill(palette.fence, left, 106, length, 2);
    fill(palette.fence, left, 112, length, 2);
    repeat(left, right, 20, (x) => fill(palette.fence, x + 8, 102, 3, 16));
    for (const sign of signs) {
      drawSign(left + sign.x, sign);
    }
  };

  const drawWindow = (x: number, y: number, width: number, height: number) => {
    fill(palette.frame, x, y, width, height);
    fill(palette.glass, x + 2, y + 2, width - 4, height - 4);
  };

  const drawSmallWindows = (
    left: number,
    right: number,
    top: number,
    bottom: number,
  ) => {
    for (let y = top; y + 18 <= bottom; y += 26) {
      for (let x = left; x + 16 <= right; x += 32) {
        drawWindow(x, y, 16, 18);
      }
    }
  };

  /** The front of a building without its door and boards. */
  const drawWall = (
    left: number,
    { id, width, doorway }: Building,
    state: GameState,
  ) => {
    const { height, sign } = fronts[id];
    const { wall, trim } = palette.walls[id];
    const right = left + width;
    const top = GROUND_Y - height;
    fill(wall, left, top, width, height);
    for (let y = top + 8; y < GROUND_Y - 4; y += 8) {
      fill(trim, left, y, width, 1);
    }
    fill(trim, left, top - 3, width, 3);
    if (sign === undefined) {
      drawSmallWindows(left + 14, right - 10, top + 8, GROUND_Y - 48);
      drawSmallWindows(left + 14, right - 46, GROUND_Y - 38, GROUND_Y - 12);
    } else {
      // The board with the hours of a place needs the room of the windows.
      const bottom = doorway
        ? boardsTop(doorway.place, state, config)
        : GROUND_Y - 64;
      drawSmallWindows(left + 14, right - 10, top + 6, bottom);
      if (id === "jail") {
        const isJailed = state.character.activity.kind === "jailed";
        const drawPrisoner = (x: number, feet: number) =>
          drawCharacter(
            stageAt(isDaytime(state.time.hour)),
            state,
            config,
            x,
            feet,
          );
        drawCell(fill, palette, left, isJailed ? drawPrisoner : undefined);
      } else {
        drawWindow(left + 12, GROUND_Y - 42, width - 62, 30);
      }
    }
  };

  const drawFront = (left: number, building: Building, state: GameState) => {
    const { time, character } = state;
    const { id, width, doorway } = building;
    const { sign, height } = fronts[id];
    // Leaves the edge of the wall free, so that neighbours stay apart.
    const door = left + (doorway?.x ?? width - 38);
    let boards = left + 12;
    if (doorway?.place === "junkyard") {
      drawJunkyard(fill, palette, left, width, height, character.activity);
    } else {
      drawWall(left, building, state);
      if (doorway) {
        // Near the door of a wide house, so that both are seen together.
        boards = Math.max(boards, door - 150);
      }
    }
    if (sign !== undefined) {
      const signWidth = textWidth(sign, 2) + 12;
      fill(palette.sign, boards, GROUND_Y - 62, signWidth, 15);
      write(fill, palette, sign, boards + 6, GROUND_Y - 59);
    }
    if (doorway) {
      drawPlaceBoards(fill, palette, doorway.place, state, config, boards);
    }
    if (doorway && isOpen(doorway.place, time, config)) {
      drawDoorway(fill, palette, door);
    } else {
      drawClosedDoor(fill, palette, door);
    }
  };

  const drawCity = (left: number, city: City, state: GameState) => {
    // The yards between the buildings.
    fill(palette.yardWall, left, GROUND_Y - 34, city.length, 34);
    repeat(left, left + city.length, 16, (x) =>
      fill(palette.yard, x, GROUND_Y - 32, 14, 32),
    );
    for (const building of city.buildings) {
      const { x, width } = building;
      if (left + x < VIEW_WIDTH && left + x + width > 0) {
        drawFront(left + x, building, state);
      }
    }
    const { x, width } = city.station;
    if (left + x < VIEW_WIDTH && left + x + width > 0) {
      const { ticketPriceCents } = config.subway;
      drawStation(fill, palette, left + x, city, ticketPriceCents);
    }
  };

  return {
    draw(state) {
      const { time, character, items, enemies, pedestrians } = state;
      const { activity } = character;
      if (!isStreetVisible(state)) {
        fill(DARK, 0, 0, VIEW_WIDTH, VIEW_HEIGHT);
        return;
      }
      const isDay = isDaytime(time.hour);
      palette = isDay ? daytime : night;
      const stage = stageAt(isDay);
      const camera = wrap(Math.round(character.x));
      /** Draws a part of the line on each side of the end of the line where it can be seen. */
      const place = (
        x: number,
        length: number,
        draw: (left: number) => void,
      ) => {
        const near = MIDDLE + distance(camera, x);
        for (const left of [near - LINE_LENGTH, near, near + LINE_LENGTH]) {
          if (left < VIEW_WIDTH && left + length > 0) {
            draw(left);
          }
        }
      };

      fill(palette.sky, 0, 0, VIEW_WIDTH, GROUND_Y);
      let start = 0;
      for (const city of cities) {
        const land = start + city.length;
        place(start, city.length, (left) => drawCity(left, city, state));
        place(land, city.openLand.length, (left) =>
          drawOpenLand(left, city.openLand),
        );
        start = land + city.openLand.length;
      }

      fill(palette.pavement, 0, GROUND_Y, VIEW_WIDTH, KERB_Y - GROUND_Y);
      const joint = (MIDDLE - camera) % 32;
      repeat(joint, VIEW_WIDTH, 32, (x) =>
        fill(palette.joint, x, GROUND_Y, 1, KERB_Y - GROUND_Y),
      );
      fill(palette.kerb, 0, KERB_Y, VIEW_WIDTH, 2);
      fill(palette.road, 0, KERB_Y + 2, VIEW_WIDTH, VIEW_HEIGHT - KERB_Y - 2);

      /** Middle of a figure in the picture, or nothing if it cannot be seen. */
      const seenAt = (position: number): number | undefined => {
        const x = MIDDLE + distance(camera, Math.round(position));
        return x > -FIGURE_MARGIN && x < VIEW_WIDTH + FIGURE_MARGIN
          ? x
          : undefined;
      };

      const seen: Figure[] = [];
      if (activity.kind !== "inside" && activity.kind !== "jailed") {
        const isGoingIn =
          activity.kind === "entering" || activity.kind === "boarding";
        const done = isGoingIn ? activity.elapsedMs / activity.durationMs : 0;
        const feet = FEET_Y - Math.round(done * (FEET_Y - GROUND_Y));
        seen.push({
          feet,
          draw: () => drawCharacter(stage, state, config, MIDDLE, feet),
        });
      }
      for (const enemy of enemies) {
        const x = seenAt(enemy.x);
        if (x !== undefined) {
          seen.push({
            feet: FEET_Y,
            draw: () => drawEnemy(stage, enemy, palette, x, FEET_Y),
          });
        }
      }
      for (const pedestrian of pedestrians) {
        const x = seenAt(pedestrian.x);
        const feet = FEET_Y + pedestrian.depth;
        if (x !== undefined) {
          seen.push({
            feet,
            draw: () => drawPedestrian(fill, pedestrian, isDay, x, feet),
          });
        }
      }
      // Whoever stands lower in the picture is nearer; the sort keeps the order of equals.
      seen.sort((one, other) => one.feet - other.feet);
      for (const figure of seen) {
        figure.draw();
      }
      figures.forgetUnused();

      // Items lie nearest of all.
      for (const item of items) {
        const x = MIDDLE + distance(camera, Math.round(item.x));
        if (x > -ITEM_MARGIN && x < VIEW_WIDTH + ITEM_MARGIN) {
          const clip = itemClip(item.kind, isDay);
          standOn(surface, clip, x, VIEW_HEIGHT);
        }
      }
    },
  };
}
