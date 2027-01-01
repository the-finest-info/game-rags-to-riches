import { describe, expect, it } from "vitest";
import { cities } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import { VIEW_WIDTH } from "../rules/map";
import { realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { clipOfFile, coveredPlaces, doorAt, readText } from "../testing/street";
import { recordingSurface } from "../testing/surface";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

type JobPlace = "petrol" | "carpets" | "danceHall" | "library" | "theatre";

const middle = VIEW_WIDTH / 2;

function draw(
  x: number,
  character: Partial<GameState["character"]> = {},
  hour = 12,
  config = testConfig,
) {
  const recording = recordingSurface();
  const state = startGame(config, seededRandom());
  createStreetView(recording.surface, config, realArtwork()).draw({
    ...state,
    time: { ...state.time, hour },
    character: { ...state.character, x, ...character },
  });
  return recording;
}

const JOB_PLACES = new Set<string>([
  "petrol",
  "carpets",
  "danceHall",
  "library",
  "theatre",
]);

const workplaces = cities.flatMap((city, index) => {
  const start = cities
    .slice(0, index)
    .reduce((sum, { length, openLand }) => sum + length + openLand.length, 0);
  return city.buildings.flatMap(({ id, x, width, doorway }) =>
    doorway && JOB_PLACES.has(doorway.place)
      ? [
          {
            city: city.name,
            id,
            x: start + x,
            width,
            doorX: doorway.x,
            place: doorway.place as JobPlace,
          },
        ]
      : [],
  );
});

const expectedBoards: Record<JobPlace, readonly string[]> = {
  petrol: ["12PM-5PM", "WASH CARS", "3H $9"],
  carpets: ["8AM-11AM", "CARRY CARPETS", "6H $20"],
  danceHall: ["9AM-12PM", "SWEEP FLOORS", "2H $6"],
  library: ["10AM-4PM", "SORT BOOKS", "2H $6.50"],
  theatre: ["12PM-3PM", "BUILD STAGES", "5H $16"],
};

function drawPlace(
  place: (typeof workplaces)[number],
  hour: number,
  config = testConfig,
) {
  // Character is inside so it does not cover the front.
  const activity = {
    kind: "inside",
    elapsedMs: 0,
    durationMs: 1000,
    place: place.place,
    traded: false,
    refusal: null,
  } as const;
  return draw(place.x + place.width / 2, { activity }, hour, config);
}

function boardLines(
  recording: ReturnType<typeof draw>,
  width: number,
  hour: number,
): string[] {
  const seen = Math.min(width, VIEW_WIDTH);
  return [
    [GROUND_Y - 80, GROUND_Y - 66],
    [GROUND_Y - 42, GROUND_Y - 28],
    [GROUND_Y - 27, GROUND_Y - 12],
  ]
    .map(([top, bottom]) =>
      readText(
        recording,
        { left: middle - seen / 2, right: middle + seen / 2, top, bottom },
        hour === 12,
      ),
    )
    .filter((text) => text !== "");
}

describe("boards of irregular places of work", () => {
  it.each(
    workplaces.flatMap((place) => [12, 22].map((hour) => ({ ...place, hour }))),
  )(
    "shows the boards of $id in $city at $hour o'clock",
    ({ hour, ...place }) => {
      const recording = drawPlace(place, hour);
      expect(boardLines(recording, place.width, hour)).toEqual(
        expectedBoards[place.place],
      );
    },
  );

  it("updates the boards when another job is assigned to a place", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const config = {
      ...testConfig,
      workplaces: { ...testConfig.workplaces, petrol: "carryCarpets" as const },
    };
    const recording = drawPlace(petrol, 12, config);
    expect(boardLines(recording, petrol.width, 12)).toEqual(
      expectedBoards.carpets,
    );
  });

  it.each(
    workplaces.flatMap((place) => [12, 22].map((hour) => ({ ...place, hour }))),
  )(
    "fits the longest title, hours and pay inside $id and left of its door at $hour o'clock",
    ({ hour, ...place }) => {
      const longest = {
        opensAt: 10,
        closesAt: 23,
        openDays: 5,
        title: "V X Z 01234567",
        hours: 12,
        payCents: 99999,
        food: 10,
        rest: 10,
        isHard: false,
      };
      const config = {
        ...testConfig,
        sweepFloors: longest,
        washCars: longest,
        carryCarpets: longest,
        sortBooks: longest,
        buildStages: longest,
      };
      const recording = drawPlace(place, hour, config);
      expect(boardLines(recording, place.width, hour)).toEqual([
        "MON-FRI 10AM-11PM",
        "V X Z 01234567",
        "12H $999.99",
      ]);

      // Every pixel of the boards stays inside the front and strictly left of the door.
      const left = middle - place.width / 2;
      expect(
        coveredPlaces(recording, place.id, left, place.doorX, hour === 12),
      ).toEqual([]);
    },
  );

  it("opens and closes the doorway of a place of work by its job's hours", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const doorOf = (hour: number) => {
      // Stand beside the door so the character does not cover it.
      const recording = draw(petrol.x + petrol.doorX + 50, {}, hour);
      return doorAt(recording, middle - 50);
    };
    expect([11, 12, 16, 17].map(doorOf)).toEqual([
      "closed",
      "open",
      "open",
      "closed",
    ]);
  });
});

describe("dark picture while reading or working", () => {
  it("fills every pixel with the dark colour of the ride in daytime and at night", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const activities: readonly GameState["character"]["activity"][] = [
      { kind: "riding", elapsedMs: 500, durationMs: 1500, to: "West City" },
      { kind: "reading", place: "petrol" },
      { kind: "working", job: "washCars", elapsedMs: 500, durationMs: 2000 },
    ];
    const [ride, ...others] = activities.flatMap((activity) =>
      [12, 22].map((hour) => {
        const recording = draw(
          petrol.x + petrol.doorX + 12,
          { activity },
          hour,
        );
        expect(recording.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
        return new Set(recording.picture().split(","));
      }),
    );
    expect(ride.size).toBe(1);
    for (const colours of others) {
      expect(colours).toEqual(ride);
    }
  });

  it("keeps showing the street while entering a place of work", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const recording = draw(petrol.x + petrol.doorX + 12, {
      activity: {
        kind: "entering",
        elapsedMs: 500,
        durationMs: 1000,
        place: "petrol",
      },
    });
    expect(recording.at(0, 0)).toBe(clipOfFile("street/sky").at(0, 0));
  });
});
