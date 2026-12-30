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

const SCHOOLS = ["highSchool", "college"] as const;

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

describe("checkConfig for school and college", () => {
  it("returns the school and start step values of a valid configuration", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it.each(SCHOOLS)("checks the shared keys of %s", (school) => {
    checkKey(
      school,
      "startsAt",
      [6, 23, 0, -1, 7.5, "8", true],
      "from 7 to 22",
    );
    checkKey(school, "hours", [0, 13, -1, 1.5, "7", true], "from 1 to 12");
    checkKey(
      school,
      "onTimeHours",
      [0, 13, -1, 0.5, "1", true],
      "from 1 to 12",
    );
    checkKey(school, "steps", [0, 100, -1, 1.5, "5"], "from 1 to 99");
    checkKey(
      school,
      "food",
      [-1, 100.5, 101, "35", NaN, Infinity],
      "from 0 to 100",
    );
    checkKey(
      school,
      "rest",
      [-1, 100.5, 101, "30", NaN, Infinity],
      "from 0 to 100",
    );
  });

  it("checks the college-only keys", () => {
    checkKey(
      "college",
      "priceCents",
      [0, 100000, -1, 0.5, "2000"],
      "from 1 to 99999",
    );
    checkKey("college", "missedDays", [-1, 5, 0.5, "1", true], "from 0 to 4");
    checkKey("college", "title", [
      "",
      "   ",
      "ABCDEFGHIJKLMNO",
      "business",
      "BUSI-NESS",
      "MBA!",
      123,
      true,
      null,
    ]);
  });

  it.each(["diplomaSteps", "degreeSteps"] as const)(
    "checks start.%s",
    (key) => {
      checkKey("start", key, [-1, 0.5, "0", true, null], "at least 0");
    },
  );

  it.each(SCHOOLS)("names a missing %s group", (group) => {
    expect(problemsOf({ ...valid, [group]: undefined })).toEqual([
      `${group} is missing`,
    ]);
  });

  it.each(SCHOOLS)("refuses a %s day that ends at or past 7 am", (school) => {
    const atSeven = {
      ...valid,
      [school]: { ...valid[school], startsAt: 22, hours: 9 },
    };
    const problems = problemsOf(atSeven);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(school);

    const pastSeven = {
      ...valid,
      [school]: { ...valid[school], startsAt: 19, hours: 12 },
    };
    expect(problemsOf(pastSeven)).toHaveLength(1);

    const atSix = {
      ...valid,
      [school]: { ...valid[school], startsAt: 22, hours: 8 },
    };
    expect(problemsOf(atSix)).toEqual([]);
  });

  it.each(SCHOOLS)(
    "refuses an on-time span longer than the hours of %s",
    (school) => {
      const tooLong = {
        ...valid,
        [school]: { ...valid[school], hours: 4, onTimeHours: 5 },
      };
      const problems = problemsOf(tooLong);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(`${school}.onTimeHours`);

      const equal = {
        ...valid,
        [school]: { ...valid[school], hours: 4, onTimeHours: 4 },
      };
      expect(problemsOf(equal)).toEqual([]);
    },
  );

  it("allows boundary values and starting steps above the needed ones", () => {
    const highSchool = {
      startsAt: 7,
      hours: 1,
      onTimeHours: 1,
      steps: 1,
      food: 0,
      rest: 0,
    };
    const college = {
      startsAt: 22,
      hours: 8,
      onTimeHours: 8,
      steps: 99,
      priceCents: 1,
      missedDays: 0,
      title: "A",
      food: 100,
      rest: 0.5,
    };
    const start = { ...valid.start, diplomaSteps: 10, degreeSteps: 150 };
    expect(problemsOf({ ...valid, highSchool, college, start })).toEqual([]);

    const upperCollege = {
      ...valid.college,
      priceCents: 99999,
      missedDays: 4,
      title: "V X Z 01234567",
    };
    expect(problemsOf({ ...valid, college: upperCollege })).toEqual([]);
    expect(
      problemsOf({ ...valid, college: { ...valid.college, title: " 9 " } }),
    ).toEqual([]);
  });
});

describe("the delivered file for school and college", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("sets the required defaults of FR-8.1, FR-8.2 and FR-8.3", () => {
    expect(config.highSchool).toMatchObject({
      startsAt: 8,
      hours: 7,
      onTimeHours: 1,
      steps: 5,
    });
    expect(config.college).toMatchObject({
      startsAt: 10,
      hours: 8,
      onTimeHours: 1,
      steps: 3,
      priceCents: 2000,
      missedDays: 1,
    });
    expect(config.start).toMatchObject({ diplomaSteps: 0, degreeSteps: 0 });
  });

  it("makes each school take more food and rest than the same hours on the street", () => {
    const { fullFoodHours, fullRestHours } = config.runDown;
    for (const name of SCHOOLS) {
      const school = config[name];
      expect(school.food, name).toBeGreaterThan(
        (100 * school.hours) / fullFoodHours,
      );
      expect(school.rest, name).toBeGreaterThan(
        (100 * school.hours) / fullRestHours,
      );
    }
  });

  it("lets a player with full food and rest reach 10 pm after a day of learning", () => {
    const { fullFoodHours, fullRestHours } = config.runDown;
    for (const name of SCHOOLS) {
      const school = config[name];
      const streetHours = Math.max(0, 22 - (school.startsAt + school.hours));
      const foodUsed = school.food + (100 * streetHours) / fullFoodHours;
      const restUsed = school.rest + (100 * streetHours) / fullRestHours;
      expect(foodUsed, name).toBeLessThan(100);
      expect(restUsed, name).toBeLessThan(100);
    }
  });
});
