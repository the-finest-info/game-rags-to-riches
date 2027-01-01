import files from "virtual:assets";
import "./style.css";
import type { Picture } from "./assets/artwork";
import { AssetError, loadAssets } from "./assets/assets";
import { ConfigError, loadConfig } from "./config/config";
import { createKeyboard, KEYS } from "./input/keyboard";
import { runLoop } from "./loop/loop";
import { fitScale } from "./loop/scale";
import { type Actions, type GameState, startGame, step } from "./rules/game";
import { VIEW_WIDTH } from "./rules/map";
import { createBankView } from "./status-view/bank-view";
import { createEndView } from "./status-view/end-view";
import { createNewsView } from "./status-view/news-view";
import { createProfileView } from "./status-view/profile-view";
import { createStatusView } from "./status-view/status-view";
import { createTitleView } from "./status-view/title-view";
import { createGameSound } from "./sound/game-sound";
import { createSavedGame, saveKeyOf } from "./storage/saved-game";
import { createSettingsStore, soundKeyOf } from "./storage/sound-settings";
import { createStreetView, VIEW_HEIGHT } from "./street-view/street-view";
import { canvasSurface } from "./street-view/surface";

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

/** Has the browser decode a PNG file. */
async function decode(file: Blob): Promise<Picture> {
  const image = await createImageBitmap(file, {
    colorSpaceConversion: "none",
  });
  const { width, height } = image;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("the browser cannot draw on a canvas");
  }
  context.drawImage(image, 0, 0);
  image.close();
  return {
    width,
    height,
    data: context.getImageData(0, 0, width, height).data,
  };
}

function showError(error: ConfigError | AssetError): void {
  const advice =
    error instanceof ConfigError
      ? "Please check config.json:"
      : "A file of the game is missing or damaged:";
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = `The game cannot start. ${advice}\n${error.message}`;
  find("#game").replaceWith(message);
}

async function start(): Promise<void> {
  const [config, assets] = await Promise.all([
    loadConfig((url, init) => fetch(url, init)),
    loadAssets(files, (url) => fetch(url), decode),
  ]);
  const streetView = createStreetView(
    canvasSurface(find<HTMLCanvasElement>("#street")),
    config,
    assets.artwork,
  );
  const sound = createGameSound(
    assets.sounds,
    config,
    createSettingsStore(
      () => window.localStorage,
      soundKeyOf(window.location.pathname),
    ),
    () => new AudioContext(),
    () => new Audio(assets.music),
  );
  // Some browsers allow sound only while they handle a key.
  window.addEventListener("keydown", () => sound.unlock());
  const statusView = createStatusView(
    find<HTMLElement>("#status"),
    KEYS,
    config,
  );
  const views = [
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
  const title = createTitleView(
    find<HTMLElement>("#title"),
    KEYS,
    config,
    assets.title,
  );
  title.show(saved);

  /** The game that a key on the title screen asks for. */
  const chooseGame = (): GameState | null => {
    const { presses } = keyboard.read();
    if (saved && presses.has("continueGame")) {
      return saved;
    }
    return presses.has("newGame") ? startGame(config, Math.random) : null;
  };

  /** What the player wants in the game; the keys for the sound work at once, also after its end. */
  const readActions = (): Actions => {
    const { walk, presses } = keyboard.read();
    const others = new Set(presses);
    if (others.delete("toggleMusic")) {
      sound.toggle("music");
    }
    if (others.delete("toggleSound")) {
      sound.toggle("sound");
    }
    return { walk, presses: others };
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
        state = step(state, readActions(), config, Math.random);
        sound.update(state);
        savedGame.update(state);
        return;
      }
      state = chooseGame();
      if (state) {
        title.close();
        sound.start();
        // A key held on the title screen does nothing in the game.
        keyboard.clear();
      }
    },
    onDraw: () => {
      if (!state) {
        return;
      }
      streetView.draw(state);
      statusView.update(state, sound.settings);
      for (const view of views) {
        view.update(state);
      }
    },
    onPause: () => {
      keyboard.clear();
      sound.pause();
    },
    onResume: () => sound.resume(),
  });
}

start().catch((error: unknown) => {
  if (!(error instanceof ConfigError || error instanceof AssetError)) {
    throw error;
  }
  showError(error);
});
