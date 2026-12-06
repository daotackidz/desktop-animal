import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { BDAY_CAKE, CAKE_FLAME_FRAMES, CAKE_FLAME_X, CAKE_FLAME_Y, CAKE_H, CAKE_SMOKE_FRAMES, CAKE_W } from "../art";
import { Actors } from "../actors";
import { CellGrid } from "../cells";
import { available, awake, bake, clamp, contains, ImageArea, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const GRAVITY = 2400;
const WISH_FROM = 2.5; // s sau khi bánh chạm sàn thì bắt đầu chúc
const WISH_EVERY = 1.6;
const AUTO_BLOW = 30; // s tự thổi nếu không ai bấm
const SMOKE = 0.8;
const EAT = 3.5;
const LINGER = 5; // s sau khi thổi nến thì bánh mờ đi
const FADE = 1.2;
const CONFETTI = 40;
const CONFETTI_COLORS = ["#e63946", "#ffd23f", "#5fb84a", "#5aa9e6", "#f49ac1"];

type Phase = "fall" | "party" | "blown" | "fade";

/** L6: bánh kem có nến rơi giữa sàn, pet chạy tới quây quanh và lần lượt chúc; bấm nến (hoặc sau 30 s) thì nến tắt, pháo giấy bung, pet ăn bánh. */
export class BirthdayScene implements EventScene {
  readonly id = "birthday";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly H: number;
  private readonly cw: number;
  private readonly ch: number;
  private readonly cx: number;
  private readonly hit: Rect;
  private readonly actors = new Actors();
  private readonly grid: CellGrid;
  private readonly crowd: Pet[] = [];
  private readonly cfx = new Float32Array(CONFETTI);
  private readonly cfy = new Float32Array(CONFETTI);
  private readonly cvx = new Float32Array(CONFETTI);
  private readonly cvy = new Float32Array(CONFETTI);
  private readonly cph = new Float32Array(CONFETTI);
  private readonly clive = new Uint8Array(CONFETTI);
  private phase: Phase = "fall";
  private y: number;
  private vy = 0;
  private time = 0;
  private partyT = 0;
  private blownT = 0;
  private fade = 0;
  private wished = 0;
  private cfT = 0;
  private images: { cake: HTMLCanvasElement; flame: HTMLCanvasElement[]; smoke: HTMLCanvasElement[] } | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.H = host.stage.height;
    this.cw = CAKE_W * s;
    this.ch = CAKE_H * s;
    this.cx = Math.round((host.stage.width / 2 - this.cw / 2) / s) * s;
    this.y = -this.ch;
    this.hit = { x: this.cx, y: this.H - this.ch, width: this.cw, height: this.ch };
    this.images = { cake: bake(BDAY_CAKE, s), flame: CAKE_FLAME_FRAMES.map((f) => bake(f, s)), smoke: CAKE_SMOKE_FRAMES.map((f) => bake(f, s)) };
    this.grid = new CellGrid(host.stage, CONFETTI, "cf", (ctx, i, x, y) => {
      ctx.fillStyle = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      ctx.fillRect(x, y, 2 * s, Math.floor(this.cph[i] * 4) % 2 === 0 ? 2 * s : s);
    });
    for (const p of awake(host.pets())) host.speech.react(p, "festive");
  }

  update(dt: number): void {
    this.time += dt;
    const images = this.images;
    if (!images) return;
    if (this.phase === "fall") this.stepFall(dt);
    else {
      this.partyT += dt;
      this.stepParty();
      if (this.phase === "blown") this.stepBlown(dt);
      else if (this.phase === "fade") this.fade += dt;
    }
    this.actors.step(dt, this.host.pets());
    this.stepConfetti(dt);
    this.build(images);
    if (this.phase === "fade" && this.fade >= FADE && this.clive.every((v) => v === 0)) this.done = true;
  }

  private stepFall(dt: number): void {
    this.vy += GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.y < this.H - this.ch) return;
    this.y = this.H - this.ch;
    this.phase = "party";
    this.partyT = 0;
    this.hitRects = [this.hit];
    this.gather();
  }

  /** Pet rảnh chạy tới quây quanh bánh, xen kẽ hai bên. */
  private gather(): void {
    const { stage } = this.host;
    const mid = this.cx + this.cw / 2;
    const free = this.host.pets().filter((p) => available(p, stage));
    free.sort((a, b) => Math.abs(a.centerX - mid) - Math.abs(b.centerX - mid));
    let left = this.cw / 2;
    let right = this.cw / 2;
    for (const p of free) {
      const side = left <= right ? -1 : 1;
      const off = (side < 0 ? left : right) + p.width * 0.5;
      if (side < 0) left += p.width * 0.95;
      else right += p.width * 0.95;
      this.actors.go(p, clamp(mid + side * off, p.width / 2, stage.width - p.width / 2), true, 1000, (q) => q.faceTo(mid));
      this.crowd.push(p);
    }
  }

  private stepParty(): void {
    if (this.phase !== "party") return;
    const t = this.partyT - WISH_FROM;
    const wishers = this.crowd.filter((p) => this.actors.has(p));
    if (t >= this.wished * WISH_EVERY && this.wished < wishers.length) {
      this.host.speech.react(wishers[this.wished], "festive", "birthdayWish", true);
      this.wished++;
    }
    if (this.partyT >= AUTO_BLOW) this.blow(null);
  }

  /** Thổi nến: `by` null thì một con trong đám đông thổi giúp. */
  private blow(by: Pet | null): void {
    if (this.phase !== "party") return;
    const { speech } = this.host;
    this.phase = "blown";
    this.blownT = 0;
    this.hitRects = NO_RECTS;
    this.burst();
    const crowd = this.crowd.filter((p) => this.actors.has(p));
    const blower = by ?? (crowd.length > 0 ? pick(crowd) : null);
    if (blower) speech.react(blower, null, "birthdayBlow", true);
    for (const p of crowd) {
      p.perform(p.has("eat") ? "eat" : "happy", EAT);
      speech.react(p, "giftFood");
    }
    for (const p of awake(this.host.pets())) if (!crowd.includes(p)) speech.react(p, "festive");
  }

  private stepBlown(dt: number): void {
    this.blownT += dt;
    if (this.blownT < LINGER) return;
    this.phase = "fade";
    this.actors.release();
  }

  /** Pháo giấy: 40 mảnh bắn lên từ ngọn nến rồi rơi lững lờ. */
  private burst(): void {
    const x = this.cx + (CAKE_FLAME_X + 1.5) * this.s;
    const y = this.y + CAKE_FLAME_Y * this.s;
    for (let i = 0; i < CONFETTI; i++) {
      this.cfx[i] = x;
      this.cfy[i] = y;
      this.cvx[i] = rand(-220, 220);
      this.cvy[i] = -rand(220, 420);
      this.cph[i] = rand(0, 6.28);
      this.clive[i] = 1;
    }
    this.cfT = 0;
  }

  private stepConfetti(dt: number): void {
    if (this.cfT > 6) {
      this.clive.fill(0);
      return;
    }
    this.cfT += dt;
    for (let i = 0; i < CONFETTI; i++) {
      if (!this.clive[i]) continue;
      this.cvy[i] = Math.min(this.cvy[i] + 420 * dt, 70 * this.s);
      this.cvx[i] *= Math.max(0, 1 - 1.8 * dt);
      this.cph[i] += 4 * dt;
      this.cfx[i] += (this.cvx[i] + 25 * Math.sin(this.cph[i])) * dt;
      this.cfy[i] += this.cvy[i] * dt;
      if (this.cfy[i] >= this.H) this.clive[i] = 0;
    }
  }

  click(p: Point): boolean {
    if (this.phase !== "party" || !contains(this.hit, p)) return false;
    const crowd = this.crowd.filter((q) => this.actors.has(q));
    this.blow(crowd.length > 0 ? crowd.reduce((a, b) => (Math.abs(b.centerX - p.x) < Math.abs(a.centerX - p.x) ? b : a)) : null);
    return true;
  }

  private build(images: NonNullable<BirthdayScene["images"]>): void {
    const s = this.s;
    const y = Math.round(this.y);
    const out: SceneArea[] = [];
    const lvl = this.phase === "fade" ? Math.max(1, Math.ceil((1 - this.fade / FADE) * 4)) : 4;
    if (this.phase !== "fade" || this.fade < FADE) {
      out.push(new ImageArea({ x: this.cx, y, width: this.cw, height: this.ch }, `ck|${y}|${lvl}`, true, images.cake, lvl));
      const fx = this.cx + CAKE_FLAME_X * s;
      const fy = y + CAKE_FLAME_Y * s;
      const rect: Rect = { x: fx, y: fy, width: 3 * s, height: 3 * s };
      if (this.phase === "fall" || this.phase === "party") {
        const f = Math.floor(this.time * 8) % 3;
        out.push(new ImageArea(rect, `fl|${f}|${y}`, true, images.flame[f]));
      } else if (this.phase === "blown" && this.blownT < SMOKE) {
        const f = Math.floor(this.blownT * 6) % 2;
        out.push(new ImageArea(rect, `sm|${f}`, true, images.smoke[f], Math.max(1, Math.ceil((1 - this.blownT / SMOKE) * 4))));
      }
    }
    this.grid.begin();
    for (let i = 0; i < CONFETTI; i++) if (this.clive[i]) this.grid.add(i, Math.round(this.cfx[i] / s) * s, Math.round(this.cfy[i] / s) * s, 2 * s, 2 * s, Math.floor(this.cph[i] * 4) % 2);
    this.grid.build(out);
    this.areas = out;
  }

  stop(): void {
    if (this.phase === "fade") return;
    this.phase = "fade";
    this.fade = Math.max(this.fade, FADE - 0.8);
    this.hitRects = NO_RECTS;
    this.actors.release();
  }

  dispose(): void {
    this.actors.release();
    this.crowd.length = 0;
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
