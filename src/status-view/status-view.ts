import type { Config } from "../config/config";
import { jobAfter } from "../rules/career";
import type { GameState, PlayerState } from "../rules/game";
import { cityAt } from "../rules/map";
import type { SoundSettings } from "../storage/sound-settings";
import { moneyText } from "./money-text";
import { clockText, dayText, daysText } from "./time-text";

export interface KeyHelp {
  readonly label: string;
  readonly help: string;
  /** Has an effect when the game has ended. */
  readonly isForEnd?: boolean;
  /** Has an effect on the title screen. */
  readonly isForTitle?: boolean;
  /** Has an effect only while a job is looked at or at the counter of the bank. */
  readonly isForProfile?: boolean;
  /** Turns music or sound off and on; the help is what it turns, e.g. "music". */
  readonly isForSound?: boolean;
}

export interface StatusView {
  /** Without settings nothing is turned off. */
  update(state: GameState, settings?: SoundSettings): void;
}

/** How to leave a job profile or the bank. */
export function leaveHelp(keys: readonly KeyHelp[]): readonly string[] {
  return keys
    .filter(({ isForProfile }) => isForProfile)
    .map(({ label, help }) => `${label} ${help}`);
}

/** The keys of the game that goes on; those that do the same are together, e.g. "← → walk". */
export function keyHelp(keys: readonly KeyHelp[]): string {
  const labels = new Map<string, string[]>();
  const always = keys.filter(
    (key) =>
      !key.isForEnd && !key.isForTitle && !key.isForProfile && !key.isForSound,
  );
  for (const { label, help } of always) {
    labels.set(help, [...(labels.get(help) ?? []), label]);
  }
  return [...labels]
    .map(([help, all]) => `${all.join(" ")} ${help}`)
    .join(", ");
}

/** E.g. "M music off, S sound on": what the keys do now. */
function soundHelp(
  keys: readonly KeyHelp[],
  { isMusicOff, isSoundOff }: SoundSettings,
): string {
  return keys
    .filter(({ isForSound }) => isForSound)
    .map(({ label, help }) => {
      const isOff = help === "music" ? isMusicOff : isSoundOff;
      return `${label} ${help} ${isOff ? "on" : "off"}`;
    })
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
  const setMoney = addValue("money", "Cash");
  const setBank = addValue("bank", "Bank");
  const setBottles = addValue("bottles", "Bottles");
  const setBones = addValue("bones", "Bones");
  const setTickets = addValue("tickets", "Subway tickets");
  const setFood = addMeter("food", "Food");
  const setRest = addMeter("rest", "Rest");
  const setAlcohol = addMeter("alcohol", "Alcohol");
  const setHighSchool = addValue("high-school", "High school");
  const setCollege = addValue("college", "College");
  const setJob = addText("job");
  addText("keys")(keyHelp(keys));
  const setSoundKeys = addText("sound-keys");
  const setSoundOff = addText("sound-off");

  return {
    update(
      { time, character, player },
      settings = { isMusicOff: false, isSoundOff: false },
    ) {
      const isRiding = character.activity.kind === "riding";
      setCity((!isRiding && cityAt(character.x)?.name) || "");
      setDay(dayText(time));
      setClock(clockText(time));
      setMoney(moneyText(player.moneyCents));
      setBank(moneyText(player.bankCents));
      setBottles(String(player.bottles));
      setBones(String(player.bones));
      setTickets(String(player.tickets));
      setFood(player.food);
      setRest(player.rest);
      setAlcohol(player.alcohol);
      setHighSchool(`${player.diplomaSteps}/${config.highSchool.steps}`);
      setCollege(collegeText(player, config));
      setJob(jobText(player, config));
      setSoundKeys(soundHelp(keys, settings));
      const { isMusicOff, isSoundOff } = settings;
      setSoundOff(isSoundOff ? "SOUND OFF" : isMusicOff ? "MUSIC OFF" : "");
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
  return `${steps}, ${daysText(collegeDays)}`;
}

/** E.g. "PACKER 3/5 days, 1 missed, $150.00 due"; the second number is what the next job needs. */
function jobText({ career }: PlayerState, config: Config): string {
  const { job, daysWorked, missedDays, salaryCents } = career;
  if (!job) {
    return "No job";
  }
  const next = jobAfter(job);
  const needed = next ? config[next].daysBefore : 0;
  const days =
    needed > 0
      ? `${daysWorked[job]}/${daysText(needed)}`
      : daysText(daysWorked[job]);
  return `${config[job].title} ${days}, ${missedDays} missed, ${moneyText(salaryCents)} due`;
}

function textSetter(element: HTMLElement): (text: string) => void {
  return (text) => {
    if (element.textContent !== text) {
      element.textContent = text;
    }
  };
}
