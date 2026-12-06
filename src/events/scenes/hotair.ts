import type { Point, Rect } from "../../core/clickThrough";
import { HOTAIR_BALLOON, HOTAIR_H, HOTAIR_W } from "../art";
import { available, awake, bake, contains, ImageArea, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const GRAVITY = 1800;
const MAX_CLICKS = 2;
const TREAT_CHANCE = 0.4;
const SANDBAG = ["..oo..", ".onNo.", "onnnNo", "onnNNo", "oNnNNo", ".oooo."];

interface Bag {
  x: number;
  y: number;
  vy: number;
}

/** V2: khinh khí cầu trôi chéo lên 25–30 s; bird/dragon bay theo một đoạn; bấm thì thả túi cát hoặc (40%) một cái bánh. */
export class HotAirScene implements EventScene {
  readonly id = "hotair";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[];
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly bw: number;
  private readonly bh: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly dur = rand(25, 30);
  private readonly y0: number;
  private readonly hit: Rect;
  private bags: Bag[] = [];
  private time = 0;
  private clicks = 0;
  private ending = false;
  private flyAt = 0.4;
  private x = 0;
  private y = 0;
  private images: { balloon: HTMLCanvasElement; bag: HTMLCanvasElement } | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.bw = HOTAIR_W * s;
    this.bh = HOTAIR_H * s;
    this.y0 = this.H * rand(0.5, 0.6);
    this.hit = { x: 0, y: 0, width: this.bw, height: this.bh };
    this.hitRects = [this.hit];
    this.images = { balloon: bake(HOTAIR_BALLOON, s), bag: bake(SANDBAG, s) };
    this.place();
    const awakePets = awake(host.pets());
    for (const p of awakePets) host.speech.react(p, "festive");
    if (awakePets.length > 0) host.speech.react(pick(awakePets), null, "hotairSeen", true);
  }

  private place(): void {
    const u = Math.min(1, this.time / this.dur);
    const s = this.s;
    const from = this.dir > 0 ? -this.bw : this.W;
    const to = this.dir > 0 ? this.W : -this.bw;
    this.x = Math.round((from + (to - from) * u) / s) * s;
    this.y = Math.round((this.y0 + (this.H * 0.08 - this.y0) * u + 6 * s * Math.sin(this.time * 0.9)) / s) * s;
    this.hit.x = this.x;
    this.hit.y = this.y;
  }

  /** Chim và rồng nhỏ bay theo hướng khinh khí cầu một đoạn. */
  private chase(): void {
    for (const p of this.host.pets()) {
      const kind = p.config.kind;
      if ((kind !== "bird" && kind !== "dragon") || !p.has("fly") || !available(p, this.host.stage)) continue;
      p.faceTo(this.dir > 0 ? this.W : 0);
      p.perform("fly", rand(3, 5));
    }
  }

  update(dt: number): void {
    this.time += dt * (this.ending ? 6 : 1);
    const images = this.images;
    if (!images) return;
    if (this.time >= this.flyAt) {
      this.flyAt = Infinity;
      this.chase();
    }
    this.place();
    const out: SceneArea[] = [];
    for (const b of this.bags) {
      b.vy += GRAVITY * dt;
      b.y += b.vy * dt;
    }
    const landed = this.bags.filter((b) => b.y >= this.H);
    for (const b of landed) this.host.effects.dust(b.x, this.H, 5);
    if (landed.length > 0) this.bags = this.bags.filter((b) => !landed.includes(b));
    for (const b of this.bags) {
      const x = Math.round(b.x);
      const y = Math.round(b.y);
      out.push(new ImageArea({ x, y: y - images.bag.height, width: images.bag.width, height: images.bag.height }, `bg|${x}|${y}`, false, images.bag));
    }
    out.push(new ImageArea({ x: this.x, y: this.y, width: this.bw, height: this.bh }, `hb|${this.x}|${this.y}`, false, images.balloon));
    this.areas = out;
    if (this.time >= this.dur && this.bags.length === 0) this.done = true;
  }

  click(p: Point): boolean {
    if (this.ending || this.clicks >= MAX_CLICKS || !contains(this.hit, p)) return false;
    this.clicks++;
    if (this.clicks >= MAX_CLICKS) this.hitRects = NO_RECTS;
    const { effects, speech } = this.host;
    const x = this.x + this.bw / 2;
    if (Math.random() < TREAT_CHANCE) {
      effects.eatTreat();
      effects.dropTreat(x, this.H, this.s);
      for (const pet of this.host.pets()) pet.goEat({ x, y: this.H });
    } else {
      this.bags.push({ x, y: this.y + this.bh, vy: 0 });
    }
    const talkers = this.host.pets().filter((q) => q.canTalk);
    if (talkers.length > 0) speech.react(pick(talkers), "festive", "hotairDrop", true);
    return true;
  }

  stop(): void {
    this.ending = true;
    this.hitRects = NO_RECTS;
  }

  dispose(): void {
    this.bags = [];
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
