import type { Config } from "../config/config";

const regular = { opensAt: 9, closesAt: 17, openDays: 5 };
const always = { opensAt: 0, closesAt: 0, openDays: 7 };

/** A configuration for tests with values that are easy to calculate with. */
export const testConfig: Config = {
  walking: { speedPixelsPerSecond: 50 },
  time: { daytimeHourSeconds: 10, nightHourSeconds: 4 },
  pickUp: { durationSeconds: 0.6, reachPixels: 10 },
  doorway: { enterDurationSeconds: 1, insideDurationSeconds: 2 },
  subway: {
    ticketPriceCents: 150,
    purchaseDurationSeconds: 1,
    rideDurationSeconds: 1.5,
  },
  bottles: { carryLimit: 5, refundCents: 20 },
  items: {
    coinsPerDay: 6,
    banknotesPerDay: 3,
    bottlesPerDay: 4,
    coinCents: 10,
    banknoteCents: 100,
  },
  start: {
    moneyCents: 200,
    bottles: 1,
    tickets: 3,
    food: 25,
    rest: 40,
    alcohol: 5,
    bones: 1,
    haircutDays: 0,
  },
  allNightStore: { ...always, priceCents: 100, food: 20 },
  foodShop: { ...regular, priceCents: 110, food: 15 },
  wineShop: { ...regular, priceCents: 200, alcohol: 40 },
  liquorStore: { ...always, priceCents: 210, alcohol: 45 },
  bar: { opensAt: 20, closesAt: 7, openDays: 7, priceCents: 220, alcohol: 50 },
  snackBar: {
    opensAt: 7,
    closesAt: 22,
    openDays: 7,
    priceCents: 120,
    food: 25,
  },
  allNightSnackBar: { ...always, priceCents: 130, food: 30 },
  restaurant: {
    opensAt: 7,
    closesAt: 22,
    openDays: 7,
    priceCents: 400,
    food: 90,
  },
  soupKitchen: { opensAt: 11, closesAt: 15, openDays: 7 },
  pawnShop: { ...regular, ticketCents: 170 },
  barber: {
    opensAt: 9,
    closesAt: 20,
    openDays: 7,
    priceCents: 420,
    haircutDays: 3,
  },
  butcher: { ...regular, priceCents: 140, bones: 4 },
  junkyard: { ...always, bottles: 3 },
  hostel: {
    opensAt: 20,
    closesAt: 7,
    openDays: 7,
    priceCents: 180,
    restPerHour: 5,
  },
  westRooms: { ...always, priceCents: 1000, restPerHour: 5 },
  westFlat: { ...always, priceCents: 1900, restPerHour: 6 },
  eastRooms: { ...always, priceCents: 2100, restPerHour: 7 },
  northLoft: { ...always, priceCents: 4100, restPerHour: 8 },
  sleep: { durationSeconds: 2, foodLeft: 10 },
  drunk: { aboveAlcohol: 10 },
  // So long that nothing runs down unless a test wants it.
  runDown: {
    fullFoodHours: 1e300,
    fullRestHours: 1e300,
    fullAlcoholHours: 1e300,
  },
};
