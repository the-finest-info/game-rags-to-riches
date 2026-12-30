import "./style.css";
import { ConfigError, loadConfig } from "./config/config";
import { createKeyboard, KEYS } from "./input/keyboard";
import { runLoop } from "./loop/loop";
import { fitScale } from "./loop/scale";
import { type GameState, startGame, step } from "./rules/game";
import { VIEW_WIDTH } from "./rules/map";
import { createBankView } from "./status-view/bank-view";
import { createEndView } from "./status-view/end-view";
import { createNewsView } from "./status-view/news-view";
import { createProfileView } from "./status-view/profile-view";
import { createStatusView } from "./status-view/status-view";
import { createTitleView } from "./status-view/title-view";
import { createSavedGame, saveKeyOf } from "./storage/saved-game";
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

  const savedGame = createSavedGame(
    () => window.localStorage,
    config,
    saveKeyOf(window.location.pathname),
  );
  const saved = savedGame.load();
  const title = createTitleView(find<HTMLElement>("#title"), KEYS, config);
  title.show(saved);

  /** The game that a key on the title screen asks for. */
  const chooseGame = (): GameState | null => {
    const { presses } = keyboard.read();
    if (saved && presses.has("continueGame")) {
      return saved;
    }
    return presses.has("newGame") ? startGame(config, Math.random) : null;
  };

  /** Null as long as the title screen is shown. */
  let state: GameState | null = null;
  runLoop({
    frames: (callback) => requestAnimationFrame(callback),
    visibility: {
      isHidden: () => document.hidden,
      onChange: (callback) =>
        document.addEventListener("visibilitychange", callback),
    },
    onStep: () => {
      if (state) {
        state = step(state, keyboard.read(), config, Math.random);
        savedGame.update(state);
        return;
      }
      state = chooseGame();
      if (state) {
        title.close();
        // A key held on the title screen does nothing in the game.
        keyboard.clear();
      }
    },
    onDraw: () => {
      if (!state) {
        return;
      }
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
