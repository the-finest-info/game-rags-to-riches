import type { Config } from "../config/config";
import type { GameState, PlayerState } from "../rules/game";
import { cityAt } from "../rules/map";
import { moneyText } from "./money-text";
import { clockText, dayText } from "./time-text";

export interface KeyHelp {
  readonly label: string;
  readonly help: string;
  /** Has an effect only when the game is over. */
  readonly isForEnd?: boolean;
  /** Has an effect only while a job is looked at. */
  readonly isForProfile?: boolean;
}

export interface StatusView {
  update(state: GameState): void;
}

/** The keys of the game that goes on; those that do the same are together, e.g. "← → walk". */
function keyHelp(keys: readonly KeyHelp[]): string {
  const labels = new Map<string, string[]>();
  const always = keys.filter((key) => !key.isForEnd && !key.isForProfile);
  for (const { label, help } of always) {
    labels.set(help, [...(labels.get(help) ?? []), label]);
  }
  return [...labels]
    .map(([help, all]) => `${all.join(" ")} ${help}`)
    .join(", ");
}

export function createStatusView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
  config: Config,
): StatusView {
  const page = container.ownerDocument;

  /** Adds a line of text; the returned function changes the text if it is new. */
  const addText = (className: string) => {
    const line = page.createElement("p");
    line.className = className;
    container.append(line);
    return textSetter(line);
  };

  const addValue = (className: string, label: string) => {
    const line = page.createElement("p");
    line.className = className;
    const value = page.createElement("span");
    value.className = "value";
    line.append(`${label} `, value);
    container.append(line);
    return textSetter(value);
  };

  const addMeter = (className: string, label: string) => {
    const line = page.createElement("label");
    line.className = className;
    const meter = page.createElement("meter");
    meter.setAttribute("min", "0");
    meter.setAttribute("max", "100");
    line.append(`${label} `, meter);
    container.append(line);
    return (value: number) => {
      // Rounded up, so that a meter is empty only when its value is.
      const percent = String(Math.ceil(value));
      if (meter.getAttribute("value") !== percent) {
        meter.setAttribute("value", percent);
      }
    };
  };

  const setCity = addText("city");
  const setDay = addText("day");
  const setClock = addText("clock");
  const setMoney = addValue("money", "Money");
  const setBottles = addValue("bottles", "Bottles");
  const setBones = addValue("bones", "Bones");
  const setTickets = addValue("tickets", "Subway tickets");
  const setFood = addMeter("food", "Food");
  const setRest = addMeter("rest", "Rest");
  const setAlcohol = addMeter("alcohol", "Alcohol");
  const setHighSchool = addValue("high-school", "High school");
  const setCollege = addValue("college", "College");
  addText("keys")(keyHelp(keys));

  return {
    update({ time, character, player }) {
      const isRiding = character.activity.kind === "riding";
      setCity((!isRiding && cityAt(character.x)?.name) || "");
      setDay(dayText(time));
      setClock(clockText(time));
      setMoney(moneyText(player.moneyCents));
      setBottles(String(player.bottles));
      setBones(String(player.bones));
      setTickets(String(player.tickets));
      setFood(player.food);
      setRest(player.rest);
      setAlcohol(player.alcohol);
      setHighSchool(`${player.diplomaSteps}/${config.highSchool.steps}`);
      setCollege(collegeText(player, config));
    },
  };
}

/** E.g. "1/3, 4 days"; the days are those of this week. */
function collegeText(
  { degreeSteps, learned: { collegeDays } }: PlayerState,
  { college }: Config,
): string {
  const steps = `${degreeSteps}/${college.steps}`;
  if (collegeDays === 0) {
    return steps;
  }
  return `${steps}, ${collegeDays} ${collegeDays === 1 ? "day" : "days"}`;
}

function textSetter(element: HTMLElement): (text: string) => void {
  return (text) => {
    if (element.textContent !== text) {
      element.textContent = text;
    }
  };
}
