import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { BALLOON_H, BALLOON_STRING_LEN, BALLOON_VARIANTS, BALLOON_W, EVENT_PALETTE, HEART_BALLOON } from "../art";
import { available, bake, contains, ImageArea, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const POP_HEARTS = 6;
const MEET_LIMIT = 6; // s chờ con kia tới
const SIT_TIME = 4;

interface Balloon {
  x0: number;
  y: number;
  vy: number;
  ph: number;
  amp: number;
  variant: number;
  /** Giây chờ trước khi bay lên. */
  delay: number;
  hit: Rect;
}

/** L5 (14/2): 3–5 bóng bay tim trôi lên trong 15–20 s; hai pet gần nhau ngồi cạnh nhau và có tim lớn; click bóng nổ thành mưa tim. */
export class BalloonScene implements EventScene {
  readonly id = "balloons";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly bw: number;
  private readonly bh: number;
  private balloons: Balloon[] = [];
  private ending = false;
  private time = 0;
  private couple: { a: Pet; b: Pet; time: number; sat: boolean } | null = null;
  private images: HTMLCanvasElement[] | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.bw = BALLOON_W * s;
    this.bh = (BALLOON_H + BALLOON_STRING_LEN) * s;
    this.images = BALLOON_VARIANTS.map((v) => {
      const body = bake(HEART_BALLOON, s, { ...EVENT_PALETTE, ...v });
      const canvas = document.createElement("canvas");
      canvas.width = this.bw;
      canvas.height = this.bh;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(body, 0, 0);
      ctx.fillStyle = EVENT_PALETTE.k;
      ctx.fillRect(5 * s, BALLOON_H * s, s, BALLOON_STRING_LEN * s);
      return canvas;
    });
    const n = Math.round(rand(3, 5));
    const dur = rand(15, 20);
    const xs: number[] = [];
    for (let tries = 0; xs.length < n && tries < 100; tries++) {
      const x = rand(this.W * 0.08, this.W * 0.92);
      if (xs.every((o) => Math.abs(o - x) >= this.bw * 2)) xs.push(x);
    }
    this.balloons = xs.map((x) => ({
      x0: x,
      y: this.H + 4,
      vy: (this.H + this.bh) / (dur * rand(0.75, 1)),
      ph: rand(0, 6.28),
      amp: rand(10, 24),
      variant: Math.floor(Math.random() * BALLOON_VARIANTS.length),
      delay: rand(0, 3),
      hit: { x: 0, y: 0, width: this.bw, height: this.bh },
    }));
    this.hitRects = this.balloons.map((b) => b.hit);
    this.notice();
  }

  private notice(): void {
    const { stage, speech } = this.host;
    const awake = this.host.pets().filter((p) => p.state !== "sleep" && p.state !== "lie");
    for (const p of awake) speech.react(p, "festive");
    if (awake.length > 0) speech.react(pick(awake), null, "balloonSeen", true);
    // cặp rảnh gần nhau nhất (≤ 500 px) ngồi cạnh nhau
    const free = this.host.pets().filter((p) => available(p, stage));
    let best: [Pet, Pet] | null = null;
    let bestD = 500;
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const d = Math.abs(free[i].centerX - free[j].centerX);
        if (d < bestD) {
          bestD = d;
          best = [free[i], free[j]];
        }
      }
    }
    if (!best) return;
    const [a, b] = best;
    a.engaged = b.engaged = true;
    b.perform(b.has("sit") ? "sit" : "idle");
    a.walkTo(b.centerX + (a.centerX < b.centerX ? -1 : 1) * (a.width + b.width) * 0.4);
    this.couple = { a, b, time: 0, sat: false };
  }

  update(dt: number): void {
    this.time += dt;
    const images = this.images;
    if (!images) return;
    this.stepCouple(dt);
    const rise = this.ending ? 6 : 1;
    for (const b of this.balloons) {
      if (b.delay > 0) {
        b.delay -= this.ending ? dt * 6 : dt;
        continue;
      }
      b.y -= b.vy * rise * dt;
      b.ph += 1.4 * dt;
    }
    const gone = this.balloons.filter((b) => b.y + this.bh < 0);
    if (gone.length > 0) {
      this.balloons = this.balloons.filter((b) => !gone.includes(b));
      this.hitRects = this.balloons.length === 0 ? NO_RECTS : this.balloons.map((b) => b.hit);
    }
    const s = this.s;
    const out: SceneArea[] = [];
    for (const b of this.balloons) {
      if (b.delay > 0) continue;
      const x = Math.round((b.x0 + b.amp * Math.sin(b.ph)) / s) * s;
      const y = Math.round(b.y / s) * s;
      b.hit.x = x;
      b.hit.y = y;
      out.push(new ImageArea({ x, y, width: this.bw, height: this.bh }, `bn${b.variant}|${x}|${y}`, false, images[b.variant]));
    }
    this.areas = out;
    if (this.balloons.length === 0 && !this.couple) this.done = true;
  }

  private stepCouple(dt: number): void {
    const c = this.couple;
    if (!c) return;
    c.time += dt;
    const lost = !c.a.engaged || !c.b.engaged || !this.host.pets().includes(c.a) || !this.host.pets().includes(c.b);
    if (lost || (c.sat && c.time >= SIT_TIME) || (!c.sat && c.time > MEET_LIMIT && !c.a.arrived) || this.ending) {
      this.releaseCouple();
      return;
    }
    if (c.sat || !c.a.arrived) return;
    c.sat = true;
    c.time = 0;
    for (const [p, q] of [[c.a, c.b], [c.b, c.a]] as const) {
      p.faceTo(q.centerX);
      p.perform(p.has("sit") ? "sit" : "idle", SIT_TIME + 1);
      this.host.speech.react(p, "social");
    }
    const ba = c.a.visibleBounds;
    const bb = c.b.visibleBounds;
    this.host.effects.heart((ba.x + ba.width / 2 + bb.x + bb.width / 2) / 2, Math.min(ba.y, bb.y), this.s * 2);
  }

  private releaseCouple(): void {
    const c = this.couple;
    if (!c) return;
    this.couple = null;
    for (const p of [c.a, c.b]) if (p.engaged) p.release("idle");
  }

  click(p: Point): boolean {
    if (this.ending) return false;
    const i = this.balloons.findIndex((b) => b.delay <= 0 && contains(b.hit, p));
    if (i < 0) return false;
    const b = this.balloons[i];
    this.balloons.splice(i, 1);
    this.hitRects = this.balloons.length === 0 ? NO_RECTS : this.balloons.map((q) => q.hit);
    const cx = b.hit.x + this.bw / 2;
    for (let k = 0; k < POP_HEARTS; k++) this.host.effects.heart(cx + rand(-this.bw, this.bw), b.hit.y + rand(0, this.bh * 0.5), this.s);
    const talkers = this.host.pets().filter((q) => q.canTalk);
    if (talkers.length > 0) this.host.speech.react(pick(talkers), "festive", "balloonPop", true);
    return true;
  }

  stop(): void {
    this.ending = true;
    this.hitRects = NO_RECTS;
  }

  dispose(): void {
    this.releaseCouple();
    this.balloons = [];
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
