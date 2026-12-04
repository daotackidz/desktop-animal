import type { Point, Rect } from "../core/clickThrough";
import { floorBelow } from "../core/platforms";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import type { GroundItem, GroundItems } from "../effects/groundItems";
import type { Pet } from "./pet";
import { CALLS, CROW_LINES } from "./phrases";
import { DEBUG } from "./potty";
import type { SpeechDirector } from "./speech";

export type SpeciesAction = "wallow" | "swim" | "worm" | "call" | "crow";

/** Đắm bùn / bơi (L1, L2): loài mới thêm vào đây. Lợn chỉ bùn, vịt chỉ nước, trâu cả hai. */
const MUD: ReadonlySet<string> = new Set(["pig", "buffalo"]);
const WATER: ReadonlySet<string> = new Set(["duck", "buffalo"]);
/** Tiếng kêu `call` (L15) và gáy (L5). */
const CALLERS: ReadonlySet<string> = new Set(["dog", "duck", "rooster", "cow", "buffalo"]);
const WORMERS: ReadonlySet<string> = new Set(["rooster", "duck"]);
const SWIMMERS: ReadonlySet<string> = new Set(["duck"]);
const PIGS: ReadonlySet<string> = new Set(["pig"]);
const ROOSTERS: ReadonlySet<string> = new Set(["rooster"]);

const LEVEL = [0.5, 1, 1.5];
const POND_CELLS = 40; // bề rộng icon vũng, theo ô
const POND_LIFE = 60; // quá hạn thì job tự hủy trước; chỉ để vật thể không tự mất giữa chừng
const WALLOW_TIME: [number, number] = [8, 15];
const WALLOW_RATE = DEBUG ? 0.1 : 1 / 360;
const SWIM_RATE = DEBUG ? 0.1 : 1 / 225;
const WALLOW_COOLDOWN = DEBUG ? 20 : 900;
const SPLASH_FIRST = 0.4;
const DRIFT_SPEED = 10; // px/s: vịt trôi qua lại
const DRIFT_RANGE = 8; // ô
const PAW_LIFE = 10;
const PAW_COUNT = 3;
const CALL_RATE = DEBUG ? 0.1 : 1 / 900;
const CALL_COOLDOWN = DEBUG ? 15 : 300;
const CALL_TIME = 1.1;
const CALL_SAY_AT = 0.25;
const CROW_FIRST_HOUR = 5;
const CROW_LAST_HOUR = 8;
const CROW_CHANCE = 0.3;
const CROW_WAIT = 30; // s: tới mốc mà chưa có con rảnh thì chờ tối đa chừng này
const CROW_ECHO: [number, number] = [1, 2];
const CROW_STORAGE = "desktop-animal.crow.v1";
const WORM_COOLDOWN = DEBUG ? 5 : 60;
const WORM_DIG: [number, number] = [1.2, 2];
const WORM_PECK = 1.1;
const WORM_CHANCE = 0.3;
const WORM_SWALLOW = 0.8;
const WALK_LIMIT = 30;
const PHASE_LIMIT = 10;
const RUN_FARTHER = 3;
const SAME_LEVEL = 4;
const HIT_PAD = 4;
const MUD_COLOR = "#7a4a25";
const WATER_COLOR = "#bfe6ff";
const NO_RECTS: Rect[] = [];

type Phase = "walk" | "in" | "dig" | "peck" | "call";

interface Job {
  kind: "wallow" | "worm" | "call";
  pet: Pet;
  phase: Phase;
  time: number;
  wait: number;
  /** wallow: [lớp sau, lớp trước]; worm: con giun nếu có. */
  items: GroundItem[];
  water: boolean;
  cx: number;
  dir: 1 | -1;
  done: number;
  crow: boolean;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Đặc trưng loài (L1–L6, L15): vũng bùn/nước, bới giun, gáy sáng theo giờ, tiếng kêu.
 * Mỗi lúc một con; không có việc nào thì mỗi giây chỉ dò vài điều kiện rẻ.
 */
export class SpeciesDirector {
  private job: Job | null = null;
  private level = 1;
  private clock = 0;
  private quiet = false;
  private readonly cooldown = new Map<string, number>();
  private readonly echoes: { pet: Pet; at: number }[] = [];
  /** Mốc gáy gần nhất đã gáy thật (lưu qua lần mở app) và mốc đã xét. */
  private lastCrow = loadCrow();
  private seenSlot = this.lastCrow;
  private crowDue = -Infinity;

  constructor(
    private readonly stage: Stage,
    private readonly effects: Effects,
    private readonly ground: GroundItems,
    private readonly speech: SpeechDirector,
  ) {}

  configure(level: number): void {
    this.level = level;
  }

  /** Chế độ yên tĩnh (F7): bật thì không gáy, không kêu. */
  setQuiet(on: boolean): void {
    this.quiet = on;
  }

  get busy(): boolean {
    return this.job !== null;
  }

  /** Vùng bấm của vũng đang có (nới 4 px). */
  get hitRects(): Rect[] {
    const back = this.job?.kind === "wallow" ? this.job.items[0] : null;
    if (!back) return NO_RECTS;
    const r = back.rect;
    return [{ x: r.x - HIT_PAD, y: r.y - HIT_PAD, width: r.width + 2 * HIT_PAD, height: r.height + 2 * HIT_PAD }];
  }

  /** Bấm vào vũng: bùn/nước bắn tung, con đang đắm vui lên. */
  click(p: Point): boolean {
    const job = this.job;
    const r = this.hitRects[0];
    if (!job || !r || p.x < r.x || p.x > r.x + r.width || p.y < r.y || p.y > r.y + r.height) return false;
    this.effects.dust(p.x, p.y, 5, 0, job.water ? WATER_COLOR : MUD_COLOR);
    job.pet.say(this.effects, job.pet.config.kind === "duck" ? "Quạc!" : "♥");
    return true;
  }

  /** Mỗi giây: gáy theo giờ, rồi xét cho một con rảnh làm việc mới. */
  scan(clock: number, pets: readonly Pet[], free: (p: Pet) => boolean): void {
    this.clock = clock;
    if (this.job) {
      this.checkPond();
      return;
    }
    if (this.scanCrow(pets, free)) return;
    const lv = LEVEL[this.level] ?? 1;
    const hour = new Date().getHours();
    const hot = hour >= 11 && hour < 15 ? 1.5 : 1;
    for (const pet of pets) {
      const kind = pet.config.kind as string;
      if (!pet.engaged && pet.state === "dig" && WORMERS.has(kind) && this.ready("worm", pet, WORM_COOLDOWN) && this.start("worm", pet)) return;
      if (!free(pet)) continue;
      if ((MUD.has(kind) || WATER.has(kind)) && this.ready("wallow", pet, WALLOW_COOLDOWN)) {
        const mood = pet.mood.name === "annoyed" ? 2 : pet.mood.name === "tired" ? 1.5 : 1;
        const rate = (WATER.has(kind) && !MUD.has(kind) ? SWIM_RATE : WALLOW_RATE) * lv * hot * mood;
        if (Math.random() < rate && this.start("wallow", pet)) return;
      }
      if (CALLERS.has(kind) && this.ready("call", pet, CALL_COOLDOWN)) {
        const rate = CALL_RATE * lv * (ROOSTERS.has(kind) ? 0.25 : 1);
        if (Math.random() < rate && this.start("call", pet)) return;
      }
    }
  }

  /** Bắt đầu một hành động, bỏ qua giãn cách; false nếu không đủ điều kiện. */
  start(action: SpeciesAction, pet: Pet): boolean {
    if (this.job || pet.engaged) return false;
    const kind = pet.config.kind as string;
    let ok = false;
    if (action === "wallow" || action === "swim") {
      const water = action === "swim" ? true : WATER.has(kind) && (!MUD.has(kind) || Math.random() < 0.5);
      ok = (water ? WATER : MUD).has(kind) && this.startWallow(pet, water);
      if (ok) this.cooldown.set(`wallow|${pet.id}`, this.clock);
    } else if (action === "worm") {
      ok = WORMERS.has(kind) && pet.has("dig") && pet.has("eat") && this.startWorm(pet);
      if (ok) this.cooldown.set(`worm|${pet.id}`, this.clock);
    } else {
      const crow = action === "crow" || ROOSTERS.has(kind);
      ok = (action === "crow" ? ROOSTERS.has(kind) : CALLERS.has(kind)) && this.startCall(pet, crow);
      if (ok) this.cooldown.set(`call|${pet.id}`, this.clock);
    }
    return ok;
  }

  /** Mỗi frame: dẫn con đang làm việc. */
  step(dt: number, clock: number, pets: readonly Pet[]): void {
    this.clock = clock;
    const job = this.job;
    if (!job) return;
    job.time += dt;
    const { pet } = job;
    const limit = job.phase === "walk" ? WALK_LIMIT : job.phase === "in" ? job.wait + PHASE_LIMIT : PHASE_LIMIT;
    if (!pet.engaged || !pets.includes(pet) || job.time > limit || (job.kind === "wallow" && job.items.some((it) => !this.ground.has(it)))) {
      this.cancel(job, pets.includes(pet));
      return;
    }
    if (job.kind === "wallow") this.stepWallow(job, dt);
    else if (job.kind === "worm") this.stepWorm(job);
    else this.stepCall(job);
  }

  // ---- đắm bùn, bơi (L1, L2) -----------------------------------------------------

  private startWallow(pet: Pet, water: boolean): boolean {
    const cell = Math.max(2, pet.scale);
    const half = (POND_CELLS * cell) / 2;
    const x = [1, -1]
      .map((s) => pet.centerX + s * pet.facing * (half + 0.4 * pet.width))
      .find((px) => px - half >= 0 && px + half <= this.stage.width && this.surfaceAt(px - half, pet.feetY) && this.surfaceAt(px + half, pet.feetY));
    if (x === undefined) return false;
    pet.engaged = true;
    pet.perform("idle");
    const icon = water ? "water" : "mud";
    const back = this.ground.add("wallow", icon, x, pet.feetY, cell, pet.id, POND_LIFE);
    const front = this.ground.add("wallowFront", water ? "waterFront" : "mudFront", x, pet.feetY, cell, pet.id, POND_LIFE);
    pet.walkTo(x, Math.abs(x - pet.centerX) > RUN_FARTHER * pet.width);
    this.job = { kind: "wallow", pet, phase: "walk", time: 0, wait: rand(...WALLOW_TIME), items: [back, front], water, cx: x, dir: 1, done: 0, crow: false };
    return true;
  }

  private stepWallow(job: Job, dt: number): void {
    const { pet } = job;
    const back = job.items[0];
    if (job.phase === "walk") {
      if (!pet.arrived) return;
      pet.perform("wallow");
      pet.events.push(job.water ? "swim" : "wallow");
      job.phase = "in";
      job.time = 0;
      return;
    }
    const color = job.water ? WATER_COLOR : MUD_COLOR;
    const splashAt = [SPLASH_FIRST, job.wait / 2];
    if (job.done < splashAt.length && job.time >= splashAt[job.done]) {
      job.done++;
      this.effects.dust(back.x, back.y - back.rect.height * 0.7, 6, 0, color);
    }
    if (SWIMMERS.has(pet.config.kind)) {
      // trôi qua lại trong vũng
      const off = pet.centerX - job.cx;
      if (Math.abs(off) > DRIFT_RANGE * back.cell) job.dir = off > 0 ? -1 : 1;
      pet.x += job.dir * DRIFT_SPEED * dt;
    }
    if (job.time >= job.wait) this.finishWallow(job);
  }

  private finishWallow(job: Job): void {
    const { pet } = job;
    for (const it of job.items) this.ground.fade(it);
    if (PIGS.has(pet.config.kind)) {
      const back = job.items[0];
      const half = back.rect.width / 2;
      for (let i = 0; i < PAW_COUNT; i++) {
        const x = job.cx + pet.facing * (half + back.cell * (3 + 7 * i));
        if (x > 0 && x < this.stage.width && this.surfaceAt(x, back.y)) this.ground.add("paw", "paw", x, back.y, back.cell, null, PAW_LIFE);
      }
    }
    this.job = null;
    pet.release("shake");
  }

  /** Mặt đỡ dưới vũng đã đi (cửa sổ di chuyển hoặc đóng): vũng mất theo, việc dừng. */
  private checkPond(): void {
    const job = this.job;
    const back = job?.kind === "wallow" ? job.items[0] : null;
    if (job && back && Math.abs(floorBelow(back.x, back.y, this.stage.height) - back.y) > SAME_LEVEL) this.cancel(job, true);
  }

  // ---- bới giun (L6) ------------------------------------------------------------

  private startWorm(pet: Pet): boolean {
    pet.engaged = true;
    pet.perform("dig");
    this.job = { kind: "worm", pet, phase: "dig", time: 0, wait: rand(...WORM_DIG), items: [], water: false, cx: 0, dir: 1, done: 0, crow: false };
    return true;
  }

  private stepWorm(job: Job): void {
    const { pet } = job;
    if (job.phase === "dig") {
      if (job.time < job.wait) return;
      pet.perform("eat");
      pet.events.push("worm");
      job.phase = "peck";
      job.time = 0;
      // 30% có giun hồng ngay trước mõm, nuốt ngay
      if (Math.random() < WORM_CHANCE) {
        const x = pet.centerX + pet.facing * pet.width * 0.4;
        job.items.push(this.ground.add("worm", "worm", x, pet.feetY, Math.max(2, pet.scale), null, WORM_PECK + 1));
      }
      return;
    }
    if (job.items.length > 0 && job.time >= WORM_SWALLOW) {
      this.ground.remove(job.items[0]);
      job.items.length = 0;
    }
    if (job.time >= WORM_PECK) this.endJob(job);
  }

  // ---- tiếng kêu, gáy (L5, L15) ----------------------------------------------------

  /** Gáy theo giờ: mỗi mốc 5h–8h một lần, lần đầu trong ngày chắc chắn, các mốc sau 30%. true nếu vừa bắt đầu một việc. */
  private scanCrow(pets: readonly Pet[], free: (p: Pet) => boolean): boolean {
    this.runEchoes(free);
    if (this.job) return true;
    const now = new Date();
    const hour = now.getHours();
    const roosters = pets.filter((p) => ROOSTERS.has(p.config.kind) && p.has("call"));
    if (roosters.length === 0 || hour < CROW_FIRST_HOUR || hour > CROW_LAST_HOUR) return false;
    const day = now.toLocaleDateString("sv");
    const slot = `${day}|${hour}`;
    if (slot !== this.seenSlot) {
      this.seenSlot = slot;
      const first = !this.lastCrow.startsWith(`${day}|`);
      this.crowDue = first || Math.random() < CROW_CHANCE ? this.clock + CROW_WAIT : -Infinity;
    }
    if (this.crowDue < this.clock || this.quiet) return false;
    const rooster = roosters.find((p) => free(p) && this.speech.canCall(p));
    if (!rooster || !this.startCall(rooster, true)) return false;
    this.crowDue = -Infinity;
    this.lastCrow = slot;
    saveCrow(slot);
    this.cooldown.set(`call|${rooster.id}`, this.clock);
    // gà trống khác gáy đáp sau 1–2 s
    for (const other of roosters) if (other !== rooster) this.echoes.push({ pet: other, at: this.clock + rand(...CROW_ECHO) });
    return true;
  }

  private runEchoes(free: (p: Pet) => boolean): void {
    if (this.echoes.length === 0 || this.job) return;
    const i = this.echoes.findIndex((e) => this.clock >= e.at);
    if (i < 0) return;
    const [{ pet }] = this.echoes.splice(i, 1);
    if (free(pet)) this.startCall(pet, true);
  }

  private startCall(pet: Pet, crow: boolean): boolean {
    if (this.quiet || !pet.has("call") || !this.speech.canCall(pet)) return false;
    pet.engaged = true;
    pet.perform("call");
    pet.events.push(crow ? "crow" : "call");
    this.job = { kind: "call", pet, phase: "call", time: 0, wait: CALL_TIME, items: [], water: false, cx: 0, dir: 1, done: 0, crow };
    return true;
  }

  private stepCall(job: Job): void {
    if (job.done === 0 && job.time >= CALL_SAY_AT) {
      job.done = 1;
      this.speech.shout(job.pet, job.crow ? CROW_LINES : CALLS[job.pet.config.kind]);
    }
    if (job.time >= job.wait) this.endJob(job);
  }

  // ---- chung --------------------------------------------------------------------

  private endJob(job: Job): void {
    for (const it of job.items) this.ground.remove(it);
    this.job = null;
    job.pet.release("idle");
  }

  /** Bị người dùng ngắt, pet ẩn hoặc quá hạn: vật thể biến mất ngay, pet được thả êm. */
  private cancel(job: Job, present: boolean): void {
    for (const it of job.items) this.ground.remove(it);
    this.job = null;
    if (present && job.pet.engaged) job.pet.release("idle");
  }

  private ready(kind: string, pet: Pet, gap: number): boolean {
    return this.clock - (this.cooldown.get(`${kind}|${pet.id}`) ?? -Infinity) >= gap;
  }

  private surfaceAt(x: number, feet: number): boolean {
    if (x < 0 || x > this.stage.width) return false;
    return Math.abs(floorBelow(x, feet, this.stage.height) - feet) <= SAME_LEVEL;
  }
}

function loadCrow(): string {
  try {
    return localStorage.getItem(CROW_STORAGE) ?? "";
  } catch {
    return "";
  }
}

function saveCrow(slot: string): void {
  try {
    localStorage.setItem(CROW_STORAGE, slot);
  } catch {
    // không lưu được thì lần mở sau có thể gáy lại, không sao
  }
}
