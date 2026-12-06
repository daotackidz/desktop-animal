import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { BLOSSOM_FRAMES, BLOSSOM_H, BLOSSOM_VARIANTS, BLOSSOM_W, EVENT_PALETTE, PETAL_FRAMES, PETAL_H, PETAL_W } from "../art";
import { available, bake, clamp, contains, ImageArea, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const GROW = 2; // s nở / thu lại
const HOLD = 90; // s cành đứng yên
const MAX_PETALS = 12;
const CLICK_PETALS = 5;
const PETAL_FADE = 1.5;

/**
 * L2c: cành mai (miền Nam) hoặc đào (miền Bắc) mọc ở mép dưới, đứng yên 90 s rồi thu lại.
 * Cành đứng yên nên vùng vẽ giữ nguyên khóa (không vẽ lại); chỉ cánh hoa (pool 12) là động.
 */
export class BlossomScene implements EventScene {
  readonly id = "blossom";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly bw: number;
  private readonly bh: number;
  private readonly x: number;
  private readonly side: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private time = 0;
  private spawnIn = 2.5;
  private ending = false;
  /** Thời điểm bắt đầu thu lại; Infinity: chưa. */
  private retractAt = GROW + HOLD;
  private retractFor = GROW;
  private branch: ImageArea | null = null;
  private branchKey = "";
  private readonly petals = {
    x0: new Float32Array(MAX_PETALS),
    y: new Float32Array(MAX_PETALS),
    vy: new Float32Array(MAX_PETALS),
    ph: new Float32Array(MAX_PETALS),
    amp: new Float32Array(MAX_PETALS),
    fade: new Float32Array(MAX_PETALS).fill(-2), // -2: trống; -1: đang rơi; ≥ 0: đang mờ trên sàn
  };
  private count = 0;
  private sitter: Pet | null = null;
  private images: { branch: HTMLCanvasElement[]; petal: HTMLCanvasElement[] } | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.bw = BLOSSOM_W * s;
    this.bh = BLOSSOM_H * s;
    this.x = this.side > 0 ? Math.round(this.W * 0.03) : Math.round(this.W * 0.97 - this.bw);
    const palette = { ...EVENT_PALETTE, ...pick(BLOSSOM_VARIANTS) };
    this.images = { branch: BLOSSOM_FRAMES.map((f) => bake(f, s, palette)), petal: PETAL_FRAMES.map((f) => bake(f, s, palette)) };
    this.hitRects = [{ x: this.x, y: this.H - this.bh, width: this.bw, height: this.bh }];
    this.notice();
  }

  /** Một con rảnh ra ngồi dưới gốc cành; pet đang thức thêm tâm trạng vui. */
  private notice(): void {
    const { stage, speech } = this.host;
    const awake = this.host.pets().filter((p) => p.state !== "sleep" && p.state !== "lie");
    for (const p of awake) speech.react(p, "festive");
    const free = awake.filter((p) => available(p, stage));
    if (free.length === 0) return;
    const p = pick(free);
    p.engaged = true;
    this.sitter = p;
    p.walkTo(clamp(this.x + this.bw * (this.side > 0 ? 0.55 : 0.45), p.width / 2, this.W - p.width / 2));
    speech.react(p, null, "blossomSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    const images = this.images;
    if (!images) return;
    const retracting = this.time >= this.retractAt;
    if (!this.ending && !retracting && this.time >= GROW && (this.spawnIn -= dt) <= 0) {
      this.spawnIn = rand(6, 10);
      this.spawn(1);
    }
    if (this.sitter) {
      if (!this.sitter.engaged || !this.host.pets().includes(this.sitter)) this.sitter = null;
      else if (this.sitter.arrived) {
        this.sitter.perform(this.sitter.has("sit") ? "sit" : "idle");
        this.sitter.faceTo(this.x + this.bw / 2);
      }
    }
    this.stepPetals(dt);

    // 0..3 khi nở, 3..0 khi thu; tới hết GROW giây mỗi chiều
    const grow = retracting ? 1 - (this.time - this.retractAt) / this.retractFor : this.time / GROW;
    const frame = clamp(Math.floor(grow * 4), 0, 3);
    const rise = Math.round((1 - clamp(grow * 2, 0, 1)) * this.bh * 0.4);
    const y = this.H - this.bh + rise;
    const key = `bm|${frame}|${this.x}|${y}`;
    if (key !== this.branchKey) {
      this.branchKey = key;
      this.branch = new ImageArea({ x: this.x, y, width: this.bw, height: this.bh }, key, true, images.branch[frame]);
    }
    this.build(images);
    if (retracting && grow <= 0 && this.count === 0) this.done = true;
    if (retracting) this.hitRects = NO_RECTS;
  }

  /** Cánh mới rụng từ vùng tán cành. */
  private spawn(n: number): void {
    const p = this.petals;
    for (let i = 0, made = 0; i < MAX_PETALS && made < n; i++) {
      if (p.fade[i] !== -2) continue;
      p.x0[i] = this.x + this.bw * rand(0.2, 0.9);
      p.y[i] = this.H - this.bh * rand(0.55, 0.95);
      p.vy[i] = rand(22, 38) * (this.s / 2);
      p.ph[i] = rand(0, 6.28);
      p.amp[i] = rand(8, 22);
      p.fade[i] = -1;
      made++;
      this.count++;
    }
  }

  private stepPetals(dt: number): void {
    if (this.count === 0) return;
    const p = this.petals;
    const floor = this.H - 2;
    for (let i = 0; i < MAX_PETALS; i++) {
      if (p.fade[i] === -2) continue;
      if (p.fade[i] >= 0) {
        p.fade[i] += dt;
        if (p.fade[i] >= PETAL_FADE) {
          p.fade[i] = -2;
          this.count--;
        }
        continue;
      }
      p.y[i] += p.vy[i] * dt;
      p.ph[i] += 1.5 * dt;
      if (p.y[i] + PETAL_H * this.s >= floor) {
        p.y[i] = floor - PETAL_H * this.s;
        p.fade[i] = 0;
      }
    }
  }

  private build(images: NonNullable<BlossomScene["images"]>): void {
    const s = this.s;
    const out: SceneArea[] = [this.branch!];
    if (this.count > 0) {
      const p = this.petals;
      const w = PETAL_W * s;
      for (let i = 0; i < MAX_PETALS; i++) {
        if (p.fade[i] === -2) continue;
        const lying = p.fade[i] >= 0;
        const px = Math.round((p.x0[i] + p.amp[i] * Math.sin(p.ph[i])) / s) * s;
        const py = Math.round(p.y[i] / s) * s;
        const frame = lying ? 1 : Math.floor(p.ph[i] / 1.2) % 2;
        const lvl = lying ? Math.max(1, Math.ceil((1 - p.fade[i] / PETAL_FADE) * 4)) : 4;
        out.push(new ImageArea({ x: px, y: py, width: w, height: w }, `pt${i}|${frame}|${px}|${py}|${lvl}`, false, images.petal[frame], lvl));
      }
    }
    this.areas = out;
  }

  click(p: Point): boolean {
    if (this.ending || this.time < GROW || this.time >= this.retractAt) return false;
    if (!contains(this.hitRects[0], p)) return false;
    this.spawn(CLICK_PETALS);
    return true;
  }

  stop(): void {
    if (this.ending) return;
    this.ending = true;
    this.retractFor = 1;
    this.retractAt = Math.min(this.retractAt, Math.max(this.time, GROW));
    const p = this.petals;
    for (let i = 0; i < MAX_PETALS; i++) if (p.fade[i] === -1) p.fade[i] = 0;
    this.release();
  }

  private release(): void {
    if (this.sitter?.engaged) this.sitter.release("idle");
    this.sitter = null;
  }

  dispose(): void {
    this.release();
    this.images = null;
    this.branch = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
