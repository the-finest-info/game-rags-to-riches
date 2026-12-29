import { expect, it } from "vitest";
import { cities } from "../rules/cities";
import { textWidth } from "./font";
import { fronts } from "./fronts";
import { GROUND_Y } from "./street-view";

const buildings = cities.flatMap(({ buildings }) => buildings);

it("gives every shop a sign of its own that fits on its front", () => {
  const signs: string[] = [];
  for (const { id, width } of buildings) {
    const { sign } = fronts[id];
    if (sign !== undefined) {
      signs.push(sign);
      expect(textWidth(sign, 2) + 12, id).toBeLessThanOrEqual(width - 24);
    }
  }
  expect(signs.length).toBeGreaterThan(0);
  expect(new Set(signs).size).toBe(signs.length);
});

it("leaves some sky above every front", () => {
  for (const { id } of buildings) {
    expect(fronts[id].height, id).toBeLessThan(GROUND_Y - 3);
  }
});
