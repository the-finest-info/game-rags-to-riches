import { describe, expect, it } from "vitest";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { startGame } from "./game";
import { type Look, stepPedestrians } from "./pedestrians";

const LOOK_NUMBERS = [
  "outfit",
  "hairStyle",
  "beardStyle",
  "hatStyle",
  "skin",
  "hair",
  "top",
  "bottom",
] as const;

describe("Look numbers from stepPedestrians", () => {
  it("generates all eight numbers in [0, 1) without isLongHaired, independently of sex and appearance", () => {
    const config = {
      ...testConfig,
      pedestrians: { ...testConfig.pedestrians, arrivalSeconds: 0.001 },
      southPedestrians: {
        perHour: Array.from({ length: 24 }, () => 4),
        homeless: 34,
        blueCollar: 33,
        casual: 33,
        business: 0,
        nightlife: 0,
        punk: 0,
      },
    };
    const random = seededRandom(42);
    const base = {
      ...startGame(config, random),
      character: {
        x: 1000,
        facing: "right" as const,
        activity: { kind: "standing" as const },
      },
      pedestrians: [],
    };

    const looks: Look[] = [];
    for (let i = 0; i < 240; i++) {
      const next = stepPedestrians(base, config, random, 10);
      if (next.pedestrians.length > 0) {
        looks.push(next.pedestrians[0].look);
      }
    }

    expect(looks.length).toBeGreaterThanOrEqual(200);
    for (const look of looks) {
      expect("isLongHaired" in look).toBe(false);
      for (const field of LOOK_NUMBERS) {
        const value = look[field];
        expect(typeof value, field).toBe("number");
        expect(Number.isFinite(value), field).toBe(true);
        expect(value, field).toBeGreaterThanOrEqual(0);
        expect(value, field).toBeLessThan(1);
      }
    }

    for (const field of LOOK_NUMBERS) {
      const values = looks.map((look) => look[field]);
      expect(Math.min(...values), `${field} low`).toBeLessThan(0.15);
      expect(Math.max(...values), `${field} high`).toBeGreaterThan(0.85);

      for (const sex of ["woman", "man"] as const) {
        const subset = looks
          .filter((look) => look.sex === sex)
          .map((look) => look[field]);
        expect(
          subset.some((v) => v < 0.5),
          `${field} ${sex} low`,
        ).toBe(true);
        expect(
          subset.some((v) => v >= 0.5),
          `${field} ${sex} high`,
        ).toBe(true);
      }

      for (const appearance of ["homeless", "blueCollar", "casual"] as const) {
        const subset = looks
          .filter((look) => look.appearance === appearance)
          .map((look) => look[field]);
        expect(
          subset.some((v) => v < 0.5),
          `${field} ${appearance} low`,
        ).toBe(true);
        expect(
          subset.some((v) => v >= 0.5),
          `${field} ${appearance} high`,
        ).toBe(true);
      }
    }
  });
});
