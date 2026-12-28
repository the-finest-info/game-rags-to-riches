import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { checkConfig, ConfigError, loadConfig } from "./config";

const valid = { walking: { speedPixelsPerSecond: 40 } };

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

describe("checkConfig", () => {
  it("returns the values of a valid file", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it("names a missing value", () => {
    expect(problemsOf({ walking: {} })).toEqual([
      "walking.speedPixelsPerSecond is missing",
    ]);
  });

  it.each([["fast"], [null], [true], [0], [-1], [Infinity], [NaN]])(
    "refuses %s as a walking speed",
    (value) => {
      const problems = problemsOf({ walking: { speedPixelsPerSecond: value } });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(
        "walking.speedPixelsPerSecond must be a number greater than 0",
      );
    },
  );

  it("names a missing group", () => {
    expect(problemsOf({})).toEqual(["walking is missing"]);
  });

  it.each([[5], ["x"], [null], [[]]])("refuses %j as a group", (group) => {
    expect(problemsOf({ walking: group })).toEqual([
      "walking must be a group of values",
    ]);
  });

  it.each([[5], [null], [[]]])("refuses %j as a file", (json) => {
    expect(problemsOf(json)).toEqual(["the file must be a group of values"]);
  });

  it("ignores unknown keys", () => {
    const json = {
      walking: { speedPixelsPerSecond: 40, old: "x" },
      gone: 1,
    };
    expect(checkConfig(json)).toEqual(valid);
  });

  it("collects all problems", () => {
    const table = {
      a: { one: { valid: () => false, expected: "impossible" } },
      b: { two: { valid: () => true, expected: "anything" } },
    };
    expect(() => checkConfig({ a: { one: 1 } }, table)).toThrow(
      "a.one must be impossible, but is 1\nb is missing",
    );
  });
});

describe("loadConfig", () => {
  it("loads the file and asks the server whether it has changed", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(valid)));
    await expect(loadConfig(fetch)).resolves.toEqual(valid);
    expect(fetch).toHaveBeenCalledWith("config.json", { cache: "no-cache" });
  });

  it.each([
    ["the server refuses it", async () => new Response("", { status: 404 })],
    ["the network fails", async () => Promise.reject(new TypeError("offline"))],
    ["it is no JSON", async () => new Response("{ walking")],
  ])("throws a ConfigError when %s", async (_, fetch) => {
    await expect(loadConfig(fetch)).rejects.toBeInstanceOf(ConfigError);
  });
});

describe("the delivered file", () => {
  it("is valid", () => {
    const json: unknown = JSON.parse(
      readFileSync("public/config.json", "utf8"),
    );
    expect(problemsOf(json)).toEqual([]);
  });
});
