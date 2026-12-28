interface Size {
  readonly width: number;
  readonly height: number;
}

/** The largest whole number by which the view can be scaled to fit into the window, at least 1. */
export function fitScale(window: Size, view: Size): number {
  const scale = Math.min(
    window.width / view.width,
    window.height / view.height,
  );
  return Math.max(1, Math.floor(scale));
}
