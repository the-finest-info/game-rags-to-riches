// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { CharacterState } from "../rules/character";
import { type GameState, type PlayerState, startGame } from "../rules/game";
import { type NewsItem, tell } from "../rules/news";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createNewsView } from "./news-view";

let container: HTMLElement;
let view: ReturnType<typeof createNewsView>;

beforeEach(() => {
  container = document.createElement("div");
  view = createNewsView(container, testConfig);
});

function stateWith(
  items: readonly NewsItem[],
  activity: CharacterState["activity"] = { kind: "standing" },
  player: Partial<PlayerState> = {},
): GameState {
  const start = startGame(testConfig, seededRandom());
  let state: GameState = {
    ...start,
    character: { ...start.character, activity },
    player: { ...start.player, food: 50, rest: 50, alcohol: 0, ...player },
  };
  for (const item of items) {
    state = tell(state, item);
  }
  return state;
}

const lines = () =>
  [...container.children].map(({ textContent }) => textContent);

describe("createNewsView for enemies", () => {
  it.each<readonly [NewsItem, string]>([
    [{ kind: "robbed", by: "robber", cents: 1200 }, "A robber took $12.00."],
    [{ kind: "robbed", by: "robber", cents: 10 }, "A robber took $0.10."],
    [
      { kind: "robbed", by: "robber", cents: 123456 },
      "A robber took $1,234.56.",
    ],
    [
      { kind: "robbed", by: "taxCollector", cents: 1200 },
      "The tax collector took $12.00.",
    ],
    [
      { kind: "robbed", by: "taxCollector", cents: 500000 },
      "The tax collector took $5,000.00.",
    ],
    [{ kind: "jailed" }, "In jail: get a haircut."],
  ])("shows %j as %s", (item, expected) => {
    view.update(stateWith([item]));
    expect([...container.children].map(({ tagName }) => tagName)).toEqual([
      "P",
    ]);
    expect(lines()).toEqual([expected]);
  });

  it("shows both robbery and jail news together and keeps news visible while jailed", () => {
    const jailed = { kind: "jailed" as const, elapsedMs: 0, durationMs: 5000 };
    view.update(
      stateWith(
        [{ kind: "robbed", by: "robber", cents: 250 }, { kind: "jailed" }],
        jailed,
      ),
    );
    expect(lines()).toEqual([
      "A robber took $2.50.",
      "In jail: get a haircut.",
    ]);
  });

  it("hides enemy news when the game is over or won, also while jailed", () => {
    const jailed = { kind: "jailed" as const, elapsedMs: 0, durationMs: 5000 };
    view.update(stateWith([{ kind: "jailed" }], jailed));
    expect(lines()).toEqual(["In jail: get a haircut."]);

    view.update(stateWith([{ kind: "jailed" }], jailed, { food: 0 }));
    expect(container.childNodes).toHaveLength(0);

    view.update(
      stateWith([{ kind: "jailed" }], jailed, {
        bankCents: testConfig.goal.moneyCents,
      }),
    );
    expect(container.childNodes).toHaveLength(0);
  });
});
