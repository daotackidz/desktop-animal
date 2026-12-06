import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { LION_FRAMES, LION_H, LION_W, LIXI_FRAMES, LIXI_H, LIXI_W } from "../art";
import { available, bake, clamp, contains, ImageArea, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";
import { TRAITS } from "../traits";

const GRAVITY = 1800;
const DRUM = 1.5; // s tiếng trống trước khi lân vào
const PAUSE = 1.6; // s mỗi lần dừng lắc đầu
const FADE = 1;
const TIDY = 18; // s sau khi lân đi, lì xì chưa ai nhặt thì mờ
const HIT_PAD = 4;

interface Lixi {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  air: boolean;
  opened: boolean;
  t: number;
  pet: Pet | null;
  /** -1: chưa mờ; ≥ 0: giây đã mờ. */
  fade: number;
  hit: Rect;
}

type Role = "chase" | "flee";

/** L2a: tiếng trống, lân múa dọc đáy màn hình, 2 lần dừng lắc đầu tung lì xì; pet gan theo lân, pet nhát lùi rồi ra nhặt. */
export class LionScene implements EventScene {
  readonly id = "lion";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly lw: number;
  private readonly lh: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly dur = rand(12, 16);
  private readonly pauseAt = [rand(0.25, 0.4), rand(0.6, 0.75)];
  private progress = 0;
  private time = 0;
  private pause = 0;
  private nextPause = 0;
  private lionIn = true;
  private clickUsed = false;
  private ending = false;
  private lixi: Lixi[] = [];
  private nextId = 1;
  private tick = 0;
  private readonly roles = new Map<Pet, Role>();
  private readonly lionHit: Rect;
  private images: { lion: HTMLCanvasElement[]; lixi: HTMLCanvasElement[] } | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.lw = LION_W * s;
    this.lh = LION_H * s;
    this.lionHit = { x: 0, y: this.H - this.lh, width: this.lw, height: this.lh };
    this.images = { lion: LION_FRAMES.map((f) => bake(f, s)), lixi: LIXI_FRAMES.map((f) => bake(f, s)) };
    this.notice();
  }

  /** Tiếng trống thể hiện bằng chữ gần mép nơi lân sẽ vào; pet đang thức háo hức. */
  private notice(): void {
    const { effects, speech, pets } = this.host;
    const x = clamp(this.dir > 0 ? this.W * 0.08 : this.W * 0.92, 80, this.W - 80);
    effects.bubble("event:drum", { x, top: this.H * 0.62, bottom: this.H * 0.7 }, "Tùng tùng tùng!", this.s, DRUM + 0.5);
    const awake = pets().filter((p) => p.state !== "sleep" && p.state !== "lie");
    for (const p of awake) speech.react(p, "festive");
    if (awake.length > 0) speech.react(pick(awake), null, "lionSeen", true);
  }

  private lionX(): number {
    return this.dir > 0 ? -this.lw + this.progress * (this.W + this.lw) : this.W - this.progress * (this.W + this.lw);
  }

  update(dt: number): void {
    this.time += dt;
    const images = this.images;
    if (!images) return;
    this.tick++;
    const wasIn = this.lionIn;
    if (this.lionIn && this.time >= DRUM) this.stepLion(dt);
    if (wasIn && !this.lionIn) this.settle();

    const claim = this.tick % 15 === 0;
    for (const l of this.lixi) {
      this.stepLixi(l, dt);
      if (claim && !this.ending && l.fade < 0 && !l.pet && !l.air && !l.opened) this.assign(l);
    }
    if (this.tick % 12 === 0 && this.roles.size > 0) this.stepPets();
    const gone = this.lixi.filter((l) => l.fade >= FADE);
    if (gone.length > 0) this.lixi = this.lixi.filter((l) => !gone.includes(l));
    this.build(images);
    if (!this.lionIn && this.lixi.length === 0) this.done = true;
  }

  private stepLion(dt: number): void {
    if (this.pause > 0) {
      this.pause -= dt;
      return;
    }
    if (this.progress === 0) this.scare();
    this.progress += (dt / this.dur) * (this.ending ? 8 : 1);
    if (this.progress >= 1) {
      this.lionIn = false;
      return;
    }
    if (this.nextPause < this.pauseAt.length && this.progress >= this.pauseAt[this.nextPause] && !this.ending) {
      this.nextPause++;
      this.pause = PAUSE;
      this.throwLixi(Math.round(rand(2, 3)));
    }
  }

  /** Lân vừa vào: pet gan chạy theo, pet nhát lùi ra xa. */
  private scare(): void {
    if (this.roles.size > 0) return;
    const { stage, speech } = this.host;
    for (const p of this.host.pets()) {
      if (!available(p, stage)) continue;
      const brave = TRAITS[p.config.kind].brave;
      if (brave === 1) continue;
      p.engaged = true;
      this.roles.set(p, brave === 2 ? "chase" : "flee");
      if (brave === 0) speech.react(p, "festive", "lionScared");
    }
  }

  /** Mỗi 0,4 s: con gan bám theo lân, con nhát lùi; lân đi qua rồi thì con nhát được tự do nhặt lì xì. */
  private stepPets(): void {
    const cx = this.lionX() + this.lw / 2;
    for (const [p, role] of this.roles) {
      if (!p.engaged || !this.host.pets().includes(p)) {
        this.roles.delete(p);
        continue;
      }
      if (role === "chase") {
        if (Math.abs(cx - p.centerX) > p.width) p.walkTo(clamp(cx, p.width / 2, this.W - p.width / 2), true);
        continue;
      }
      if (!this.lionIn || (cx - p.centerX) * this.dir > p.width) {
        this.free(p); // lân đã đi qua con này
      } else {
        const away = p.centerX < cx ? -1 : 1;
        p.walkTo(clamp(cx + away * 320, p.width / 2, this.W - p.width / 2), true);
      }
    }
  }

  private free(p: Pet): void {
    this.roles.delete(p);
    if (p.engaged) p.release("idle");
  }

  /** Lân ra khỏi màn hình: các con theo lân dừng lại. */
  private settle(): void {
    for (const p of [...this.roles.keys()]) this.free(p);
  }

  private throwLixi(n: number): void {
    const cx = this.lionX() + this.lw / 2;
    for (let i = 0; i < n; i++) {
      this.lixi.push({
        id: this.nextId++,
        x: cx + rand(-this.lw * 0.2, this.lw * 0.2),
        y: this.H - this.lh * 0.7,
        vx: rand(-90, 90) + this.dir * 40,
        vy: -rand(420, 620),
        air: true,
        opened: false,
        t: 0,
        pet: null,
        fade: -1,
        hit: { x: 0, y: 0, width: 0, height: 0 },
      });
    }
  }

  private stepLixi(l: Lixi, dt: number): void {
    l.t += dt;
    if (l.pet && (!l.pet.engaged || !this.host.pets().includes(l.pet))) l.pet = null;
    if (l.fade >= 0) {
      l.fade += dt;
      return;
    }
    if (l.air) {
      l.vy += GRAVITY * dt;
      l.x = clamp(l.x + l.vx * dt, LIXI_W * this.s, this.W - LIXI_W * this.s);
      l.y += l.vy * dt;
      if (l.y >= this.H && l.vy > 0) {
        l.y = this.H;
        l.air = false;
        l.t = 0;
        const w = LIXI_W * this.s + 2 * HIT_PAD;
        l.hit = { x: Math.round(l.x - w / 2), y: Math.round(l.y - LIXI_H * this.s) - HIT_PAD, width: w, height: LIXI_H * this.s + 2 * HIT_PAD };
        this.hitRects = this.collectHits();
      }
      return;
    }
    if (l.opened) {
      if (l.t > 1.2) this.startFade(l);
    } else if (l.pet?.arrived) {
      this.open(l, l.pet);
    } else if (!this.lionIn && l.t > TIDY) this.startFade(l);
  }

  /** Con rảnh gần nhất ra nhặt (không tính con đang theo/né lân). */
  private assign(l: Lixi): void {
    const { stage } = this.host;
    let best: Pet | null = null;
    for (const p of this.host.pets()) {
      if (!available(p, stage) || this.lixi.some((o) => o.pet === p)) continue;
      if (!best || Math.abs(p.centerX - l.x) < Math.abs(best.centerX - l.x)) best = p;
    }
    if (!best) return;
    l.pet = best;
    best.engaged = true;
    best.walkTo(l.x, true);
  }

  private open(l: Lixi, p: Pet): void {
    const { effects, speech } = this.host;
    l.opened = true;
    l.t = 0;
    p.faceTo(l.x);
    p.perform("happy", 2);
    effects.stars(l.x, l.y - LIXI_H * this.s, LIXI_W * this.s, this.s, 1.2, 0, 5);
    speech.react(p, "gift", "lixiOpen", true);
    this.free(p);
    this.hitRects = this.collectHits();
  }

  private startFade(l: Lixi): void {
    if (l.fade >= 0) return;
    if (l.pet?.engaged) l.pet.release("idle");
    l.pet = null;
    l.fade = 0;
    this.hitRects = this.collectHits();
  }

  click(p: Point): boolean {
    if (this.ending) return false;
    for (const l of this.lixi) {
      if (l.air || l.opened || l.fade >= 0 || !contains(l.hit, p)) continue;
      const { effects, speech } = this.host;
      l.opened = true;
      l.t = 0;
      effects.stars(l.x, l.y - LIXI_H * this.s, LIXI_W * this.s, this.s, 1.2, 0, 5);
      let near: Pet | null = null;
      for (const q of this.host.pets()) if (q.state !== "sleep" && (!near || Math.abs(q.centerX - l.x) < Math.abs(near.centerX - l.x))) near = q;
      if (near) {
        const b = near.visibleBounds;
        effects.heart(b.x + b.width / 2, b.y, this.s);
        speech.react(near, "gift", "lixiOpen", true);
      }
      this.hitRects = this.collectHits();
      return true;
    }
    if (this.lionIn && this.time >= DRUM && !this.clickUsed && this.pause <= 0 && contains(this.lionHit, p)) {
      this.clickUsed = true;
      this.pause = PAUSE;
      this.throwLixi(1);
      return true;
    }
    return false;
  }

  private collectHits(): readonly Rect[] {
    const hits: Rect[] = [];
    for (const l of this.lixi) if (!l.air && !l.opened && l.fade < 0) hits.push(l.hit);
    if (this.lionVisible() && !this.clickUsed && !this.ending) hits.push(this.lionHit);
    return hits.length === 0 ? NO_RECTS : hits;
  }

  private lionVisible(): boolean {
    return this.lionIn && this.time >= DRUM;
  }

  private build(images: NonNullable<LionScene["images"]>): void {
    const s = this.s;
    const out: SceneArea[] = [];
    for (const l of this.lixi) {
      const w = LIXI_W * s;
      const h = LIXI_H * s;
      const frame = l.air ? Math.floor(l.t * 10) % 2 : l.opened ? 1 : 0;
      const rect: Rect = { x: Math.round(l.x - w / 2), y: Math.round(l.y - h), width: w, height: h };
      const lvl = l.fade < 0 ? (l.opened ? Math.max(1, Math.ceil((1 - l.t / 1.2) * 4)) : 4) : Math.max(1, Math.ceil((1 - l.fade / FADE) * 4));
      out.push(new ImageArea(rect, `lx${l.id}|${frame}|${rect.x}|${rect.y}|${lvl}`, true, images.lixi[frame], lvl));
    }
    let lionShown = false;
    if (this.lionVisible()) {
      const x = Math.round(this.lionX());
      const frame = Math.floor(this.time * (this.pause > 0 ? 10 : 8)) % 4;
      const y = this.H - this.lh;
      this.lionHit.x = x;
      lionShown = x + this.lw > 0 && x < this.W;
      if (lionShown) out.push(new ImageArea({ x, y, width: this.lw, height: this.lh }, `ln|${frame}|${x}`, false, images.lion[frame], 4, this.dir < 0));
    }
    this.areas = out;
    const hits = this.collectHits();
    if (hits.length !== this.hitRects.length || hits.some((r, i) => r !== this.hitRects[i])) this.hitRects = hits;
  }

  stop(): void {
    if (this.ending) return;
    this.ending = true;
    for (const l of this.lixi) this.startFade(l);
    this.settle();
  }

  dispose(): void {
    for (const l of this.lixi) if (l.pet?.engaged) l.pet.release("idle");
    for (const p of [...this.roles.keys()]) this.free(p);
    this.lixi = [];
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
