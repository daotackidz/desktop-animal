import type { Point, Rect } from "../../core/clickThrough";
import { GRAVITY } from "../../pets/pet";
import { Actors } from "../actors";
import { BUBBLE_FRAMES } from "../art";
import { CellGrid } from "../cells";
import { available, bake, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const POP_COLOR = "#bfe6ff";
const HIT = 6;
const REACT_EVERY = 4;
const DURATION = 20;

interface Bubble {
  x0: number;
  y: number;
  vy: number;
  ph: number;
  amp: number;
  size: number;
  delay: number;
  age: number;
  life: number;
  alive: boolean;
  hit: Rect;
}

/**
 * V6: 8–12 bong bóng xà phòng (3 cỡ, cache theo cỡ) trôi lên từ một điểm trên sàn trong ~20 s; pet nhảy chọc vỡ,
 * bấm cũng vỡ, vỡ thì tóe 4 hạt. Cùng bong bóng đơn của Z6 (`pets/play`) nhưng nhiều bóng; Z6 tạm nghỉ khi sự kiện này chạy.
 */
export class BubbleScene implements EventScene {
  readonly id = "bubbles";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private bubbles: Bubble[] = [];
  private images: HTMLCanvasElement[] | null;
  private readonly grid: CellGrid;
  private readonly actors = new Actors();
  private time = 0;
  private reactAt = 1.5;
  private hitsDirty = true;
  private fast = false;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.images = BUBBLE_FRAMES.map((f) => bake(f, s));
    this.grid = new CellGrid(host.stage, 12, "bb", (ctx, i, x, y) => {
      if (this.images) ctx.drawImage(this.images[this.bubbles[i].size], x, y);
    });
    const { width: W, height: H } = host.stage;
    const origin = rand(0.12 * W, 0.88 * W);
    const n = Math.round(rand(8, 12));
    for (let i = 0; i < n; i++) {
      const size = Math.floor(Math.random() * 3);
      const d = BUBBLE_FRAMES[size].length * s;
      this.bubbles.push({
        x0: origin + rand(-50, 50),
        y: H - d - rand(0, 20),
        vy: rand(35, 70),
        ph: rand(0, 6.28),
        amp: rand(8, 20),
        size,
        delay: (i * DURATION * 0.4) / n + rand(0, 1),
        age: 0,
        life: rand(8, 16),
        alive: false,
        hit: { x: 0, y: 0, width: d + 2 * HIT, height: d + 2 * HIT },
      });
    }
    const talkers = host.pets().filter((p) => p.canTalk && p.state !== "sleep" && p.state !== "lie");
    if (talkers.length > 0) host.speech.react(pick(talkers), null, "bubbleSeen", true);
  }

  private diameter(b: Bubble): number {
    return BUBBLE_FRAMES[b.size].length * this.s;
  }

  update(dt: number): void {
    this.time += dt;
    const s = this.s;
    this.actors.step(dt, this.host.pets());
    this.grid.begin();
    let left = 0;
    this.bubbles.forEach((b, i) => {
      if (b.age < 0) return;
      if (this.fast && !b.alive) {
        b.age = -1;
        return;
      }
      if (!b.alive) {
        left++;
        if ((b.delay -= dt) > 0) return;
        b.alive = true;
        this.hitsDirty = true;
      }
      left++;
      b.age += dt;
      b.y -= b.vy * dt;
      b.ph += 1.3 * dt;
      const d = this.diameter(b);
      if (b.age >= b.life || b.y + d < 0 || this.fast) {
        this.pop(b, true);
        return;
      }
      const x = Math.round((b.x0 + b.amp * Math.sin(b.ph)) / s) * s;
      const y = Math.round(b.y / s) * s;
      b.hit.x = x - HIT;
      b.hit.y = y - HIT;
      this.grid.add(i, x, y, d, d, b.size + 1);
    });
    this.touch();
    const out: SceneArea[] = [];
    this.grid.build(out);
    this.areas = out;
    if (this.hitsDirty) {
      this.hitsDirty = false;
      const live = this.bubbles.filter((b) => b.alive && b.age >= 0);
      this.hitRects = live.length === 0 ? NO_RECTS : live.map((b) => b.hit);
    }
    if (!this.fast && this.time >= this.reactAt) {
      this.reactAt = this.time + REACT_EVERY;
      this.react();
    }
    if (left === 0) this.done = true;
  }

  /** Pet đang bay/rơi mà chạm bong bóng thì làm vỡ. */
  private touch(): void {
    for (const p of this.host.pets()) {
      if (p.state !== "fall" && p.state !== "fly") continue;
      const r = p.visibleBounds;
      const hit = this.bubbles.find((b) => b.alive && b.age >= 0 && r.x < b.hit.x + b.hit.width - HIT && b.hit.x + HIT < r.x + r.width && r.y < b.hit.y + b.hit.height - HIT && b.hit.y + HIT < r.y + r.height);
      if (hit) this.pop(hit, false);
    }
  }

  /** Vỡ: bóng biến mất, tóe 4 hạt; `quiet` là hết đời tự vỡ, không nói gì. */
  private pop(b: Bubble, quiet: boolean): void {
    if (b.age < 0) return;
    const d = this.diameter(b);
    this.host.effects.dust(b.hit.x + HIT + d / 2, b.hit.y + HIT + d / 2, 4, 0, POP_COLOR);
    b.age = -1;
    b.alive = false;
    this.hitsDirty = true;
    if (quiet) return;
    const talkers = this.host.pets().filter((p) => p.canTalk && p.state !== "sleep" && p.state !== "lie");
    if (talkers.length > 0) this.host.speech.react(pick(talkers), null, "bubblePop");
  }

  /** Một pet rảnh chạy tới dưới một bong bóng thấp rồi nhảy lên chọc. */
  private react(): void {
    const { stage } = this.host;
    const floor = stage.height;
    for (const p of this.host.pets()) {
      if (!available(p, stage) || this.actors.has(p)) continue;
      const low = this.bubbles.filter((b) => b.alive && b.age >= 0 && floor - (b.y + this.diameter(b) / 2) < p.height * 2.4);
      if (low.length === 0) continue;
      const b = pick(low);
      const x = Math.min(stage.width - p.width / 2, Math.max(p.width / 2, b.x0));
      this.actors.go(p, x, p.config.kind === "dog", 1.5, (q) => {
        if (!b.alive || b.age < 0) return;
        const rise = floor - (b.y + this.diameter(b) / 2) - q.height * 0.7;
        q.leap(0, -Math.sqrt(2 * GRAVITY * Math.max(20, rise + 10)));
      });
      return;
    }
  }

  click(p: Point): boolean {
    const b = this.bubbles.find((q) => q.alive && q.age >= 0 && contains(q.hit, p));
    if (!b) return false;
    this.pop(b, false);
    return true;
  }

  stop(): void {
    this.fast = true;
  }

  dispose(): void {
    this.actors.release();
    this.bubbles = [];
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
