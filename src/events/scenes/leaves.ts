import type { Point, Rect } from "../../core/clickThrough";
import { Actors } from "../actors";
import { EVENT_PALETTE, LEAF_FRAMES, LEAF_SIZE, LEAF_VARIANTS } from "../art";
import { CellGrid } from "../cells";
import { available, bake, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const REST = 3; // s nằm trên sàn
const FADE = 1;
const SPIN = 1.2; // s xoay bay lên khi bấm
const SPIN_RISE = 200; // px/s
const HIT = 10; // px nới thêm quanh lá cho dễ bấm

/** 0 chờ, 1 rơi, 2 xoay, 3 nằm, 4 mờ dần, 5 hết. */
const WAIT = 0, AIR = 1, SPINNING = 2, LANDED = 3, FADING = 4, DEAD = 5;

interface Leaf {
  x0: number;
  y: number;
  vy: number;
  ph: number;
  amp: number;
  variant: number;
  state: number;
  t: number;
  delay: number;
  hit: Rect;
}

/** W4: 10–15 lá 3 màu rơi lắc lư, lật mặt, trong ~25 s; nằm 3 s rồi mờ; bấm lá thì xoay bay lên rồi rơi lại. */
export class LeavesScene implements EventScene {
  readonly id = "leaves";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly size: number;
  private leaves: Leaf[] = [];
  private images: HTMLCanvasElement[] | null;
  private readonly grid: CellGrid;
  private readonly actors = new Actors();
  private readonly lvl = new Uint8Array(16);
  private readonly img = new Uint8Array(16);
  private time = 0;
  private reactAt = 3;
  private hitsDirty = true;
  private fast = false;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.size = LEAF_SIZE * s;
    // ảnh i = màu * 2 + mặt lật
    this.images = LEAF_VARIANTS.flatMap((v) => LEAF_FRAMES.map((f) => bake(f, s, { ...EVENT_PALETTE, ...v })));
    this.grid = new CellGrid(host.stage, 16, "lf", (ctx, i, x, y) => {
      ctx.globalAlpha = this.lvl[i] / 4;
      if (this.images) ctx.drawImage(this.images[this.img[i]], x, y);
    });
    const { width: W, height: H } = host.stage;
    const n = Math.round(rand(10, 15));
    for (let i = 0; i < n; i++) {
      this.leaves.push({
        x0: rand(0.05 * W, 0.95 * W),
        y: -this.size,
        vy: H / rand(12, 16),
        ph: rand(0, 6.28),
        amp: rand(14, 36),
        variant: Math.floor(Math.random() * LEAF_VARIANTS.length),
        state: WAIT,
        t: 0,
        delay: rand(0, 8),
        hit: { x: 0, y: 0, width: this.size + 2 * HIT, height: this.size + 2 * HIT },
      });
    }
    const talkers = host.pets().filter((p) => p.canTalk && p.state !== "sleep" && p.state !== "lie");
    if (talkers.length > 0) host.speech.react(pick(talkers), null, "leafSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    const s = this.s;
    const floor = this.host.stage.height - 2 - this.size;
    this.actors.step(dt, this.host.pets());
    this.grid.begin();
    let alive = 0;
    this.leaves.forEach((l, i) => {
      if (l.state === DEAD) return;
      alive++;
      l.t += dt;
      if (l.state === WAIT) {
        if (!this.fast && (l.delay -= dt) <= 0) this.set(l, AIR);
        else if (this.fast) this.set(l, DEAD);
        return;
      }
      if (l.state === AIR) {
        l.y += l.vy * dt;
        l.ph += 1.6 * dt;
        if (l.y >= floor) {
          l.y = floor;
          this.set(l, LANDED);
        }
      } else if (l.state === SPINNING) {
        l.y -= SPIN_RISE * dt;
        l.ph += 9 * dt;
        if (l.t >= SPIN) this.set(l, AIR);
      } else if (l.state === LANDED) {
        if (l.t >= REST || this.fast) this.set(l, FADING);
      } else if (l.t >= FADE) this.set(l, DEAD);
      const sway = l.state === LANDED || l.state === FADING ? 0 : l.amp * Math.sin(l.ph);
      const x = Math.round((l.x0 + sway) / s) * s;
      const y = Math.round(l.y / s) * s;
      const flip = l.state === LANDED || l.state === FADING ? 0 : Math.floor(l.ph * 1.5) & 1;
      this.lvl[i] = l.state === FADING ? Math.max(1, Math.ceil((1 - l.t / FADE) * 4)) : 4;
      this.img[i] = l.variant * 2 + flip;
      l.hit.x = x - HIT;
      l.hit.y = y - HIT;
      this.grid.add(i, x, y, this.size, this.size, this.img[i] * 4 + this.lvl[i]);
    });
    const out: SceneArea[] = [];
    this.grid.build(out);
    this.areas = out;
    if (this.hitsDirty) {
      this.hitsDirty = false;
      const air = this.leaves.filter((l) => l.state === AIR || l.state === SPINNING);
      this.hitRects = air.length === 0 ? NO_RECTS : air.map((l) => l.hit);
    }
    if (!this.fast && this.time >= this.reactAt) {
      this.reactAt = this.time + 9;
      this.react();
    }
    if (alive === 0) this.done = true;
  }

  private set(l: Leaf, state: number): void {
    l.state = state;
    l.t = 0;
    this.hitsDirty = true;
  }

  /** Mèo vồ lá, chó đuổi theo một chiếc lá đang rơi. */
  private react(): void {
    const { stage } = this.host;
    const falling = this.leaves.filter((l) => l.state === AIR && l.x0 > 0);
    if (falling.length === 0) return;
    for (const p of this.host.pets()) {
      const kind = p.config.kind;
      if ((kind !== "cat" && kind !== "dog") || !available(p, stage) || this.actors.has(p)) continue;
      const leaf = pick(falling);
      const x = Math.min(stage.width - p.width / 2, Math.max(p.width / 2, leaf.x0));
      this.actors.go(p, x, kind === "dog", 2.5, kind === "cat" ? (q) => void q.act("pounce") : (q) => q.perform(q.has("play") ? "play" : "happy"));
    }
  }

  click(p: Point): boolean {
    const l = this.leaves.find((q) => q.state === AIR && contains(q.hit, p));
    if (!l) return false;
    this.set(l, SPINNING);
    return true;
  }

  stop(): void {
    this.fast = true;
    for (const l of this.leaves) if (l.state === AIR || l.state === SPINNING) this.set(l, FADING);
  }

  dispose(): void {
    this.actors.release();
    this.leaves = [];
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
