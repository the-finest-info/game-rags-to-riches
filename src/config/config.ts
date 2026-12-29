/** What a value of the configuration file has to be. */
interface Rule {
  readonly valid: (value: number) => boolean;
  readonly expected: string;
}

type Table = Readonly<Record<string, Readonly<Record<string, Rule>>>>;

type ValuesOf<T extends Table> = {
  readonly [G in keyof T]: { readonly [K in keyof T[G]]: number };
};

const positive: Rule = {
  valid: (value) => value > 0,
  expected: "a number greater than 0",
};

function wholeNumberFrom(least: number): Rule {
  return {
    valid: (value) => Number.isInteger(value) && value >= least,
    expected: `a whole number of at least ${least}`,
  };
}

function wholeNumberBetween(least: number, most: number): Rule {
  return {
    valid: (value) =>
      Number.isInteger(value) && value >= least && value <= most,
    expected: `a whole number from ${least} to ${most}`,
  };
}

const count = wholeNumberFrom(0);
const atLeastOne = wholeNumberFrom(1);

const percent: Rule = {
  valid: (value) => value >= 0 && value <= 100,
  expected: "a number from 0 to 100",
};

/** The highest gain is a full value; a gain of 0 would be a trade for nothing. */
const gain: Rule = {
  valid: (value) => value > 0 && value <= 100,
  expected: "a number greater than 0 and at most 100",
};

/** Signs have room for $999.99. */
const price = wholeNumberBetween(1, 99999);

/** Signs have room for two digits. */
const amount = wholeNumberBetween(1, 99);

/** Opening hours of a place; it never closes if both hours are the same. */
const hours = {
  opensAt: wholeNumberBetween(0, 23),
  closesAt: wholeNumberBetween(0, 23),
  /** From Monday on. */
  openDays: wholeNumberBetween(1, 7),
};
const foodSeller = { ...hours, priceCents: price, food: gain };
const alcoholSeller = { ...hours, priceCents: price, alcohol: gain };

const bed = { ...hours, priceCents: price, restPerHour: gain };

/** Every key of the configuration file. */
const TABLE = {
  walking: { speedPixelsPerSecond: positive },
  time: { daytimeHourSeconds: positive, nightHourSeconds: positive },
  pickUp: { durationSeconds: positive, reachPixels: positive },
  doorway: { enterDurationSeconds: positive, insideDurationSeconds: positive },
  subway: {
    ticketPriceCents: price,
    purchaseDurationSeconds: positive,
    rideDurationSeconds: positive,
  },
  bottles: { carryLimit: count, refundCents: price },
  items: {
    coinsPerDay: atLeastOne,
    banknotesPerDay: atLeastOne,
    bottlesPerDay: atLeastOne,
    coinCents: atLeastOne,
    banknoteCents: atLeastOne,
  },
  start: {
    moneyCents: count,
    bottles: count,
    tickets: count,
    food: percent,
    rest: percent,
    alcohol: percent,
    bones: count,
    haircutDays: count,
  },
  allNightStore: foodSeller,
  foodShop: foodSeller,
  wineShop: alcoholSeller,
  liquorStore: alcoholSeller,
  bar: alcoholSeller,
  snackBar: foodSeller,
  allNightSnackBar: foodSeller,
  restaurant: foodSeller,
  soupKitchen: hours,
  pawnShop: { ...hours, ticketCents: price },
  barber: { ...hours, priceCents: price, haircutDays: atLeastOne },
  butcher: { ...hours, priceCents: price, bones: amount },
  junkyard: { ...hours, bottles: amount },
  hostel: bed,
  westRooms: bed,
  westFlat: bed,
  eastRooms: bed,
  northLoft: bed,
  sleep: { durationSeconds: positive, foodLeft: percent },
  drunk: { aboveAlcohol: percent },
  /** In how many hours of the game a full value becomes empty. */
  runDown: {
    fullFoodHours: positive,
    fullRestHours: positive,
    fullAlcoholHours: positive,
  },
} satisfies Table;

export type Config = ValuesOf<typeof TABLE>;

/** The configuration file cannot be used; the message has one problem per line. */
export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(problems.join("\n"));
    this.name = "ConfigError";
  }
}

function isGroup(json: unknown): json is Record<string, unknown> {
  return typeof json === "object" && json !== null && !Array.isArray(json);
}

/**
 * Returns the known values of the file and ignores unknown keys. Throws a ConfigError that names
 * all problems.
 */
export function checkConfig(json: unknown): Config {
  if (!isGroup(json)) {
    throw new ConfigError(["the file must be a group of values"]);
  }
  const problems: string[] = [];
  const config: Record<string, Record<string, number>> = {};
  for (const [groupName, rules] of Object.entries<Table[string]>(TABLE)) {
    const group = json[groupName];
    if (group === undefined) {
      problems.push(`${groupName} is missing`);
      continue;
    }
    if (!isGroup(group)) {
      problems.push(`${groupName} must be a group of values`);
      continue;
    }
    const values: Record<string, number> = {};
    for (const [key, rule] of Object.entries(rules)) {
      const value = group[key];
      if (value === undefined) {
        problems.push(`${groupName}.${key} is missing`);
      } else if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        !rule.valid(value)
      ) {
        const found =
          typeof value === "number" ? String(value) : JSON.stringify(value);
        problems.push(
          `${groupName}.${key} must be ${rule.expected}, but is ${found}`,
        );
      } else {
        values[key] = value;
      }
    }
    config[groupName] = values;
  }
  const bottles = config.start?.bottles;
  if (bottles > config.bottles?.carryLimit) {
    problems.push(
      `start.bottles must not exceed bottles.carryLimit, but is ${bottles}`,
    );
  }
  if (problems.length > 0) {
    throw new ConfigError(problems);
  }
  // Every key of the table has been checked.
  return config as Config;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Loads the file from beside the page; the server is asked each time whether it has changed. */
export async function loadConfig(fetch: Fetch): Promise<Config> {
  let json: unknown;
  try {
    const response = await fetch("config.json", { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`the server answers ${response.status}`);
    }
    json = await response.json();
  } catch (error) {
    throw new ConfigError([`the file cannot be read: ${String(error)}`]);
  }
  return checkConfig(json);
}
