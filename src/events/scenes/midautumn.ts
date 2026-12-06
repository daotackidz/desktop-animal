import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { EVENT_PALETTE, LANTERN_FRAMES, LANTERN_H, LANTERN_STICK_LEN, LANTERN_VARIANTS, LANTERN_W, MOON, MOON_H, MOON_W, MOONCAKE_FRAMES } from "../art";
import { Actors } from "../actors";
import { Drops } from "../drops";
import { available, awake, bake, clamp, contains, ImageArea, NO_RECTS, pick, rand, sameRects, type EventScene, type SceneArea, type SceneHost } from "../scene";

const WAIT = 4; // s đèn đứng chờ sau khi rơi bánh
const MOON_IN = 3;
const MOON_OUT = 2.5;
const SPIN = 1;
const MAX_CAKES = 6;

type Phase = "walk" | "wait" | "leave" | "gone";

/** L3: trăng hiện dần (sau 18:00), đèn ông sao trên que đi vào từ mép, pet xếp hàng đi theo; cuối đường đèn dừng và rơi bánh cho mỗi con. */
export class MidAutumnScene implements EventScene {
  readonly id = "midautumn";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly lw: number;
  private readonly lh: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly stopX: number;
  private readonly speed: number;
  private readonly hit: Rect;
  private readonly actors = new Actors();
  private readonly drops: Drops;
  private readonly follow: Pet[] = [];
  private lx: number;
  private phase: Phase = "walk";
  private time = 0;
  private phaseT = 0;
  private spin = 0;
  private followAt = 0;
  private moonX = 0;
  private moonY = 0;
  private moonOut = -1;
  private moonLvl = 0;
  private ending = false;
  private images: { lantern: HTMLCanvasElement[]; moon: HTMLCanvasElement | null; cake: HTMLCanvasElement[] } | null;

  constructor(private readonly host: SceneHost, night: boolean) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.lw = LANTERN_W * s;
    this.lh = (LANTERN_H + LANTERN_STICK_LEN) * s;
    this.lx = this.dir > 0 ? -this.lw : this.W;
    this.stopX = (this.dir > 0 ? this.W * rand(0.55, 0.7) : this.W * rand(0.3, 0.45)) - this.lw / 2;
    this.speed = Math.abs(this.stopX - this.lx) / rand(15, 20);
    this.hit = { x: 0, y: this.H - this.lh, width: this.lw, height: this.lh };
    const palette = { ...EVENT_PALETTE, ...pick(LANTERN_VARIANTS) };
    this.images = {
      lantern: LANTERN_FRAMES.map((f) => {
        const canvas = document.createElement("canvas");
        canvas.width = this.lw;
        canvas.height = this.lh;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(bake(f, s, palette), 0, 0);
        ctx.fillStyle = EVENT_PALETTE.N;
        ctx.fillRect(6 * s, (LANTERN_H - 1) * s, s, (LANTERN_STICK_LEN + 1) * s);
        return canvas;
      }),
      moon: night ? bake(MOON, s * 2) : null,
      cake: MOONCAKE_FRAMES.map((f) => bake(f, s)),
    };
    this.moonX = Math.random() < 0.5 ? this.W * 0.08 : this.W * 0.92 - MOON_W * s * 2;
    this.moonY = this.H * 0.06;
    this.drops = new Drops(host, this.actors, (_d, pet) => this.eat(pet), { hold: 3, tidy: 12, click: true });
    this.notice();
  }

  private notice(): void {
    const { speech, stage } = this.host;
    const awakePets = awake(this.host.pets());
    for (const p of awakePets) speech.react(p, "festive");
    if (awakePets.length > 0) speech.react(pick(awakePets), null, "lanternSeen", true);
    // pet gần mép lối vào đi liền sau đèn
    const edge = this.dir > 0 ? 0 : this.W;
    this.follow.push(...this.host.pets().filter((p) => available(p, stage)).sort((a, b) => Math.abs(a.centerX - edge) - Math.abs(b.centerX - edge)));
    for (const p of this.follow) p.engaged = true;
  }

  private eat(p: Pet): void {
    p.perform(p.has("eat") ? "eat" : "happy", 3);
    this.host.speech.react(p, "giftFood", "mooncake", true);
  }

  update(dt: number): void {
    this.time += dt;
    this.phaseT += dt;
    const images = this.images;
    if (!images) return;
    this.stepLantern(dt);
    if (this.time >= this.followAt && this.follow.length > 0) {
      this.followAt = this.time + 0.5;
      this.stepFollow();
    }
    this.actors.step(dt, this.host.pets());
    this.drops.update(dt);
    this.build(images);
    if (this.phase === "gone" && this.moonLvl === 0 && this.drops.empty) this.done = true;
  }

  private stepLantern(dt: number): void {
    if (this.spin > 0) this.spin -= dt;
    if (this.phase === "walk") {
      this.lx += this.dir * this.speed * dt;
      if ((this.lx - this.stopX) * this.dir >= 0) {
        this.lx = this.stopX;
        this.phase = "wait";
        this.phaseT = 0;
        this.dropCakes();
      }
    } else if (this.phase === "wait") {
      if (this.phaseT >= WAIT) this.leave();
    } else if (this.phase === "leave") {
      this.lx += this.dir * this.speed * (this.ending ? 6 : 1.3) * dt;
      if (this.dir > 0 ? this.lx > this.W : this.lx < -this.lw) this.phase = "gone";
    }
  }

  private leave(): void {
    if (this.phase === "leave" || this.phase === "gone") return;
    this.phase = "leave";
    this.phaseT = 0;
    this.moonOut = this.time;
  }

  /** Mỗi 0,5 s: pet theo thứ tự, mỗi con đứng sau con trước một thân. */
  private stepFollow(): void {
    const cx = this.lx + this.lw / 2;
    let off = this.lw * 0.5;
    for (let i = this.follow.length - 1; i >= 0; i--) {
      if (!this.follow[i].engaged || !this.host.pets().includes(this.follow[i])) this.follow.splice(i, 1);
    }
    for (const p of this.follow) {
      off += p.width * 0.55;
      const target = clamp(cx - this.dir * off, p.width / 2, this.W - p.width / 2);
      p.walkTo(target, Math.abs(target - p.centerX) > 120);
      off += p.width * 0.55;
    }
  }

  /** Đèn dừng: bánh văng ra cho mỗi con (hoặc 2 cái nếu không có ai theo), pet được thả đi nhặt. */
  private dropCakes(): void {
    const cx = this.lx + this.lw / 2;
    const y = this.H - this.lh * 0.7;
    const targets = this.follow.length > 0 ? this.follow.map((p) => p.centerX) : [cx - 80, cx + 80];
    targets.slice(0, MAX_CAKES).forEach((x, i) => {
      const img = this.images!.cake[i % 2];
      this.drops.add(img, cx, y, i % 2, (x - cx) / 0.5, -250);
    });
    for (const p of this.follow.splice(0)) if (p.engaged) p.release("idle");
  }

  click(p: Point): boolean {
    if (this.ending) return false;
    const { effects, speech } = this.host;
    const cake = this.drops.take(p);
    if (cake) {
      effects.stars(cake.x, cake.y - cake.img.height, cake.img.width, this.s, 1.2, 0, 4);
      const near = this.host.pets()
        .filter((q) => available(q, this.host.stage) && !this.actors.has(q))
        .sort((a, b) => Math.abs(a.centerX - cake.x) - Math.abs(b.centerX - cake.x))
        .slice(0, 2);
      near.forEach((q, i) => this.actors.go(q, cake.x + (i === 0 ? -1 : 1) * q.width * 0.3, false, 3, (z) => this.eat(z)));
      return true;
    }
    if ((this.phase === "walk" || this.phase === "wait") && this.spin <= 0 && contains(this.hit, p)) {
      this.spin = SPIN;
      effects.stars(this.lx + this.lw / 2, this.H - this.lh * 0.8, this.lw * 0.6, this.s, 1.2, 0, 4);
      const talkers = this.host.pets().filter((q) => q.canTalk);
      if (talkers.length > 0) speech.react(pick(talkers), "festive", "lanternSpin", true);
      return true;
    }
    return false;
  }

  private build(images: NonNullable<MidAutumnScene["images"]>): void {
    const s = this.s;
    const out: SceneArea[] = [];
    // trăng: hiện 3 s, mờ dần khi đèn đi khỏi
    if (images.moon) {
      const a = Math.min(1, this.time / MOON_IN, this.moonOut < 0 ? 1 : 1 - (this.time - this.moonOut) / MOON_OUT);
      this.moonLvl = a <= 0 ? 0 : Math.ceil(a * 4);
      if (this.moonLvl > 0) {
        const rect: Rect = { x: this.moonX, y: this.moonY, width: MOON_W * s * 2, height: MOON_H * s * 2 };
        out.push(new ImageArea(rect, `mo|${this.moonLvl}`, true, images.moon, this.moonLvl));
      }
    } else this.moonLvl = 0;
    this.drops.build(out);
    if (this.phase !== "gone") {
      const x = Math.round(this.lx);
      const moving = this.phase === "walk" || this.phase === "leave";
      const frame = Math.floor(this.time * (this.spin > 0 ? 10 : moving ? 3 : 2)) % 2;
      const flip = this.spin > 0 && Math.floor(this.spin * 8) % 2 === 1;
      const y = this.H - this.lh;
      this.hit.x = x;
      if (x + this.lw > 0 && x < this.W) out.push(new ImageArea({ x, y, width: this.lw, height: this.lh }, `la|${frame}|${x}|${flip}`, false, images.lantern[frame], 4, flip));
    }
    this.areas = out;
    const hits = this.phase === "walk" || this.phase === "wait" ? [this.hit, ...this.drops.hitRects] : this.drops.hitRects;
    if (!sameRects(hits, this.hitRects)) this.hitRects = hits.length === 0 ? NO_RECTS : hits;
  }

  stop(): void {
    if (this.ending) return;
    this.ending = true;
    this.leave();
    this.drops.stop();
    this.actors.release();
    for (const p of this.follow.splice(0)) if (p.engaged) p.release("idle");
  }

  dispose(): void {
    this.actors.release();
    for (const p of this.follow.splice(0)) if (p.engaged) p.release("idle");
    this.drops.dispose();
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
