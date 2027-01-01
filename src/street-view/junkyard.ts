import type { CharacterState } from "../rules/character";
import type { Stage } from "./figure";
import { GROUND_Y } from "./parts";
import { standOn } from "./surface";

/** Where the dog looks over the fence, from the left end of the junkyard. */
const DOG_X = 226;
/** The posts for the boards, from there as well. */
const POSTS = [20, 70];
/** The dog opens and shuts its mouth in this time. */
const BARK_MS = 500;

/** The clip of the dog while the character visits the junkyard; there is no dog otherwise. */
function dogDuring(activity: CharacterState["activity"]): string | undefined {
  if (
    (activity.kind !== "entering" && activity.kind !== "inside") ||
    activity.place !== "junkyard"
  ) {
    return undefined;
  }
  if (activity.kind === "inside" && activity.traded) {
    return "bone";
  }
  return activity.elapsedMs % BARK_MS < BARK_MS / 2 ? "open" : "shut";
}

/** Draws the fence with the heap behind it, the dog and the posts for the boards. */
export function drawJunkyard(
  { surface, clips }: Stage,
  left: number,
  activity: CharacterState["activity"],
): void {
  const fence = clips.clip("fronts/junkyard", 0, 0);
  const top = GROUND_Y - fence.height;
  standOn(surface, clips.clip("street/heap", 0, 0), left + DOG_X, top);
  const dog = dogDuring(activity);
  if (dog) {
    standOn(surface, clips.clip("street/dog", 0, dog), left + DOG_X, top);
  }
  const post = clips.clip("street/junkyard-post", 0, 0);
  for (const x of POSTS) {
    surface.draw(post, left + x, GROUND_Y - post.height);
  }
  surface.draw(fence, left, top);
}
