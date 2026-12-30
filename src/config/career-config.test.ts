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

const CAREER_JOBS = ["packer", "clerk", "manager", "director"] as const;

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

describe("checkConfig for regular jobs", () => {
  it("keeps a valid configuration with regular jobs", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it.each(CAREER_JOBS)("checks all keys of %s", (job) => {
    checkKey(job, "startsAt", [6, 23, 0, -1, 7.5, "8", true], "from 7 to 22");
    checkKey(job, "hours", [0, 13, -1, 1.5, "7", true], "from 1 to 12");
    checkKey(job, "title", [
      "",
      "   ",
      "ABCDEFGHIJ",
      "packer",
      "PACK-ER",
      "BOSS!",
      123,
      true,
      null,
    ]);
    checkKey(
      job,
      "payCents",
      [0, 10000000, -1, 0.5, "5000"],
      "from 1 to 9999999",
    );
    checkKey(
      job,
      "food",
      [-1, 100.5, 101, "30", NaN, Infinity],
      "from 0 to 100",
    );
    checkKey(
      job,
      "rest",
      [-1, 100.5, 101, "25", NaN, Infinity],
      "from 0 to 100",
    );
    checkKey(job, "needsDegree", [0, 1, "true", "false", null]);
  });

  it("checks daysBefore: 0 only for packer and 0 to 99 for later jobs", () => {
    checkKey("packer", "daysBefore", [1, -1, 0.5, "0", true]);
    for (const job of ["clerk", "manager", "director"] as const) {
      checkKey(job, "daysBefore", [-1, 100, 0.5, "5", true], "from 0 to 99");
    }
  });

  it("checks regularWork keys", () => {
    checkKey(
      "regularWork",
      "onTimeHours",
      [0, 13, -1, 0.5, "1", true],
      "from 1 to 12",
    );
    checkKey(
      "regularWork",
      "missedDays",
      [0, 6, -1, 0.5, "2", true],
      "from 1 to 5",
    );
  });

  it.each([...CAREER_JOBS, "regularWork"] as const)(
    "names a missing %s group",
    (group) => {
      expect(problemsOf({ ...valid, [group]: undefined })).toEqual([
        `${group} is missing`,
      ]);
    },
  );

  it.each(CAREER_JOBS)("refuses a %s day that ends at or past 7 am", (job) => {
    const atSeven = {
      ...valid,
      [job]: { ...valid[job], startsAt: 22, hours: 9 },
    };
    const problems = problemsOf(atSeven);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(job);

    const pastSeven = {
      ...valid,
      [job]: { ...valid[job], startsAt: 19, hours: 12 },
    };
    expect(problemsOf(pastSeven)).toHaveLength(1);

    const atSix = {
      ...valid,
      [job]: { ...valid[job], startsAt: 22, hours: 8 },
    };
    expect(problemsOf(atSix)).toEqual([]);
  });

  it.each(CAREER_JOBS)(
    "refuses regularWork.onTimeHours longer than %s.hours",
    (job) => {
      const tooLong = {
        ...valid,
        [job]: { ...valid[job], hours: 4 },
        regularWork: { ...valid.regularWork, onTimeHours: 5 },
      };
      const problems = problemsOf(tooLong);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("regularWork.onTimeHours");

      const equal = {
        ...valid,
        [job]: { ...valid[job], hours: 4 },
        regularWork: { ...valid.regularWork, onTimeHours: 4 },
      };
      expect(problemsOf(equal)).toEqual([]);
    },
  );

  it("allows boundary values for regular jobs", () => {
    const packer = {
      title: "A",
      startsAt: 7,
      hours: 1,
      payCents: 1,
      food: 0,
      rest: 0,
      daysBefore: 0,
      needsDegree: false,
    };
    const clerk = {
      title: "V X Z 123",
      startsAt: 22,
      hours: 8,
      payCents: 9999999,
      food: 100,
      rest: 0.5,
      daysBefore: 0,
      needsDegree: true,
    };
    const manager = { ...valid.manager, title: " 9 ", daysBefore: 99 };
    const regularWork = { onTimeHours: 1, missedDays: 1 };
    expect(
      problemsOf({ ...valid, packer, clerk, manager, regularWork }),
    ).toEqual([]);
    expect(
      problemsOf({ ...valid, regularWork: { onTimeHours: 7, missedDays: 5 } }),
    ).toEqual([]);
  });
});

describe("the delivered file for regular jobs", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("defines the regular jobs of FR-7.5 and regularWork defaults", () => {
    const summary = CAREER_JOBS.map((job) => {
      const { startsAt, hours, payCents, daysBefore, needsDegree } =
        config[job];
      return [job, { startsAt, hours, payCents, daysBefore, needsDegree }];
    });
    expect(summary).toEqual([
      [
        "packer",
        {
          startsAt: 8,
          hours: 7,
          payCents: 5000,
          daysBefore: 0,
          needsDegree: false,
        },
      ],
      [
        "clerk",
        {
          startsAt: 8,
          hours: 8,
          payCents: 10000,
          daysBefore: 5,
          needsDegree: false,
        },
      ],
      [
        "manager",
        {
          startsAt: 8,
          hours: 9,
          payCents: 100000,
          daysBefore: 5,
          needsDegree: true,
        },
      ],
      [
        "director",
        {
          startsAt: 8,
          hours: 10,
          payCents: 2000000,
          daysBefore: 5,
          needsDegree: true,
        },
      ],
    ]);
    expect(config.regularWork).toEqual({ onTimeHours: 1, missedDays: 2 });
  });

  it("makes every regular job take more food and rest than the same hours on the street", () => {
    const { fullFoodHours, fullRestHours } = config.runDown;
    for (const name of CAREER_JOBS) {
      const job = config[name];
      expect(job.food, name).toBeGreaterThan((100 * job.hours) / fullFoodHours);
      expect(job.rest, name).toBeGreaterThan((100 * job.hours) / fullRestHours);
    }
  });

  it("makes better-paid regular jobs take longer and cost more food and rest", () => {
    for (const cheap of CAREER_JOBS) {
      for (const dear of CAREER_JOBS) {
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

  it("lets a player with full food and rest reach 10 pm after any single regular job", () => {
    const { fullFoodHours, fullRestHours } = config.runDown;
    for (const name of CAREER_JOBS) {
      const job = config[name];
      const streetHours = Math.max(0, 22 - (job.startsAt + job.hours));
      const foodUsed = job.food + (100 * streetHours) / fullFoodHours;
      const restUsed = job.rest + (100 * streetHours) / fullRestHours;
      expect(foodUsed, name).toBeLessThan(100);
      expect(restUsed, name).toBeLessThan(100);
    }
  });
});
