import { describe, expect, it } from "vitest";
import { fitScale } from "./scale";

const view = { width: 320, height: 200 };

describe("fitScale", () => {
  it.each([
    [{ width: 960, height: 600 }, 3],
    [{ width: 959, height: 600 }, 2],
    [{ width: 2560, height: 850 }, 4],
    [{ width: 200, height: 100 }, 1],
  ])("scales the view for a window of %j by %d", (window, scale) => {
    expect(fitScale(window, view)).toBe(scale);
  });
});
