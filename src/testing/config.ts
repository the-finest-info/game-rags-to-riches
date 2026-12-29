import type { Config } from "../config/config";

/** A configuration for tests with values that are easy to calculate with. */
export const testConfig: Config = {
  walking: { speedPixelsPerSecond: 50 },
  time: { daytimeHourSeconds: 10, nightHourSeconds: 4 },
  pickUp: { durationSeconds: 0.6, reachPixels: 10 },
  doorway: { enterDurationSeconds: 1, insideDurationSeconds: 2 },
  subway: {
    ticketPriceCents: 150,
    purchaseDurationSeconds: 1,
    rideDurationSeconds: 1.5,
  },
  bottles: { carryLimit: 5 },
  items: {
    coinsPerDay: 6,
    banknotesPerDay: 3,
    bottlesPerDay: 4,
    coinCents: 10,
    banknoteCents: 100,
  },
  start: {
    moneyCents: 200,
    bottles: 1,
    tickets: 3,
    food: 25,
    rest: 40,
    alcohol: 5,
  },
};
