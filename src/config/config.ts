/** What a value of the configuration file has to be. */
interface Rule<T = unknown> {
  readonly valid: (value: unknown) => value is T;
  readonly expected: string;
}

type Table = Readonly<Record<string, Readonly<Record<string, Rule>>>>;

type ValuesOf<T extends Table> = {
  readonly [G in keyof T]: {
    readonly [K in keyof T[G]]: T[G][K] extends Rule<infer V> ? V : never;
  };
};

function numberRule(
  expected: string,
  valid: (value: number) => boolean,
): Rule<number> {
  return {
    valid: (value): value is number =>
      typeof value === "number" && Number.isFinite(value) && valid(value),
    expected,
  };
}

const positive = numberRule("a number greater than 0", (value) => value > 0);

function wholeNumberFrom(least: number): Rule<number> {
  return numberRule(
    `a whole number of at least ${least}`,
    (value) => Number.isInteger(value) && value >= least,
  );
}

function wholeNumberBetween(least: number, most: number): Rule<number> {
  return numberRule(
    `a whole number from ${least} to ${most}`,
    (value) => Number.isInteger(value) && value >= least && value <= most,
  );
}

const truth: Rule<boolean> = {
  valid: (value) => typeof value === "boolean",
  expected: "true or false",
};

function oneOf<const T extends string>(names: readonly T[]): Rule<T> {
  return {
    valid: (value): value is T => names.some((name) => name === value),
    expected: `one of ${names.join(", ")}`,
  };
}

/** A value for each hour of the day, from midnight on. */
function perHour({ valid, expected }: Rule<number>): Rule<readonly number[]> {
  return {
    valid: (value): value is readonly number[] =>
      Array.isArray(value) && value.length === 24 && value.every(valid),
    expected: `a list of 24 values, each ${expected}`,
  };
}

/** The font of the signs has these characters only. */
function titleOf(most: number): Rule<string> {
  return {
    valid: (value): value is string =>
      typeof value === "string" &&
      value.length <= most &&
      /^[A-Z0-9 ]*[A-Z0-9][A-Z0-9 ]*$/.test(value),
    expected: `1 to ${most} capital letters, digits and spaces, not only spaces`,
  };
}

/** Signs have room for two decimals. */
const interest = numberRule(
  "a number from 0 to 100 with at most two decimals",
  (value) => value >= 0 && value <= 100 && Number(value.toFixed(2)) === value,
);

const count = wholeNumberFrom(0);
const atLeastOne = wholeNumberFrom(1);

const percent = numberRule(
  "a number from 0 to 100",
  (value) => value >= 0 && value <= 100,
);

/** The highest gain is a full value; a gain of 0 would be a trade for nothing. */
const gain = numberRule(
  "a number greater than 0 and at most 100",
  (value) => value > 0 && value <= 100,
);

/** Signs have room for $999.99. */
const price = wholeNumberBetween(1, 99999);

/** Signs have room for two digits. */
const amount = wholeNumberBetween(1, 99);

/** As an amount, or none. */
const amountOrNone = wholeNumberBetween(0, 99);

/** Opening hours of a place; it never closes if both hours are the same. */
const hours = {
  opensAt: wholeNumberBetween(0, 23),
  closesAt: wholeNumberBetween(0, 23),
  /** From Monday on. */
  openDays: wholeNumberBetween(1, 7),
};
const foodSeller = { ...hours, priceCents: price, food: gain, rest: percent };
const alcoholSeller = { ...hours, priceCents: price, alcohol: gain };

const bed = { ...hours, priceCents: price, restPerHour: gain };

const irregularJob = {
  ...hours,
  title: titleOf(14),
  hours: wholeNumberBetween(1, 12),
  payCents: price,
  /** What the work takes. */
  food: percent,
  rest: percent,
  isHard: truth,
};
const school = {
  startsAt: wholeNumberBetween(7, 22),
  hours: wholeNumberBetween(1, 12),
  onTimeHours: wholeNumberBetween(1, 12),
  steps: wholeNumberBetween(1, 99),
  /** What a day takes. */
  food: percent,
  rest: percent,
};
/** The days in the job before are known by the rule of each job. */
const careerJob = {
  title: titleOf(9),
  startsAt: wholeNumberBetween(7, 22),
  hours: wholeNumberBetween(1, 12),
  /** For a day. */
  payCents: wholeNumberBetween(1, 9999999),
  /** What a day takes. */
  food: percent,
  rest: percent,
  daysBefore: amountOrNone,
  needsDegree: truth,
};
const enemy = {
  speedPixelsPerSecond: positive,
  /** Real time after which it gives up. */
  chaseSeconds: positive,
  /** That one appears at the beginning of an hour. */
  dayChancePercent: percent,
  nightChancePercent: percent,
};
const share = wholeNumberBetween(0, 100);
const pedestriansOfCity = {
  /** How many there are at most. */
  perHour: perHour(wholeNumberBetween(0, 4)),
  /** Shares of the appearances in percent. */
  homeless: share,
  blueCollar: share,
  casual: share,
  business: share,
  nightlife: share,
  punk: share,
};
const job = oneOf([
  "sweepFloors",
  "washCars",
  "carryCarpets",
  "sortBooks",
  "buildStages",
]);

/** How many new ones lie on the street of a city every day. */
const itemsOfCity = {
  coinsPerDay: count,
  banknotesPerDay: count,
  bottlesPerDay: count,
};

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
  items: { coinCents: atLeastOne, banknoteCents: atLeastOne },
  southItems: itemsOfCity,
  westItems: itemsOfCity,
  eastItems: itemsOfCity,
  northItems: itemsOfCity,
  start: {
    moneyCents: count,
    bankCents: count,
    bottles: count,
    tickets: count,
    food: percent,
    rest: percent,
    alcohol: percent,
    bones: count,
    haircutDays: count,
    diplomaSteps: count,
    degreeSteps: count,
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
  sleep: {
    durationSeconds: positive,
    foodLeft: percent,
    /** Sleep in the daytime; so short that it ends before 7 am. */
    napHours: wholeNumberBetween(1, 11),
  },
  drunk: { aboveAlcohol: percent },
  /** In how many hours of the game a full value becomes empty. */
  runDown: {
    fullFoodHours: positive,
    fullRestHours: positive,
    fullAlcoholHours: positive,
  },
  sweepFloors: irregularJob,
  washCars: irregularJob,
  carryCarpets: irregularJob,
  sortBooks: irregularJob,
  buildStages: irregularJob,
  /** Which job is offered where. */
  workplaces: {
    petrol: job,
    carpets: job,
    danceHall: job,
    library: job,
    theatre: job,
  },
  work: { durationSeconds: positive },
  news: { durationSeconds: positive },
  highSchool: school,
  college: {
    ...school,
    priceCents: price,
    missedDays: wholeNumberBetween(0, 4),
    title: titleOf(14),
  },
  /** The first job has none before it. */
  packer: {
    ...careerJob,
    daysBefore: numberRule("0", (value) => value === 0),
  },
  clerk: careerJob,
  manager: careerJob,
  director: careerJob,
  bank: { ...hours, interestPercent: interest },
  /** What the player has to own to win. */
  goal: { moneyCents: atLeastOne },
  robber: enemy,
  police: enemy,
  taxCollector: enemy,
  jail: {
    durationSeconds: positive,
    /** What the stay costs. */
    hours: wholeNumberBetween(1, 24),
    /** What it brings. */
    food: percent,
    rest: percent,
  },
  pedestrians: {
    /** Average real time until the next one comes in. */
    arrivalSeconds: positive,
    slowestPixelsPerSecond: positive,
    fastestPixelsPerSecond: positive,
    /** Largest difference to the height of the character. */
    heightPixels: wholeNumberBetween(0, 4),
  },
  southPedestrians: pedestriansOfCity,
  westPedestrians: pedestriansOfCity,
  eastPedestrians: pedestriansOfCity,
  northPedestrians: pedestriansOfCity,
  /** Loudness. */
  sound: {
    musicPercent: percent,
    characterPercent: percent,
    surroundingsPercent: percent,
    enemiesPercent: percent,
  },
  regularWork: {
    onTimeHours: wholeNumberBetween(1, 12),
    /** So many in a week lead to the dismissal. */
    missedDays: wholeNumberBetween(1, 5),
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

/** 7 am of the next day. */
const DAY_ENDS_AT = 31;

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
  const config: Record<string, Record<string, unknown>> = {};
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
    const values: Record<string, unknown> = {};
    for (const [key, rule] of Object.entries(rules)) {
      const value = group[key];
      if (value === undefined) {
        problems.push(`${groupName}.${key} is missing`);
      } else if (!rule.valid(value)) {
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
  // Compares only what has been found valid above.
  const { start, bottles, goal } = config as Partial<Config>;
  if (start && bottles && start.bottles > bottles.carryLimit) {
    problems.push(
      `start.bottles must not exceed bottles.carryLimit, but is ${start.bottles}`,
    );
  }
  if (start && goal && start.moneyCents + start.bankCents >= goal.moneyCents) {
    problems.push(
      "goal.moneyCents must be more than start.moneyCents and start.bankCents together",
    );
  }
  const { highSchool, college, packer, clerk, manager, director, regularWork } =
    config as Partial<Config>;
  for (const [name, day] of Object.entries({
    highSchool,
    college,
    packer,
    clerk,
    manager,
    director,
  })) {
    if (day && day.startsAt + day.hours >= DAY_ENDS_AT) {
      problems.push(`${name}.hours must end the day before 7 am`);
    }
  }
  for (const [name, day] of Object.entries({ highSchool, college })) {
    if (day && day.onTimeHours > day.hours) {
      problems.push(`${name}.onTimeHours must not exceed ${name}.hours`);
    }
  }
  for (const [name, day] of Object.entries({
    packer,
    clerk,
    manager,
    director,
  })) {
    if (day && regularWork && regularWork.onTimeHours > day.hours) {
      problems.push(`regularWork.onTimeHours must not exceed ${name}.hours`);
    }
  }
  const {
    pedestrians,
    southPedestrians,
    westPedestrians,
    eastPedestrians,
    northPedestrians,
  } = config as Partial<Config>;
  if (
    pedestrians &&
    pedestrians.slowestPixelsPerSecond > pedestrians.fastestPixelsPerSecond
  ) {
    problems.push(
      "pedestrians.slowestPixelsPerSecond must not exceed pedestrians.fastestPixelsPerSecond",
    );
  }
  for (const [name, city] of Object.entries({
    southPedestrians,
    westPedestrians,
    eastPedestrians,
    northPedestrians,
  })) {
    if (city) {
      const { homeless, blueCollar, casual, business, nightlife, punk } = city;
      const sum = homeless + blueCollar + casual + business + nightlife + punk;
      // Not a number if a share is missing, which has been named above.
      if (sum !== 100 && !Number.isNaN(sum)) {
        problems.push(
          `the shares of ${name} must add up to 100, but add up to ${sum}`,
        );
      }
    }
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
