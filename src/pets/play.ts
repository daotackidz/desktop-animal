import type { Point, Rect } from "../core/clickThrough";
import { floorBelow, perchWalls, type Wall } from "../core/platforms";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import type { GroundItem, GroundItems, ToyIcon } from "../effects/groundItems";
import { GRAVITY, type Pet } from "./pet";
import { DEBUG } from "./potty";

export type PlayAction = "toy" | "scratch" | "drink" | "perch";

/** Đồ chơi của từng loài; loài mới thêm vào đây. */
const TOY_ICONS: Record<string, ToyIcon> = {
  cat: "yarn", dog: "ball", dragon: "ball", penguin: "ball", pig: "ball", buffalo: "ball", cow: "ball",
  rabbit: "carrot", hamster: "seed", bird: "cone", duck: "cone", rooster: "cone",
};
const SCRATCHERS: ReadonlySet<string> = new Set(["cat"]);
const PERCHERS: ReadonlySet<string> = new Set(["cat", "bird"]);
/** Hay khát: cơ hội tự đi uống ×2. */
const THIRSTY: ReadonlySet<string> = new Set(["cow", "buffalo", "duck"]);
/** Hệ số cơ hội theo mức sôi động 0–2; đồ chơi không có ở mức 0. */
const LEVEL = [0.5, 1, 1.5];
const TOY_LEVEL = [0, 1, 1.5];

const TOY_LIFE = 20;
const BALL_LIFE = 60; // s không ai (người dùng) chạm thì bóng mất
const BALL_JOB = 20; // s tối đa một con theo bóng liên tục
const BALL_PUSHES: [number, number] = [3, 5];
const BALL_DROP_TRIES = 8;
const BALL_LEDGE_WAIT = 4; // s bóng nằm yên trên mép cửa sổ rồi mới lăn xuống
const BALL_REPEAT_PENALTY = 400; // px: ưu tiên con khác con vừa đẩy
const TOY_PUSHES: [number, number] = [2, 4];
const TOY_PLAY: [number, number] = [1, 2];
const TOY_SPEED: [number, number] = [120, 220];
const TOY_FRICTION = 150; // px/s²
const TOY_BOUNCE = 0.4;
const TOY_REST = 8; // px/s: chậm hơn thế là nằm yên
const TOY_PAD = 4;
const TOY_THROW_MAX = 1800;
const TOY_STANDOFF = 0.5; // × bề rộng pet: đứng cách đồ chơi chừng này
const TOY_GAP = DEBUG ? 15 : 300;
const TOY_PLAY_RATE = 0.12; // mỗi lần dò khi pet đang tự chơi
const SCRATCH_TIME = 2;
const SCRATCH_LIFE = 7;
const SCRATCH_RATE = DEBUG ? 0.1 : 1 / 900;
const SCRATCH_AT_WALL = 0.15;
const DRINK_LIFE = 14;
const DRINK_TIME: [number, number] = [2, 3];
const DRINK_DROPS = [0.4, 1.1, 1.8];
const DRINK_RATE = DEBUG ? 0.1 : 1 / 600;
const DRINK_AFTER_RUN = 0.6;
const DRINK_DUE_LIFE = 30; // s: thèm uống mà chưa có dịp thì bỏ
const CHASE_MIN = 15;
const PERCH_RATE = DEBUG ? 0.2 : 1 / 120;
const PERCH_REACH = 600;
const PERCH_COOLDOWN = DEBUG ? 20 : 600;
const COOLDOWN = DEBUG ? 15 : 300;
const SAME_LEVEL = 4;
const RUN_FARTHER = 3;
const WALK_LIMIT = 30;
const PHASE_LIMIT = 10;
const WATER = "#8fd0ff";

type Phase = "look" | "chase" | "walk" | "act" | "drink" | "climb";

interface Job {
  kind: PlayAction;
  pet: Pet;
  phase: Phase;
  time: number;
  /** look/act/drink: thời lượng giai đoạn. */
  wait: number;
  /** toy: số lần đẩy còn lại. */
  pushes: number;
  item: GroundItem | null;
  side: 1 | -1;
  wall: Wall | null;
  /** drink: số giọt đã bắn; scratch: đã vẽ vạch xước chưa (0/1). */
  done: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Hành động vui chơi và sinh hoạt cần vật thể hoặc đi tới một chỗ: đồ chơi (Z2), mài móng (Z3), uống nước (S1),
 * ngủ chỗ cao (S7). Mỗi lúc một con; không có việc nào thì mỗi giây chỉ dò vài điều kiện rẻ.
 */
export class PlayDirector {
  private job: Job | null = null;
  private level = 1;
  private clock = 0;
  private readonly prev = new Map<Pet, string>();
  private readonly chaseSince = new Map<Pet, number>();
  private readonly thirstUntil = new Map<string, number>();
  private readonly cooldown = new Map<string, number>();
  private lastToy = -Infinity;
  // đồ chơi
  private toy: GroundItem | null = null;
  private tvx = 0;
  private tvy = 0;
  private airborne = false;
  private held = false;
  private grabOffset: Point = { x: 0, y: 0 };
  /** Đồ chơi hiện tại là quả bóng người dùng thả (F8): sống 60 s, nhiều con lần lượt đẩy. */
  private ballMode = false;
  private lastPlayer: Pet | null = null;
  private perchedSince: number | null = null;

  constructor(
    private readonly stage: Stage,
    private readonly effects: Effects,
    private readonly ground: GroundItems,
  ) {}

  configure(level: number): void {
    this.level = level;
  }

  get busy(): boolean {
    return this.job !== null;
  }

  /** Mỗi giây: ghi nhận pet vừa chạy điên hoặc đuổi chuột xong (thèm nước), rồi xét cho một con rảnh làm việc mới. */
  scan(clock: number, pets: readonly Pet[], free: (p: Pet) => boolean): void {
    this.clock = clock;
    this.watchThirst(pets);
    if (this.job) {
      this.checkToySurface();
      return;
    }
    const lv = LEVEL[this.level] ?? 1;
    for (const pet of pets) {
      const kind = pet.config.kind as string;
      if (pet.state === "play" && !pet.engaged && this.canToy(pet) && Math.random() < TOY_PLAY_RATE * (TOY_LEVEL[this.level] ?? 1) * (pet.mood.name === "bored" ? 1.5 : 1)) {
        if (this.start("toy", pet)) return;
      }
      if (!free(pet)) continue;
      const due = this.thirstUntil.get(pet.id);
      if (due !== undefined && clock <= due && this.start("drink", pet)) return;
      const thirst = DRINK_RATE * lv * (THIRSTY.has(kind) ? 2 : 1);
      if (this.ready("drink", pet) && Math.random() < thirst && this.start("drink", pet)) return;
      if (SCRATCHERS.has(kind) && this.onFloor(pet)) {
        const edge = pet.state === "walk" && (pet.x < pet.width * 0.5 || pet.x > this.stage.width - pet.width * 1.5);
        const rate = edge ? SCRATCH_AT_WALL : SCRATCH_RATE * lv;
        if (this.ready("scratch", pet) && Math.random() < rate * (pet.mood.name === "annoyed" ? 2 : 1) && this.start("scratch", pet)) return;
      }
      if (PERCHERS.has(kind) && pet.mood.name === "tired" && this.ready("perch", pet, PERCH_COOLDOWN) && Math.random() < PERCH_RATE * lv && this.start("perch", pet)) return;
    }
  }

  /** Bắt đầu một hành động, bỏ qua giãn cách; false nếu không đủ điều kiện (thiếu animation, không có chỗ). */
  start(kind: PlayAction, pet: Pet): boolean {
    if (this.job || (pet.engaged && !(kind === "toy" && pet.state === "play"))) return false;
    const ok = kind === "toy" ? this.startToy(pet) : kind === "scratch" ? this.startScratch(pet) : kind === "drink" ? this.startDrink(pet) : this.startPerch(pet);
    if (!ok) return false;
    this.cooldown.set(`${kind}|${pet.id}`, this.clock);
    if (kind === "toy") this.lastToy = this.clock;
    if (kind === "drink") this.thirstUntil.delete(pet.id);
    return true;
  }

  /** Mỗi frame: dẫn con đang làm việc, và lăn đồ chơi nếu có. */
  step(dt: number, clock: number, pets: readonly Pet[]): void {
    this.clock = clock;
    if (this.toy && this.toy.age >= this.toy.life) {
      this.toy = null;
      this.held = false;
    }
    if (this.toy) this.stepToy(dt);
    const job = this.job;
    if (!job) return;
    job.time += dt;
    const { pet } = job;
    const limit = job.kind === "toy" ? (this.ballMode ? BALL_JOB : TOY_LIFE) + 1 : job.phase === "walk" || job.phase === "climb" ? WALK_LIMIT : PHASE_LIMIT;
    if (!pet.engaged || !pets.includes(pet) || job.time > limit || (job.item && !this.ground.has(job.item))) {
      this.cancel(job, pets.includes(pet));
      return;
    }
    if (job.kind === "toy") this.stepToyJob(job);
    else if (job.kind === "scratch") this.stepScratch(job);
    else if (job.kind === "drink") this.stepDrink(job);
    else this.stepPerch(job);
  }

  // ---- đồ chơi (Z2) -------------------------------------------------------------

  private canToy(pet: Pet): boolean {
    return (TOY_LEVEL[this.level] ?? 1) > 0 && pet.has("play") && this.clock - this.lastToy >= TOY_GAP && !this.toy;
  }

  private startToy(pet: Pet): boolean {
    if (this.toy || !pet.has("play")) return false;
    const w = pet.width;
    const x = [1, -1].map((s) => pet.centerX + s * pet.facing * 0.8 * w).find((px) => this.surfaceAt(px, pet.feetY));
    if (x === undefined) return false;
    const icon = TOY_ICONS[pet.config.kind as string] ?? "ball";
    pet.engaged = true;
    pet.faceTo(x);
    pet.perform("play", Infinity);
    pet.events.push("toy");
    const item = this.ground.add("toy", icon, x, pet.feetY, pet.scale, pet.id, TOY_LIFE);
    this.toy = item;
    this.ballMode = false;
    this.tvx = this.tvy = 0;
    this.airborne = this.held = false;
    this.job = { kind: "toy", pet, phase: "look", time: 0, wait: rand(...TOY_PLAY), pushes: Math.round(rand(...TOY_PUSHES)), item, side: 1, wall: null, done: 0 };
    return true;
  }

  private stepToyJob(job: Job): void {
    const { pet } = job;
    const toy = this.toy;
    if (!toy) return this.finish(job);
    const resting = !this.held && !this.airborne && Math.abs(this.tvx) <= TOY_REST;
    if (job.phase === "look") {
      if (!resting) {
        job.phase = "chase";
        return;
      }
      if (job.time < job.wait) return;
      // đẩy ra xa phía tường gần hơn là phía còn nhiều chỗ
      const away = toy.x >= pet.centerX ? 1 : -1;
      const room = away === 1 ? this.stage.width - toy.x : toy.x;
      const dir = room > 150 ? away : -away;
      this.tvx = dir * rand(...TOY_SPEED);
      job.pushes--;
      job.phase = "chase";
      return;
    }
    const dx = toy.x - pet.centerX;
    const standoff = pet.width * TOY_STANDOFF;
    pet.walkTo(toy.x + (dx >= 0 ? -standoff : standoff), Math.abs(dx) > 1.5 * pet.width);
    if (!resting || !pet.arrived) return;
    if (job.pushes <= 0) return this.finish(job);
    pet.faceTo(toy.x);
    pet.perform("play", Infinity);
    job.phase = "look";
    job.time = 0;
    job.wait = rand(...TOY_PLAY);
  }

  private stepToy(dt: number): void {
    const t = this.toy;
    if (!t || this.held) return;
    const half = t.rect.width / 2;
    const W = this.stage.width;
    let { x, y } = t;
    if (this.airborne) {
      const prev = y;
      this.tvy += GRAVITY * dt;
      x += this.tvx * dt;
      y += this.tvy * dt;
      if (x < half || x > W - half) {
        x = clamp(x, half, W - half);
        this.tvx = -this.tvx * TOY_BOUNCE;
      }
      const floor = floorBelow(x, prev, this.stage.height);
      if (y >= floor && this.tvy >= 0) {
        y = floor;
        this.tvx *= 0.8;
        if (this.tvy > 300) this.tvy = -this.tvy * TOY_BOUNCE;
        else {
          this.tvy = 0;
          this.airborne = false;
        }
      }
    } else if (this.tvx !== 0) {
      let nx = x + this.tvx * dt;
      if (nx < half || nx > W - half) {
        nx = clamp(nx, half, W - half);
        this.tvx = -this.tvx * TOY_BOUNCE;
      } else if (!this.surfaceAt(nx, y)) {
        // tới mép mặt đỡ thì dội lại chứ không rơi
        nx = x;
        this.tvx = -this.tvx * TOY_BOUNCE;
      }
      x = nx;
      const dec = TOY_FRICTION * dt;
      this.tvx = Math.abs(this.tvx) <= dec ? 0 : this.tvx - Math.sign(this.tvx) * dec;
    } else return;
    this.ground.move(t, x, y, Math.floor(x / (t.cell * 3)));
  }

  /** Cửa sổ dưới đồ chơi đã đi: đồ chơi mất theo, việc chơi dừng. */
  private checkToySurface(): void {
    const t = this.toy;
    if (!t || this.held || this.airborne) return;
    if (Math.abs(floorBelow(t.x, t.y, this.stage.height) - t.y) > SAME_LEVEL) {
      if (this.ballMode) {
        // cửa sổ dưới bóng đã đi: bóng rơi xuống mặt mới
        this.airborne = true;
        this.tvy = 0;
      } else if (this.job?.kind === "toy") this.cancel(this.job, true);
    }
  }

  /** Vùng bấm của đồ chơi (nới 4 px); null khi không có. */
  get toyRect(): Rect | null {
    const t = this.toy;
    if (!t) return null;
    const r = t.rect;
    return { x: r.x - TOY_PAD, y: r.y - TOY_PAD, width: r.width + 2 * TOY_PAD, height: r.height + 2 * TOY_PAD };
  }

  toyAt(p: Point): boolean {
    const r = this.toyRect;
    return r !== null && p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
  }

  /** Người dùng nhấc đồ chơi lên; thời gian sống được gia hạn. */
  grabToy(p: Point): void {
    const t = this.toy;
    if (!t) return;
    this.held = true;
    this.tvx = this.tvy = 0;
    this.airborne = true;
    this.grabOffset = { x: t.x - p.x, y: t.y - p.y };
    t.age = this.ballMode ? 0 : Math.min(t.age, t.life - 12);
  }

  dragToy(p: Point): void {
    const t = this.toy;
    if (!t || !this.held) return;
    const half = t.rect.width / 2;
    if (this.ballMode) t.age = 0;
    this.ground.move(
      t,
      clamp(p.x + this.grabOffset.x, half, this.stage.width - half),
      clamp(p.y + this.grabOffset.y, t.rect.height, this.stage.height),
      Math.floor(t.x / (t.cell * 3)),
    );
  }

  /** Thả đồ chơi với vận tốc `v` (px/s): bay theo đường rơi rồi lăn. */
  throwToy(v: Point): void {
    if (!this.toy || !this.held) return;
    this.held = false;
    this.airborne = true;
    if (this.ballMode) this.toy.age = 0;
    this.tvx = clamp(v.x, -TOY_THROW_MAX, TOY_THROW_MAX);
    this.tvy = clamp(v.y, -TOY_THROW_MAX, TOY_THROW_MAX);
  }

  // ---- thả bóng (F8) -----------------------------------------------------------

  /** Thả một quả bóng rơi từ trên cao xuống; chỉ một quả một lúc. */
  dropBall(pets: readonly Pet[]): boolean {
    if (this.toy || pets.length === 0) return false;
    const { width, height } = this.stage;
    const cell = Math.max(2, ...pets.map((p) => p.fxSize));
    let x = rand(width * 0.1, width * 0.9);
    // chọn chỗ rơi xuống thẳng mặt đất chính để pet với tới được
    for (let i = 0; i < BALL_DROP_TRIES && floorBelow(x, 0, height) < height - SAME_LEVEL; i++) x = rand(width * 0.1, width * 0.9);
    this.toy = this.ground.add("toy", "ball", x, Math.max(cell * 8, height * 0.2), cell, null, BALL_LIFE);
    this.ballMode = true;
    this.tvx = rand(-60, 60);
    this.tvy = 0;
    this.airborne = true;
    this.held = false;
    return true;
  }

  /** Mỗi giây: bóng nằm yên trên sàn mà chưa ai đẩy thì giao cho con rảnh gần nhất (ưu tiên con khác lần trước). */
  ballScan(clock: number, pets: readonly Pet[], free: (p: Pet) => boolean): void {
    const t = this.toy;
    if (!t || !this.ballMode) return;
    this.clock = clock;
    this.checkToySurface();
    if (this.job || this.held || this.airborne) {
      this.perchedSince = null;
      return;
    }
    if (Math.abs(t.y - this.stage.height) > SAME_LEVEL) {
      this.rollOffLedge(t);
      return;
    }
    this.perchedSince = null;
    let best: Pet | null = null;
    let bestCost = Infinity;
    for (const p of pets) {
      if (!free(p) || !p.has("play") || !this.onFloor(p)) continue;
      const cost = Math.abs(p.centerX - t.x) + (p === this.lastPlayer ? BALL_REPEAT_PENALTY : 0);
      if (cost < bestCost) {
        best = p;
        bestCost = cost;
      }
    }
    if (!best) return;
    best.engaged = true;
    this.lastPlayer = best;
    this.job = { kind: "toy", pet: best, phase: "chase", time: 0, wait: rand(...TOY_PLAY), pushes: Math.round(rand(...BALL_PUSHES)), item: t, side: 1, wall: null, done: 0 };
  }

  /** Bóng nằm yên trên mép cửa sổ quá BALL_LEDGE_WAIT s thì lăn qua mép gần nhất để rơi xuống sàn. */
  private rollOffLedge(t: GroundItem): void {
    if (this.perchedSince === null) this.perchedSince = this.clock;
    if (this.clock - this.perchedSince < BALL_LEDGE_WAIT) return;
    this.perchedSince = null;
    const edge = (dir: 1 | -1): number => {
      let x = t.x;
      while (x > 0 && x < this.stage.width && this.surfaceAt(x, t.y)) x += dir * 4;
      return x;
    };
    const left = edge(-1);
    const right = edge(1);
    const dir = t.x - left <= right - t.x ? -1 : 1;
    this.ground.move(t, dir === -1 ? left : right, t.y, Math.floor(t.x / (t.cell * 3)));
    this.airborne = true;
    this.tvx = dir * 40;
    this.tvy = 0;
  }

  // ---- mài móng (Z3) ------------------------------------------------------------

  private startScratch(pet: Pet): boolean {
    if (!SCRATCHERS.has(pet.config.kind as string) || !pet.has("scratch") || !this.onFloor(pet)) return false;
    const side = pet.centerX < this.stage.width / 2 ? -1 : 1;
    const x = side === -1 ? pet.width / 2 : this.stage.width - pet.width / 2;
    pet.engaged = true;
    pet.walkTo(x, Math.abs(x - pet.centerX) > RUN_FARTHER * pet.width);
    this.job = { kind: "scratch", pet, phase: "walk", time: 0, wait: SCRATCH_TIME, pushes: 0, item: null, side, wall: null, done: 0 };
    return true;
  }

  private stepScratch(job: Job): void {
    const { pet } = job;
    if (job.phase === "walk") {
      if (!pet.arrived) return;
      pet.faceWall(job.side, this.stage);
      pet.perform("scratch", Infinity);
      pet.events.push("scratch");
      job.phase = "act";
      job.time = 0;
      return;
    }
    if (job.time >= 1 && job.done === 0) {
      job.done = 1;
      const cell = Math.max(2, pet.scale);
      const half = 4 * cell;
      this.ground.add("claw", "claw", job.side === -1 ? half : this.stage.width - half, pet.feetY - pet.height * 0.25, cell, null, SCRATCH_LIFE);
    }
    if (job.time >= job.wait) this.finish(job);
  }

  // ---- uống nước (S1) -----------------------------------------------------------

  private watchThirst(pets: readonly Pet[]): void {
    for (const pet of pets) {
      const before = this.prev.get(pet);
      const state = pet.state;
      if (before !== state) {
        if (state === "chase") this.chaseSince.set(pet, this.clock);
        const ranLong = before === "chase" && this.clock - (this.chaseSince.get(pet) ?? this.clock) >= CHASE_MIN;
        if ((before === "zoomies" || ranLong) && Math.random() < DRINK_AFTER_RUN) this.thirstUntil.set(pet.id, this.clock + DRINK_DUE_LIFE);
        this.prev.set(pet, state);
      }
    }
  }

  private startDrink(pet: Pet): boolean {
    if (!pet.has("eat")) return false;
    const w = pet.width;
    const x = [1, -1].map((s) => pet.centerX + s * pet.facing * 1.3 * w).find((px) => this.surfaceAt(px - w / 2, pet.feetY) && this.surfaceAt(px + w / 2, pet.feetY));
    if (x === undefined) return false;
    pet.engaged = true;
    pet.perform("idle");
    const item = this.ground.add("bowl", "bowl", x, pet.feetY, pet.scale, pet.id, DRINK_LIFE);
    pet.walkTo(x - Math.sign(x - pet.centerX) * w * 0.4, Math.abs(x - pet.centerX) > RUN_FARTHER * w);
    this.job = { kind: "drink", pet, phase: "walk", time: 0, wait: rand(...DRINK_TIME), pushes: 0, item, side: 1, wall: null, done: 0 };
    return true;
  }

  private stepDrink(job: Job): void {
    const { pet, item } = job;
    if (!item) return this.finish(job);
    if (job.phase === "walk") {
      if (!pet.arrived) return;
      pet.faceTo(item.x);
      pet.perform("eat", Infinity);
      pet.events.push("drink");
      job.phase = "drink";
      job.time = 0;
      return;
    }
    if (job.done < DRINK_DROPS.length && job.time >= DRINK_DROPS[job.done]) {
      job.done++;
      this.effects.dust(item.x, item.y - item.rect.height * 0.8, 2, 0, WATER);
    }
    if (job.time >= job.wait) this.finish(job);
  }

  // ---- ngủ chỗ cao (S7) ----------------------------------------------------------

  private startPerch(pet: Pet): boolean {
    if (!PERCHERS.has(pet.config.kind as string) || !pet.has("climb") || !this.onFloor(pet)) return false;
    const feet = pet.feetY;
    const wall = perchWalls(2 * pet.width)
      .filter((w) => w.bottom >= feet - pet.height / 2 && w.top <= feet - pet.height && Math.abs(w.x - pet.centerX) <= PERCH_REACH)
      .sort((a, b) => Math.abs(a.x - pet.centerX) - Math.abs(b.x - pet.centerX))[0];
    if (!wall) return false;
    pet.engaged = true;
    const x = wall.left ? wall.x - pet.width / 2 : wall.x + pet.width / 2;
    pet.walkTo(x, Math.abs(x - pet.centerX) > RUN_FARTHER * pet.width);
    this.job = { kind: "perch", pet, phase: "walk", time: 0, wait: 0, pushes: 0, item: null, side: 1, wall, done: 0 };
    return true;
  }

  private stepPerch(job: Job): void {
    const { pet, wall } = job;
    if (!wall) return this.finish(job);
    if (job.phase === "walk") {
      if (!pet.arrived) return;
      pet.climbWindow(wall);
      job.phase = "climb";
      job.time = 0;
      return;
    }
    if (pet.state === "walk" && Math.abs(pet.feetY - wall.top) <= SAME_LEVEL) {
      // lên tới nóc: nằm ngủ
      pet.events.push("perch");
      this.job = null;
      pet.release(pet.has("lie") ? "lie" : "sit");
    } else if (pet.state !== "climb" && pet.state !== "walk") this.finish(job);
  }

  // ---- chung --------------------------------------------------------------------

  private finish(job: Job): void {
    if (job.kind === "toy" && job.item && !this.ballMode) {
      this.ground.fade(job.item);
      this.toy = null;
    }
    if (job.item && job.kind === "drink") this.ground.fade(job.item);
    this.job = null;
    job.pet.release("idle");
  }

  /** Bị người dùng ngắt, pet ẩn hoặc quá hạn: vật thể biến mất ngay, pet được thả êm. */
  private cancel(job: Job, present: boolean): void {
    // bóng của người dùng vẫn ở lại khi con đẩy nó bị ngắt hoặc hết lượt
    const keep = job.kind === "toy" && this.ballMode && job.item !== null && job.item.age < job.item.life;
    if (job.item && !keep) this.ground.remove(job.item);
    if (job.kind === "toy" && !keep) this.toy = null;
    this.job = null;
    if (present && job.pet.engaged) job.pet.release("idle");
  }

  private ready(kind: PlayAction, pet: Pet, gap = COOLDOWN): boolean {
    return this.clock - (this.cooldown.get(`${kind}|${pet.id}`) ?? -Infinity) >= gap;
  }

  private onFloor(pet: Pet): boolean {
    return pet.feetY >= this.stage.height - 1;
  }

  private surfaceAt(x: number, feet: number): boolean {
    if (x < 0 || x > this.stage.width) return false;
    return Math.abs(floorBelow(x, feet, this.stage.height) - feet) <= SAME_LEVEL;
  }
}
