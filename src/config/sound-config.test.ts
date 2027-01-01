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

const KEYS = [
  "musicPercent",
  "characterPercent",
  "surroundingsPercent",
  "enemiesPercent",
] as const;

describe("checkConfig for sound", () => {
  it("reports a missing sound group", () => {
    const { sound, ...withoutSound } = valid;
    void sound;
    const problems = problemsOf(withoutSound);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.some((problem) => problem.includes("sound"))).toBe(true);
  });

  it.each(KEYS)("accepts numbers from 0 to 100 for sound.%s", (key) => {
    for (const value of [0, 12.5, 50, 100]) {
      const json = { ...valid, sound: { ...valid.sound, [key]: value } };
      expect(checkConfig(json).sound[key]).toBe(value);
    }
  });

  it.each(KEYS)("refuses invalid or missing values for sound.%s", (key) => {
    for (const value of [
      -1,
      101,
      "loud",
      null,
      true,
      NaN,
      Infinity,
      undefined,
    ]) {
      const json = { ...valid, sound: { ...valid.sound, [key]: value } };
      const problems = problemsOf(json);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(`sound.${key}`);
      expect(problems[0]).toContain(
        value === undefined ? "missing" : "0 to 100",
      );
    }
  });
});
