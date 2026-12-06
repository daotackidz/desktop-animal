import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { CONE_H, CONE_VARIANTS, CONE_W, EVENT_PALETTE, ICECART_FRAMES, ICECART_H, ICECART_W, ICECREAM_CONE } from "../art";
import { Actors } from "../actors";
import { available, awake, bake, clamp, contains, ImageArea, NO_RECTS, pick, sameRects, type EventScene, type SceneArea, type SceneHost } from "../scene";

const DWELL = 6; // s xe đứng bán tối thiểu
const DWELL_MAX = 10;
const EAT = 3.5;
const BELL = 1.2; // s giữa hai lần hiện ♪

type Phase = "in" | "serve" | "out";

interface Cone {
  pet: Pet;
  variant: number;
  t: number;
}

/** V5: xe kem chạy dọc sàn (♪), dừng giữa màn hình 6 s, pet xếp hàng nhận kem ốc quế; bấm xe lúc dừng thì thêm một cây kem cho con xếp cuối. */
export class IceCartScene implements EventScene {
  readonly id = "icecart";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly cw: number;
  private readonly ch: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly stopX: number;
  private readonly speed: number;
  private readonly hit: Rect;
  private readonly actors = new Actors();
  private readonly queue: Pet[] = [];
  private cones: Cone[] = [];
  private x: number;
  private phase: Phase = "in";
  private time = 0;
  private phaseT = 0;
  private bellAt = 0;
  private served = 0;
  private ending = false;
  private images: { cart: HTMLCanvasElement[]; cone: HTMLCanvasElement[] } | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.cw = ICECART_W * s;
    this.ch = ICECART_H * s;
    this.x = this.dir > 0 ? -this.cw : this.W;
    this.stopX = this.W * (0.4 + Math.random() * 0.2) - this.cw / 2;
    this.speed = 70 * s;
    this.hit = { x: 0, y: this.H - this.ch, width: this.cw, height: this.ch };
    this.images = {
      cart: ICECART_FRAMES.map((f) => bake(f, s)),
      cone: CONE_VARIANTS.map((v) => bake(ICECREAM_CONE, s, { ...EVENT_PALETTE, ...v })),
    };
    const awakePets = awake(host.pets());
    for (const p of awakePets) host.speech.react(p, "festive");
    if (awakePets.length > 0) host.speech.react(pick(awakePets), null, "icecartSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    this.phaseT += dt;
    const images = this.images;
    if (!images) return;
    if (this.phase === "in") {
      this.x += this.dir * this.speed * dt;
      if ((this.x - this.stopX) * this.dir >= 0) {
        this.x = this.stopX;
        this.phase = "serve";
        this.phaseT = 0;
        this.openShop();
      }
    } else if (this.phase === "serve") {
      if (this.ending || (this.phaseT >= DWELL && (this.served >= this.queue.length || this.phaseT >= DWELL_MAX))) this.phase = "out";
    } else {
      this.x += this.dir * this.speed * (this.ending ? 6 : 1) * dt;
    }
    this.actors.step(dt, this.host.pets());
    for (const c of this.cones) c.t += dt;
    this.cones = this.cones.filter((c) => c.t < EAT && this.host.pets().includes(c.pet));
    this.bell();
    this.build(images);
    if (this.phase === "out" && (this.dir > 0 ? this.x > this.W : this.x < -this.cw) && this.cones.length === 0) this.done = true;
  }

  /** Xe dừng: pet rảnh xếp hàng phía trước xe, gần xe đứng trước. */
  private openShop(): void {
    const { stage } = this.host;
    const mid = this.x + this.cw / 2;
    const free = this.host.pets().filter((p) => available(p, stage));
    free.sort((a, b) => Math.abs(a.centerX - mid) - Math.abs(b.centerX - mid));
    let off = this.cw / 2;
    for (const p of free) {
      const x = clamp(mid + this.dir * (off + p.width * 0.6), p.width / 2, this.W - p.width / 2);
      off += p.width * 1.1;
      this.queue.push(p);
      this.actors.go(p, x, true, EAT, (q) => this.serve(q));
    }
  }

  private serve(p: Pet): void {
    this.served++;
    if (this.phase === "out" || this.ending) return;
    this.give(p);
  }

  private give(p: Pet): void {
    const variant = Math.floor(Math.random() * CONE_VARIANTS.length);
    const old = this.cones.find((c) => c.pet === p);
    if (old) {
      old.variant = variant;
      old.t = 0;
    } else this.cones.push({ pet: p, variant, t: 0 });
    p.faceTo(this.x + this.cw / 2);
    p.perform(p.has("eat") ? "eat" : "happy", EAT);
    this.host.speech.react(p, "giftFood", "icecreamEat", true);
  }

  /** Ký hiệu ♪ đi theo xe, hiện lại mỗi 1,2 s khi xe còn trong màn hình. */
  private bell(): void {
    if (this.x + this.cw < 0 || this.x > this.W || this.ending) return;
    const at = { x: this.x + this.cw / 2, top: this.H - this.ch - 2, bottom: this.H };
    if (this.time >= this.bellAt) {
      this.bellAt = this.time + BELL;
      this.host.effects.bubble("event:icecart", at, "♪", this.s, BELL + 0.2);
    } else this.host.effects.moveBubble("event:icecart", at);
  }

  click(p: Point): boolean {
    if (this.phase !== "serve" || this.ending || !contains(this.hit, p)) return false;
    const last = this.queue[this.queue.length - 1];
    if (last && this.host.pets().includes(last) && !this.actors.has(last)) this.give(last);
    else if (last) this.host.effects.heart(this.x + this.cw / 2, this.H - this.ch, this.s);
    return true;
  }

  private build(images: NonNullable<IceCartScene["images"]>): void {
    const s = this.s;
    const out: SceneArea[] = [];
    const x = Math.round(this.x);
    if (x + this.cw > 0 && x < this.W) {
      const frame = this.phase === "serve" ? 0 : Math.floor(this.time * 8) % 2;
      this.hit.x = x;
      out.push(new ImageArea({ x, y: this.H - this.ch, width: this.cw, height: this.ch }, `ic|${frame}|${x}`, false, images.cart[frame], 4, this.dir < 0));
    }
    for (const c of this.cones) {
      const b = c.pet.visibleBounds;
      const w = CONE_W * s;
      const h = CONE_H * s;
      const cx = Math.round(c.pet.facing > 0 ? b.x + b.width - w * 0.3 : b.x - w * 0.7);
      const cy = Math.round(b.y + b.height - h - 2 * s);
      const lvl = c.t > EAT - 0.5 ? Math.max(1, Math.ceil(((EAT - c.t) / 0.5) * 4)) : 4;
      out.push(new ImageArea({ x: cx, y: cy, width: w, height: h }, `ec${c.pet.id}|${c.variant}|${cx}|${cy}|${lvl}`, false, images.cone[c.variant], lvl));
    }
    this.areas = out;
    const hits = this.phase === "serve" && !this.ending ? [this.hit] : NO_RECTS;
    if (!sameRects(hits, this.hitRects)) this.hitRects = hits;
  }

  stop(): void {
    if (this.ending) return;
    this.ending = true;
    this.actors.release();
    this.host.effects.clearBubble("event:icecart");
  }

  dispose(): void {
    this.actors.release();
    this.host.effects.clearBubble("event:icecart");
    this.cones = [];
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
