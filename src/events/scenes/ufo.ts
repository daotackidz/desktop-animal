import type { Point, Rect } from "../../core/clickThrough";
import { floorBelow } from "../../core/platforms";
import type { Pet } from "../../pets/pet";
import { CALLS } from "../../pets/phrases";
import { UFO_FRAMES, UFO_H, UFO_W } from "../art";
import { available, bake, clamp, contains, pick, rand, type EventScene, type SceneArea, type SceneHost, type SceneOptions } from "../scene";
import { TRAITS } from "../traits";

const SPEED = 320; // px/s lúc bay vào, lượn, quay lại
const SPEED_OUT = 360;
const SPEED_FLEE = 800;
const SPEED_FAST = 1500; // kết thúc nhanh
const BEAM_TIME = 1.5;
const LIFT_TIME = 1.5;
const AWAY_TIME: [number, number] = [5, 8];
const LOWER_TIME = 1.2;
const DIZZY_TIME = 1.5;
const SHAKE_TIME = 0.3;
const FLASH_TIME = 0.6;
const LAND_WAIT = 3; // s chờ pet chạm đất
const GREET_TIME = 4.5;

type Phase = "in" | "beam" | "lift" | "out" | "away" | "back" | "lower" | "land" | "leave" | "shake" | "flee";
type Mode = "charge" | "flee" | "greet" | "rescued" | "run" | "wait" | "done";

/** Pet phụ đang bị scene giữ (engaged) để phản ứng. */
interface Bystander {
  pet: Pet;
  mode: Mode;
  x: number;
  t: number;
}

/** V1: UFO nhấc một pet lên, mang ra khỏi màn hình 5–8 s rồi thả lại; click UFO lúc chiếu tia thì cứu được pet. */
export class UfoScene implements EventScene {
  readonly id = "ufo";
  done = false;
  areas: readonly SceneArea[] = [];
  readonly hitRects: readonly Rect[];
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly w: number;
  private readonly h: number;
  private readonly uy: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly hit: Rect;
  private ux: number;
  private phase: Phase = "in";
  private t = 0;
  private time = 0;
  private flash = 0;
  private pet: Pet | null;
  private p0: Point = { x: 0, y: 0 };
  private grabY = 0;
  private floorY0 = 0;
  private origX: number;
  private landX = 0;
  private floorLand = 0;
  private awayFor = 0;
  private fleeDir: 1 | -1 = 1;
  private fleeSpeed = SPEED_FLEE;
  private by: Bystander[] = [];
  private images: HTMLCanvasElement[] | null;
  private jitter = 0;

  constructor(private readonly host: SceneHost, pet: Pet) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.w = UFO_W * s;
    this.h = UFO_H * s;
    this.uy = Math.round(this.H * 0.1);
    this.ux = this.dir > 0 ? -this.w : this.W + this.w;
    this.hit = { x: 0, y: this.uy, width: this.w, height: this.h };
    this.hitRects = [this.hit];
    this.images = UFO_FRAMES.map((f) => bake(f, s));
    this.pet = pet;
    this.origX = pet.centerX;
    pet.interrupt();
    pet.engaged = true;
    pet.perform("idle");
  }

  private get carry(): Point {
    return { x: this.ux, y: this.uy + this.h * 0.55 };
  }

  update(dt: number): void {
    this.time += dt;
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    this.jitter = 0;
    const images = this.images;
    if (!images) return;
    this.checkPet();
    this.stepPhase(dt);
    this.stepBystanders(dt);
    this.build(images);
  }

  /** Pet bị bắt mà bị người dùng kéo đi hoặc bị ẩn thì UFO bỏ cuộc, không đụng tới nó nữa. */
  private checkPet(): void {
    const pet = this.pet;
    if (!pet) return;
    const lifted = this.phase === "lift" || this.phase === "out" || this.phase === "away" || this.phase === "back" || this.phase === "lower";
    if (!this.host.pets().includes(pet) || (lifted ? !pet.abducted : pet.state === "drag")) {
      this.pet = null;
      this.giveUp();
      return;
    }
    pet.engaged = true;
  }

  private giveUp(): void {
    if (this.phase !== "flee" && this.phase !== "leave") this.startFlee(SPEED_FLEE);
  }

  private startFlee(speed: number): void {
    this.phase = "flee";
    this.fleeSpeed = speed;
    this.fleeDir = this.ux < this.W / 2 ? -1 : 1;
    this.t = 0;
  }

  private moveToward(x: number, dt: number, speed = SPEED): boolean {
    const dx = x - this.ux;
    const step = Math.min(Math.abs(dx), speed * dt);
    this.ux += Math.sign(dx) * step;
    return Math.abs(x - this.ux) < 1;
  }

  private offscreen(): boolean {
    return this.ux + this.w / 2 < 0 || this.ux - this.w / 2 > this.W;
  }

  private stepPhase(dt: number): void {
    const pet = this.pet;
    const { stage, speech, effects } = this.host;
    switch (this.phase) {
      case "in":
        if (pet && this.moveToward(pet.centerX, dt)) {
          this.phase = "beam";
          this.t = 0;
          this.floorY0 = pet.feetY;
          pet.faceTo(this.ux);
          this.watchers();
        }
        break;
      case "beam":
        if (!pet) return;
        this.moveToward(pet.centerX, dt, SPEED * 0.5);
        if (this.t >= BEAM_TIME) {
          this.phase = "lift";
          this.t = 0;
          this.p0 = { x: pet.centerX, y: pet.y + pet.height * 0.3 };
          pet.startDrag(this.p0);
          pet.abducted = true;
          pet.engaged = true;
          this.grabY = this.p0.y - pet.y;
          speech.react(pet, null, "ufoTaken", true);
        }
        break;
      case "lift": {
        if (!pet) return;
        const k = ease(this.t / LIFT_TIME);
        const c = this.carry;
        pet.dragTo({ x: this.p0.x + (c.x - this.p0.x) * k, y: this.p0.y + (c.y - this.p0.y) * k });
        if (this.t >= LIFT_TIME) {
          this.phase = "out";
          this.t = 0;
        }
        break;
      }
      case "out":
        this.ux += this.dir * SPEED_OUT * dt;
        pet?.dragTo(this.carry);
        if (this.offscreen()) {
          this.phase = "away";
          this.t = 0;
          this.awayFor = rand(...AWAY_TIME);
        }
        break;
      case "away":
        pet?.dragTo(this.carry);
        if (this.t >= this.awayFor) {
          this.phase = "back";
          this.t = 0;
          this.ux = this.dir > 0 ? -this.w : this.W + this.w;
          const margin = (pet?.width ?? 0) + this.w / 2;
          this.landX = clamp(this.origX + rand(-100, 100), margin, Math.max(margin, this.W - margin));
        }
        break;
      case "back":
        pet?.dragTo(this.carry);
        if (this.moveToward(this.landX, dt)) {
          this.phase = "lower";
          this.t = 0;
          this.floorLand = floorBelow(this.landX, this.uy + this.h + (pet?.height ?? 0) * 0.5, stage.height);
        }
        break;
      case "lower": {
        if (!pet) return;
        const c = this.carry;
        const hover = Math.max(20, pet.height * 0.4);
        const toY = this.floorLand - hover - pet.height + this.grabY;
        const k = ease(this.t / LOWER_TIME);
        pet.dragTo({ x: c.x, y: c.y + (toY - c.y) * k });
        if (this.t >= LOWER_TIME) {
          pet.abducted = false;
          pet.release("fall");
          this.phase = "land";
          this.t = 0;
        }
        break;
      }
      case "land":
        if (!pet) return;
        if (pet.state === "fall" && this.t < LAND_WAIT) return;
        pet.engaged = false;
        pet.perform(pet.has("dizzy") ? "dizzy" : "sit", DIZZY_TIME);
        speech.react(pet, "gift", "ufoBack", true);
        effects.stars(pet.centerX, pet.y, pet.width * 0.5, this.s, 1.6, 0, 5);
        this.pet = null;
        this.greet(pet);
        this.phase = "leave";
        this.fleeDir = this.ux < this.W / 2 ? -1 : 1;
        this.t = 0;
        break;
      case "leave":
        this.ux += this.fleeDir * SPEED_OUT * dt;
        if (this.offscreen() && this.t >= GREET_TIME) this.finish();
        break;
      case "shake":
        this.jitter = Math.floor(this.t * 40) % 2 === 0 ? 2 * this.s : -2 * this.s;
        if (this.t >= SHAKE_TIME) this.startFlee(SPEED_FLEE);
        break;
      case "flee":
        this.ux += this.fleeDir * this.fleeSpeed * dt;
        if (this.offscreen() && this.by.every((b) => b.mode === "done")) this.finish();
        break;
    }
  }

  private finish(): void {
    for (const b of this.by) if (b.pet.engaged) b.pet.release("idle");
    this.by = [];
    this.done = true;
  }

  /** Pet khác thấy UFO: con gan chạy tới sủa/phun lửa, con nhát chạy trốn, còn lại ngồi nhìn. */
  private watchers(): void {
    const target = this.pet;
    if (!target) return;
    const { stage, speech } = this.host;
    for (const p of this.host.pets()) {
      if (p === target || !available(p, stage)) continue;
      const brave = TRAITS[p.config.kind].brave;
      if (brave === 2) {
        p.engaged = true;
        const side = p.centerX < target.centerX ? -1 : 1;
        p.walkTo(target.centerX + side * target.width * 0.8, true);
        this.by.push({ pet: p, mode: "charge", x: target.centerX, t: 0 });
        speech.react(p, "festive", "ufoWatch");
      } else if (brave === 0) {
        p.engaged = true;
        const away = p.centerX < target.centerX ? Math.max(p.width / 2, p.centerX - 300) : Math.min(stage.width - p.width / 2, p.centerX + 300);
        p.walkTo(away, true);
        this.by.push({ pet: p, mode: "flee", x: away, t: 0 });
        speech.react(p, "scared", "ufoScared");
      } else {
        p.faceTo(target.centerX);
        p.perform("sit", 4);
        speech.react(p, "scared");
      }
    }
  }

  /** Pet được thả về: mọi con còn lại chạy tới chào. */
  private greet(back: Pet): void {
    let first = true;
    for (const b of this.by) {
      if (!b.pet.engaged) continue;
      const side = b.pet.centerX < back.centerX ? -1 : 1;
      b.pet.walkTo(back.centerX + side * back.width * (0.8 + Math.random() * 0.4), true);
      b.mode = "greet";
      b.t = 0;
      if (first) {
        this.host.speech.react(b.pet, "festive", "ufoGreet", true);
        first = false;
      }
    }
  }

  private stepBystanders(dt: number): void {
    const { effects } = this.host;
    for (const b of this.by) {
      if (b.mode === "done") continue;
      const p = b.pet;
      b.t += dt;
      if (!p.engaged || !this.host.pets().includes(p)) {
        b.mode = "done";
        continue;
      }
      if (b.mode === "charge" && p.arrived) {
        p.faceTo(b.x);
        p.say(effects, p.config.kind === "dragon" ? "{lửa}" : CALLS[p.config.kind]);
        b.mode = "wait";
      } else if (b.mode === "flee" && p.arrived) {
        p.perform("sit");
        b.mode = "wait";
      } else if (b.mode === "greet" && p.arrived) {
        const pet = this.host.pets().find((q) => Math.abs(q.centerX - this.landX) < q.width * 3);
        if (pet) p.faceTo(pet.centerX);
        p.perform("happy", 2.2);
        b.mode = "wait";
      } else if (b.mode === "rescued" && p.state !== "fall") {
        // pet được cứu: chạm đất xong thì chạy tới con trỏ
        p.walkTo(clamp(b.x, p.width / 2, this.W - p.width / 2), true);
        this.host.speech.react(p, "rescued", "ufoRescued", true);
        b.mode = "run";
      } else if (b.mode === "run" && p.arrived) {
        effects.heart(p.centerX, p.y, p.fxSize);
        p.perform("happy", 2.2);
        b.mode = "wait";
      }
    }
  }

  /** Cứu pet: UFO giật mình, thả pet xuống và bay vụt đi; pet chạy về phía con trỏ. */
  click(p: Point): boolean {
    if (this.done || !contains(this.hit, p)) return false;
    const pet = this.pet;
    if (!pet || (this.phase !== "beam" && this.phase !== "lift")) {
      this.flash = FLASH_TIME;
      return true;
    }
    const lifted = this.phase === "lift";
    pet.abducted = false;
    pet.release(lifted ? "fall" : "idle");
    pet.engaged = true;
    this.pet = null;
    this.by.push({ pet, mode: "rescued", x: p.x, t: 0 });
    this.phase = "shake";
    this.t = 0;
    return true;
  }

  private build(images: HTMLCanvasElement[]): void {
    const { s, w, h } = this;
    const beamOn = this.pet !== null && (this.phase === "beam" || this.phase === "lift" || this.phase === "lower");
    const frame = (this.flash > 0 ? Math.floor(this.time * 16) : Math.floor(this.time * 8)) % 4;
    const x = Math.round(this.ux - w / 2 + this.jitter);
    const y = this.uy;
    this.hit.x = x;
    let rect: Rect = { x, y, width: w, height: h };
    let beam: Beam | null = null;
    if (beamOn) {
      const bottom = this.phase === "lower" ? this.floorLand : this.floorY0;
      const top = y + 13 * s;
      const half = Math.max(20, 18 * s);
      beam = { cx: Math.round(this.ux), top, bottom, topHalf: 7 * s, bottomHalf: half, alt: Math.floor(this.time * 8) % 2 === 0 };
      rect = { x: Math.min(x, beam.cx - half), y, width: Math.max(w, 2 * half), height: Math.max(h, bottom - y) };
    }
    const key = `uf|${frame}|${x}|${y}|${beam ? `${beam.bottom}|${beam.alt ? 1 : 0}|${beam.cx}` : 0}`;
    this.areas = [new UfoArea(rect, key, images[frame], { x, y, width: w, height: h }, beam)];
  }

  stop(): void {
    if (this.phase === "flee" && this.fleeSpeed === SPEED_FAST) return;
    const pet = this.pet;
    if (pet) {
      this.pet = null;
      if (pet.abducted) {
        pet.abducted = false;
        if (pet.x < 0 || pet.x > this.W - pet.width) pet.dropAt(clamp(this.origX, pet.width, this.W - pet.width), this.host.stage);
        else pet.release("fall");
      } else pet.release("idle");
    }
    for (const b of this.by) if (b.pet.engaged) b.pet.release("idle");
    this.by = [];
    this.startFlee(SPEED_FAST);
  }

  dispose(): void {
    const pet = this.pet;
    if (pet?.abducted) {
      pet.abducted = false;
      pet.dropAt(clamp(this.origX, pet.width, this.W - pet.width), this.host.stage);
    } else if (pet?.engaged) pet.release("idle");
    this.pet = null;
    this.finish();
    this.images = null;
    this.areas = [];
  }
}

const ease = (k: number) => {
  const t = clamp(k, 0, 1);
  return t * t * (3 - 2 * t);
};

interface Beam {
  cx: number;
  top: number;
  bottom: number;
  topHalf: number;
  bottomHalf: number;
  alt: boolean;
}

class UfoArea implements SceneArea {
  readonly under = false;
  constructor(
    readonly rect: Rect,
    readonly key: string,
    private readonly img: HTMLCanvasElement,
    private readonly body: Rect,
    private readonly beam: Beam | null,
  ) {}
  draw(ctx: CanvasRenderingContext2D): void {
    const b = this.beam;
    if (b) {
      ctx.fillStyle = "rgba(255, 238, 150, 0.30)";
      ctx.beginPath();
      ctx.moveTo(b.cx - b.topHalf, b.top);
      ctx.lineTo(b.cx + b.topHalf, b.top);
      ctx.lineTo(b.cx + b.bottomHalf, b.bottom);
      ctx.lineTo(b.cx - b.bottomHalf, b.bottom);
      ctx.closePath();
      ctx.fill();
      // sọc sáng nhấp nháy
      ctx.fillStyle = b.alt ? "rgba(255, 255, 255, 0.22)" : "rgba(255, 220, 120, 0.16)";
      ctx.beginPath();
      const k = 0.45;
      ctx.moveTo(b.cx - b.topHalf * k, b.top);
      ctx.lineTo(b.cx + b.topHalf * k, b.top);
      ctx.lineTo(b.cx + b.bottomHalf * k, b.bottom);
      ctx.lineTo(b.cx - b.bottomHalf * k, b.bottom);
      ctx.closePath();
      ctx.fill();
    }
    ctx.drawImage(this.img, this.body.x, this.body.y, this.body.width, this.body.height);
  }
}

/** Chọn pet bị bắt rồi dựng scene; null nếu không có con nào dùng được. */
export function createUfo(host: SceneHost, opts: SceneOptions): UfoScene | null {
  const given = opts.pet && !opts.pet.busy && opts.pet.state !== "ride" ? opts.pet : null;
  const candidates = host.pets().filter((p) => available(p, host.stage));
  const pet = given ?? (candidates.length > 0 ? pick(candidates) : null);
  return pet ? new UfoScene(host, pet) : null;
}
