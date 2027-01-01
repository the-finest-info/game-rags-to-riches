import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "../assets/artwork";
import type { SheetName } from "../assets/sheets";
import type { CharacterState } from "../rules/character";
import { type Building, CELL_X, cities } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import { distance, JAIL_X, VIEW_WIDTH, wrap } from "../rules/map";
import { realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { clipOfFile, differences, type SeenClip } from "../testing/street";
import { recordingSurface } from "../testing/surface";
import { names } from "./fronts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const GROUND_Y = 124;
const KERB_Y = 145;
const MIDDLE = VIEW_WIDTH / 2;

const HIDDEN: CharacterState["activity"] = {
  kind: "inside",
  elapsedMs: 0,
  durationMs: 1000,
  place: "allNightStore",
  traded: false,
  refusal: null,
};

interface PlacedBuilding {
  readonly cityStart: number;
  readonly building: Building;
}

const allBuildings: readonly PlacedBuilding[] = (() => {
  const result: PlacedBuilding[] = [];
  let start = 0;
  for (const city of cities) {
    for (const building of city.buildings) {
      result.push({ cityStart: start, building });
    }
    start += city.length + city.openLand.length;
  }
  return result;
})();

function makeState(
  x: number,
  hour = 12,
  activity: CharacterState["activity"] = HIDDEN,
): GameState {
  const base = startGame(testConfig, seededRandom());
  return {
    ...base,
    time: { ...base.time, hour },
    character: { ...base.character, x, activity },
    items: [],
    enemies: [],
    pedestrians: [],
  };
}

function drawAt(
  x: number,
  hour = 12,
  artwork: Artwork = realArtwork(),
  activity: CharacterState["activity"] = HIDDEN,
) {
  const recording = recordingSurface();
  const view = createStreetView(recording.surface, testConfig, artwork);
  view.draw(makeState(x, hour, activity));
  return recording;
}

function isFrontCovered(building: Building, clipHeight: number) {
  const doorX = building.doorway?.x ?? building.width - 38;
  const boardsLeft =
    building.doorway && building.doorway.place !== "junkyard"
      ? Math.max(12, doorX - 150)
      : 12;
  const hasName = names[building.id] !== undefined;
  const hasDoorway = building.doorway !== undefined;
  const isJail = building.id === "jail";
  const top = GROUND_Y - clipHeight;

  return (x: number, y: number): boolean => {
    const sy = top + y;
    // Door
    if (x >= doorX && x < doorX + 24 && sy >= GROUND_Y - 44 && sy < GROUND_Y) {
      return true;
    }
    // Cell bars
    if (
      isJail &&
      x >= CELL_X - 50 &&
      x < CELL_X + 50 &&
      sy >= GROUND_Y - 45 &&
      sy < GROUND_Y - 3
    ) {
      return true;
    }
    // Name sign
    if (
      hasName &&
      x >= boardsLeft &&
      sy >= GROUND_Y - 62 &&
      sy < GROUND_Y - 47
    ) {
      return true;
    }
    // Place boards (conditions, hours, offers)
    if (hasDoorway && x >= boardsLeft && x < doorX) {
      if (sy >= GROUND_Y - 112 && sy < GROUND_Y - 65) {
        return true;
      }
      if (sy >= GROUND_Y - 42 && sy < GROUND_Y - 12) {
        return true;
      }
    }
    return false;
  };
}

function countChecked(
  clip: SeenClip,
  left: number,
  top: number,
  isCovered: (x: number, y: number) => boolean,
): number {
  let count = 0;
  for (let y = 0; y < clip.height; y++) {
    for (let x = 0; x < clip.width; x++) {
      if (
        left + x >= 0 &&
        left + x < VIEW_WIDTH &&
        top + y >= 0 &&
        top + y < VIEW_HEIGHT &&
        clip.at(x, y) &&
        !isCovered(x, y)
      ) {
        count++;
      }
    }
  }
  return count;
}

function solidPicture(
  width: number,
  height: number,
  pixelAt: (x: number, y: number) => readonly [number, number, number, number],
): Picture {
  const data = new Uint8ClampedArray(4 * width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(pixelAt(x, y), 4 * (y * width + x));
    }
  }
  return { width, height, data };
}

function hex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

describe("street from clips in the street view", () => {
  const artwork = realArtwork();

  it("draws every front matching its file where uncovered, by day", () => {
    const recording = recordingSurface();
    const view = createStreetView(recording.surface, testConfig, artwork);

    for (const { cityStart, building } of allBuildings) {
      const sheet = `fronts/${building.id}` as const;
      const clip = clipOfFile(sheet, true);
      const camera = cityStart + building.x + Math.floor(building.width / 2);
      view.draw(makeState(camera, 12));
      const left = MIDDLE + distance(camera, cityStart + building.x);
      const top = GROUND_Y - clip.height;
      const covered = isFrontCovered(building, clip.height);
      expect(countChecked(clip, left, top, covered), sheet).toBeGreaterThan(
        100,
      );
      expect(differences(recording, clip, left, top, covered), sheet).toEqual(
        [],
      );
    }
  });

  it("draws fronts matching their files at night", () => {
    const recording = recordingSurface();
    const view = createStreetView(recording.surface, testConfig, artwork);
    const sample = new Set(["junkyard", "bakery", "jail", "greyFlats", "bank"]);

    for (const { cityStart, building } of allBuildings) {
      if (!sample.has(building.id)) {
        continue;
      }
      const sheet = `fronts/${building.id}` as const;
      const clip = clipOfFile(sheet, false);
      const camera = cityStart + building.x + Math.floor(building.width / 2);
      view.draw(makeState(camera, 22));
      const left = MIDDLE + distance(camera, cityStart + building.x);
      const top = GROUND_Y - clip.height;
      const covered = isFrontCovered(building, clip.height);
      expect(differences(recording, clip, left, top, covered), sheet).toEqual(
        [],
      );
    }
  });

  it.each([
    { label: "day", hour: 12, isDay: true },
    { label: "night", hour: 22, isDay: false },
  ])(
    "draws open and closed doors matching street/doors ($label)",
    ({ hour, isDay }) => {
      // Bakery is open at 12 and closed at 22; pharmacy has no doorway (always closed).
      const bakery = allBuildings.find(
        ({ building }) => building.id === "bakery",
      )!;
      const pharmacy = allBuildings.find(
        ({ building }) => building.id === "pharmacy",
      )!;
      const closedDoor = clipOfFile("street/doors", isDay, 0);
      const openDoor = clipOfFile("street/doors", isDay, 1);

      const bakeryDoorX =
        bakery.cityStart + bakery.building.x + bakery.building.doorway!.x;
      const recBakery = drawAt(bakeryDoorX, hour, artwork);
      expect(
        differences(
          recBakery,
          isDay ? openDoor : closedDoor,
          MIDDLE,
          GROUND_Y - 44,
        ),
      ).toEqual([]);

      const pharmacyDoorX =
        pharmacy.cityStart + pharmacy.building.x + pharmacy.building.width - 38;
      const recPharmacy = drawAt(pharmacyDoorX, hour, artwork);
      expect(
        differences(recPharmacy, closedDoor, MIDDLE, GROUND_Y - 44),
      ).toEqual([]);
    },
  );

  it.each([
    { label: "day", hour: 12, isDay: true },
    { label: "night", hour: 22, isDay: false },
  ])(
    "draws the station, stairs and closed door matching their files ($label)",
    ({ hour, isDay }) => {
      const south = cities[0];
      const { station } = south;
      const camera = station.x + Math.floor(station.width / 2);
      const recording = drawAt(camera, hour, artwork);
      const left = MIDDLE + distance(camera, station.x);

      const stationClip = clipOfFile("street/station", isDay);
      const top = GROUND_Y - stationClip.height;
      const covered = (x: number, y: number): boolean => {
        const sy = top + y;
        // Four doors
        if (
          sy >= GROUND_Y - 44 &&
          station.doors.some((door) => x >= door.x && x < door.x + door.width)
        ) {
          return true;
        }
        // Door labels and SUBWAY board
        if (sy >= GROUND_Y - 84 && sy < GROUND_Y - 44 && x < station.window.x) {
          return true;
        }
        // Ticket window boards
        if (
          x >= station.window.x &&
          x < station.window.x + station.window.width &&
          sy >= GROUND_Y - 78 &&
          sy < GROUND_Y - 46
        ) {
          return true;
        }
        return false;
      };
      expect(differences(recording, stationClip, left, top, covered)).toEqual(
        [],
      );

      const stairs = clipOfFile("street/stairs", isDay);
      const closed = clipOfFile("street/doors", isDay, 0);
      for (const door of station.doors) {
        const expected = door.to === south.name ? closed : stairs;
        expect(
          differences(recording, expected, left + door.x, GROUND_Y - 44),
          door.to,
        ).toEqual([]);
      }
    },
  );

  it.each([
    { label: "day", hour: 12, isDay: true },
    { label: "night", hour: 22, isDay: false },
  ])(
    "draws the empty cell bars matching street/cell-bars ($label)",
    ({ hour, isDay }) => {
      const recording = drawAt(JAIL_X, hour, artwork);
      const bars = clipOfFile("street/cell-bars", isDay);
      expect(
        differences(recording, bars, MIDDLE - 50, GROUND_Y - 42 - 3),
      ).toEqual([]);
    },
  );

  it.each([
    { label: "day", hour: 12, isDay: true },
    { label: "night", hour: 22, isDay: false },
  ])(
    "draws the junkyard heap, posts and dog in its three clips ($label)",
    ({ hour, isDay }) => {
      const front = clipOfFile("fronts/junkyard", isDay);
      const heap = clipOfFile("street/heap", isDay);
      const post = clipOfFile("street/junkyard-post", isDay);
      const fenceTop = GROUND_Y - front.height;

      const camera = 160;
      const left = MIDDLE + distance(camera, 0);

      // Without dog (character hidden at allNightStore): heap and posts visible.
      const recQuiet = drawAt(camera, hour, artwork, HIDDEN);
      const heapLeft = left + 226 - Math.floor(heap.width / 2);
      const heapTop = fenceTop - heap.height;
      expect(differences(recQuiet, heap, heapLeft, heapTop)).toEqual([]);

      const postCovered = (_x: number, y: number): boolean => {
        const sy = GROUND_Y - post.height + y;
        if (sy >= fenceTop) {
          return true;
        }
        // Hours, name and offer boards
        return (
          (sy >= GROUND_Y - 80 && sy < GROUND_Y - 65) ||
          (sy >= GROUND_Y - 62 && sy < GROUND_Y - 47) ||
          (sy >= GROUND_Y - 42 && sy < GROUND_Y - 12)
        );
      };
      for (const postX of [20, 70]) {
        expect(
          countChecked(post, left + postX, GROUND_Y - post.height, postCovered),
        ).toBeGreaterThan(0);
        expect(
          differences(
            recQuiet,
            post,
            left + postX,
            GROUND_Y - post.height,
            postCovered,
          ),
          `post ${postX}`,
        ).toEqual([]);
      }

      // Three dog clips: open (col 1), shut (col 0), bone (col 2).
      const dogCases: readonly {
        readonly name: string;
        readonly col: number;
        readonly activity: CharacterState["activity"];
      }[] = [
        {
          name: "open",
          col: 1,
          activity: {
            kind: "entering",
            elapsedMs: 0,
            durationMs: 500,
            place: "junkyard",
          },
        },
        {
          name: "shut",
          col: 0,
          activity: {
            kind: "entering",
            elapsedMs: 300,
            durationMs: 500,
            place: "junkyard",
          },
        },
        {
          name: "bone",
          col: 2,
          activity: {
            kind: "inside",
            elapsedMs: 100,
            durationMs: 1000,
            place: "junkyard",
            traded: true,
            refusal: null,
          },
        },
      ];
      for (const { name, col, activity } of dogCases) {
        const dog = clipOfFile("street/dog", isDay, col);
        const rec = drawAt(camera, hour, artwork, activity);
        const dogLeft = left + 226 - Math.floor(dog.width / 2);
        const dogTop = fenceTop - dog.height;
        expect(differences(rec, dog, dogLeft, dogTop), name).toEqual([]);
      }
    },
  );

  it.each([
    { label: "day", hour: 12, isDay: true },
    { label: "night", hour: 22, isDay: false },
  ])(
    "draws sky, moving pavement, road, open land, signposts and yard ($label)",
    ({ hour, isDay }) => {
      const sky = clipOfFile("street/sky", isDay);
      const pavement = clipOfFile("street/pavement", isDay);
      const road = clipOfFile("street/road", isDay);
      const hills = clipOfFile("street/hills", isDay);
      const meadow = clipOfFile("street/meadow", isDay);
      const signPost = clipOfFile("street/sign-post", isDay);
      const yard = clipOfFile("street/yard", isDay);

      // Pavement moves with the street; sky and road do not.
      for (const camera of [800, 807]) {
        const rec = drawAt(camera, hour, artwork);
        for (let x = 0; x < VIEW_WIDTH; x++) {
          const worldX = wrap(camera - MIDDLE + x);
          for (let y = 0; y < pavement.height; y++) {
            expect(
              rec.at(x, GROUND_Y + y),
              `pavement ${camera} ${x},${y}`,
            ).toBe(pavement.at(worldX % pavement.width, y));
          }
          for (let y = 0; y < road.height; y++) {
            expect(rec.at(x, KERB_Y + y), `road ${x},${y}`).toBe(
              road.at(x % road.width, y),
            );
          }
        }
        // Top row of sky above nightStore (height < 124) does not move with camera.
        for (let x = 110; x < 200; x++) {
          expect(rec.at(x, 0), `sky ${camera} ${x}`).toBe(
            sky.at(x % sky.width, 0),
          );
        }
      }

      // Open land: hills, meadow over hills, signposts.
      const openStart = cities[0].length;
      const openMid = openStart + 100;
      const recOpen = drawAt(openMid, hour, artwork);
      const openLeft = MIDDLE + distance(openMid, openStart);

      // Sign at x = 100 from openStart: "← SOUTH CITY" (12 chars -> 94px) + 12 = 106px wide.
      const signLeft = MIDDLE - 53;
      expect(
        differences(recOpen, signPost, signLeft + 14, GROUND_Y - 38),
      ).toEqual([]);
      expect(
        differences(recOpen, signPost, signLeft + 88, GROUND_Y - 38),
      ).toEqual([]);

      // Check sky, hills and meadow away from the sign (right of sign: x in 230..310).
      for (let sx = 230; sx < 310; sx++) {
        const ox = sx - openLeft;
        for (let sy = 0; sy < GROUND_Y; sy++) {
          const meadowY = sy - (GROUND_Y - meadow.height);
          const hillsY = sy - (GROUND_Y - hills.height);
          const expected =
            (meadowY >= 0
              ? meadow.at(ox % meadow.width, meadowY)
              : undefined) ??
            (hillsY >= 0 ? hills.at(ox % hills.width, hillsY) : undefined) ??
            sky.at(sx % sky.width, sy);
          expect(recOpen.at(sx, sy), `open ${sx},${sy}`).toBe(expected);
        }
      }

      // Yard between pawnShop (ends 2620) and books (starts 2680) in South City.
      const recYard = drawAt(2650, hour, artwork);
      const cityLeft = MIDDLE + distance(2650, 0);
      for (let sx = MIDDLE - 20; sx < MIDDLE + 20; sx++) {
        const cx = sx - cityLeft;
        for (let y = 0; y < yard.height; y++) {
          const colour = yard.at(cx % yard.width, y);
          if (colour) {
            expect(
              recYard.at(sx, GROUND_Y - yard.height + y),
              `yard ${sx},${y}`,
            ).toBe(colour);
          }
        }
      }
    },
  );

  it.each([
    { label: "day", hour: 12, isDay: true },
    { label: "night", hour: 22, isDay: false },
  ])(
    "cuts off city and open land at their edges and wraps across the end of the line ($label)",
    ({ hour, isDay }) => {
      const sky = clipOfFile("street/sky", isDay);
      const hills = clipOfFile("street/hills", isDay);
      const meadow = clipOfFile("street/meadow", isDay);
      const hardware = clipOfFile("fronts/hardware", isDay);
      const junkyard = clipOfFile("fronts/junkyard", isDay);

      // Boundary between South City (ends 4920) and its open land (starts 4920).
      const boundary = cities[0].length;
      const recEdge = drawAt(boundary, hour, artwork);
      expect(
        differences(
          recEdge,
          hardware,
          MIDDLE - hardware.width,
          GROUND_Y - hardware.height,
          isFrontCovered(
            cities[0].buildings[cities[0].buildings.length - 1],
            hardware.height,
          ),
        ),
      ).toEqual([]);
      for (let sx = MIDDLE; sx < MIDDLE + 40; sx++) {
        const ox = sx - MIDDLE;
        for (let sy = 0; sy < GROUND_Y; sy++) {
          const meadowY = sy - (GROUND_Y - meadow.height);
          const hillsY = sy - (GROUND_Y - hills.height);
          const expected =
            (meadowY >= 0
              ? meadow.at(ox % meadow.width, meadowY)
              : undefined) ??
            (hillsY >= 0 ? hills.at(ox % hills.width, hillsY) : undefined) ??
            sky.at(sx % sky.width, sy);
          expect(recEdge.at(sx, sy), `edge ${sx},${sy}`).toBe(expected);
        }
      }

      // Wrap across the end of the line: camera = 0 has North open land on the left and junkyard on the right.
      const recWrap = drawAt(0, hour, artwork);
      const northOpenLen = cities[3].openLand.length;
      for (let sx = MIDDLE - 40; sx < MIDDLE; sx++) {
        const ox = northOpenLen - (MIDDLE - sx);
        for (let sy = 0; sy < GROUND_Y; sy++) {
          const meadowY = sy - (GROUND_Y - meadow.height);
          const hillsY = sy - (GROUND_Y - hills.height);
          const expected =
            (meadowY >= 0
              ? meadow.at(ox % meadow.width, meadowY)
              : undefined) ??
            (hillsY >= 0 ? hills.at(ox % hills.width, hillsY) : undefined) ??
            sky.at(sx % sky.width, sy);
          expect(recWrap.at(sx, sy), `wrap left ${sx},${sy}`).toBe(expected);
        }
      }
      expect(
        differences(
          recWrap,
          junkyard,
          MIDDLE,
          GROUND_Y - junkyard.height,
          isFrontCovered(cities[0].buildings[0], junkyard.height),
        ),
      ).toEqual([]);
    },
  );

  it("places clips of other sizes according to TS-3.4", () => {
    const customSky = solidPicture(10, GROUND_Y, () => [10, 20, 30, 255]);
    const customPavement = solidPicture(7, 21, (x) => [
      30 + x * 25,
      100,
      150,
      255,
    ]);
    const customHills = solidPicture(13, 50, (x) => [20, 80 + x * 10, 40, 255]);
    const customMeadow = solidPicture(11, 25, (x) => [
      60 + x * 15,
      180,
      60,
      255,
    ]);
    const customYard = solidPicture(17, 40, (x) => [120 + x * 6, 90, 70, 255]);
    const customGreyFlats = solidPicture(260, 60, () => [180, 140, 100, 255]);
    const customJunkyard = solidPicture(320, 30, () => [110, 80, 50, 255]);
    const customHeap = solidPicture(124, 20, () => [200, 190, 170, 255]);
    const customDog = solidPicture(34, 20, () => [40, 30, 25, 255]);

    const overrides: Partial<Record<SheetName, Picture>> = {
      "street/sky": customSky,
      "street/pavement": customPavement,
      "street/hills": customHills,
      "street/meadow": customMeadow,
      "street/yard": customYard,
      "fronts/greyFlats": customGreyFlats,
      "fronts/junkyard": customJunkyard,
      "street/heap": customHeap,
      "street/dog": customDog,
    };

    const customArtwork: Artwork = {
      count: (sheet, what) => artwork.count(sheet, what),
      clip: (sheet, row, column) =>
        overrides[sheet] ?? artwork.clip(sheet, row, column),
    };

    // Pavement of width 7 aligns to worldX % 7.
    for (const camera of [500, 503]) {
      const rec = drawAt(camera, 12, customArtwork);
      for (let sx = 0; sx < 35; sx++) {
        const col = (camera - MIDDLE + sx) % 7;
        expect(rec.at(sx, GROUND_Y)).toBe(hex(30 + col * 25, 100, 150));
      }
    }

    // Hills (height 50, width 13) and meadow (height 25, width 11) cut off at end of open land (5400).
    const openEnd = cities[0].length + cities[0].openLand.length;
    const recOpenEnd = drawAt(openEnd, 12, customArtwork);
    const oxLast = cities[0].openLand.length - 1;
    // Above hills: sky
    expect(recOpenEnd.at(MIDDLE - 1, GROUND_Y - 51)).toBe(hex(10, 20, 30));
    // Hills above meadow
    expect(recOpenEnd.at(MIDDLE - 1, GROUND_Y - 30)).toBe(
      hex(20, 80 + (oxLast % 13) * 10, 40),
    );
    // Meadow over hills
    expect(recOpenEnd.at(MIDDLE - 1, GROUND_Y - 1)).toBe(
      hex(60 + (oxLast % 11) * 15, 180, 60),
    );
    // Just inside West City: neither hills nor meadow leaks past openEnd.
    expect(recOpenEnd.at(MIDDLE, GROUND_Y - 1)).not.toBe(
      hex(60 + ((oxLast + 1) % 11) * 15, 180, 60),
    );

    // Yard (height 40, width 17) in the gap 2620..2680 of South City.
    const recYard = drawAt(2650, 12, customArtwork);
    expect(recYard.at(MIDDLE, GROUND_Y - 41)).toBe(hex(10, 20, 30));
    expect(recYard.at(MIDDLE, GROUND_Y - 40)).toBe(
      hex(120 + (2650 % 17) * 6, 90, 70),
    );

    // Front of height 60 stands on GROUND_Y, with sky directly above it.
    const greyFlats = allBuildings.find(
      ({ building }) => building.id === "greyFlats",
    )!;
    const recFlats = drawAt(
      greyFlats.cityStart + greyFlats.building.x + 100,
      12,
      customArtwork,
    );
    expect(recFlats.at(MIDDLE, GROUND_Y - 61)).toBe(hex(10, 20, 30));
    expect(recFlats.at(MIDDLE, GROUND_Y - 60)).toBe(hex(180, 140, 100));
    expect(recFlats.at(MIDDLE, GROUND_Y - 1)).toBe(hex(180, 140, 100));

    // Junkyard fence of height 30: heap and dog stand on its upper edge (GROUND_Y - 30 = 94).
    const recJunk = drawAt(160, 12, customArtwork, {
      kind: "entering",
      elapsedMs: 0,
      durationMs: 500,
      place: "junkyard",
    });
    const dogScreenX = MIDDLE + (226 - 160);
    // Dog at y = 74..93, heap beside dog at y = 74..93, fence at y = 94..123.
    expect(recJunk.at(dogScreenX, GROUND_Y - 30)).toBe(hex(110, 80, 50));
    expect(recJunk.at(dogScreenX, GROUND_Y - 31)).toBe(hex(40, 30, 25));
    expect(recJunk.at(dogScreenX, GROUND_Y - 50)).toBe(hex(40, 30, 25));
    expect(recJunk.at(dogScreenX, GROUND_Y - 51)).toBe(hex(10, 20, 30));
    expect(recJunk.at(dogScreenX - 30, GROUND_Y - 31)).toBe(hex(200, 190, 170));
  });

  it("ends the yards at the end of the city, whatever the height of the hills", () => {
    const yard = solidPicture(16, 60, () => [120, 90, 70, 255]);
    const low = solidPicture(10, 5, () => [20, 80, 40, 255]);
    const withHighYard: Artwork = {
      count: (sheet, what) => artwork.count(sheet, what),
      clip(sheet, row, column) {
        if (sheet === "street/yard") {
          return yard;
        }
        return sheet === "street/hills" || sheet === "street/meadow"
          ? low
          : artwork.clip(sheet, row, column);
      },
    };
    const recording = drawAt(cities[0].length, 12, withHighYard);
    const sky = clipOfFile("street/sky");
    const y = GROUND_Y - 10;
    // The sign of the open land stands further right.
    for (let x = MIDDLE; x < MIDDLE + 40; x++) {
      expect(recording.at(x, y), `${x}`).toBe(sky.at(x % sky.width, y));
    }
  });

  it("fails draw when a letter needed on a sign is missing in the Artwork", () => {
    const broken: Artwork = {
      count: (sheet, what) => artwork.count(sheet, what),
      clip(sheet, row, column) {
        if (sheet === "letters" && column === "J") {
          throw new Error('missing letter "J"');
        }
        return artwork.clip(sheet, row, column);
      },
    };
    const recording = recordingSurface();
    const view = createStreetView(recording.surface, testConfig, broken);
    expect(() => view.draw(makeState(160, 12))).toThrow();
  });
});
