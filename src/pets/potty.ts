import { floorBelow } from "../core/platforms";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import type { GroundIcon, GroundItem, GroundItems, WasteKind } from "../effects/groundItems";
import type { Pet } from "./pet";
import type { SpeechDirector } from "./speech";

/** localStorage: đặt "1" rồi mở lại app để rút ngắn thời gian chờ và lộ `window.pets` cho console. */
export const DEBUG_KEY = "desktop-animal.debug";
export const DEBUG = (() => {
  try {
    return localStorage.getItem(DEBUG_KEY) === "1";
  } catch {
    return false;
  }
})();

/** Loài có vú: mới đi tè (V2). Loài mới thêm tên vào đây. */
export const MAMMALS: ReadonlySet<string> = new Set(["cat", "dog", "rabbit", "hamster", "pig", "cow", "buffalo"]);
const BIRDS: ReadonlySet<string> = new Set(["bird", "duck", "rooster", "penguin"]);
const BIG: ReadonlySet<string> = new Set(["cow", "buffalo"]);
const EMBER: ReadonlySet<string> = new Set(["dragon"]);
/** Đào trước khi đi, sau khi đi 50% đào lấp (cục ị biến mất) — chỉ khi set có `dig`. */
const BURIERS: ReadonlySet<string> = new Set(["cat"]);
/** Sau khi đi 50% quay lưng đá chân sau (bụi bắn) — chỉ khi set có `dig`. */
const KICKERS: ReadonlySet<string> = new Set(["dog"]);
/** Đi tè ở góc tường; gặp chất thải thì dừng ngửi. */
const DOGS: ReadonlySet<string> = new Set(["dog"]);

const MAX: Record<WasteKind, number> = { poop: 3, puddle: 2 };
const LIFE: Record<"swirl" | "pile" | "dot" | "ember" | "puddle", number> = { swirl: 180, pile: 270, dot: 30, ember: 20, puddle: 40 };
const AFTER_EAT: [number, number] = DEBUG ? [3, 6] : [120, 360];
const AFTER_EAT_CHANCE = DEBUG ? 1 : 0.7;
const POOP_GAP = DEBUG ? 30 : 2400;
const PEE_GAP = DEBUG ? 20 : 1800;
/** Cơ hội mỗi giây khi đã đủ giãn cách. */
const RANDOM_RATE = DEBUG ? 0.1 : 1 / 600;
const DOG_WALK_PEE = 1.5;
const POOP_FULL = 50;
const STINK_TIME = 1.5;
const SQUAT_POOP: [number, number] = [1.5, 2];
const SQUAT_PEE = 1;
const DIG_TIME = 1;
const COVER_CHANCE = 0.5;
const ZOOMIES_AFTER = DEBUG ? 1 : 0.3;
const PHASE_LIMIT = 10; // s; quá thì hủy êm
const WALK_LIMIT = 40; // chó đi tè có thể phải chạy tới tận mép màn hình
const RUN_FARTHER = 3; // × bề rộng: xa hơn thì chạy
const SAME_LEVEL = 4;
const AVOID_REACH = 0.6; // × bề rộng pet
const AVOID_CHANCE = 0.25;
const SNIFF_CHANCE = 0.3;
const AVOID_COOLDOWN = 30;

type Phase = "stink" | "walk" | "dig" | "squat" | "cover";

interface Job {
  pet: Pet;
  pee: boolean;
  phase: Phase;
  time: number;
  squat: number;
  /** Đi tè ở góc: hướng mặt về phía tường. */
  face: 1 | -1 | 0;
  item: GroundItem | null;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** Vệ sinh V1–V5: lên lịch, dẫn pet đi từng bước, để lại chất thải, dọn, né. Mỗi lúc một con. */
export class PottyDirector {
  private enabled = true;
  private jobs: Job[] = [];
  private readonly due = new Map<string, number>();
  private readonly lastPoop = new Map<string, number>();
  private readonly lastPee = new Map<string, number>();
  private readonly avoidUntil = new Map<string, number>();
  private clock = 0;

  constructor(
    private readonly stage: Stage,
    private readonly effects: Effects,
    private readonly ground: GroundItems,
    private readonly speech: SpeechDirector,
  ) {}

  /** Tắt thì mọi chất thải biến mất ngay, con đang đi dở được thả ra. */
  configure(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) return;
    for (const job of this.jobs) if (job.pet.engaged) job.pet.release("idle");
    this.jobs = [];
    this.due.clear();
    this.ground.clear();
  }

  /** Vừa ăn bánh: 70% đi ị sau 2–6 phút. */
  ate(pet: Pet): void {
    if (this.enabled && Math.random() < AFTER_EAT_CHANCE) this.due.set(pet.id, this.clock + rand(...AFTER_EAT));
  }

  /** Mỗi giây: chất thải trên cửa sổ đã đi thì mất theo; tới hạn thì cho một con rảnh đi vệ sinh. */
  scan(clock: number, pets: readonly Pet[], free: (p: Pet) => boolean): void {
    this.clock = clock;
    if (!this.enabled) return;
    this.checkSurfaces();
    for (const pet of pets) {
      if (!this.lastPoop.has(pet.id)) {
        this.lastPoop.set(pet.id, clock - POOP_GAP / 2);
        this.lastPee.set(pet.id, clock - PEE_GAP / 2);
      }
    }
    if (this.jobs.length > 0) return;
    for (const pet of pets) {
      if (!free(pet)) continue;
      const due = this.due.get(pet.id);
      if (due !== undefined && clock >= due) {
        this.due.delete(pet.id);
        if (this.start(pet, false)) return;
      }
      const kind = pet.config.kind as string;
      if (pet.mood.full >= POOP_FULL && clock - this.lastPoop.get(pet.id)! >= POOP_GAP && Math.random() < RANDOM_RATE && this.start(pet, false)) return;
      const rate = RANDOM_RATE * (DOGS.has(kind) && pet.state === "walk" ? DOG_WALK_PEE : 1);
      if (MAMMALS.has(kind) && clock - this.lastPee.get(pet.id)! >= PEE_GAP && Math.random() < rate && this.start(pet, true)) return;
    }
  }

  /** Bắt đầu đi ị (`pee` = false) hoặc đi tè, bỏ qua giãn cách; không được nếu đã chạm giới hạn. */
  start(pet: Pet, pee: boolean): boolean {
    if (!this.enabled || this.jobs.some((j) => j.pet === pet) || !this.room(pet, pee)) return false;
    if (pee && !MAMMALS.has(pet.config.kind)) return false;
    (pee ? this.lastPee : this.lastPoop).set(pet.id, this.clock);
    pet.engaged = true;
    const job: Job = { pet, pee, phase: "stink", time: 0, squat: 0, face: 0, item: null };
    this.jobs.push(job);
    if (pee) {
      this.goToSpot(job);
      return true;
    }
    pet.perform("idle");
    const b = pet.visibleBounds;
    const rear = pet.facing === 1 ? b.x : b.x + b.width;
    this.ground.stink(rear - pet.facing * 3 * pet.scale, b.y + b.height * 0.55, pet.scale);
    return true;
  }

  /** Mỗi frame: dẫn các con đang đi vệ sinh, rồi xét né chất thải. */
  step(dt: number, clock: number, pets: readonly Pet[]): void {
    this.clock = clock;
    for (const job of [...this.jobs]) {
      const { pet } = job;
      job.time += dt;
      if (!pet.engaged || !pets.includes(pet) || job.time > (job.phase === "walk" ? WALK_LIMIT : PHASE_LIMIT)) {
        this.drop(job);
        if (pet.engaged && pets.includes(pet)) pet.release("idle");
        continue;
      }
      if (job.phase === "stink") {
        if (job.time >= STINK_TIME) this.goToSpot(job);
      } else if (job.phase === "walk") {
        if (!pet.arrived) continue;
        if (job.face) pet.facing = job.face;
        if (!job.pee && BURIERS.has(pet.config.kind) && pet.has("dig")) {
          pet.perform("dig");
          this.next(job, "dig");
        } else this.squat(job);
      } else if (job.phase === "dig") {
        if (job.time >= DIG_TIME) this.squat(job);
      } else if (job.phase === "squat") {
        if (job.time >= job.squat) this.relieve(job);
      } else if (job.time >= DIG_TIME) {
        // cover: mèo lấp xong thì cục ị biến mất
        const item = job.item;
        if (item && BURIERS.has(pet.config.kind) && this.ground.remove(item)) this.effects.dust(item.x, item.y, 4);
        this.finish(job);
      }
    }
    if (this.ground.waste.length > 0) this.avoid(pets);
  }

  /** Người dùng dọn một chất thải: lấp lánh, con chủ ở gần quay lại hiện tim. */
  clean(item: GroundItem, pets: readonly Pet[]): void {
    if (!this.ground.remove(item)) return;
    this.ground.sparkle(item);
    const owner = pets.find((p) => p.id === item.owner) ?? null;
    if (owner?.sociable && Math.abs(owner.centerX - item.x) <= 4 * owner.width && Math.abs(owner.feetY - item.y) <= owner.height) {
      owner.thank(item.x, this.effects);
    }
    this.speech.cleaned(owner, pets);
  }

  cleanAll(pets: readonly Pet[]): void {
    for (const item of [...this.ground.waste]) this.clean(item, pets);
  }

  private room(pet: Pet, pee: boolean): boolean {
    const kind: WasteKind = pee ? "puddle" : "poop";
    return this.ground.count(kind) < MAX[kind] && !this.ground.ownedBy(pet.id);
  }

  private next(job: Job, phase: Phase): void {
    job.phase = phase;
    job.time = 0;
  }

  /** Tới chỗ trống gần nhất trên cùng mặt đỡ; chó đi tè thì tới góc tường gần nhất. */
  private goToSpot(job: Job): void {
    const { pet } = job;
    let x = pet.centerX;
    if (job.pee && DOGS.has(pet.config.kind)) {
      const corner = this.corner(pet);
      x = corner.x;
      job.face = corner.dir;
    } else {
      x = this.freeSpot(pet);
    }
    pet.walkTo(x, Math.abs(x - pet.centerX) > RUN_FARTHER * pet.width);
    this.next(job, "walk");
  }

  private freeSpot(pet: Pet): number {
    const w = pet.width;
    for (let i = 0; i <= 6; i++) {
      const x = pet.centerX + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * w;
      if (x < w / 2 || x > this.stage.width - w / 2) continue;
      if (!this.surfaceAt(x - w / 2, pet.feetY) || !this.surfaceAt(x + w / 2, pet.feetY)) continue;
      if (this.ground.waste.some((it) => Math.abs(it.y - pet.feetY) <= SAME_LEVEL && Math.abs(it.x - x) < w)) continue;
      return x;
    }
    return pet.centerX;
  }

  /** Mép gần nhất của mặt đỡ đang đứng (mép màn hình hoặc mép cửa sổ). */
  private corner(pet: Pet): { x: number; dir: 1 | -1 } {
    const step = pet.width / 2;
    const edge = (dir: 1 | -1) => {
      let x = pet.centerX;
      while (x + dir * step >= 0 && x + dir * step <= this.stage.width && this.surfaceAt(x + dir * step, pet.feetY)) x += dir * step;
      return x;
    };
    const left = edge(-1);
    const right = edge(1);
    const dir = pet.centerX - left <= right - pet.centerX ? -1 : 1;
    const wall = dir === -1 ? left : right;
    return { x: wall - dir * pet.width * 0.6, dir };
  }

  private squat(job: Job): void {
    job.squat = job.pee ? SQUAT_PEE : rand(...SQUAT_POOP);
    job.pet.perform("potty");
    this.next(job, "squat");
  }

  /** Đi xong: để lại chất thải sau đuôi (vũng thì dưới mông), rồi có thể lấp, đá chân hay chạy điên. */
  private relieve(job: Job): void {
    const { pet, pee } = job;
    if (!this.room(pet, pee)) return this.finish(job);
    const kind = pet.config.kind as string;
    const b = pet.visibleBounds;
    const rear = pet.facing === 1 ? b.x : b.x + b.width;
    let x = pee ? pet.centerX - pet.facing * b.width * 0.2 : rear + pet.facing * 2 * pet.scale;
    if (!this.surfaceAt(x, pet.feetY)) x = pet.centerX;
    const icon: GroundIcon = pee ? "puddle" : EMBER.has(kind) ? "ember" : BIRDS.has(kind) ? "dot" : BIG.has(kind) ? "pile" : "swirl";
    job.item = this.ground.add(pee ? "puddle" : "poop", icon, x, pet.feetY, pet.scale, pet.id, LIFE[icon as keyof typeof LIFE]);
    pet.events.push("relieved");
    const covers = (BURIERS.has(kind) || KICKERS.has(kind)) && pet.has("dig");
    if (pee || !covers || Math.random() >= COVER_CHANCE) return this.finish(job);
    // quay lưng lại cục ị rồi bới
    pet.facing = x >= pet.centerX ? -1 : 1;
    pet.perform("dig");
    this.next(job, "cover");
  }

  private finish(job: Job): void {
    this.drop(job);
    const { pet } = job;
    pet.release(!job.pee && Math.random() < pet.zoomChance(ZOOMIES_AFTER) ? "zoomies" : "idle");
  }

  private drop(job: Job): void {
    this.jobs = this.jobs.filter((j) => j !== job);
  }

  /** V4: con đang đi tới sát chất thải thì có thể dừng lại né (chó thì ngửi). */
  private avoid(pets: readonly Pet[]): void {
    const waste = this.ground.waste;
    for (const pet of pets) {
      if (pet.engaged || (pet.state !== "walk" && pet.state !== "run")) continue;
      if (this.clock < (this.avoidUntil.get(pet.id) ?? 0)) continue;
      for (let i = 0; i < waste.length && i < 5; i++) {
        const it = waste[i];
        if (Math.abs(it.y - pet.feetY) > SAME_LEVEL) continue;
        const ahead = (it.x - pet.centerX) * pet.facing;
        if (ahead <= 0 || ahead > pet.width * AVOID_REACH) continue;
        this.avoidUntil.set(pet.id, this.clock + AVOID_COOLDOWN);
        if (DOGS.has(pet.config.kind) && Math.random() < SNIFF_CHANCE) pet.pause(1, false);
        else if (Math.random() < AVOID_CHANCE) {
          pet.pause(1, true);
          pet.say(this.effects, Math.random() < 0.5 ? "💢" : "…");
          pet.events.push("disgust");
        }
        break;
      }
    }
  }

  /** Mặt đỡ dưới chất thải đã đi (cửa sổ di chuyển hoặc đóng): chất thải mất luôn. */
  private checkSurfaces(): void {
    for (const it of [...this.ground.waste]) {
      if (Math.abs(floorBelow(it.x, it.y, this.stage.height) - it.y) > SAME_LEVEL) this.ground.remove(it);
    }
  }

  private surfaceAt(x: number, feet: number): boolean {
    if (x < 0 || x > this.stage.width) return false;
    return Math.abs(floorBelow(x, feet, this.stage.height) - feet) <= SAME_LEVEL;
  }
}
