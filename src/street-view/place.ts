import type { Config } from "../config/config";
import { isBlocked, jobBefore } from "../rules/career";
import type { DoorwayKind } from "../rules/cities";
import type { GameState } from "../rules/game";
import { isCareerJob, openingHours } from "../rules/places";
import { nightsLeft } from "../rules/rooms";
import { endHour } from "../rules/time";
import { textWidth } from "./font";
import type { Palette } from "./palette";
import { GROUND_Y, priceText, write } from "./parts";
import type { Fill } from "./sprite";

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

function hourText(hour: number): string {
  return `${hour % 12 || 12}${hour < 12 ? "AM" : "PM"}`;
}

/** E.g. MON-FRI 9AM-5PM; every day goes without saying. */
function hoursText(place: DoorwayKind, config: Config): string {
  const { opensAt, closesAt, openDays } = openingHours(place, config);
  const hours =
    opensAt === closesAt
      ? "24 HOURS"
      : `${hourText(opensAt)}-${hourText(closesAt)}`;
  if (openDays === DAYS.length) {
    return hours;
  }
  const days = openDays === 1 ? DAYS[0] : `${DAYS[0]}-${DAYS[openDays - 1]}`;
  return `${days} ${hours}`;
}

function numberOf(count: number, what: string): string {
  return `${count} ${what}${count === 1 ? "" : "S"}`;
}

/** What the player has to have, on a board of its own, at most two lines. */
function conditionTexts(
  place: DoorwayKind,
  state: GameState,
  config: Config,
): readonly string[] {
  if (place === "college") {
    return ["HIGH SCHOOL"];
  }
  if (!isCareerJob(place)) {
    return [];
  }
  if (isBlocked(place, state)) {
    return ["BLOCKED TO MONDAY"];
  }
  const { needsDegree, daysBefore } = config[place];
  const before = jobBefore(place);
  return [
    needsDegree ? "COLLEGE" : "HIGH SCHOOL",
    ...(before && daysBefore > 0
      ? [`${numberOf(daysBefore, "DAY")} ${config[before].title}`]
      : []),
  ];
}

/** The upper edge of the highest board; the windows of the wall end above it. */
export function boardsTop(
  place: DoorwayKind,
  state: GameState,
  config: Config,
): number {
  return GROUND_Y - 82 - conditionTexts(place, state, config).length * 15;
}

/** What the player gets or gives at a place, at most two lines. */
function offerTexts(
  place: DoorwayKind,
  state: GameState,
  config: Config,
): readonly string[] {
  const bottles = `BOTTLES ${priceText(config.bottles.refundCents)}`;
  const sale = (what: string, { priceCents }: { priceCents: number }) =>
    `${what} ${priceText(priceCents)}`;
  switch (place) {
    case "allNightStore":
    case "foodShop":
      return [bottles, sale("SNACK", config[place])];
    case "wineShop":
      return [bottles, sale("WINE", config.wineShop)];
    case "liquorStore":
      return [bottles, sale("GIN", config.liquorStore)];
    case "bar":
      return [sale("DRINK", config.bar)];
    case "snackBar":
    case "allNightSnackBar":
      return [sale("SNACK", config[place])];
    case "restaurant":
      return [sale("MEAL", config.restaurant)];
    case "soupKitchen":
      return ["FREE SOUP"];
    case "pawnShop":
      return [
        "WE BUY TICKETS",
        `${priceText(config.pawnShop.ticketCents)} EACH`,
      ];
    case "barber":
      return [sale("HAIRCUT", config.barber)];
    case "butcher":
      return [sale(numberOf(config.butcher.bones, "BONE"), config.butcher)];
    case "junkyard":
      return [`BONE FOR ${numberOf(config.junkyard.bottles, "BOTTLE")}`];
    case "hostel":
      return [sale("NIGHT", config.hostel)];
    case "westRooms":
    case "westFlat":
    case "eastRooms":
    case "northLoft": {
      const nights = nightsLeft(place, state);
      return nights > 0
        ? ["YOUR ROOM", numberOf(nights, "NIGHT")]
        : [sale("WEEK", config[place])];
    }
    case "highSchool":
      return ["FREE", `TO ${hourText(endHour(config.highSchool))}`];
    case "college": {
      const { title, priceCents } = config.college;
      return [
        title,
        `${priceText(priceCents)} TO ${hourText(endHour(config.college))}`,
      ];
    }
    case "bank":
      return ["INTEREST", `${config.bank.interestPercent}% A DAY`];
    case "packer":
    case "clerk":
    case "manager":
    case "director": {
      const { title, payCents } = config[place];
      return [
        title,
        `${priceText(payCents)} TO ${hourText(endHour(config[place]))}`,
      ];
    }
    case "petrol":
    case "carpets":
    case "danceHall":
    case "library":
    case "theatre": {
      const { title, hours, payCents } = config[config.workplaces[place]];
      return [title, `${hours}H ${priceText(payCents)}`];
    }
  }
}

/** Conditions and hours above the name of a place and its offers in the window, from a column to the right. */
export function drawPlaceBoards(
  fill: Fill,
  palette: Palette,
  place: DoorwayKind,
  state: GameState,
  config: Config,
  left: number,
): void {
  const drawLines = (lines: readonly string[], top: number) => {
    const width = Math.max(...lines.map((line) => textWidth(line, 2))) + 12;
    fill(palette.sign, left, top, width, lines.length * 15);
    lines.forEach((line, index) =>
      write(fill, palette, line, left + 6, top + 2 + index * 15),
    );
  };
  const conditions = conditionTexts(place, state, config);
  if (conditions.length > 0) {
    drawLines(conditions, boardsTop(place, state, config));
  }
  drawLines([hoursText(place, config)], GROUND_Y - 80);
  drawLines(offerTexts(place, state, config), GROUND_Y - 42);
}
