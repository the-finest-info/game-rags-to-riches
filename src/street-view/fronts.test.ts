import { expect, it } from "vitest";
import { cities } from "../rules/cities";
import { names } from "./fronts";
import { textWidth } from "./texts";

const buildings = cities.flatMap(({ buildings }) => buildings);

it("gives every shop a sign of its own that fits on its front", () => {
  const signs: string[] = [];
  for (const { id, width } of buildings) {
    const name = names[id];
    if (name !== undefined) {
      signs.push(name);
      expect(textWidth(name) + 12, id).toBeLessThanOrEqual(width - 24);
    }
  }
  expect(signs.length).toBeGreaterThan(0);
  expect(new Set(signs).size).toBe(signs.length);
});
