import type { Artwork, Picture } from "../assets/artwork";
import type { Config } from "../config/config";
import {
  type Building,
  cities,
  type City,
  type OpenLand,
  type Sign,
} from "../rules/cities";
import type { GameState } from "../rules/game";
import { distance, LINE_LENGTH, VIEW_WIDTH, wrap } from "../rules/map";
import { isStreetVisible } from "../rules/news";
import { isOpen } from "../rules/places";
import { isDaytime } from "../rules/time";
import { drawCharacter } from "./character";
import { createClips } from "./clips";
import { drawEnemy } from "./enemies";
import { createFigures, type Stage } from "./figure";
import { names } from "./fronts";
import { drawCell } from "./jail";
import { drawJunkyard } from "./junkyard";
import { drawDoor, GROUND_Y } from "./parts";
import { drawPedestrian } from "./pedestrians";
import { drawPlaceBoards } from "./place";
import { drawStation } from "./station";
import { standOn, type Surface, VIEW_HEIGHT } from "./surface";
import { textWidth, write } from "./texts";

const ROAD_Y = 145;
const FEET_Y = 144;
/** What is seen while the street is not; it has neither day nor night. */
const DARK = filled("#0e0f14");
const MIDDLE = VIEW_WIDTH / 2;
/** How far outside the picture the middle of a visible item can be. */
const ITEM_MARGIN = 8;
/** The same for figures; the tax collector has the widest picture. */
const FIGURE_MARGIN = 20;

/** Someone on the street, with the height of the feet in the picture. */
interface Figure {
  readonly feet: number;
  readonly draw: () => void;
}

/** A picture as large as the street view in one colour. */
function filled(colour: string): Picture {
  const rgb = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  const size = VIEW_WIDTH * VIEW_HEIGHT;
  const data = new Uint8ClampedArray(4 * size);
  for (let i = 0; i < size; i++) {
    data.set([...rgb, 255], 4 * i);
  }
  return { width: VIEW_WIDTH, height: VIEW_HEIGHT, data };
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
  const figures = createFigures(artwork);
  const byDay: Stage = {
    surface,
    artwork,
    figures,
    clips: createClips(artwork, true),
    isDay: true,
  };
  const atNight: Stage = {
    ...byDay,
    clips: createClips(artwork, false),
    isDay: false,
  };

  /** Draws a picture that stands on the ground. */
  const stand = (picture: Picture, left: number) =>
    surface.draw(picture, left, GROUND_Y - picture.height);

  /** Two posts with a board that names the cities on both sides. */
  const drawSign = (
    { clips }: Stage,
    middle: number,
    { left, right }: Sign,
  ) => {
    const toLeft = `← ${left.toUpperCase()}`;
    const toRight = `${right.toUpperCase()} →`;
    const width = Math.max(textWidth(toLeft), textWidth(toRight)) + 12;
    const x = middle - width / 2;
    const y = GROUND_Y - 72;
    const post = clips.clip("street/sign-post", 0, 0);
    stand(post, x + 14);
    stand(post, x + width - 18);
    surface.draw(clips.board(width, 34), x, y);
    write(surface, clips, toLeft, x + 6, y + 5);
    write(surface, clips, toRight, x + width - 6 - textWidth(toRight), y + 19);
  };

  const drawOpenLand = (
    stage: Stage,
    left: number,
    { length, signs }: OpenLand,
  ) => {
    stand(stage.clips.repeated("street/hills", length), left);
    stand(stage.clips.repeated("street/meadow", length), left);
    for (const sign of signs) {
      drawSign(stage, left + sign.x, sign);
    }
  };

  const drawFront = (
    stage: Stage,
    left: number,
    { id, width, doorway }: Building,
    state: GameState,
  ) => {
    const { time, character } = state;
    const { clips } = stage;
    const name = names[id];
    // Leaves the edge of the wall free, so that neighbours stay apart.
    const door = left + (doorway?.x ?? width - 38);
    let boards = left + 12;
    if (id === "junkyard") {
      drawJunkyard(stage, left, character.activity);
    } else {
      stand(clips.clip(`fronts/${id}`, 0, 0), left);
      if (doorway) {
        // Near the door of a wide house, so that both are seen together.
        boards = Math.max(boards, door - 150);
      }
    }
    if (id === "jail") {
      const isJailed = character.activity.kind === "jailed";
      const drawPrisoner = (x: number, feet: number) =>
        drawCharacter(stage, state, config, x, feet);
      drawCell(stage, left, isJailed ? drawPrisoner : undefined);
    }
    if (name !== undefined) {
      const board = clips.board(textWidth(name) + 12, 15);
      surface.draw(board, boards, GROUND_Y - 62);
      write(surface, clips, name, boards + 6, GROUND_Y - 59);
    }
    if (doorway) {
      drawPlaceBoards(stage, doorway.place, state, config, boards);
    }
    drawDoor(
      stage,
      door,
      doorway !== undefined && isOpen(doorway.place, time, config),
    );
  };

  const drawCity = (
    stage: Stage,
    left: number,
    city: City,
    state: GameState,
  ) => {
    // The yards between the buildings.
    stand(stage.clips.repeated("street/yard", city.length), left);
    for (const building of city.buildings) {
      const { x, width } = building;
      if (left + x < VIEW_WIDTH && left + x + width > 0) {
        drawFront(stage, left + x, building, state);
      }
    }
    const { x, width } = city.station;
    if (left + x < VIEW_WIDTH && left + x + width > 0) {
      const { ticketPriceCents } = config.subway;
      drawStation(stage, left + x, city, ticketPriceCents);
    }
  };

  return {
    draw(state) {
      const { time, character, items, enemies, pedestrians } = state;
      const { activity } = character;
      if (!isStreetVisible(state)) {
        surface.draw(DARK, 0, 0);
        return;
      }
      const stage = isDaytime(time.hour) ? byDay : atNight;
      const { clips } = stage;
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

      stand(clips.repeated("street/sky", VIEW_WIDTH), 0);
      let start = 0;
      for (const city of cities) {
        const land = start + city.length;
        place(start, city.length, (left) => drawCity(stage, left, city, state));
        place(land, city.openLand.length, (left) =>
          drawOpenLand(stage, left, city.openLand),
        );
        start = land + city.openLand.length;
      }

      // The pavement moves with the street; its first tile begins at or before the left edge.
      const tile = clips.clip("street/pavement", 0, 0).width;
      const pavement = clips.repeated("street/pavement", VIEW_WIDTH + tile);
      surface.draw(
        pavement,
        (((MIDDLE - camera) % tile) - tile) % tile,
        GROUND_Y,
      );
      surface.draw(clips.repeated("street/road", VIEW_WIDTH), 0, ROAD_Y);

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
            draw: () => drawEnemy(stage, enemy, x, FEET_Y),
          });
        }
      }
      for (const pedestrian of pedestrians) {
        const x = seenAt(pedestrian.x);
        const feet = FEET_Y + pedestrian.depth;
        if (x !== undefined) {
          seen.push({
            feet,
            draw: () => drawPedestrian(stage, pedestrian, x, feet),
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
          const clip = clips.clip("street/items", 0, item.kind);
          standOn(surface, clip, x, VIEW_HEIGHT);
        }
      }
    },
  };
}
