import type { Config } from "../config/config";

/** A configuration for tests with values that are easy to calculate with. */
export const testConfig: Config = {
  walking: { speedPixelsPerSecond: 50 },
  time: { daytimeHourSeconds: 10, nightHourSeconds: 4 },
  start: {
    moneyCents: 200,
    bottles: 1,
    tickets: 3,
    food: 25,
    rest: 40,
    alcohol: 5,
  },
};
