import type { Point, Rect } from "../../core/clickThrough";
import { Actors } from "../actors";
import { CellGrid } from "../cells";
import { available, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const DURATION = 30;
const FADE_IN = 2;
const FADE_OUT = 2.5;
const FLEE = 1; // s bay vút lên sau khi bị bấm
const HIT = 14;

interface Fly {
  x: number;
  y: number;
  ang: number;
  speed: number;
  ph: number;
  rate: number;
  /** < 0 bình thường; ≥ 0 giây đã bay vút lên. */
  flee: number;
  hit: Rect;
}

/** W6: 6–8 đốm vàng nhấp nháy (alpha 4 bậc) bay lượn gần sàn trong 30 s; cat và dog vồ, bấm thì đốm bay vút lên. */
export class FireflyScene implements EventScene {
  readonly id = "firefly";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private flies: Fly[] = [];
  private readonly grid: CellGrid;
  private readonly actors = new Actors();
  private readonly lvl = new Uint8Array(8);
  private time = 0;
  private reactAt = 3;
  private hitsDirty = true;
  private fast = false;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.grid = new CellGrid(host.stage, 8, "ff", (ctx, i, x, y) => {
      ctx.globalAlpha = this.lvl[i] / 10;
      ctx.fillStyle = "#fff3a0";
      ctx.fillRect(x - s, y - s, 4 * s, 4 * s);
      ctx.globalAlpha = this.lvl[i] / 4;
      ctx.fillStyle = "#ffe14d";
      ctx.fillRect(x, y, 2 * s, 2 * s);
    });
    const { width: W, height: H } = host.stage;
    const n = Math.round(rand(6, 8));
    for (let i = 0; i < n; i++) {
      this.flies.push({
        x: rand(0.05 * W, 0.95 * W),
        y: H - rand(40, this.band()),
        ang: rand(0, 6.28),
        speed: rand(18, 40),
        ph: rand(0, 6.28),
        rate: rand(2.5, 4.5),
        flee: -1,
        hit: { x: 0, y: 0, width: 2 * s + 2 * HIT, height: 2 * s + 2 * HIT },
      });
    }
    const talkers = host.pets().filter((p) => p.canTalk && p.state !== "sleep" && p.state !== "lie");
    if (talkers.length > 0) host.speech.react(pick(talkers), null, "fireflySeen", true);
  }

  /** Bề cao (px) tính từ sàn của vùng đom đóm bay. */
  private band(): number {
    return Math.max(140, this.host.stage.height * 0.25);
  }

  update(dt: number): void {
    this.time += dt;
    const s = this.s;
    const { width: W, height: H } = this.host.stage;
    const top = H - this.band();
    const fade = this.fast ? 0 : Math.min(this.time / FADE_IN, (DURATION - this.time) / FADE_OUT, 1);
    this.actors.step(dt, this.host.pets());
    this.grid.begin();
    let alive = 0;
    this.flies.forEach((f, i) => {
      if (f.flee >= 0) {
        f.flee += dt;
        f.y -= 260 * dt;
        f.x += Math.cos(f.ang) * 60 * dt;
        if (f.flee >= FLEE) return;
      } else {
        f.ang += rand(-1, 1) * 4 * dt;
        f.x += Math.cos(f.ang) * f.speed * dt;
        f.y += Math.sin(f.ang) * f.speed * dt;
        if (f.x < 0 || f.x > W) f.ang = Math.PI - f.ang;
        if (f.y < top || f.y > H - 20) f.ang = -f.ang;
        f.x = Math.min(W, Math.max(0, f.x));
        f.y = Math.min(H - 20, Math.max(top - 10, f.y));
        f.ph += f.rate * dt;
      }
      alive++;
      const blink = 1 + Math.floor(((Math.sin(f.ph) + 1) / 2) * 3.99);
      const level = f.flee >= 0 ? Math.max(1, Math.ceil(blink * (1 - f.flee / FLEE))) : Math.round(blink * Math.max(0, fade));
      this.lvl[i] = level;
      const x = Math.round(f.x / s) * s;
      const y = Math.round(f.y / s) * s;
      f.hit.x = x - HIT;
      f.hit.y = y - HIT;
      if (level > 0) this.grid.add(i, x, y, 2 * s, 2 * s, level);
    });
    const out: SceneArea[] = [];
    this.grid.build(out);
    this.areas = out;
    if (this.hitsDirty) {
      this.hitsDirty = false;
      this.hitRects = this.rects();
    }
    if (!this.fast && this.time >= this.reactAt) {
      this.reactAt = this.time + 9;
      this.react();
    }
    if (this.time >= DURATION || alive === 0 || this.fast) this.done = true;
  }

  private rects(): readonly Rect[] {
    const live = this.flies.filter((f) => f.flee < 0);
    return live.length === 0 ? NO_RECTS : live.map((f) => f.hit);
  }

  private react(): void {
    const { stage } = this.host;
    const live = this.flies.filter((f) => f.flee < 0);
    if (live.length === 0) return;
    for (const p of this.host.pets()) {
      const kind = p.config.kind;
      if ((kind !== "cat" && kind !== "dog") || !available(p, stage) || this.actors.has(p)) continue;
      const f = pick(live);
      const x = Math.min(stage.width - p.width / 2, Math.max(p.width / 2, f.x));
      this.actors.go(p, x, true, 2.5, kind === "cat" ? (q) => void q.act("pounce") : (q) => q.perform(q.has("play") ? "play" : "happy"));
    }
  }

  click(p: Point): boolean {
    const f = this.flies.find((q) => q.flee < 0 && contains(q.hit, p));
    if (!f) return false;
    f.flee = 0;
    f.ang = rand(-0.5, 0.5);
    this.hitsDirty = true;
    return true;
  }

  stop(): void {
    this.fast = true;
    this.hitRects = NO_RECTS;
  }

  dispose(): void {
    this.actors.release();
    this.flies = [];
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
