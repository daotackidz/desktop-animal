import type { Point, Rect } from "../../core/clickThrough";
import type { Stage } from "../../core/stage";
import { GRAVITY } from "../../pets/pet";
import { SNOWFLAKE_1, SNOWFLAKE_3, SNOWFLAKE_5 } from "../art";
import { available, bake, NO_RECTS, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";
import { TRAITS } from "../traits";

const CELL = 128;
const FADE = 1; // s mờ đi sau khi chạm sàn
const SIZES = [1, 3, 5];
/** px/s theo cỡ bông (to rơi chậm hơn). */
const SPEED = [130, 110, 90];
const RAMP = 10;
const MAX_FLAKES = 80;

/**
 * Bông tuyết dùng pool mảng cố định, tối đa `max` bông; vẽ gom theo ô lưới 128 px,
 * chỉ ô có bông đổi mới bẩn. Không cấp phát khi đang chạy trừ các vùng vẽ tạm mỗi frame.
 */
export class SnowField {
  private readonly x0: Float32Array;
  private readonly y: Float32Array;
  private readonly vy: Float32Array;
  private readonly ph: Float32Array;
  private readonly amp: Float32Array;
  private readonly freq: Float32Array;
  private readonly fade: Float32Array;
  private readonly size: Uint8Array;
  private readonly alive: Uint8Array;
  private readonly dx: Float32Array;
  private readonly dy: Float32Array;
  private readonly cellOf: Int16Array;
  private readonly lvl: Uint8Array;
  private hash = new Int32Array(0);
  private box = new Float32Array(0);
  private images: HTMLCanvasElement[] | null;
  /** Số bông đang sống (cả bông đang mờ trên sàn). */
  count = 0;

  constructor(private readonly stage: Stage, private readonly scale: number, readonly max: number, private readonly tag: string) {
    const n = max;
    this.x0 = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.ph = new Float32Array(n);
    this.amp = new Float32Array(n);
    this.freq = new Float32Array(n);
    this.fade = new Float32Array(n);
    this.size = new Uint8Array(n);
    this.alive = new Uint8Array(n);
    this.dx = new Float32Array(n);
    this.dy = new Float32Array(n);
    this.cellOf = new Int16Array(n);
    this.lvl = new Uint8Array(n);
    this.images = [SNOWFLAKE_1, SNOWFLAKE_3, SNOWFLAKE_5].map((f) => bake(f, scale));
  }

  private spawn(i: number): void {
    const s = Math.floor(Math.random() * 3);
    this.size[i] = s;
    this.x0[i] = rand(0, this.stage.width);
    this.y[i] = -SIZES[s] * this.scale;
    this.vy[i] = SPEED[s] * rand(0.85, 1.15);
    this.ph[i] = rand(0, 6.28);
    this.amp[i] = rand(8, 28);
    this.freq[i] = rand(1, 2);
    this.fade[i] = -1;
    this.alive[i] = 1;
  }

  /** `density` 0..1: tỉ lệ số bông tối đa được giữ trên màn hình. */
  update(dt: number, density: number): void {
    const floor = this.stage.height - 2;
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      if (this.fade[i] >= 0) {
        this.fade[i] += dt;
        if (this.fade[i] >= FADE) {
          this.alive[i] = 0;
          continue;
        }
      } else {
        this.y[i] += this.vy[i] * dt;
        this.ph[i] += this.freq[i] * dt;
        const h = SIZES[this.size[i]] * this.scale;
        if (this.y[i] + h >= floor) {
          this.y[i] = floor - h;
          this.fade[i] = 0;
        }
      }
      alive++;
    }
    const want = Math.round(this.max * density);
    for (let i = 0, spawned = 0; i < this.max && alive < want && spawned < 2; i++) {
      if (this.alive[i]) continue;
      this.spawn(i);
      alive++;
      spawned++;
    }
    this.count = alive;
  }

  /** Kết thúc nhanh: mọi bông còn đang rơi mờ đi ngay. */
  fadeAll(): void {
    for (let i = 0; i < this.max; i++) if (this.alive[i] && this.fade[i] < 0) this.fade[i] = 0;
  }

  /** Vùng vẽ theo ô lưới; chỉ ô có bông. */
  areas(out: SceneArea[]): void {
    const s = this.scale;
    const cols = Math.ceil(this.stage.width / CELL);
    const cells = cols * Math.ceil(this.stage.height / CELL);
    if (this.hash.length < cells) {
      this.hash = new Int32Array(cells);
      this.box = new Float32Array(cells * 4);
    }
    this.hash.fill(0, 0, cells);
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      const px = Math.round((this.x0[i] + this.amp[i] * Math.sin(this.ph[i])) / s) * s;
      const py = Math.round(this.y[i] / s) * s;
      const w = SIZES[this.size[i]] * s;
      const lvl = this.fade[i] < 0 ? 4 : Math.max(1, Math.ceil((1 - this.fade[i] / FADE) * 4));
      const col = Math.min(cols - 1, Math.max(0, Math.floor(px / CELL)));
      const c = Math.min(cells - 1, Math.max(0, Math.floor(py / CELL))) * cols + col;
      this.dx[i] = px;
      this.dy[i] = py;
      this.lvl[i] = lvl;
      this.cellOf[i] = c;
      const b = c * 4;
      if (this.hash[c] === 0) {
        this.box[b] = px;
        this.box[b + 1] = py;
        this.box[b + 2] = px + w;
        this.box[b + 3] = py + w;
      } else {
        this.box[b] = Math.min(this.box[b], px);
        this.box[b + 1] = Math.min(this.box[b + 1], py);
        this.box[b + 2] = Math.max(this.box[b + 2], px + w);
        this.box[b + 3] = Math.max(this.box[b + 3], py + w);
      }
      this.hash[c] = (Math.imul(this.hash[c] | 1, 31) + px * 7 + py * 13 + lvl * 5 + this.size[i] * 3) | 0;
    }
    for (let c = 0; c < cells; c++) {
      if (this.hash[c] === 0) continue;
      const b = c * 4;
      const rect: Rect = { x: this.box[b], y: this.box[b + 1], width: this.box[b + 2] - this.box[b], height: this.box[b + 3] - this.box[b + 1] };
      out.push(new CellArea(this, c, rect, `sn${this.tag}|${c}|${this.hash[c]}`));
    }
  }

  drawCell(ctx: CanvasRenderingContext2D, c: number): void {
    const images = this.images;
    if (!images) return;
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i] || this.cellOf[i] !== c) continue;
      ctx.globalAlpha = this.lvl[i] / 4;
      ctx.drawImage(images[this.size[i]], this.dx[i], this.dy[i]);
    }
    ctx.globalAlpha = 1;
  }

  dispose(): void {
    this.images = null;
    this.alive.fill(0);
    this.count = 0;
  }
}

class CellArea implements SceneArea {
  readonly under = false;
  constructor(private readonly field: SnowField, private readonly cell: number, readonly rect: Rect, readonly key: string) {}
  draw(ctx: CanvasRenderingContext2D): void {
    this.field.drawCell(ctx, this.cell);
  }
}

/** W3: tuyết rơi 45–75 s, 10 s đầu dày dần, 10 s cuối thưa dần; pet phản ứng theo loài. */
export class SnowScene implements EventScene {
  readonly id = "snow";
  done = false;
  areas: readonly SceneArea[] = [];
  readonly hitRects = NO_RECTS;
  private readonly field: SnowField;
  private readonly duration = rand(45, 75);
  private time = 0;
  private reacted = 0;
  private fast = false;

  constructor(private readonly host: SceneHost) {
    this.field = new SnowField(host.stage, host.scale, MAX_FLAKES, "w");
  }

  update(dt: number): void {
    this.time += dt;
    const left = this.duration - this.time;
    const density = this.fast ? 0 : Math.min(1, this.time / RAMP) * (left < RAMP ? Math.max(0, left / RAMP) : 1);
    this.field.update(dt, density);
    // lần phản ứng thứ hai giữa sự kiện
    if (!this.fast && ((this.reacted === 0 && this.time > 1) || (this.reacted === 1 && this.time > this.duration / 2))) {
      this.reacted++;
      this.react();
    }
    const out: SceneArea[] = [];
    this.field.areas(out);
    this.areas = out;
    if (this.field.count === 0 && (this.fast || left <= 0)) this.done = true;
  }

  private react(): void {
    const { stage, speech } = this.host;
    for (const p of this.host.pets()) {
      if (!available(p, stage)) continue;
      const snow = TRAITS[p.config.kind].snow;
      if (snow >= 2) {
        p.act("zoomies");
        speech.react(p, "festive", "snowLove");
      } else if (snow === 1) {
        if (p.config.kind === "cat") p.leap(rand(-40, 40), -Math.sqrt(2 * GRAVITY * p.height * 0.6));
        else p.perform("happy", 2.2);
        speech.react(p, "festive", "snowLove");
      } else if (snow < 0) {
        p.perform("sit", 4);
        speech.react(p, "wet", "snowHate");
      }
    }
  }

  click(_p: Point): boolean {
    return false;
  }

  stop(): void {
    this.fast = true;
    this.field.fadeAll();
  }

  dispose(): void {
    this.field.dispose();
    this.areas = [];
    this.done = true;
  }
}
