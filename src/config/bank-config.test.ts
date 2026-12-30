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

describe("checkConfig for bank and goal", () => {
  it("returns the bank, goal and start.bankCents values of a valid configuration", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it("checks the keys of bank", () => {
    checkKey("bank", "opensAt", [-1, 24, 9.5, "9", true], "from 0 to 23");
    checkKey("bank", "closesAt", [-1, 24, 20.5, "20", true], "from 0 to 23");
    checkKey("bank", "openDays", [0, 8, -1, 3.5, "7", true], "from 1 to 7");
    checkKey("bank", "interestPercent", [
      -0.01,
      -1,
      100.01,
      101,
      0.001,
      0.575,
      1.234,
      99.999,
      "3",
      true,
      null,
      NaN,
      Infinity,
    ]);
  });

  it.each([0, 0.01, 0.29, 0.5, 0.57, 1.15, 3, 19.99, 99.99, 100])(
    "accepts bank.interestPercent %s without floating-point rejection",
    (interestPercent) => {
      const json = { ...valid, bank: { ...valid.bank, interestPercent } };
      expect(problemsOf(json)).toEqual([]);
    },
  );

  it("checks goal.moneyCents and start.bankCents", () => {
    checkKey(
      "goal",
      "moneyCents",
      [0, -1, 1.5, "1000", true, null, NaN, Infinity],
      "at least 1",
    );
    checkKey(
      "start",
      "bankCents",
      [-1, 0.5, "0", true, null, NaN, Infinity],
      "at least 0",
    );
  });

  it.each(["bank", "goal"] as const)("names a missing %s group", (group) => {
    expect(problemsOf({ ...valid, [group]: undefined })).toEqual([
      `${group} is missing`,
    ]);
    expect(problemsOf({ ...valid, [group]: 123 })).toEqual([
      `${group} must be a group of values`,
    ]);
  });

  it("refuses starting cash and bank money that reach or exceed the goal", () => {
    const atGoal = {
      ...valid,
      start: { ...valid.start, moneyCents: 600, bankCents: 400 },
      goal: { moneyCents: 1000 },
    };
    const atProblems = problemsOf(atGoal);
    expect(atProblems).toHaveLength(1);
    expect(atProblems[0]).toMatch(/goal|start/i);

    const aboveGoal = {
      ...valid,
      start: { ...valid.start, moneyCents: 0, bankCents: 1001 },
      goal: { moneyCents: 1000 },
    };
    expect(problemsOf(aboveGoal)).toHaveLength(1);

    const cashAloneAtGoal = {
      ...valid,
      start: { ...valid.start, moneyCents: 1000, bankCents: 0 },
      goal: { moneyCents: 1000 },
    };
    expect(problemsOf(cashAloneAtGoal)).toHaveLength(1);

    const oneCentBelow = {
      ...valid,
      start: { ...valid.start, moneyCents: 600, bankCents: 399 },
      goal: { moneyCents: 1000 },
    };
    expect(problemsOf(oneCentBelow)).toEqual([]);

    const minimal = {
      ...valid,
      start: { ...valid.start, moneyCents: 0, bankCents: 0 },
      goal: { moneyCents: 1 },
    };
    expect(problemsOf(minimal)).toEqual([]);
  });
});

describe("the delivered file for bank and goal", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("sets the required defaults of FR-9.1, FR-9.2 and FR-9.3", () => {
    expect(config.bank).toEqual({
      opensAt: 9,
      closesAt: 20,
      openDays: 7,
      interestPercent: 3,
    });
    expect(config.goal).toEqual({ moneyCents: 100000000 });
    expect(config.start.bankCents).toBe(0);
    expect(config.start.moneyCents + config.start.bankCents).toBeLessThan(
      config.goal.moneyCents,
    );
  });
});
