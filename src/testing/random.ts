import type { Random } from "../rules/game";

/** Numbers that look random but are the same in every test run. */
export function seededRandom(seed = 1): Random {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
