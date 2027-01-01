import { type SoundName, SOUNDS, type Sounds } from "../assets/sounds";

/** Sounds in which every clip has a length of its own, by which fakeAudio knows it. */
export function testSounds(
  leftOut: readonly SoundName[] = [],
): Sounds & { nameOf(length: number): SoundName | undefined } {
  const names = Object.keys(SOUNDS) as SoundName[];
  const lengthOf = (name: SoundName) => 4_800 + 480 * names.indexOf(name);
  return {
    rate: 48_000,
    clip: (name) =>
      leftOut.includes(name)
        ? undefined
        : new Float32Array(lengthOf(name)).fill(0.5),
    nameOf: (length) => names.find((name) => lengthOf(name) === length),
  };
}

/** What can be heard of one source at the present moment. */
export interface Heard {
  readonly name: SoundName | undefined;
  readonly isLoop: boolean;
  /** The product of all gains on the way to the ear. */
  readonly loudness: number;
}

interface Change {
  readonly time: number;
  readonly value: number;
  readonly isRamp: boolean;
}

/** As much of an AudioParam as is needed for fades. */
class FakeParam {
  private first: number;
  private changes: Change[] = [];

  constructor(
    private readonly now: () => number,
    first: number,
  ) {
    this.first = first;
  }

  at(time: number): number {
    let before: Change = { time: 0, value: this.first, isRamp: false };
    for (const change of this.changes) {
      if (change.time > time) {
        if (!change.isRamp) {
          return before.value;
        }
        const share = (time - before.time) / (change.time - before.time);
        return before.value + share * (change.value - before.value);
      }
      before = change;
    }
    return before.value;
  }

  get value(): number {
    return this.at(this.now());
  }

  set value(value: number) {
    this.setValueAtTime(value, this.now());
  }

  setValueAtTime(value: number, time: number): this {
    return this.add({ value, time, isRamp: false });
  }

  linearRampToValueAtTime(value: number, time: number): this {
    return this.add({ value, time, isRamp: true });
  }

  cancelScheduledValues(time: number): this {
    this.changes = this.changes.filter((change) => change.time < time);
    return this;
  }

  private add(change: Change): this {
    this.changes = [...this.changes, change].sort((a, b) => a.time - b.time);
    return this;
  }
}

class FakeNode {
  targets: FakeNode[] = [];

  connect(target: FakeNode): FakeNode {
    this.targets.push(target);
    return target;
  }

  disconnect(): void {
    this.targets = [];
  }
}

class FakeGain extends FakeNode {
  readonly gain: FakeParam;

  constructor(now: () => number) {
    super();
    this.gain = new FakeParam(now, 1);
  }
}

class FakeBuffer {
  private readonly samples: Float32Array;

  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {
    this.samples = new Float32Array(length);
  }

  get duration(): number {
    return this.length / this.sampleRate;
  }

  copyToChannel(samples: Float32Array): void {
    this.samples.set(samples);
  }

  getChannelData(): Float32Array {
    return this.samples;
  }
}

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false;
  onended: (() => void) | null = null;
  startsAt = Infinity;
  stopsAt = Infinity;

  constructor(private readonly audio: FakeContext) {
    super();
  }

  start(time = 0): void {
    if (this.audio.failing.has("start")) {
      throw new Error("start fails");
    }
    if (this.startsAt !== Infinity) {
      throw new Error("a source can be started only once");
    }
    this.startsAt = Math.max(time, this.audio.currentTime);
  }

  stop(time = 0): void {
    if (this.startsAt === Infinity) {
      throw new Error("a source has to be started before");
    }
    this.stopsAt = Math.max(time, this.audio.currentTime);
  }

  addEventListener(): void {}
}

class FakeContext {
  currentTime = 0;
  state: "suspended" | "running" | "closed" = "suspended";
  /** The browser does not let it run, whatever the game asks for. */
  isBlocked = false;
  readonly sampleRate = 44_100;
  readonly destination = new FakeNode();
  readonly failing = new Set<"create" | "start">();
  readonly sources: FakeSource[] = [];
  private readonly now = () => this.currentTime;

  createGain(): FakeGain {
    return new FakeGain(this.now);
  }

  createBuffer(channels: number, length: number, rate: number): FakeBuffer {
    if (this.failing.has("create")) {
      throw new Error("create fails");
    }
    return new FakeBuffer(channels, length, rate);
  }

  createBufferSource(): FakeSource {
    const source = new FakeSource(this);
    this.sources.push(source);
    return source;
  }

  resume(): Promise<void> {
    if (this.isBlocked) {
      // As browsers do: the promise waits until sound is allowed.
      return new Promise(() => undefined);
    }
    this.state = "running";
    return Promise.resolve();
  }

  suspend(): Promise<void> {
    this.state = "suspended";
    return Promise.resolve();
  }

  /** The loudness on all ways from a node to the ear. */
  loudnessFrom(node: FakeNode): number {
    if (node === this.destination) {
      return 1;
    }
    const rest = node.targets.reduce(
      (sum, target) => sum + this.loudnessFrom(target),
      0,
    );
    return node instanceof FakeGain ? node.gain.value * rest : rest;
  }
}

/** Stands in for the audio context of the browser; its time passes only by advance. */
export function fakeAudio(sounds = testSounds()) {
  const context = new FakeContext();
  return {
    context: context as unknown as AudioContext,
    /** Lets time pass if the context is running. */
    advance(ms: number): void {
      if (context.state === "running") {
        context.currentTime += ms / 1000;
      }
    },
    /** Every source that plays at this moment, also with a loudness of 0; nothing while the context stands still. */
    heard(): Heard[] {
      const now = context.currentTime;
      return context.state !== "running"
        ? []
        : context.sources
            .filter(({ startsAt, stopsAt, loop, buffer }) => {
              const end = loop ? Infinity : startsAt + (buffer?.duration ?? 0);
              return startsAt <= now && now < Math.min(stopsAt, end);
            })
            .map((source) => ({
              name: sounds.nameOf(source.buffer?.length ?? 0),
              isLoop: source.loop,
              loudness: context.loudnessFrom(source),
            }));
    },
    /** Lets the browser refuse sound until it is set to false; a context that is running stands still. */
    setBlocked(isBlocked: boolean): void {
      context.isBlocked = isBlocked;
      if (isBlocked) {
        context.state = "suspended";
      }
    },
    /** Lets createBuffer or start of a source throw an error from now on, or not any more. */
    setFailing(what: "create" | "start", isFailing: boolean): void {
      if (isFailing) {
        context.failing.add(what);
      } else {
        context.failing.delete(what);
      }
    },
  };
}

/** Stands in for the audio element with the music. */
export function fakeMusic() {
  const music = {
    loop: false,
    volume: 1,
    muted: false,
    paused: true,
    currentTime: 0,
    isBlocked: false,
    play(): Promise<void> {
      if (music.isBlocked) {
        return Promise.reject(new DOMException("no", "NotAllowedError"));
      }
      music.paused = false;
      return Promise.resolve();
    },
    pause(): void {
      music.paused = true;
    },
    addEventListener(): void {},
  };
  return {
    element: music as unknown as HTMLAudioElement,
    isPlaying: () => !music.paused,
    isLoop: () => music.loop,
    loudness: () => (music.muted ? 0 : music.volume),
    /** In seconds from the beginning. */
    position: () => music.currentTime,
    setPosition(seconds: number): void {
      music.currentTime = seconds;
    },
    /** Lets play fail from now on, as if the browser refused it or the file could not be loaded. */
    setBlocked(isBlocked: boolean): void {
      music.isBlocked = isBlocked;
      if (isBlocked) {
        music.paused = true;
      }
    },
  };
}
