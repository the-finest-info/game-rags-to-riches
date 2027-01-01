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

const SNACK_GROUPS = [
  "allNightStore",
  "foodShop",
  "snackBar",
  "allNightSnackBar",
] as const;

const FOOD_GROUPS = [...SNACK_GROUPS, "restaurant"] as const;

describe("checkConfig for rest from food", () => {
  it.each(FOOD_GROUPS)("accepts 0, 100 and a fraction for %s.rest", (group) => {
    for (const value of [0, 12.5, 100]) {
      const json = { ...valid, [group]: { ...valid[group], rest: value } };
      expect(checkConfig(json)[group].rest).toBe(value);
    }
  });

  it.each(FOOD_GROUPS)(
    "refuses missing, out-of-range and non-numeric values for %s.rest",
    (group) => {
      for (const value of [undefined, -1, 101, "lots", null, NaN, Infinity]) {
        const json = { ...valid, [group]: { ...valid[group], rest: value } };
        const problems = problemsOf(json);
        expect(problems).toHaveLength(1);
        expect(problems[0]).toContain(`${group}.rest`);
        expect(problems[0]).toContain(
          value === undefined ? "missing" : "0 to 100",
        );
      }
    },
  );

  it("delivers 10 for each snack and 25 for a meal in public/config.json", () => {
    const delivered = checkConfig(
      JSON.parse(readFileSync("public/config.json", "utf8")),
    );
    for (const group of SNACK_GROUPS) {
      expect(delivered[group].rest, group).toBe(10);
    }
    expect(delivered.restaurant.rest).toBe(25);
  });
});
