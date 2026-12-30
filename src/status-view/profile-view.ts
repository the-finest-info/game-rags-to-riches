import type { Config } from "../config/config";
import type { JobPlace } from "../rules/cities";
import type { GameState } from "../rules/game";
import { refusals } from "../rules/jobs";
import { isOver } from "../rules/survival";
import { createMessage } from "./message";
import { moneyText } from "./money-text";
import { refusalTexts } from "./news-view";
import type { KeyHelp } from "./status-view";

export interface ProfileView {
  update(state: GameState): void;
}

/** Shows the job that the player looks at; the container is empty otherwise. */
export function createProfileView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
  config: Config,
): ProfileView {
  const show = createMessage(container);
  const leave = keys
    .filter(({ isForProfile }) => isForProfile)
    .map(({ label, help }) => `${label} ${help}`);

  const profile = (place: JobPlace, state: GameState): readonly string[] => {
    const { title, hours, payCents, food, rest, isHard } =
      config[config.workplaces[place]];
    const reasons = refusals(place, state, config);
    return [
      title,
      `${hours} ${hours === 1 ? "hour" : "hours"}, ${moneyText(payCents)}, ${isHard ? "hard" : "easy"} job`,
      `Takes ${food}% food and ${rest}% rest`,
      ...(reasons.length > 0
        ? reasons.map((reason) => refusalTexts[reason])
        : ["↑ take the job"]),
      ...leave,
    ];
  };

  return {
    update(state) {
      const { activity } = state.character;
      show(
        activity.kind === "reading" && !isOver(state)
          ? profile(activity.place, state)
          : [],
      );
    },
  };
}
