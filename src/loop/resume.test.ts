import { describe, expect, it } from "vitest";
import { fakeFrames } from "../testing/frames";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

describe("runLoop onPause and onResume", () => {
  it("calls onPause when hidden and onResume when shown again", () => {
    const browser = fakeFrames();
    const visibility = fakeVisibility();
    const events: string[] = [];
    let steps = 0;

    runLoop({
      frames: browser.frames,
      visibility,
      onStep: () => {
        steps++;
      },
      onDraw: () => undefined,
      onPause: () => {
        events.push("pause");
      },
      onResume: () => {
        events.push("resume");
      },
    });

    browser.show(0, 20);
    expect(steps).toBe(2);
    expect(events).toEqual([]);

    visibility.setHidden(true);
    expect(events).toEqual(["pause"]);
    browser.show(500, 1000);
    expect(steps).toBe(2);

    visibility.setHidden(false);
    expect(events).toEqual(["pause", "resume"]);
    // First frame after resume remembers time without catching up hidden time.
    browser.show(1050);
    expect(steps).toBe(2);
    browser.show(1070);
    expect(steps).toBe(4);

    visibility.setHidden(true);
    visibility.setHidden(false);
    expect(events).toEqual(["pause", "resume", "pause", "resume"]);
  });
});
