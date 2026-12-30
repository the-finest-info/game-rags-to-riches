import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { startGame } from "../rules/game";
import { cityAt } from "../rules/map";
import { seededRandom } from "../testing/random";
import { checkConfig } from "./config";

describe("delivered start values", () => {
  const config = checkConfig(
    JSON.parse(readFileSync("public/config.json", "utf8")),
  );

  it("sets the required default start values in public/config.json", () => {
    expect(config.start).toEqual({
      moneyCents: 200,
      bankCents: 0,
      bottles: 1,
      tickets: 1,
      food: 25,
      rest: 50,
      alcohol: 0,
      bones: 1,
      haircutDays: 0,
      diplomaSteps: 0,
      degreeSteps: 0,
    });
  });

  it("starts a new game on day 1 at 7 am in South City with those values", () => {
    const state = startGame(config, seededRandom());
    expect(state.time).toEqual({ day: 1, hour: 7, elapsedMs: 0, playedMs: 0 });
    expect(cityAt(state.character.x)?.name).toBe("South City");
    expect(state.player.haircutUntilDay).toBe(1);
    expect(state.player.moneyCents).toBe(200);
    expect(state.player.bankCents).toBe(0);
    expect(state.player.bottles).toBe(1);
    expect(state.player.tickets).toBe(1);
    expect(state.player.bones).toBe(1);
    expect(state.player.food).toBe(25);
    expect(state.player.rest).toBe(50);
    expect(state.player.alcohol).toBe(0);
    expect(state.player.diplomaSteps).toBe(0);
    expect(state.player.degreeSteps).toBe(0);
  });
});
