import type { Config } from "../config/config";
import type { CareerJob, SchoolKind } from "./cities";
import type { Thief } from "./enemies";
import type { GameState } from "./game";
import type { Refusal } from "./jobs";

/** What the game tells the player over the street. */
export type NewsItem =
  | { readonly kind: "refused"; readonly reasons: readonly Refusal[] }
  /** The diploma or the degree is reached. */
  | { readonly kind: "learned"; readonly school: SchoolKind }
  /** Whether a week at the college is a step to the degree. */
  | { readonly kind: "week"; readonly counts: boolean }
  /** The player was not at the regular job; so many days in this week. */
  | { readonly kind: "missedDay"; readonly days: number }
  | {
      readonly kind: "dismissed";
      readonly reason: "drunk" | "missedDays";
      readonly job: CareerJob;
    }
  /** The salary. */
  | { readonly kind: "paid"; readonly cents: number }
  /** There have been enough days for the next step of the career. */
  | { readonly kind: "nextJob"; readonly job: CareerJob }
  /** An enemy has taken all cash. */
  | { readonly kind: "robbed"; readonly by: Thief; readonly cents: number }
  | { readonly kind: "jailed" };

export interface News {
  readonly items: readonly NewsItem[];
  /** How long the last item has been seen. */
  readonly shownMs: number;
}

export const NO_NEWS: News = { items: [], shownMs: 0 };

export function tell(state: GameState, item: NewsItem): GameState {
  return { ...state, news: { items: [...state.news.items, item], shownMs: 0 } };
}

export function isStreetVisible({ character }: GameState): boolean {
  switch (character.activity.kind) {
    case "riding":
    case "sleeping":
    case "reading":
    case "banking":
    case "working":
      return false;
    default:
      return true;
  }
}

/** Removes the news after their time; it does not run while they cannot be seen. */
export function stepNews(
  state: GameState,
  config: Config,
  stepMs: number,
): GameState {
  if (state.news.items.length === 0 || !isStreetVisible(state)) {
    return state;
  }
  const shownMs = state.news.shownMs + stepMs;
  const isSeen = shownMs >= config.news.durationSeconds * 1000;
  return { ...state, news: isSeen ? NO_NEWS : { ...state.news, shownMs } };
}
