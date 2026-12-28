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

/** Every key of the configuration file. */
const TABLE = {
  walking: { speedPixelsPerSecond: positive },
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
export function checkConfig(json: unknown): Config;
export function checkConfig<T extends Table>(
  json: unknown,
  table: T,
): ValuesOf<T>;
export function checkConfig(json: unknown, table: Table = TABLE): unknown {
  if (!isGroup(json)) {
    throw new ConfigError(["the file must be a group of values"]);
  }
  const problems: string[] = [];
  const config: Record<string, Record<string, number>> = {};
  for (const [groupName, rules] of Object.entries(table)) {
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
  if (problems.length > 0) {
    throw new ConfigError(problems);
  }
  return config;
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
