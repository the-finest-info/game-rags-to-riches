import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { testConfig as valid } from "../testing/config";
import { checkConfig, ConfigError } from "./config";

function problemsOf(json: unknown): readonly string[] {
  try {
    checkConfig(json);
  } catch (error) {
    if (error instanceof ConfigError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

const JOBS = [
  "sweepFloors",
  "washCars",
  "carryCarpets",
  "sortBooks",
  "buildStages",
] as const;
const WORKPLACES = [
  "petrol",
  "carpets",
  "danceHall",
  "library",
  "theatre",
] as const;

/** Expects one problem for each wrong value of a key and for a missing one. */
function checkKey(
  group: keyof typeof valid,
  key: string,
  wrong: readonly unknown[],
  expected?: string,
) {
  for (const value of [...wrong, undefined]) {
    const json = { ...valid, [group]: { ...valid[group], [key]: value } };
    const problems = problemsOf(json);
    expect(problems, `${group}.${key} = ${JSON.stringify(value)}`).toHaveLength(
      1,
    );
    expect(problems[0]).toContain(`${group}.${key}`);
    if (value === undefined) {
      expect(problems[0]).toContain("missing");
    } else {
      expect(problems[0]).not.toContain("missing");
      if (expected) {
        expect(problems[0]).toContain(expected);
      }
    }
  }
}

describe("checkConfig for irregular jobs", () => {
  it("keeps texts and truth values of a valid configuration", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it.each(JOBS)("checks all keys of %s", (job) => {
    checkKey(job, "opensAt", [-1, 24, 0.5, "1"], "from 0 to 23");
    checkKey(job, "closesAt", [-1, 24, 0.5, "1"], "from 0 to 23");
    checkKey(job, "openDays", [0, 8, 0.5, "1"], "from 1 to 7");
    checkKey(job, "title", [
      "",
      "   ",
      "ABCDEFGHIJKLMNO",
      "wash cars",
      "WASH-CARS",
      "WASH!",
      123,
      true,
      null,
    ]);
    checkKey(job, "hours", [0, 13, -1, 0.5, "1", true], "from 1 to 12");
    checkKey(job, "payCents", [0, 100000, -1, 0.5, "1"], "from 1 to 99999");
    checkKey(
      job,
      "food",
      [-1, 100.5, 101, "1", NaN, Infinity],
      "from 0 to 100",
    );
    checkKey(
      job,
      "rest",
      [-1, 100.5, 101, "1", NaN, Infinity],
      "from 0 to 100",
    );
    checkKey(job, "isHard", [0, 1, "true", "false", null]);
  });

  it.each(WORKPLACES)("checks workplaces.%s", (place) => {
    checkKey("workplaces", place, ["", "wash", "barber", 1, true, null]);
  });

  it.each([
    ["work", "durationSeconds"],
    ["news", "durationSeconds"],
  ] as const)("checks %s.%s", (group, key) => {
    checkKey(group, key, [0, -1, "1", true, NaN, Infinity], "greater than 0");
  });

  it.each([...JOBS, "workplaces", "work", "news"] as const)(
    "names a missing %s group",
    (group) => {
      expect(problemsOf({ ...valid, [group]: undefined })).toEqual([
        `${group} is missing`,
      ]);
    },
  );

  it("allows boundary values for irregular jobs", () => {
    const washCars = {
      opensAt: 23,
      closesAt: 0,
      openDays: 1,
      title: "A",
      hours: 1,
      payCents: 1,
      food: 0,
      rest: 0,
      isHard: true,
    };
    const sortBooks = {
      opensAt: 0,
      closesAt: 0,
      openDays: 7,
      title: "V X Z 01234567",
      hours: 12,
      payCents: 99999,
      food: 100,
      rest: 0.5,
      isHard: false,
    };
    const sweepFloors = { ...valid.sweepFloors, title: " 9 " };
    expect(problemsOf({ ...valid, washCars, sortBooks, sweepFloors })).toEqual(
      [],
    );
  });

  it("allows offering the same job at several places", () => {
    const workplaces = {
      petrol: "sweepFloors",
      carpets: "sweepFloors",
      danceHall: "sweepFloors",
      library: "buildStages",
      theatre: "buildStages",
    } as const;
    expect(checkConfig({ ...valid, workplaces }).workplaces).toEqual(
      workplaces,
    );
  });
});

describe("the delivered file for irregular jobs", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("maps every place of work to its default job", () => {
    expect(config.workplaces).toEqual({
      danceHall: "sweepFloors",
      petrol: "washCars",
      carpets: "carryCarpets",
      library: "sortBooks",
      theatre: "buildStages",
    });
  });

  it("defines the irregular jobs of FR-7.4", () => {
    const summary = JOBS.map((job) => {
      const { opensAt, closesAt, openDays, hours, payCents, isHard } =
        config[job];
      return [job, { opensAt, closesAt, openDays, hours, payCents, isHard }];
    });
    expect(summary).toEqual([
      [
        "sweepFloors",
        {
          opensAt: 9,
          closesAt: 12,
          openDays: 7,
          hours: 2,
          payCents: 600,
          isHard: false,
        },
      ],
      [
        "washCars",
        {
          opensAt: 12,
          closesAt: 17,
          openDays: 7,
          hours: 3,
          payCents: 900,
          isHard: false,
        },
      ],
      [
        "carryCarpets",
        {
          opensAt: 8,
          closesAt: 11,
          openDays: 7,
          hours: 6,
          payCents: 2000,
          isHard: true,
        },
      ],
      [
        "sortBooks",
        {
          opensAt: 10,
          closesAt: 16,
          openDays: 7,
          hours: 2,
          payCents: 600,
          isHard: false,
        },
      ],
      [
        "buildStages",
        {
          opensAt: 12,
          closesAt: 15,
          openDays: 7,
          hours: 5,
          payCents: 1600,
          isHard: true,
        },
      ],
    ]);
  });

  it("makes every job take more food and rest than the same hours on the street", () => {
    const { fullFoodHours, fullRestHours } = config.runDown;
    for (const name of JOBS) {
      const job = config[name];
      expect(job.food, name).toBeGreaterThan((100 * job.hours) / fullFoodHours);
      expect(job.rest, name).toBeGreaterThan((100 * job.hours) / fullRestHours);
    }
  });

  it("makes better-paid jobs take longer and cost more food and rest", () => {
    for (const cheap of JOBS) {
      for (const dear of JOBS) {
        if (config[cheap].payCents < config[dear].payCents) {
          expect(config[cheap].hours, `${cheap} < ${dear}`).toBeLessThan(
            config[dear].hours,
          );
          expect(config[cheap].food, `${cheap} < ${dear}`).toBeLessThan(
            config[dear].food,
          );
          expect(config[cheap].rest, `${cheap} < ${dear}`).toBeLessThan(
            config[dear].rest,
          );
        }
      }
    }
  });

  it("lets a player with full food and rest reach 10 pm after any single job", () => {
    const { fullFoodHours, fullRestHours } = config.runDown;
    for (const name of JOBS) {
      const job = config[name];
      const streetHours = Math.max(0, 22 - (job.opensAt + job.hours));
      const foodUsed = job.food + (100 * streetHours) / fullFoodHours;
      const restUsed = job.rest + (100 * streetHours) / fullRestHours;
      expect(foodUsed, name).toBeLessThan(100);
      expect(restUsed, name).toBeLessThan(100);
    }
  });
});
