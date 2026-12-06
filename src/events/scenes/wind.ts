import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { EVENT_PALETTE, LEAF_FRAMES, LEAF_VARIANTS } from "../art";
import { CellGrid } from "../cells";
import { available, awake, bake, clamp, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const COUNT = 14;
const PAPER: readonly (readonly string[])[] = [["kkkk", "kwwk", "kkkk"], [".kkk", "kwwk", "kkk."]];
const LIGHT = new Set(["bird", "hamster"]);
const PUSH_SPEED = 200; // px/s khi bị gió đẩy

/** W7: 8–10 s gió thổi lá và giấy bay ngang; pet nhẹ (bird, hamster) bị đẩy trượt 30–60 px và kêu "Ui gió!". Không có vật thể bấm. */
export class WindScene implements EventScene {
  readonly id = "wind";
  done = false;
  areas: readonly SceneArea[] = [];
  readonly hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly dur = rand(8, 10);
  private readonly px = new Float32Array(COUNT);
  private readonly y0 = new Float32Array(COUNT);
  private readonly vx = new Float32Array(COUNT);
  private readonly ph = new Float32Array(COUNT);
  private readonly age = new Float32Array(COUNT);
  private readonly delay = new Float32Array(COUNT);
  private readonly kind = new Uint8Array(COUNT);
  private readonly live = new Uint8Array(COUNT);
  private readonly grid: CellGrid;
  private readonly push = new Map<Pet, number>();
  private gusts = [1.5, 4.5, 7];
  private time = 0;
  private images: HTMLCanvasElement[][] | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    const H = host.stage.height;
    // 3 màu lá + giấy; mỗi loại 2 frame lật mặt
    this.images = [
      ...LEAF_VARIANTS.map((v) => LEAF_FRAMES.map((f) => bake(f, s, { ...EVENT_PALETTE, ...v }))),
      PAPER.map((f) => bake(f, s)),
    ];
    this.grid = new CellGrid(host.stage, COUNT, "wd", (ctx, i, x, y) => ctx.drawImage(this.images![this.kind[i]][Math.floor(this.ph[i] * 1.2) % 2], x, y));
    for (let i = 0; i < COUNT; i++) {
      this.px[i] = this.dir > 0 ? -6 * s : this.W + 6 * s;
      this.y0[i] = rand(H * 0.3, H * 0.92);
      this.vx[i] = this.dir * rand(350, 520);
      this.ph[i] = rand(0, 6.28);
      this.kind[i] = Math.floor(Math.random() * this.images.length);
      this.delay[i] = rand(0, this.dur - 3);
      this.live[i] = 1;
    }
    const talkers = awake(host.pets());
    if (talkers.length > 0) host.speech.react(pick(talkers), null, "windSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    const images = this.images;
    if (!images) return;
    const s = this.s;
    this.grid.begin();
    let alive = 0;
    for (let i = 0; i < COUNT; i++) {
      if (!this.live[i]) continue;
      alive++;
      if (this.delay[i] > 0) {
        this.delay[i] -= dt;
        continue;
      }
      this.age[i] += dt;
      this.px[i] += this.vx[i] * dt;
      this.ph[i] += 6 * dt;
      if (this.dir > 0 ? this.px[i] > this.W : this.px[i] < -8 * s) {
        this.live[i] = 0;
        continue;
      }
      const y = this.y0[i] + 8 * s * Math.sin(this.ph[i] * 0.7) + 25 * this.age[i];
      this.grid.add(i, Math.round(this.px[i] / s) * s, Math.round(y / s) * s, 5 * s, 5 * s, Math.floor(this.ph[i] * 1.2) % 2);
    }
    const out: SceneArea[] = [];
    this.grid.build(out);
    this.areas = out;
    this.gust();
    this.stepPush(dt);
    if (alive === 0 && this.time >= this.dur) this.done = true;
  }

  /** Mỗi đợt gió: pet nhẹ trên sàn bị đẩy 30–60 px theo chiều gió. */
  private gust(): void {
    if (this.gusts.length === 0 || this.time < this.gusts[0]) return;
    const first = this.gusts.length === 3;
    this.gusts.shift();
    const { speech, stage } = this.host;
    for (const p of this.host.pets()) {
      if (!LIGHT.has(p.config.kind) || !available(p, stage)) continue;
      this.push.set(p, (this.push.get(p) ?? 0) + rand(30, 60));
      if (first) speech.react(p, null, "windGust", true);
    }
  }

  private stepPush(dt: number): void {
    for (const [p, left] of this.push) {
      if (!this.host.pets().includes(p) || p.engaged) {
        this.push.delete(p);
        continue;
      }
      const step = Math.min(left, PUSH_SPEED * dt);
      p.x = clamp(p.x + this.dir * step, 0, Math.max(0, this.W - p.width));
      if (left - step <= 0) this.push.delete(p);
      else this.push.set(p, left - step);
    }
  }

  click(_p: Point): boolean {
    return false;
  }

  stop(): void {
    this.done = true;
  }

  dispose(): void {
    this.push.clear();
    this.images = null;
    this.areas = [];
    this.done = true;
  }
}
