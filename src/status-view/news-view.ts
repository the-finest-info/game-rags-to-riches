import type { GameState } from "../rules/game";
import type { Refusal } from "../rules/jobs";
import { isStreetVisible } from "../rules/news";
import { isOver } from "../rules/survival";
import { createMessage } from "./message";

export const refusalTexts: Readonly<Record<Refusal, string>> = {
  late: "No work now: look at the hours.",
  noHaircut: "No work without a haircut.",
  drunk: "No work for drunks.",
  doneToday: "You have done this job today.",
  hardDone: "One hard job a day is enough.",
};

export interface NewsView {
  update(state: GameState): void;
}

/** Tells the news over the street; the container is empty without them. */
export function createNewsView(container: HTMLElement): NewsView {
  const show = createMessage(container);
  return {
    update(state) {
      const isSeen = isStreetVisible(state) && !isOver(state);
      const items = isSeen ? state.news.items : [];
      show(
        items.flatMap(({ reasons }) =>
          reasons.map((reason) => refusalTexts[reason]),
        ),
      );
    },
  };
}
