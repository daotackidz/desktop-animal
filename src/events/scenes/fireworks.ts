import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import type { Lines } from "../../pets/phrases";
import { available, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";
import { TRAITS } from "../traits";

const MAX_BURSTS = 3;
const RAYS = 28;
const LIFE = 1.7; // s một chùm nổ
const GRAVITY = 120;
const DRAG = 1.2;
const RISE = 420; // px/s
const PALETTES: readonly (readonly [string, string])[] = [
  ["#ff5a5f", "#ffd23f"],
  ["#7cc0f0", "#ffffff"],
  ["#a06cff", "#f49ac1"],
  ["#5fe38a", "#ffd23f"],
];
const BARK: Lines = { vi: ["Gâu!"], en: ["Woof!"] };
const CROW: Lines = { vi: ["Ò ó o o!"], en: ["Cock-a-doodle!"] };

interface Rocket {
  x: number;
  y: number;
  targetY: number;
  boom: number;
  hit: Rect;
}

/**
 * L2b: 6–10 quả pháo bắn từ đáy, nổ thành 28 tia; tối đa 3 chùm cùng lúc (84 hạt, mảng cố định, không cấp phát theo hạt).
 * Mỗi chùm là một vùng vẽ riêng; chỉ vẽ khi còn hạt.
 */
export class FireworksScene implements EventScene {
  readonly id = "fireworks";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly px = new Float32Array(MAX_BURSTS * RAYS);
  private readonly py = new Float32Array(MAX_BURSTS * RAYS);
  private readonly vx = new Float32Array(MAX_BURSTS * RAYS);
  private readonly vy = new Float32Array(MAX_BURSTS * RAYS);
  private readonly age = new Float32Array(MAX_BURSTS).fill(LIFE);
  private readonly pal = new Uint8Array(MAX_BURSTS);
  private readonly rockets: Rocket[] = [];
  private readonly total = Math.round(rand(6, 10));
  private readonly gap: number;
  private launched = 0;
  private launchIn = 0.8;
  private ticks = 0;
  private ending = false;
  private cheered = false;
  private bursts = 0;
  private readonly engagedPets = new Set<Pet>();

  constructor(private readonly host: SceneHost) {
    this.s = host.scale;
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.gap = rand(25, 40) / this.total;
    this.watch();
  }

  /** Pet đang rảnh ngồi nhìn lên; hamster nép sau con lớn nhất. */
  private watch(): void {
    const { stage, speech } = this.host;
    const free = this.host.pets().filter((p) => available(p, stage));
    const biggest = free.reduce<Pet | null>((a, p) => (!a || p.width > a.width ? p : a), null);
    for (const p of free) {
      speech.react(p, "festive");
      if (p.config.kind === "hamster" && biggest && biggest !== p) {
        p.engaged = true;
        this.engagedPets.add(p);
        p.walkTo(biggest.centerX + (p.centerX < biggest.centerX ? -1 : 1) * biggest.width * 0.3);
      } else p.perform(p.has("sit") ? "sit" : "idle", rand(15, 30));
    }
    if (free.length > 0) speech.react(pick(free), null, "fireworksSeen", true);
  }

  update(dt: number): void {
    this.ticks++;
    this.stepRockets(dt);
    for (let b = 0; b < MAX_BURSTS; b++) if (this.age[b] < LIFE) this.stepBurst(b, dt);
    if (!this.ending && this.launched < this.total && (this.launchIn -= dt) <= 0) {
      this.launch();
      this.launchIn = this.gap * rand(0.7, 1.3);
    }
    this.build();
    if ((this.launched >= this.total || this.ending) && this.rockets.length === 0 && this.age.every((a) => a >= LIFE)) {
      this.finish();
      this.done = true;
    }
  }

  private launch(): void {
    this.launched++;
    const x = rand(this.W * 0.1, this.W * 0.9);
    const w = Math.max(24, this.s * 6);
    this.rockets.push({ x, y: this.H, targetY: rand(this.H * 0.12, this.H * 0.45), boom: 1, hit: { x: x - w / 2, y: this.H, width: w, height: w * 2 } });
    this.hitRects = this.rockets.map((r) => r.hit);
  }

  private stepRockets(dt: number): void {
    if (this.rockets.length === 0) return;
    const gone = this.rockets.filter((r) => {
      r.y -= RISE * dt;
      r.hit.y = r.y;
      return r.y <= r.targetY || this.ending;
    });
    if (gone.length === 0) return;
    for (const r of gone) if (!this.ending) this.explode(r);
    this.rockets.splice(0, this.rockets.length, ...this.rockets.filter((r) => !gone.includes(r)));
    this.hitRects = this.rockets.length === 0 ? NO_RECTS : this.rockets.map((r) => r.hit);
  }

  /** Chùm mới vào ô trống; hết ô thì thay chùm cũ nhất, nên không bao giờ quá 84 hạt. */
  private explode(r: Rocket): void {
    let slot = this.age.findIndex((a) => a >= LIFE);
    if (slot < 0) slot = this.age.indexOf(Math.max(...this.age));
    this.age[slot] = 0;
    this.pal[slot] = Math.floor(Math.random() * PALETTES.length);
    const speed = rand(110, 170) * r.boom;
    for (let k = 0; k < RAYS; k++) {
      const i = slot * RAYS + k;
      const a = ((k + rand(-0.3, 0.3)) / RAYS) * Math.PI * 2;
      const v = speed * rand(0.8, 1.1);
      this.px[i] = r.x;
      this.py[i] = r.y;
      this.vx[i] = Math.cos(a) * v;
      this.vy[i] = Math.sin(a) * v;
    }
    this.react();
  }

  private stepBurst(b: number, dt: number): void {
    this.age[b] += dt;
    const k = Math.exp(-DRAG * dt);
    for (let i = b * RAYS; i < (b + 1) * RAYS; i++) {
      this.vx[i] *= k;
      this.vy[i] = this.vy[i] * k + GRAVITY * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
    }
  }

  /** Lần nổ đầu: rooster gáy, dog sủa; lần nổ cuối: lời chúc. */
  private react(): void {
    const { stage, speech } = this.host;
    this.bursts++;
    const free = this.host.pets().filter((p) => available(p, stage) && !p.engaged);
    if (this.bursts === 1) {
      for (const p of free) {
        if (p.config.kind === "rooster") {
          if (p.has("call")) p.perform("call", 1.5);
          speech.shout(p, CROW);
        } else if (p.config.kind === "dog") speech.shout(p, BARK);
      }
    } else if (!this.cheered && this.bursts >= this.total) {
      this.cheered = true;
      const talkers = free.filter((p) => p.canTalk && TRAITS[p.config.kind].brave > 0);
      if (talkers.length > 0) speech.react(pick(talkers), null, "newYear", true);
    }
  }

  click(p: Point): boolean {
    if (this.ending) return false;
    const r = this.rockets.find((q) => contains(q.hit, p));
    if (!r) return false;
    r.boom = 1.5;
    r.targetY = r.y;
    return true;
  }

  private build(): void {
    const s = this.s;
    const out: SceneArea[] = [];
    for (const r of this.rockets) {
      const y = Math.round(r.y / s) * s;
      const x = Math.round(r.x / s) * s;
      out.push(new RocketArea({ x, y, width: s, height: 6 * s }, `fr|${x}|${y}`, s));
    }
    for (let b = 0; b < MAX_BURSTS; b++) {
      if (this.age[b] >= LIFE) continue;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let i = b * RAYS; i < (b + 1) * RAYS; i++) {
        x0 = Math.min(x0, this.px[i]);
        y0 = Math.min(y0, this.py[i]);
        x1 = Math.max(x1, this.px[i]);
        y1 = Math.max(y1, this.py[i]);
      }
      const rect: Rect = { x: x0, y: y0, width: x1 - x0 + s, height: y1 - y0 + s };
      out.push(new BurstArea(rect, `fb${b}|${this.ticks}`, this, b, s));
    }
    this.areas = out;
  }

  drawBurst(ctx: CanvasRenderingContext2D, b: number, s: number): void {
    const [c1, c2] = PALETTES[this.pal[b]];
    const lvl = Math.max(1, Math.ceil((1 - this.age[b] / LIFE) * 4));
    ctx.globalAlpha = lvl / 4;
    for (let i = b * RAYS; i < (b + 1) * RAYS; i++) {
      ctx.fillStyle = (i & 1) === 0 ? c1 : c2;
      ctx.fillRect(Math.round(this.px[i] / s) * s, Math.round(this.py[i] / s) * s, s, s);
    }
    ctx.globalAlpha = 1;
  }

  private finish(): void {
    for (const p of this.engagedPets) if (p.engaged) p.release("idle");
    this.engagedPets.clear();
  }

  stop(): void {
    this.ending = true;
    this.age.fill(LIFE);
  }

  dispose(): void {
    this.finish();
    this.rockets.length = 0;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}

class RocketArea implements SceneArea {
  readonly under = false;
  constructor(readonly rect: Rect, readonly key: string, private readonly s: number) {}
  draw(ctx: CanvasRenderingContext2D): void {
    const { x, y } = this.rect;
    const s = this.s;
    ctx.fillStyle = "#fff3b0";
    ctx.fillRect(x, y, s, s);
    for (let i = 1; i < 6; i++) {
      ctx.globalAlpha = 1 - i / 6;
      ctx.fillRect(x, y + i * s, s, s);
    }
    ctx.globalAlpha = 1;
  }
}

class BurstArea implements SceneArea {
  readonly under = false;
  constructor(readonly rect: Rect, readonly key: string, private readonly scene: FireworksScene, private readonly b: number, private readonly s: number) {}
  draw(ctx: CanvasRenderingContext2D): void {
    this.scene.drawBurst(ctx, this.b, this.s);
  }
}
