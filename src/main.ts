import "./style.css";
import { ConfigError, loadConfig } from "./config/config";
import { createKeyboard, KEYS } from "./input/keyboard";
import { runLoop } from "./loop/loop";
import { fitScale } from "./loop/scale";
import { startGame, step } from "./rules/game";
import { VIEW_WIDTH } from "./rules/map";
import { createBankView } from "./status-view/bank-view";
import { createEndView } from "./status-view/end-view";
import { createNewsView } from "./status-view/news-view";
import { createProfileView } from "./status-view/profile-view";
import { createStatusView } from "./status-view/status-view";
import { createStreetView, VIEW_HEIGHT } from "./street-view/street-view";

const STATUS_HEIGHT = 56;
const VIEW = { width: VIEW_WIDTH, height: VIEW_HEIGHT + STATUS_HEIGHT };

function find<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`the page has no ${selector}`);
  }
  return element;
}

function scalePage(): void {
  const { clientWidth: width } = document.documentElement;
  const scale = fitScale({ width, height: window.innerHeight }, VIEW);
  document.documentElement.style.setProperty("--scale", String(scale));
}

function showError(error: ConfigError): void {
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = `The game cannot start. Please check config.json:\n${error.message}`;
  find("#game").replaceWith(message);
}

async function start(): Promise<void> {
  const config = await loadConfig((url, init) => fetch(url, init));
  const streetView = createStreetView(
    find<HTMLCanvasElement>("#street"),
    config,
  );
  const views = [
    createStatusView(find<HTMLElement>("#status"), KEYS, config),
    createNewsView(find<HTMLElement>("#news"), config),
    createBankView(find<HTMLElement>("#bank"), KEYS, config),
    createProfileView(find<HTMLElement>("#profile"), KEYS, config),
    createEndView(find<HTMLElement>("#end"), KEYS, config),
  ];
  const keyboard = createKeyboard(window);
  scalePage();
  window.addEventListener("resize", scalePage);

  let state = startGame(config, Math.random);
  runLoop({
    frames: (callback) => requestAnimationFrame(callback),
    visibility: {
      isHidden: () => document.hidden,
      onChange: (callback) =>
        document.addEventListener("visibilitychange", callback),
    },
    onStep: () => {
      state = step(state, keyboard.read(), config, Math.random);
    },
    onDraw: () => {
      streetView.draw(state);
      for (const view of views) {
        view.update(state);
      }
    },
    onPause: () => keyboard.clear(),
  });
}

start().catch((error: unknown) => {
  if (!(error instanceof ConfigError)) {
    throw error;
  }
  showError(error);
});
