import type { Point, Rect } from "../../core/clickThrough";
import { Actors } from "../actors";
import { CLOUD_FRAMES, CLOUD_H, CLOUD_W } from "../art";
import { CellGrid } from "../cells";
import { available, bake, contains, ImageArea, NO_RECTS, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";
import { TRAITS } from "../traits";
import { RainbowScene } from "./rainbow";

const MAX_DROPS = 60;
const FALL = 600; // px/s
const RATE = 14; // giọt/s mỗi đám mây
const SQUEEZE = 3; // s mưa dày gấp đôi sau khi bấm mây
const SPLASH = 0.18; // s
const FADE = 1; // s mây tan
const AFTER_RAIN = 0.4; // xác suất nối sang cầu vồng
const DROP = "#6fb1ea";
const REACT_EVERY = 5;

interface Cloud {
  x: number;
  y: number;
  speed: number;
  variant: number;
  squeeze: number;
  /** Giây mây đã tan; < 0 là chưa tan. */
  fade: number;
  acc: number;
  hit: Rect;
}

/**
 * W1: 2–3 đám mây trôi vào, mưa chỉ rơi dưới mây (hạt gom theo ô lưới nên chỉ vùng dưới mây bẩn), tối đa 60 giọt.
 * Bấm mây: mưa dày gấp đôi 3 s rồi mây tan. Sau mưa 40% nối sang cầu vồng.
 */
export class RainScene implements EventScene {
  readonly id = "rain";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly cw: number;
  private readonly ch: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private clouds: Cloud[] = [];
  private images: HTMLCanvasElement[] | null;
  private readonly dx = new Float32Array(MAX_DROPS);
  private readonly dy = new Float32Array(MAX_DROPS);
  /** 0 trống, 1 đang rơi, 2 đang tóe. */
  private readonly state = new Uint8Array(MAX_DROPS);
  private readonly splash = new Float32Array(MAX_DROPS);
  private readonly grid: CellGrid;
  private readonly actors = new Actors();
  private readonly duration = rand(30, 50);
  private time = 0;
  private reactAt = 1.5;
  private fast = false;
  private next: RainbowScene | null = null;
  private ended = false;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.cw = CLOUD_W * s;
    this.ch = CLOUD_H * s;
    this.images = CLOUD_FRAMES.map((f) => bake(f, s));
    this.grid = new CellGrid(host.stage, MAX_DROPS, "rn", (ctx, i, x, y) => this.drawDrop(ctx, i, x, y));
    const n = Math.round(rand(2, 3));
    const speed = rand(10, 20);
    for (let i = 0; i < n; i++) {
      const y = Math.round(this.H * rand(0.05, 0.15));
      this.clouds.push({
        x: this.dir > 0 ? -this.cw * (0.6 + i * 1.3) : this.W - this.cw * 0.4 + this.cw * i * 1.3,
        y,
        speed: speed * rand(0.9, 1.1),
        variant: i % 2,
        squeeze: 0,
        fade: -1,
        acc: 0,
        hit: { x: 0, y, width: this.cw, height: this.ch },
      });
    }
    this.hitRects = this.clouds.map((c) => c.hit);
  }

  private drawDrop(ctx: CanvasRenderingContext2D, i: number, x: number, y: number): void {
    const s = this.s;
    ctx.fillStyle = DROP;
    if (this.state[i] === 1) ctx.fillRect(x, y, s, 4 * s);
    else {
      ctx.fillRect(x, y, s, s);
      ctx.fillRect(x + 4 * s, y, s, s);
    }
  }

  /** Đoạn x của đám mây đang trong màn hình; null nếu chưa vào hoặc đã tan. */
  private span(c: Cloud): [number, number] | null {
    if (c.fade >= 0) return null;
    const l = Math.max(0, c.x + 4 * this.s);
    const r = Math.min(this.W, c.x + this.cw - 4 * this.s);
    return r - l > this.s * 6 ? [l, r] : null;
  }

  update(dt: number): void {
    this.time += dt;
    const raining = !this.fast && this.time < this.duration;
    this.stepClouds(dt, raining);
    this.stepDrops(dt);
    this.actors.step(dt, this.host.pets());
    if (raining && this.time >= this.reactAt) {
      this.reactAt = this.time + REACT_EVERY;
      this.react();
    }
    if (!this.next) this.build();
    if (!this.ended && !raining && this.clouds.length === 0 && this.state.every((v) => v === 0)) {
      this.ended = true;
      if (!this.fast && Math.random() < AFTER_RAIN) this.next = new RainbowScene(this.host);
      else this.done = true;
    }
    if (this.next) {
      this.next.update(dt);
      this.areas = this.next.areas;
      if (this.next.done) this.done = true;
    }
  }

  private stepClouds(dt: number, raining: boolean): void {
    let changed = false;
    for (const c of this.clouds) {
      c.x += this.dir * c.speed * (raining ? 1 : 10) * dt;
      c.hit.x = Math.round(c.x / this.s) * this.s;
      if (c.squeeze > 0) {
        c.squeeze -= dt;
        if (c.squeeze <= 0) {
          c.fade = 0;
          changed = true;
        }
      } else if (c.fade >= 0) c.fade += dt;
      const sp = this.span(c);
      if (!sp || !raining && c.squeeze <= 0) continue;
      c.acc = Math.min(2, c.acc + RATE * (c.squeeze > 0 ? 2 : 1) * dt);
      for (; c.acc >= 1; c.acc--) {
        const i = this.state.indexOf(0);
        if (i < 0) break;
        this.state[i] = 1;
        this.dx[i] = Math.round(rand(sp[0], sp[1]) / this.s) * this.s;
        this.dy[i] = c.y + this.ch * 0.9;
      }
    }
    const before = this.clouds.length;
    this.clouds = this.clouds.filter((c) => c.fade < FADE && (this.dir > 0 ? c.x < this.W + 4 : c.x + this.cw > -4));
    if (changed || this.clouds.length !== before) this.hitRects = this.clouds.filter((c) => c.fade < 0).map((c) => c.hit);
  }

  private stepDrops(dt: number): void {
    const floor = this.H - 2;
    const s = this.s;
    for (let i = 0; i < MAX_DROPS; i++) {
      if (this.state[i] === 1) {
        this.dy[i] += FALL * dt;
        if (this.dy[i] + 4 * s >= floor) {
          this.dy[i] = floor - s;
          this.state[i] = 2;
          this.splash[i] = 0;
        }
      } else if (this.state[i] === 2 && (this.splash[i] += dt) >= SPLASH) this.state[i] = 0;
    }
  }

  private build(): void {
    const s = this.s;
    const images = this.images;
    const out: SceneArea[] = [];
    if (images) {
      for (const c of this.clouds) {
        const x = Math.round(c.x / s) * s;
        const lvl = c.fade < 0 ? 4 : Math.max(1, Math.ceil((1 - c.fade / FADE) * 4));
        out.push(new ImageArea({ x, y: c.y, width: this.cw, height: this.ch }, `cl${c.variant}|${x}|${c.y}|${lvl}`, false, images[c.variant], lvl));
      }
    }
    this.grid.begin();
    for (let i = 0; i < MAX_DROPS; i++) {
      const st = this.state[i];
      if (st === 0) continue;
      const x = Math.round(this.dx[i] / s) * s;
      const y = Math.round(this.dy[i] / s) * s;
      if (st === 1) this.grid.add(i, x, y, s, 4 * s, 1);
      else this.grid.add(i, x - 2 * s, y, 5 * s, s, 2);
    }
    this.grid.build(out);
    this.areas = out;
  }

  /** Đoạn x đang có mưa. */
  private rainSpans(): [number, number][] {
    const out: [number, number][] = [];
    for (const c of this.clouds) {
      const sp = this.span(c);
      if (sp) out.push(sp);
    }
    return out;
  }

  private react(): void {
    const { stage, speech } = this.host;
    const spans = this.rainSpans();
    if (spans.length === 0) return;
    for (const p of this.host.pets()) {
      if (!available(p, stage) || this.actors.has(p)) continue;
      const trait = TRAITS[p.config.kind].rain;
      if (trait === 0) continue;
      const m = p.width * 0.6;
      const under = spans.find(([l, r]) => p.centerX > l - m && p.centerX < r + m);
      if (trait > 0) {
        const [l, r] = under ?? spans.reduce((a, b) => (Math.abs((b[0] + b[1]) / 2 - p.centerX) < Math.abs((a[0] + a[1]) / 2 - p.centerX) ? b : a));
        const x = under ? p.centerX : (l + r) / 2;
        this.actors.go(p, x, true, 5, (q) => q.perform(q.has("play") ? "play" : "happy"));
        speech.react(p, "festive", "rainLove");
      } else if (under) {
        this.actors.go(p, this.shelter(p.centerX, spans, m), true, 6, (q) => q.perform("sit"));
        speech.react(p, "wet", "rainHate");
      }
    }
  }

  /** x gần nhất nằm ngoài mọi vùng mưa (cách lề `m`), trong màn hình. */
  private shelter(from: number, spans: [number, number][], m: number): number {
    let x = from;
    for (let k = 0; k < spans.length + 1; k++) {
      const hit = spans.find(([l, r]) => x > l - m && x < r + m);
      if (!hit) break;
      x = x - (hit[0] - m) < hit[1] + m - x ? hit[0] - m : hit[1] + m;
    }
    return Math.min(this.W - m, Math.max(m, x));
  }

  click(p: Point): boolean {
    if (this.next || this.fast) return false;
    const c = this.clouds.find((q) => q.fade < 0 && q.squeeze <= 0 && contains(q.hit, p));
    if (!c) return false;
    c.squeeze = SQUEEZE;
    return true;
  }

  stop(): void {
    this.fast = true;
    this.next?.stop();
    this.hitRects = NO_RECTS;
    for (const c of this.clouds) c.fade = Math.max(c.fade, 0);
    this.state.fill(0);
  }

  dispose(): void {
    this.actors.release();
    this.next?.dispose();
    this.next = null;
    this.images = null;
    this.clouds = [];
    this.state.fill(0);
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
