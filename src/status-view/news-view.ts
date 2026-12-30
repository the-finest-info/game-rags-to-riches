import type { GameState } from "../rules/game";
import type { Refusal } from "../rules/jobs";
import { isStreetVisible, type NewsItem } from "../rules/news";
import { isOver } from "../rules/survival";
import { createMessage } from "./message";

export const refusalTexts: Readonly<Record<Refusal, string>> = {
  late: "Too late or too early: look at the hours.",
  noHaircut: "Not without a haircut.",
  drunk: "Not while you are drunk.",
  doneToday: "You have done this job today.",
  hardDone: "One hard job a day is enough.",
  noDiploma: "You need the high school diploma.",
  noMoney: "You do not have the money.",
  learnedToday: "Come back tomorrow.",
  hasDiploma: "You have the diploma already.",
  hasDegree: "You have the degree already.",
};

function newsTexts(item: NewsItem): readonly string[] {
  switch (item.kind) {
    case "refused":
      return item.reasons.map((reason) => refusalTexts[reason]);
    case "learned":
      return item.school === "college"
        ? ["You have the college degree!"]
        : ["You have the high school diploma!"];
    case "week":
      return [
        `This week at college ${item.counts ? "counts" : "does not count"}.`,
      ];
  }
}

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
      show(items.flatMap(newsTexts));
    },
  };
}
