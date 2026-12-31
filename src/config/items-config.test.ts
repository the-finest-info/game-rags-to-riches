import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { testConfig as valid } from "../testing/config";
import { checkConfig, ConfigError } from "./config";

const itemGroups = [
  "southItems",
  "westItems",
  "eastItems",
  "northItems",
] as const;

const itemKeys = ["coinsPerDay", "banknotesPerDay", "bottlesPerDay"] as const;

type ItemGroup = (typeof itemGroups)[number];
type ItemKey = (typeof itemKeys)[number];

const wrongCount: readonly unknown[] = [
  -1,
  -0.5,
  1.5,
  "4",
  true,
  null,
  NaN,
  Infinity,
];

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
function checkKey(group: ItemGroup, key: ItemKey, wrong: readonly unknown[]) {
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
    }
  }
}

describe("checkConfig for items", () => {
  it("returns the item counts of a valid configuration", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it.each(itemGroups)("checks the keys of %s", (group) => {
    for (const key of itemKeys) {
      checkKey(group, key, wrongCount);
    }
  });

  it.each(itemGroups)("names a missing or invalid %s group", (group) => {
    expect(problemsOf({ ...valid, [group]: undefined })).toEqual([
      `${group} is missing`,
    ]);
    expect(problemsOf({ ...valid, [group]: 123 })).toEqual([
      `${group} must be a group of values`,
    ]);
    expect(problemsOf({ ...valid, [group]: [] })).toEqual([
      `${group} must be a group of values`,
    ]);
  });

  it("accepts 0 for every count in every city", () => {
    const none = { coinsPerDay: 0, banknotesPerDay: 0, bottlesPerDay: 0 };
    const allZero = {
      ...valid,
      southItems: none,
      westItems: none,
      eastItems: none,
      northItems: none,
    };
    expect(problemsOf(allZero)).toEqual([]);
    expect(checkConfig(allZero)).toEqual(allZero);
  });
});

describe("the delivered file for items", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("sets the defaults of FR-2.2 and TS-2.4", () => {
    const expected = {
      coinsPerDay: 40,
      banknotesPerDay: 8,
      bottlesPerDay: 20,
    };
    expect(config.southItems).toEqual(expected);
    expect(config.westItems).toEqual(expected);
    expect(config.eastItems).toEqual(expected);
    expect(config.northItems).toEqual(expected);
  });
});
