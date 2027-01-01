import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as baseConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { Inside } from "./character";
import {
  type CareerJob,
  cities,
  type DoorwayKind,
  type SchoolKind,
} from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import type { Refusal } from "./jobs";
import type { ShopKind } from "./trades";

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };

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

function enterPlace(
  place: DoorwayKind,
  options: {
    readonly config?: Config;
    readonly hour?: number;
    readonly day?: number;
    readonly elapsedMs?: number;
    readonly player?: Partial<PlayerState>;
  } = {},
): GameState {
  const config = options.config ?? baseConfig;
  const random = seededRandom();
  const base = startGame(config, random);
  let state: GameState = {
    ...base,
    time: {
      ...base.time,
      day: options.day ?? base.time.day,
      hour: options.hour ?? 12,
      elapsedMs: options.elapsedMs ?? 0,
    },
    character: {
      ...base.character,
      x: doorwayOf(place),
    },
    player: {
      ...base.player,
      ...options.player,
    },
  };

  state = step(state, enter, config, random);
  expect(state.character.activity.kind, `entering ${place}`).toBe("entering");

  const steps = Math.ceil(
    (config.doorway.enterDurationSeconds * 1000) / STEP_MS,
  );
  for (let i = 0; i < steps; i++) {
    state = step(state, none, config, random);
  }
  return state;
}

function expectInside(state: GameState, refusal: Refusal | null): void {
  expect(state.character.activity.kind).toBe("inside");
  expect((state.character.activity as Inside).refusal).toBe(refusal);
}

describe("Inside.refusal for shops", () => {
  const sellingShops: readonly {
    readonly place: ShopKind;
    readonly price: number;
    readonly hour: number;
  }[] = [
    {
      place: "allNightStore",
      price: baseConfig.allNightStore.priceCents,
      hour: 12,
    },
    { place: "foodShop", price: baseConfig.foodShop.priceCents, hour: 12 },
    { place: "wineShop", price: baseConfig.wineShop.priceCents, hour: 12 },
    {
      place: "liquorStore",
      price: baseConfig.liquorStore.priceCents,
      hour: 12,
    },
    { place: "snackBar", price: baseConfig.snackBar.priceCents, hour: 12 },
    {
      place: "allNightSnackBar",
      price: baseConfig.allNightSnackBar.priceCents,
      hour: 12,
    },
    { place: "restaurant", price: baseConfig.restaurant.priceCents, hour: 12 },
    { place: "bar", price: baseConfig.bar.priceCents, hour: 22 },
    { place: "barber", price: baseConfig.barber.priceCents, hour: 12 },
    { place: "butcher", price: baseConfig.butcher.priceCents, hour: 12 },
  ];

  it.each(sellingShops)(
    "sets noMoney just below price and null at price for $place",
    ({ place, price, hour }) => {
      const short = enterPlace(place, {
        hour,
        player: { moneyCents: price - 1, bottles: 0 },
      });
      expectInside(short, "noMoney");
      expect((short.character.activity as Inside).traded).toBe(false);

      const exact = enterPlace(place, {
        hour,
        player: { moneyCents: price, bottles: 0 },
      });
      expectInside(exact, null);
      expect((exact.character.activity as Inside).traded).toBe(true);
    },
  );

  it.each(["allNightStore", "foodShop", "wineShop", "liquorStore"] as const)(
    "sets refusal to null when selling a bottle without money at %s",
    (place) => {
      const state = enterPlace(place, {
        hour: 12,
        player: { moneyCents: 0, bottles: 1 },
      });
      expectInside(state, null);
      expect((state.character.activity as Inside).traded).toBe(true);
    },
  );

  it("sets refusal to null at pawn shop without tickets, junkyard without bone or full bottles, and soup kitchen", () => {
    expectInside(
      enterPlace("pawnShop", {
        hour: 12,
        player: { moneyCents: 0, tickets: 0 },
      }),
      null,
    );

    expectInside(
      enterPlace("junkyard", {
        hour: 12,
        player: { moneyCents: 0, bones: 0, bottles: 0 },
      }),
      null,
    );

    expectInside(
      enterPlace("junkyard", {
        hour: 12,
        player: {
          moneyCents: 0,
          bones: 1,
          bottles: baseConfig.bottles.carryLimit,
        },
      }),
      null,
    );

    const soup = enterPlace("soupKitchen", {
      hour: 12,
      player: { moneyCents: 0 },
    });
    expectInside(soup, null);
    expect((soup.character.activity as Inside).traded).toBe(true);
  });
});

describe("Inside.refusal for hostel and rented rooms", () => {
  it("handles hostel by night and by day", () => {
    const price = baseConfig.hostel.priceCents;

    // By night, too little money -> inside with noMoney.
    expectInside(
      enterPlace("hostel", { hour: 22, player: { moneyCents: price - 1 } }),
      "noMoney",
    );

    // By night, enough money -> sleeping (not inside).
    const sleeping = enterPlace("hostel", {
      hour: 22,
      player: { moneyCents: price },
    });
    expect(sleeping.character.activity.kind).toBe("sleeping");

    // By day (configured open 24h) -> cannot sleep, refusal is null even without money.
    const dayOpen: Config = {
      ...baseConfig,
      hostel: { ...baseConfig.hostel, opensAt: 0, closesAt: 0 },
    };
    expectInside(
      enterPlace("hostel", {
        config: dayOpen,
        hour: 12,
        player: { moneyCents: 0 },
      }),
      null,
    );
  });

  it("handles a rented house by night and by day, paid and unpaid", () => {
    const price = baseConfig.westRooms.priceCents;

    // Night, unpaid, short of money -> noMoney.
    expectInside(
      enterPlace("westRooms", {
        hour: 22,
        player: { moneyCents: price - 1, roomUntilDay: {} },
      }),
      "noMoney",
    );

    // Night, unpaid, enough money -> sleeping.
    expect(
      enterPlace("westRooms", {
        hour: 22,
        player: { moneyCents: price, roomUntilDay: {} },
      }).character.activity.kind,
    ).toBe("sleeping");

    // Night, already paid, no money -> sleeping.
    expect(
      enterPlace("westRooms", {
        hour: 22,
        player: { moneyCents: 0, roomUntilDay: { westRooms: 8 } },
      }).character.activity.kind,
    ).toBe("sleeping");

    // Day, unpaid, short of money -> noMoney.
    expectInside(
      enterPlace("westRooms", {
        hour: 12,
        player: { moneyCents: price - 1, roomUntilDay: {} },
      }),
      "noMoney",
    );

    // Day, unpaid, enough money -> pays and stays inside with refusal null.
    const paidByDay = enterPlace("westRooms", {
      hour: 12,
      player: { moneyCents: price, roomUntilDay: {} },
    });
    expectInside(paidByDay, null);
    expect((paidByDay.character.activity as Inside).traded).toBe(true);

    // Day, already paid, no money -> inside with refusal null.
    const alreadyPaid = enterPlace("westRooms", {
      hour: 12,
      player: { moneyCents: 0, roomUntilDay: { westRooms: 8 } },
    });
    expectInside(alreadyPaid, null);
    expect((alreadyPaid.character.activity as Inside).traded).toBe(false);
  });
});

describe("Inside.refusal for regular jobs and schools", () => {
  const qualifiedFor = (job: CareerJob): Partial<PlayerState> => ({
    haircutUntilDay: 5,
    alcohol: 0,
    diplomaSteps: baseConfig.highSchool.steps,
    degreeSteps: baseConfig.college.steps,
    career: {
      job: null,
      daysWorked: {
        packer: baseConfig.clerk.daysBefore,
        clerk: baseConfig.manager.daysBefore,
        manager: baseConfig.director.daysBefore,
        director: 0,
      },
      closedOnDay: 0,
      missedDays: 0,
      salaryCents: 0,
      blockedUntilDay: { packer: 0, clerk: 0, manager: 0, director: 0 },
    },
    ...(job === "packer" ? {} : {}),
  });

  it("begins work instead of being inside when qualified", () => {
    const state = enterPlace("packer", {
      hour: baseConfig.packer.startsAt,
      player: qualifiedFor("packer"),
    });
    expect(state.character.activity.kind).toBe("working");
  });

  it("sets each regular job refusal as the first one and respects order when behind another", () => {
    const startHour = baseConfig.packer.startsAt;
    const base = qualifiedFor("director");

    // late (enters just before closing, arrives at closing hour), even if also unshaved.
    const justBeforeClose =
      baseConfig.time.daytimeHourSeconds * 1000 -
      (baseConfig.doorway.enterDurationSeconds * 1000) / 2;
    expectInside(
      enterPlace("packer", {
        hour: startHour + baseConfig.regularWork.onTimeHours - 1,
        elapsedMs: justBeforeClose,
        player: { ...base, haircutUntilDay: 0 },
      }),
      "late",
    );

    // noHaircut as first (and ahead of drunk).
    expectInside(
      enterPlace("packer", {
        hour: startHour,
        player: {
          ...base,
          haircutUntilDay: 0,
          alcohol: baseConfig.drunk.aboveAlcohol + 5,
        },
      }),
      "noHaircut",
    );

    // drunk as first (and ahead of noDiploma).
    expectInside(
      enterPlace("packer", {
        hour: startHour,
        player: {
          ...base,
          alcohol: baseConfig.drunk.aboveAlcohol + 5,
          diplomaSteps: 0,
        },
      }),
      "drunk",
    );

    // noDiploma as first (and ahead of noDegree).
    expectInside(
      enterPlace("manager", {
        hour: baseConfig.manager.startsAt,
        player: { ...base, diplomaSteps: 0, degreeSteps: 0 },
      }),
      "noDiploma",
    );

    // noDegree as first (and ahead of fewDays).
    expectInside(
      enterPlace("manager", {
        hour: baseConfig.manager.startsAt,
        player: {
          ...base,
          degreeSteps: 0,
          career: {
            ...base.career!,
            daysWorked: { packer: 0, clerk: 0, manager: 0, director: 0 },
          },
        },
      }),
      "noDegree",
    );

    // fewDays as first (and ahead of workedToday).
    expectInside(
      enterPlace("clerk", {
        hour: baseConfig.clerk.startsAt,
        player: {
          ...base,
          career: {
            ...base.career!,
            daysWorked: { packer: 0, clerk: 0, manager: 0, director: 0 },
            closedOnDay: 1,
          },
        },
      }),
      "fewDays",
    );

    // workedToday as first (and ahead of blocked).
    expectInside(
      enterPlace("packer", {
        hour: startHour,
        player: {
          ...base,
          career: {
            ...base.career!,
            closedOnDay: 1,
            blockedUntilDay: { packer: 8, clerk: 0, manager: 0, director: 0 },
          },
        },
      }),
      "workedToday",
    );

    // blocked as first.
    expectInside(
      enterPlace("packer", {
        hour: startHour,
        player: {
          ...base,
          career: {
            ...base.career!,
            blockedUntilDay: { packer: 8, clerk: 0, manager: 0, director: 0 },
          },
        },
      }),
      "blocked",
    );
  });

  it("sets drunk on dismissal for alcohol even when unshaved", () => {
    const base = qualifiedFor("packer");
    const dismissed = enterPlace("packer", {
      hour: baseConfig.packer.startsAt,
      player: {
        ...base,
        haircutUntilDay: 0,
        alcohol: baseConfig.drunk.aboveAlcohol + 5,
        career: { ...base.career!, job: "packer" },
      },
    });
    expectInside(dismissed, "drunk");
  });

  it("begins school when qualified and sets each school refusal in order", () => {
    const schoolReady = (school: SchoolKind): Partial<PlayerState> => ({
      alcohol: 0,
      diplomaSteps: school === "college" ? baseConfig.highSchool.steps : 0,
      degreeSteps: 0,
      moneyCents: baseConfig.college.priceCents,
    });

    expect(
      enterPlace("highSchool", {
        hour: baseConfig.highSchool.startsAt,
        player: schoolReady("highSchool"),
      }).character.activity.kind,
    ).toBe("working");

    expect(
      enterPlace("college", {
        hour: baseConfig.college.startsAt,
        player: schoolReady("college"),
      }).character.activity.kind,
    ).toBe("working");

    // hasDiploma ahead of drunk.
    expectInside(
      enterPlace("highSchool", {
        hour: baseConfig.highSchool.startsAt,
        player: {
          ...schoolReady("highSchool"),
          diplomaSteps: baseConfig.highSchool.steps,
          alcohol: baseConfig.drunk.aboveAlcohol + 5,
        },
      }),
      "hasDiploma",
    );

    // hasDegree ahead of drunk.
    expectInside(
      enterPlace("college", {
        hour: baseConfig.college.startsAt,
        player: {
          ...schoolReady("college"),
          degreeSteps: baseConfig.college.steps,
          alcohol: baseConfig.drunk.aboveAlcohol + 5,
        },
      }),
      "hasDegree",
    );

    // late ahead of drunk.
    const justBeforeClose =
      baseConfig.time.daytimeHourSeconds * 1000 -
      (baseConfig.doorway.enterDurationSeconds * 1000) / 2;
    expectInside(
      enterPlace("highSchool", {
        hour:
          baseConfig.highSchool.startsAt +
          baseConfig.highSchool.onTimeHours -
          1,
        elapsedMs: justBeforeClose,
        player: {
          ...schoolReady("highSchool"),
          alcohol: baseConfig.drunk.aboveAlcohol + 5,
        },
      }),
      "late",
    );

    // drunk ahead of noDiploma and noMoney.
    expectInside(
      enterPlace("college", {
        hour: baseConfig.college.startsAt,
        player: {
          ...schoolReady("college"),
          alcohol: baseConfig.drunk.aboveAlcohol + 5,
          diplomaSteps: 0,
          moneyCents: 0,
        },
      }),
      "drunk",
    );

    // noDiploma ahead of noMoney.
    expectInside(
      enterPlace("college", {
        hour: baseConfig.college.startsAt,
        player: {
          ...schoolReady("college"),
          diplomaSteps: 0,
          moneyCents: 0,
        },
      }),
      "noDiploma",
    );

    // noMoney ahead of learnedToday.
    expectInside(
      enterPlace("college", {
        hour: baseConfig.college.startsAt,
        player: {
          ...schoolReady("college"),
          moneyCents: baseConfig.college.priceCents - 1,
          learned: { onDay: { highSchool: 0, college: 1 }, collegeDays: 1 },
        },
      }),
      "noMoney",
    );

    // learnedToday alone.
    expectInside(
      enterPlace("highSchool", {
        hour: baseConfig.highSchool.startsAt,
        player: {
          ...schoolReady("highSchool"),
          learned: { onDay: { highSchool: 1, college: 0 }, collegeDays: 0 },
        },
      }),
      "learnedToday",
    );
  });
});
