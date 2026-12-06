import type { Point, Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import type { Pet } from "../pets/pet";
import { DEBUG } from "../pets/potty";
import type { SpeechDirector } from "../pets/speech";
import { inChristmasMain, inChristmasWindow, inTetWindow, isValentine, newYearNight } from "./calendar";
import { NO_AREAS, NO_RECTS, pick, rand, type EventId, type EventScene, type SceneArea, type SceneHost, type SceneOptions } from "./scene";
import { BalloonScene } from "./scenes/balloons";
import { BlossomScene } from "./scenes/blossom";
import { BubbleScene } from "./scenes/bubbles";
import { FireflyScene } from "./scenes/firefly";
import { FireworksScene } from "./scenes/fireworks";
import { FlockScene } from "./scenes/flock";
import { createGuest } from "./scenes/guest";
import { LeavesScene } from "./scenes/leaves";
import { LionScene } from "./scenes/lion";
import { MeteorScene } from "./scenes/meteor";
import { RainScene } from "./scenes/rain";
import { RainbowScene } from "./scenes/rainbow";
import { SleighScene } from "./scenes/sleigh";
import { SnowScene } from "./scenes/snow";
import { createUfo } from "./scenes/ufo";

const STORE_KEY = "desktop-animal.events.v1";

/** Cờ test (khóa DEBUG của potty): rút ngắn mọi khoảng chờ để thử nhanh. */
const BOOT = DEBUG ? 10 : 180; // s từ lúc mở app
const ABSENT = DEBUG ? 120 : 600; // s con trỏ không nhúc nhích
const CHECK = 10; // s giữa hai lần kiểm cổng
const RETRY = DEBUG ? 20 : 300; // s hẹn lại khi không có sự kiện đủ điều kiện
const STOP_LIMIT = 1.5; // s tối đa cho kết thúc nhanh
const FESTIVE_SHARE = 0.6;
/** Khoảng chờ ngẫu nhiên (phút) theo mức sôi động 0–2. */
const GAPS: readonly [number, number][] = DEBUG ? [[0.2, 0.4], [0.2, 0.4], [0.2, 0.4]] : [[45, 75], [20, 40], [8, 15]];
const COOLDOWN = DEBUG ? 30 : 3 * 3600; // s giữa hai lần cùng một sự kiện
const FESTIVE_COOLDOWN = DEBUG ? 20 : 45 * 60;

type Group = "festive" | "weather" | "fun";

interface EventDef {
  id: EventId;
  group: Group;
  /** Sự kiện của lễ trong cửa sổ lễ. */
  festive: boolean;
  /** Bị công tắc `weather` chặn. */
  weather: boolean;
  weight(d: Date): number;
  make(host: SceneHost, opts: SceneOptions, weatherOn: boolean): EventScene | null;
}

const month = (d: Date) => d.getMonth() + 1;
const hourIn = (d: Date, from: number, to: number) => d.getHours() >= from && d.getHours() < to;
const night = (d: Date) => d.getHours() >= 19 || d.getHours() < 5;

const DEFS: readonly EventDef[] = [
  {
    id: "sleigh",
    group: "festive",
    festive: true,
    weather: false,
    weight: (d) => (inChristmasWindow(d) ? 1 : 0),
    make: (host, _opts, weatherOn) => new SleighScene(host, weatherOn),
  },
  {
    id: "snow",
    group: "weather",
    festive: false,
    weather: true,
    weight: (d) => ([12, 1, 2].includes(month(d)) ? (inChristmasWindow(d) ? 3 : 1) : 0),
    make: (host) => new SnowScene(host),
  },
  { id: "ufo", group: "fun", festive: false, weather: false, weight: () => 1, make: (host, opts) => createUfo(host, opts) },
  // ngoài mốc giao thừa: trong cửa sổ Tết, tối 19:00–23:00
  { id: "fireworks", group: "festive", festive: true, weather: false, weight: (d) => (inTetWindow(d) && hourIn(d, 19, 23) ? 1 : 0), make: (host) => new FireworksScene(host) },
  { id: "lion", group: "festive", festive: true, weather: false, weight: (d) => (inTetWindow(d) && hourIn(d, 8, 21) ? 1 : 0), make: (host) => new LionScene(host) },
  { id: "blossom", group: "festive", festive: true, weather: false, weight: (d) => (inTetWindow(d) && hourIn(d, 8, 22) ? 1 : 0), make: (host) => new BlossomScene(host) },
  { id: "balloons", group: "festive", festive: true, weather: false, weight: (d) => (isValentine(d) && hourIn(d, 8, 22) ? 1 : 0), make: (host) => new BalloonScene(host) },
  // mưa ×2 vào mùa mưa (tháng 5–10), không chạy trong cửa sổ Giáng sinh và Tết
  {
    id: "rain",
    group: "weather",
    festive: false,
    weather: true,
    weight: (d) => (inChristmasWindow(d) || inTetWindow(d) ? 0 : month(d) >= 5 && month(d) <= 10 ? 2 : 1),
    make: (host) => new RainScene(host),
  },
  // cầu vồng chỉ tới sau mưa (40%) hoặc gọi tay
  { id: "rainbow", group: "weather", festive: false, weather: true, weight: () => 0, make: (host) => new RainbowScene(host) },
  { id: "leaves", group: "weather", festive: false, weather: true, weight: (d) => (month(d) >= 9 && month(d) <= 11 ? 1 : 0), make: (host) => new LeavesScene(host) },
  { id: "meteor", group: "weather", festive: false, weather: true, weight: (d) => (night(d) ? 0.5 : 0), make: (host) => new MeteorScene(host) },
  { id: "firefly", group: "weather", festive: false, weather: true, weight: (d) => (hourIn(d, 19, 23) && month(d) >= 4 && month(d) <= 9 ? 1 : 0), make: (host) => new FireflyScene(host) },
  { id: "flock", group: "fun", festive: false, weather: false, weight: (d) => (hourIn(d, 6, 18) ? 1 : 0), make: (host) => new FlockScene(host) },
  { id: "bubbles", group: "fun", festive: false, weather: false, weight: () => 1, make: (host) => new BubbleScene(host) },
  { id: "guest", group: "fun", festive: false, weather: false, weight: () => 1, make: (host) => createGuest(host) },
];

interface Store {
  /** Lần chạy tự động cuối của từng sự kiện (ms epoch). */
  last: Record<string, number>;
  /** Mốc bảo đảm đã chạy: id → năm. */
  guaranteed: Record<string, number>;
}

function loadStore(): Store {
  const clean = (v: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (v && typeof v === "object") for (const [k, n] of Object.entries(v)) if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
    return out;
  };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as Partial<Store> | null;
    return { last: clean(raw?.last), guaranteed: clean(raw?.guaranteed) };
  } catch {
    return { last: {}, guaranteed: {} };
  }
}

export interface DirectorHost {
  readonly stage: Stage;
  readonly effects: Effects;
  readonly speech: SpeechDirector;
  readonly pets: () => readonly Pet[];
  /** Đang có việc khác chiếm màn hình (bướm bay qua): hoãn sự kiện tự động. */
  readonly blocked: () => boolean;
}

export interface DirectorConfig {
  events: boolean;
  weather: boolean;
  level: number;
}

/**
 * Điều phối sự kiện bất ngờ: mỗi lúc một sự kiện, lịch theo mức sôi động, chống lặp, ưu tiên lễ, mốc bảo đảm.
 * Lúc rảnh chỉ giữ vài con số; scene chỉ được tạo khi sự kiện bắt đầu và bỏ tham chiếu khi kết thúc.
 */
export class EventDirector {
  /** Ghi đè được để thử theo ngày giờ giả. */
  now: () => Date = () => new Date();
  private cfg: DirectorConfig = { events: true, weather: true, level: 1 };
  private active: EventScene | null = null;
  private queued: { def: EventDef; pet?: Pet } | null = null;
  private stopAt = Infinity;
  private nextAt = -1;
  private checkAt = 0;
  private clock = 0;
  private lastGroup: Group | null = null;
  private cursor: Point | null = null;
  private cursorMoved = 0;
  private busy = false;
  private hidden = false;
  private readonly store = loadStore();

  constructor(private readonly host: DirectorHost) {}

  get areas(): readonly SceneArea[] {
    return this.active?.areas ?? NO_AREAS;
  }

  get hitRects(): readonly Rect[] {
    return this.active?.hitRects ?? NO_RECTS;
  }

  get running(): EventId | null {
    return this.active?.id ?? null;
  }

  configure(cfg: DirectorConfig): void {
    this.cfg = cfg;
    const running = this.active && DEFS.find((e) => e.id === this.active!.id);
    if (!cfg.events || (!cfg.weather && running && running.weather)) this.stop();
  }

  /** Toàn màn hình / trình chiếu / không làm phiền: đang chạy thì kết thúc nhanh. */
  setBusy(busy: boolean): void {
    this.busy = busy;
    if (busy) this.stop();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) this.stop();
  }

  update(dt: number, clock: number, cursor: Point | null): void {
    this.clock = clock;
    if (cursor && (!this.cursor || cursor.x !== this.cursor.x || cursor.y !== this.cursor.y)) this.cursorMoved = clock;
    this.cursor = cursor;
    const scene = this.active;
    if (!scene) {
      if (this.queued) this.startQueued();
      return;
    }
    if (this.host.pets().length === 0) this.stop();
    scene.update(dt);
    if (!scene.done && clock < this.stopAt) return;
    scene.dispose();
    this.active = null;
    this.stopAt = Infinity;
    if (this.queued) this.startQueued();
  }

  /** Mỗi giây từ `scan()` của PetManager: một phép so sánh khi chưa tới hạn. */
  scan(clock: number): void {
    if (clock < this.checkAt) return;
    this.checkAt = clock + CHECK;
    if (!this.cfg.events) return;
    const d = this.now();
    // pháo hoa giao thừa: bảo đảm bắn đúng phút 00:00; sự kiện khác đang chạy thì nhường chỗ
    const night = newYearNight(d);
    const midnight = night !== null && night.secs <= 0 && this.store.guaranteed[night.id] !== night.year ? night : null;
    if (night && night.secs <= 10 && this.store.guaranteed[night.id] !== night.year && this.active && this.active.id !== "fireworks") this.stop();
    if (this.active || this.queued) return;
    if (this.nextAt < 0) this.schedule(clock);
    if (!this.gatesOpen(clock, midnight !== null)) return;
    const christmas = inChristmasMain(d) && this.store.guaranteed.sleigh !== d.getFullYear();
    const sure = midnight !== null || christmas;
    if (!sure && clock < this.nextAt) return;
    const def = midnight ? DEFS.find((e) => e.id === "fireworks")! : christmas ? DEFS[0] : this.choose(d);
    if (!def || !this.begin(def, {})) {
      if (!sure) this.nextAt = clock + RETRY;
      return;
    }
    this.store.last[def.id] = d.getTime();
    if (midnight) this.store.guaranteed[midnight.id] = midnight.year;
    else if (christmas) this.store.guaranteed[def.id] = d.getFullYear();
    this.lastGroup = def.group;
    this.saveStore();
    this.schedule(clock);
  }

  /**
   * Gọi tay (khay, menu chuột phải, console): bỏ qua ngày, giờ, cooldown và các cổng; không tính vào mốc bảo đảm
   * và không dời lịch. `id` null: chọn ngẫu nhiên trong các sự kiện hợp mùa.
   */
  trigger(id: EventId | null, pet?: Pet): boolean {
    if (this.host.pets().length === 0) return false;
    const def = id ? DEFS.find((e) => e.id === id) : pick(DEFS.filter((e) => e.weight(this.now()) > 0));
    if (!def) return false;
    if (!this.active) return this.begin(def, { pet });
    this.queued = { def, pet };
    this.stop();
    return true;
  }

  click(p: Point): boolean {
    return this.active?.click(p) ?? false;
  }

  private startQueued(): void {
    const q = this.queued!;
    this.queued = null;
    this.begin(q.def, { pet: q.pet });
  }

  private stop(): void {
    const scene = this.active;
    if (!scene || this.stopAt !== Infinity) return;
    scene.stop();
    this.stopAt = this.clock + STOP_LIMIT;
  }

  private begin(def: EventDef, opts: SceneOptions): boolean {
    const pets = this.host.pets();
    if (pets.length === 0) return false;
    const host: SceneHost = {
      stage: this.host.stage,
      effects: this.host.effects,
      speech: this.host.speech,
      pets: this.host.pets,
      cursor: () => this.cursor,
      scale: Math.max(2, ...pets.map((p) => p.scale)),
    };
    const scene = def.make(host, opts, this.cfg.weather);
    if (!scene) return false;
    this.active = scene;
    this.stopAt = Infinity;
    return true;
  }

  private schedule(clock: number): void {
    const [min, max] = GAPS[this.cfg.level] ?? GAPS[1];
    this.nextAt = clock + 60 * rand(min, max);
  }

  /** Cổng chặn (chỉ hoãn): mới mở app, không có pet, overlay ẩn, người dùng vắng, toàn màn hình, bướm đang bay. */
  private gatesOpen(clock: number, ignoreAbsent = false): boolean {
    return (
      clock >= BOOT &&
      this.host.pets().length > 0 &&
      !this.hidden &&
      !this.busy &&
      (ignoreAbsent || clock - this.cursorMoved < ABSENT) &&
      !this.host.blocked()
    );
  }

  private choose(d: Date): EventDef | null {
    // có sự kiện lễ nào đang trong cửa sổ của nó (Giáng sinh, Tết, Valentine)
    const festiveWindow = DEFS.some((def) => def.festive && def.weight(d) > 0);
    const ready = DEFS.filter((def) => {
      if (def.weight(d) <= 0 || (def.weather && !this.cfg.weather)) return false;
      const wait = def.festive ? FESTIVE_COOLDOWN : COOLDOWN;
      return d.getTime() - (this.store.last[def.id] ?? 0) >= wait * 1000;
    });
    // không lặp cùng nhóm với lần trước, trừ trong cửa sổ lễ
    const fresh = festiveWindow ? ready : ready.filter((def) => def.group !== this.lastGroup);
    const pool = fresh.length > 0 ? fresh : ready;
    const festive = pool.filter((def) => def.festive);
    const plain = pool.filter((def) => !def.festive);
    const from = festive.length > 0 && (plain.length === 0 || Math.random() < FESTIVE_SHARE) ? festive : plain;
    let r = Math.random() * from.reduce((sum, def) => sum + def.weight(d), 0);
    for (const def of from) if ((r -= def.weight(d)) <= 0) return def;
    return from[from.length - 1] ?? null;
  }

  private saveStore(): void {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.store));
    } catch {
      // hết chỗ hoặc bị chặn: lần sau có thể lặp sớm hơn, không sao
    }
  }
}
