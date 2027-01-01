// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { KEYS } from "../input/keyboard";
import { type GameState, startGame } from "../rules/game";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createEndView } from "./end-view";
import { createStatusView } from "./status-view";
import { createTitleView, type TitleView } from "./title-view";

let game: HTMLElement;
let street: HTMLElement;
let status: HTMLElement;
let container: HTMLElement;
let view: TitleView;

beforeEach(() => {
  game = document.createElement("main");
  street = document.createElement("canvas");
  status = document.createElement("div");
  container = document.createElement("div");
  game.append(street, status, container);
  view = createTitleView(container, KEYS, testConfig, "title.png");
});

const lines = () =>
  [...container.querySelectorAll("p")].map(({ textContent }) => textContent);

function savedOn(day: number): GameState {
  const start = startGame(testConfig, seededRandom());
  return { ...start, time: { ...start.time, day, hour: 7 } };
}

function pngChunks(bytes: Buffer): Map<string, Buffer> {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(bytes.subarray(0, 8)).toEqual(signature);
  const chunks = new Map<string, Buffer>();
  let offset = 8;
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.subarray(offset + 4, offset + 8).toString("ascii");
    chunks.set(type, bytes.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
    if (type === "IEND") {
      break;
    }
  }
  return chunks;
}

describe("createTitleView", () => {
  it("shows the picture with its alternative text and the lines without a saved game", () => {
    view.show(null);

    expect(container.hidden).toBe(false);
    const image = container.querySelector("img");
    expect(image).not.toBeNull();
    expect(image?.getAttribute("alt")).toBe("Rags to Riches");
    expect(image?.getAttribute("src")).toBe("title.png");
    expect(lines()).toEqual([
      "Own $1,000,000 in as few days as possible.",
      "← → walk, ↑ go in or buy, Space pick up",
      "N new game",
    ]);
    expect(container.querySelector("a, button, input, [tabindex]")).toBeNull();
  });

  it("offers to continue with the saved day when there is a saved game", () => {
    view.show(savedOn(12));
    expect(lines()).toEqual([
      "Own $1,000,000 in as few days as possible.",
      "← → walk, ↑ go in or buy, Space pick up",
      "C continue: Day 12, Friday, N new game",
    ]);

    view.show(savedOn(2));
    expect(lines()[2]).toBe("C continue: Day 2, Tuesday, N new game");
  });

  it.each([
    [50000, "Own $500 in as few days as possible."],
    [123450, "Own $1,234.50 in as few days as possible."],
    [5, "Own $0.05 in as few days as possible."],
  ])("formats a configured goal of %d cents as %s", (moneyCents, expected) => {
    const config: Config = { ...testConfig, goal: { moneyCents } };
    createTitleView(container, KEYS, config, "title.png").show(null);
    expect(lines()[0]).toBe(expected);
  });

  it("marks sibling elements inert while open, and empties, hides and restores them on close", () => {
    view.show(null);
    expect(street.hasAttribute("inert")).toBe(true);
    expect(status.hasAttribute("inert")).toBe(true);
    expect(container.hasAttribute("inert")).toBe(false);
    expect(container.hidden).toBe(false);

    view.close();
    expect(container.hidden).toBe(true);
    expect(container.childNodes).toHaveLength(0);
    expect(street.hasAttribute("inert")).toBe(false);
    expect(status.hasAttribute("inert")).toBe(false);
  });
});

describe("keys in status view and end view", () => {
  it("leaves N and C out of the status view help", () => {
    const statusContainer = document.createElement("div");
    createStatusView(statusContainer, KEYS, testConfig);
    const help = statusContainer.querySelector(".keys")?.textContent;
    expect(help).toBe("← → walk, ↑ go in or buy, Space pick up");
    expect(help).not.toContain("new game");
    expect(help).not.toContain("continue");
  });

  it("shows only N and not C in the end message", () => {
    const endContainer = document.createElement("div");
    const endView = createEndView(endContainer, KEYS, testConfig);
    const base = startGame(testConfig, seededRandom());

    endView.update({
      ...base,
      player: { ...base.player, food: 0, alcohol: 0 },
    });
    const lostLines = [...endContainer.children].map(
      ({ textContent }) => textContent,
    );
    expect(lostLines).toContain("Press N for a new game.");
    expect(lostLines.join("\n")).not.toContain("continue");

    endView.update({
      ...base,
      player: { ...base.player, bankCents: testConfig.goal.moneyCents },
    });
    const wonLines = [...endContainer.children].map(
      ({ textContent }) => textContent,
    );
    expect(wonLines).toContain("Press N for a new game.");
    expect(wonLines.join("\n")).not.toContain("continue");
  });
});

describe("art/title.png", () => {
  it("is 320 x 208 pixels with at most 32 Amiga 1000 colours", () => {
    const chunks = pngChunks(readFileSync("art/title.png"));

    const ihdr = chunks.get("IHDR");
    expect(ihdr).toBeDefined();
    expect(ihdr!.readUInt32BE(0)).toBe(320);
    expect(ihdr!.readUInt32BE(4)).toBe(208);

    const plte = chunks.get("PLTE");
    expect(plte).toBeDefined();
    expect(plte!.length).toBeGreaterThan(0);
    expect(plte!.length % 3).toBe(0);
    expect(plte!.length / 3).toBeLessThanOrEqual(32);

    for (const channel of plte!) {
      expect(channel % 17).toBe(0);
    }
  });
});
