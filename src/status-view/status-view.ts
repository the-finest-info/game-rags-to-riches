import type { GameState } from "../rules/game";
import { cityAt } from "../rules/map";
import { weekday } from "../rules/time";

interface KeyHelp {
  readonly label: string;
  readonly help: string;
}

export interface StatusView {
  update(state: GameState): void;
}

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** Keys that do the same are shown together, e.g. "← → walk". */
function keyHelp(keys: readonly KeyHelp[]): string {
  const labels = new Map<string, string[]>();
  for (const { label, help } of keys) {
    labels.set(help, [...(labels.get(help) ?? []), label]);
  }
  return [...labels]
    .map(([help, all]) => `${all.join(" ")} ${help}`)
    .join(", ");
}

function clock(hour: number): string {
  return `${hour % 12 || 12}:00 ${hour < 12 ? "am" : "pm"}`;
}

export function createStatusView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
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
      setDay(`Day ${time.day}, ${WEEKDAYS[weekday(time.day)]}`);
      setClock(clock(time.hour));
      setMoney(dollars.format(player.moneyCents / 100));
      setBottles(String(player.bottles));
      setBones(String(player.bones));
      setTickets(String(player.tickets));
      setFood(player.food);
      setRest(player.rest);
      setAlcohol(player.alcohol);
      setHighSchool(String(player.diplomaSteps));
      setCollege(String(player.degreeSteps));
    },
  };
}

function textSetter(element: HTMLElement): (text: string) => void {
  return (text) => {
    if (element.textContent !== text) {
      element.textContent = text;
    }
  };
}
