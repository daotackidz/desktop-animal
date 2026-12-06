import type { Point, Rect } from "../core/clickThrough";
import type { Pet } from "../pets/pet";
import type { Actors } from "./actors";
import { available, contains, ImageArea, NO_RECTS, type SceneArea, type SceneHost } from "./scene";

const GRAVITY = 1800;
const FADE = 1;
const HIT_PAD = 4;
const CLAIM_EVERY = 15; // frame giữa hai lần giao việc nhặt

export interface Drop {
  id: number;
  img: HTMLCanvasElement;
  /** Tâm x, mép dưới y. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  air: boolean;
  t: number;
  /** -1: chưa mờ; ≥ 0: giây đã mờ. */
  fade: number;
  tag: number;
  pet: Pet | null;
  hit: Rect;
}

export interface DropOptions {
  /** Giây pet đứng lại sau khi nhặt. */
  hold: number;
  /** Giây vật nằm sàn mà không ai nhặt thì mờ đi. */
  tidy: number;
  /** Tốc độ rơi tối đa px/s (rơi chậm như bó hoa). */
  fall?: number;
  /** Có vùng bấm khi nằm sàn. */
  click?: boolean;
}

/** Vật rơi xuống sàn rồi được pet rảnh gần nhất ra nhặt (bánh trung thu, kẹo, bó hoa): scene lo phần pet làm gì khi nhặt. */
export class Drops {
  items: Drop[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private nextId = 1;
  private tick = 0;
  private stopped = false;
  private dirty = false;

  constructor(
    private readonly host: SceneHost,
    private readonly actors: Actors,
    private readonly onPick: (d: Drop, pet: Pet) => void,
    private readonly opts: DropOptions,
  ) {}

  get empty(): boolean {
    return this.items.length === 0;
  }

  add(img: HTMLCanvasElement, x: number, y: number, tag = 0, vx = 0, vy = 0): Drop {
    const d: Drop = { id: this.nextId++, img, x, y, vx, vy, air: true, t: 0, fade: -1, tag, pet: null, hit: { x: 0, y: 0, width: 0, height: 0 } };
    this.items.push(d);
    return d;
  }

  update(dt: number): void {
    const { width: W, height: H } = this.host.stage;
    this.tick++;
    const maxFall = this.opts.fall ?? Infinity;
    for (const d of this.items) {
      if (d.fade >= 0) {
        d.fade += dt;
        continue;
      }
      if (d.air) {
        d.vy = Math.min(d.vy + GRAVITY * dt, maxFall);
        d.x = Math.min(W - d.img.width / 2, Math.max(d.img.width / 2, d.x + d.vx * dt));
        d.y += d.vy * dt;
        if (d.y >= H && d.vy > 0) {
          d.y = H;
          d.air = false;
          d.t = 0;
          d.hit = { x: Math.round(d.x - d.img.width / 2) - HIT_PAD, y: Math.round(H - d.img.height) - HIT_PAD, width: d.img.width + 2 * HIT_PAD, height: d.img.height + 2 * HIT_PAD };
          this.dirty = true;
        }
        continue;
      }
      d.t += dt;
      if (d.pet && !this.actors.has(d.pet)) d.pet = null;
      if (!d.pet && d.t > this.opts.tidy) this.startFade(d);
    }
    if (!this.stopped && this.tick % CLAIM_EVERY === 0) this.claim();
    const gone = this.items.filter((d) => d.fade >= FADE);
    if (gone.length > 0) this.items = this.items.filter((d) => !gone.includes(d));
    if (this.dirty && this.opts.click) {
      this.dirty = false;
      const hits = this.items.filter((d) => !d.air && d.fade < 0).map((d) => d.hit);
      this.hitRects = hits.length === 0 ? NO_RECTS : hits;
    }
  }

  /** Vật nằm sàn chưa ai nhận: con rảnh gần nhất ra nhặt. */
  private claim(): void {
    for (const d of this.items) {
      if (d.air || d.fade >= 0 || d.pet) continue;
      let best: Pet | null = null;
      for (const p of this.host.pets()) {
        if (!available(p, this.host.stage) || this.actors.has(p)) continue;
        if (!best || Math.abs(p.centerX - d.x) < Math.abs(best.centerX - d.x)) best = p;
      }
      if (!best) return;
      d.pet = best;
      this.actors.go(best, d.x, false, this.opts.hold, (p) => {
        if (!this.items.includes(d)) return; // đã bị bấm lấy mất
        this.items = this.items.filter((o) => o !== d);
        this.dirty = true;
        this.onPick(d, p);
      });
    }
  }

  private startFade(d: Drop): void {
    if (d.fade >= 0) return;
    d.fade = 0;
    this.dirty = true;
  }

  /** Bấm vào vật nằm sàn: lấy vật ra khỏi sàn và trả về nó. */
  take(p: Point): Drop | null {
    const d = this.items.find((o) => !o.air && o.fade < 0 && contains(o.hit, p));
    if (!d) return null;
    this.items = this.items.filter((o) => o !== d);
    this.dirty = true;
    return d;
  }

  build(out: SceneArea[]): void {
    for (const d of this.items) {
      const lvl = d.fade < 0 ? 4 : Math.max(1, Math.ceil((1 - d.fade / FADE) * 4));
      const rect: Rect = { x: Math.round(d.x - d.img.width / 2), y: Math.round(d.y - d.img.height), width: d.img.width, height: d.img.height };
      out.push(new ImageArea(rect, `dr${d.id}|${rect.x}|${rect.y}|${lvl}`, !d.air, d.img, lvl));
    }
  }

  /** Kết thúc nhanh: mọi vật mờ đi, không giao việc mới. */
  stop(): void {
    this.stopped = true;
    for (const d of this.items) this.startFade(d);
  }

  dispose(): void {
    this.items = [];
    this.hitRects = NO_RECTS;
  }
}
