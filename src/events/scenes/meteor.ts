import type { Point, Rect } from "../../core/clickThrough";
import { CALLS } from "../../pets/phrases";
import { available, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const TAIL = 12;
const TAIL_STEP = 0.022; // s giữa hai điểm đuôi
const END_WAIT = 2.2; // s sau khi sao tắt để pet kịp phản ứng (tổng ~4 s)

/** Vệt sao băng: đầu sáng và 12 điểm đuôi mờ dần, vẽ bằng code. */
class StreakArea implements SceneArea {
  readonly under = false;
  constructor(readonly rect: Rect, readonly key: string, private readonly scene: MeteorScene) {}
  draw(ctx: CanvasRenderingContext2D): void {
    this.scene.drawStreak(ctx);
  }
}

/** W5: một vệt sáng chéo ở nửa trên màn hình 1,2–1,8 s; bấm trúng (hitbox rộng) thì điều ước được ghi nhận. */
export class MeteorScene implements EventScene {
  readonly id = "meteor";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[];
  private readonly s: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly vx: number;
  private readonly vy: number;
  private readonly flight = rand(1.2, 1.8);
  private readonly hit: Rect;
  private readonly hitSize: number;
  private time = 0;
  private wished = false;
  private hx = 0;
  private hy = 0;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    const { width: W, height: H } = host.stage;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const angle = rand(0.4, 0.7); // rad xuống dưới đường ngang
    const length = W * rand(0.3, 0.45);
    this.x0 = dir > 0 ? rand(0.05 * W, 0.45 * W) : rand(0.55 * W, 0.95 * W);
    this.y0 = rand(0.05 * H, 0.25 * H);
    this.vx = (dir * Math.cos(angle) * length) / this.flight;
    this.vy = (Math.sin(angle) * length) / this.flight;
    this.hitSize = Math.max(24, 8 * s);
    this.hit = { x: 0, y: 0, width: this.hitSize, height: this.hitSize };
    this.hitRects = [this.hit];
    this.notice();
  }

  private notice(): void {
    const { stage, speech } = this.host;
    const free = this.host.pets().filter((p) => available(p, stage));
    for (const p of free) {
      p.perform(p.has("sit") ? "sit" : "idle", 3);
      if (p.config.kind === "rooster") speech.shout(p, CALLS.rooster);
    }
    const talkers = free.filter((p) => p.canTalk && p.config.kind !== "rooster");
    if (talkers.length > 0) speech.react(pick(talkers), "festive", "starSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    const s = this.s;
    const head = Math.min(t, this.flight);
    this.hx = this.x0 + this.vx * head;
    this.hy = this.y0 + this.vy * head;
    const tailT = t - this.flight; // thời gian đuôi còn kéo sau khi đầu tắt
    if (tailT > TAIL * TAIL_STEP) {
      this.areas = [];
      this.hitRects = NO_RECTS;
      if (t >= this.flight + TAIL * TAIL_STEP + END_WAIT) this.done = true;
      return;
    }
    // hộp bao: đầu và điểm đuôi cuối
    const last = Math.max(0, t - TAIL * TAIL_STEP);
    const tx = this.x0 + this.vx * Math.min(last, this.flight);
    const ty = this.y0 + this.vy * Math.min(last, this.flight);
    const pad = 3 * s;
    const x = Math.floor(Math.min(this.hx, tx) - pad);
    const y = Math.floor(Math.min(this.hy, ty) - pad);
    const rect = { x, y, width: Math.ceil(Math.abs(this.hx - tx) + 2 * pad + 2 * s), height: Math.ceil(Math.abs(this.hy - ty) + 2 * pad + 2 * s) };
    this.areas = [new StreakArea(rect, `ms|${Math.round(this.hx)}|${Math.round(this.hy)}|${Math.round(t * 1000)}`, this)];
    if (t < this.flight && !this.wished) {
      this.hit.x = this.hx - this.hitSize / 2;
      this.hit.y = this.hy - this.hitSize / 2;
    } else if (this.hitRects !== NO_RECTS) this.hitRects = NO_RECTS;
  }

  drawStreak(ctx: CanvasRenderingContext2D): void {
    const s = this.s;
    const t = this.time;
    for (let k = TAIL - 1; k >= 0; k--) {
      const tt = t - k * TAIL_STEP;
      if (tt < 0 || tt > this.flight) continue;
      const x = Math.round((this.x0 + this.vx * tt) / s) * s;
      const y = Math.round((this.y0 + this.vy * tt) / s) * s;
      ctx.globalAlpha = 1 - k / (TAIL + 1);
      ctx.fillStyle = k < 2 ? "#ffffff" : "#fff1a8";
      const size = k < 3 ? 2 * s : s;
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
  }

  click(p: Point): boolean {
    if (this.wished || this.time >= this.flight || !contains(this.hit, p)) return false;
    this.wished = true;
    this.hitRects = NO_RECTS;
    const { speech, effects } = this.host;
    effects.stars(this.hx, this.hy, 18, this.s, 1.4, 0);
    const pets = this.host.pets();
    for (const q of pets) if (q.state !== "sleep" && q.state !== "lie") speech.react(q, "wish");
    const talkers = pets.filter((q) => q.canTalk);
    if (talkers.length > 0) speech.react(pick(talkers), null, "wishMade", true);
    return true;
  }

  stop(): void {
    this.time = Math.max(this.time, this.flight + TAIL * TAIL_STEP + END_WAIT);
  }

  dispose(): void {
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
