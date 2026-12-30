import type { Config } from "../config/config";
import { AMOUNTS } from "../rules/bank";
import type { GameState } from "../rules/game";
import { hasEnded } from "../rules/survival";
import { createMessage } from "./message";
import { moneyText } from "./money-text";
import { type KeyHelp, leaveHelp } from "./status-view";

export interface BankView {
  update(state: GameState): void;
}

/** Shows the counter of the bank; the container is empty while the player is elsewhere. */
export function createBankView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
  config: Config,
): BankView {
  const show = createMessage(container);
  const leave = leaveHelp(keys);

  const counter = (index: number, { player }: GameState): readonly string[] => {
    const amount = AMOUNTS[index];
    return [
      "Bank",
      `Cash ${moneyText(player.moneyCents)}`,
      `In the bank ${moneyText(player.bankCents)}`,
      `${config.bank.interestPercent}% interest every day`,
      `← ${amount === Infinity ? "everything" : moneyText(amount)} →`,
      "↑ pay in, Space take out",
      ...leave,
    ];
  };

  return {
    update(state) {
      const { activity } = state.character;
      show(
        activity.kind === "banking" && !hasEnded(state, config)
          ? counter(activity.amount, state)
          : [],
      );
    },
  };
}
