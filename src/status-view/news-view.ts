import type { Config } from "../config/config";
import type { GameState } from "../rules/game";
import type { Refusal } from "../rules/jobs";
import { isStreetVisible, type NewsItem } from "../rules/news";
import { hasEnded } from "../rules/survival";
import { createMessage } from "./message";
import { moneyText } from "./money-text";
import { daysText } from "./time-text";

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
  noDegree: "You need the college degree.",
  fewDays: "You need more days in the job before.",
  workedToday: "No more regular work today.",
  blocked: "This job is blocked until Monday.",
};

function newsTexts(item: NewsItem, config: Config): readonly string[] {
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
    case "missedDay":
      return [`You missed work: ${daysText(item.days)} this week.`];
    case "dismissed": {
      const reason =
        item.reason === "drunk" ? "you were drunk" : "too many missed days";
      return [`You are fired as ${config[item.job].title}: ${reason}.`];
    }
    case "paid":
      return [`Your salary: ${moneyText(item.cents)}.`];
    case "nextJob":
      return [`You can work as ${config[item.job].title} now.`];
    case "robbed": {
      const thief = item.by === "robber" ? "A robber" : "The tax collector";
      return [`${thief} took ${moneyText(item.cents)}.`];
    }
    case "jailed":
      return ["In jail: get a haircut."];
  }
}

export interface NewsView {
  update(state: GameState): void;
}

/** Tells the news over the street; the container is empty without them. */
export function createNewsView(
  container: HTMLElement,
  config: Config,
): NewsView {
  const show = createMessage(container);
  return {
    update(state) {
      const isSeen = isStreetVisible(state) && !hasEnded(state, config);
      const items = isSeen ? state.news.items : [];
      show(items.flatMap((item) => newsTexts(item, config)));
    },
  };
}
