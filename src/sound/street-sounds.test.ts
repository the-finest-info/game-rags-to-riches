import { describe, expect, it } from "vitest";
import type { SoundName } from "../assets/sounds";
import { cities, type DoorwayKind } from "../rules/cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
} from "../rules/game";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { loopsOf, soundsBetween } from "./heard";

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const leave: Actions = { walk: null, presses: new Set(["leave"]) };

function doorwayOf(place: DoorwayKind): number {
  let cityStart = 0;
  for (const city of cities) {
    for (const { x, doorway } of city.buildings) {
      if (doorway?.place === place) {
        return cityStart + x + doorway.x + doorway.width / 2;
      }
    }
    cityStart += city.length + city.openLand.length;
  }
  throw new Error(`no doorway for ${place}`);
}

function playUntil(
  initial: GameState,
  first: Actions,
  decide: (state: GameState) => Actions,
  done: (state: GameState) => boolean,
  maxSteps = 2_000,
) {
  const random = seededRandom();
  const singles: SoundName[] = [];
  const loopCounts = new Map<SoundName, number>();
  let state = initial;
  for (let i = 0; i < maxSteps; i++) {
    const actions = i === 0 ? first : decide(state);
    const next = step(state, actions, config, random);
    singles.push(...soundsBetween(state, next, config));
    for (const name of loopsOf(next, config).keys()) {
      loopCounts.set(name, (loopCounts.get(name) ?? 0) + 1);
    }
    state = next;
    if (i > 0 && done(state)) {
      return { state, singles, loopCounts };
    }
  }
  throw new Error("visit did not finish in time");
}

function startAt(
  x: number,
  hour = 12,
  player: Partial<PlayerState> = {},
): GameState {
  const base = startGame(config, seededRandom());
  return {
    ...base,
    time: { ...base.time, hour },
    character: { ...base.character, x },
    player: { ...base.player, ...player },
  };
}

describe("whole visits played with step()", () => {
  it("plays go-in and come-out for a purchase", () => {
    const initial = startAt(doorwayOf("allNightStore"), 12, {
      moneyCents: config.allNightStore.priceCents,
      bottles: 0,
    });
    const { singles } = playUntil(
      initial,
      enter,
      () => none,
      (state) => state.character.activity.kind === "standing",
    );
    expect(singles).toEqual(["go-in", "come-out"]);
  });

  it("plays go-in and no-money for a visit without money", () => {
    const initial = startAt(doorwayOf("allNightStore"), 12, {
      moneyCents: 0,
      bottles: 0,
    });
    const { singles } = playUntil(
      initial,
      enter,
      () => none,
      (state) => state.character.activity.kind === "standing",
    );
    expect(singles).toEqual(["go-in", "no-money"]);
  });

  it("plays go-in and come-out for a hostel by night", () => {
    const initial = startAt(doorwayOf("hostel"), 22, {
      moneyCents: config.hostel.priceCents,
    });
    const { singles } = playUntil(
      initial,
      enter,
      () => none,
      (state) => state.character.activity.kind === "standing",
    );
    expect(singles).toEqual(["go-in", "come-out"]);
  });

  it("plays go-in and come-out for sleep in an own room in the daytime, and nothing of the street meanwhile", () => {
    const initial = startAt(doorwayOf("westRooms"), 12, {
      moneyCents: 0,
      roomUntilDay: { westRooms: 8 },
    });
    const loopsAsleep = new Set<number>();
    const { singles } = playUntil(
      initial,
      enter,
      (state) => {
        if (state.character.activity.kind === "sleeping") {
          loopsAsleep.add(loopsOf(state, config).size);
        }
        return none;
      },
      (state) => state.character.activity.kind === "standing",
    );
    expect(singles).toEqual(["go-in", "come-out"]);
    // It has slept, and each time nothing was heard.
    expect(loopsAsleep).toEqual(new Set([0]));
  });

  it("plays go-in, subway loop during the ride, and come-out for a subway ride", () => {
    const south = cities[0];
    const door = south.station.doors.find(({ to }) => to === "West City")!;
    const initial = startAt(south.station.x + door.x + door.width / 2, 12, {
      tickets: 1,
    });
    const { singles, loopCounts } = playUntil(
      initial,
      enter,
      () => none,
      (state) => state.character.activity.kind === "standing",
    );
    expect(singles).toEqual(["go-in", "come-out"]);
    expect(loopCounts.get("subway")).toBeGreaterThan(0);
  });

  it("plays go-in and come-out for a visit to the bank", () => {
    const initial = startAt(doorwayOf("bank"), 12);
    const { singles } = playUntil(
      initial,
      enter,
      (state) => (state.character.activity.kind === "banking" ? leave : none),
      (state) => state.character.activity.kind === "standing",
    );
    expect(singles).toEqual(["go-in", "come-out"]);
  });

  it("plays unshaved when refused at an irregular job and come-out when done", () => {
    const petrolX = doorwayOf("petrol");
    const refused = playUntil(
      startAt(petrolX, 13, { haircutUntilDay: 0, alcohol: 0 }),
      enter,
      (state) => (state.character.activity.kind === "reading" ? leave : none),
      (state) => state.character.activity.kind === "standing",
    );
    expect(refused.singles).toEqual(["go-in", "unshaved"]);

    const done = playUntil(
      startAt(petrolX, 13, { haircutUntilDay: 5, alcohol: 0 }),
      enter,
      (state) => (state.character.activity.kind === "reading" ? enter : none),
      (state) => state.character.activity.kind === "standing",
    );
    expect(done.singles).toEqual(["go-in", "come-out"]);
  });

  it("plays dog-angry without a bone, and dog-happy once with a bone", () => {
    const junkyardX = doorwayOf("junkyard");

    const withoutBone = playUntil(
      startAt(junkyardX, 12, { bones: 0, bottles: 0 }),
      enter,
      () => none,
      (state) => state.character.activity.kind === "standing",
    );
    expect(withoutBone.singles).toEqual(["go-in", "come-out"]);
    expect(withoutBone.loopCounts.get("dog-angry")).toBeGreaterThan(0);

    const withBone = playUntil(
      startAt(junkyardX, 12, { bones: 1, bottles: 0 }),
      enter,
      () => none,
      (state) => state.character.activity.kind === "standing",
    );
    expect(withBone.singles).toEqual(["go-in", "dog-happy", "come-out"]);
    expect(withBone.loopCounts.get("dog-angry")).toBeGreaterThan(0);
    expect(withBone.loopCounts.get("dog-angry")!).toBeLessThan(
      withoutBone.loopCounts.get("dog-angry")!,
    );
  });
});
