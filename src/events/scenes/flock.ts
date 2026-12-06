import type { Point, Rect } from "../../core/clickThrough";
import { CALLS } from "../../pets/phrases";
import { BIRD_FRAMES, BIRD_H, BIRD_W } from "../art";
import { available, bake, blit, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const SPAN = 8; // s bay ngang màn hình
const SCATTER = 2.8; // s tản ra rồi xếp lại
const FPS = 8;

/** Cả đàn là một vùng vẽ: hộp bao các con chim, key theo vị trí đầu đàn, nhịp cánh và đợt tản. */
class FlockArea implements SceneArea {
  readonly under = false;
  constructor(readonly rect: Rect, readonly key: string, private readonly scene: FlockScene) {}
  draw(ctx: CanvasRenderingContext2D): void {
    this.scene.drawBirds(ctx);
  }
}

/** V4: 5–7 chim bay hình chữ V ngang trời trong 8 s; bấm đàn thì tản ra rồi xếp lại; bird/duck bay nhập đàn một đoạn. */
export class FlockScene implements EventScene {
  readonly id = "flock";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[];
  private readonly s: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly n = Math.round(rand(5, 7));
  private readonly offX = new Float32Array(this.n);
  private readonly offY = new Float32Array(this.n);
  private readonly sx = new Float32Array(this.n);
  private readonly sy = new Float32Array(this.n);
  private readonly bx = new Float32Array(this.n);
  private readonly by = new Float32Array(this.n);
  private readonly hit: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private images: HTMLCanvasElement[] | null;
  private readonly reach: number;
  private readonly speed: number;
  private lx = 0;
  private readonly ly: number;
  private time = 0;
  private scatter = SCATTER;
  private seq = 0;
  private rate = 1;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    const { width: W, height: H } = host.stage;
    this.images = BIRD_FRAMES.map((f) => bake(f, s, { o: "#2a1b2e" }));
    for (let i = 0; i < this.n; i++) {
      const row = Math.ceil(i / 2);
      const side = i % 2 === 1 ? 1 : -1;
      this.offX[i] = -this.dir * row * 10 * s;
      this.offY[i] = i === 0 ? 0 : side * row * 5 * s;
    }
    this.reach = Math.ceil(this.n / 2) * 10 * s + BIRD_W * s;
    this.speed = (W + 2 * this.reach) / SPAN;
    this.lx = this.dir > 0 ? -this.reach : W + this.reach;
    this.ly = Math.round(H * rand(0.12, 0.28));
    this.hitRects = [this.hit];
    this.notice();
  }

  private notice(): void {
    const { stage, speech } = this.host;
    const free = this.host.pets().filter((p) => available(p, stage));
    for (const p of free) {
      const kind = p.config.kind;
      p.faceTo(this.dir > 0 ? 0 : stage.width);
      if ((kind === "bird" || kind === "duck") && p.has("fly")) p.perform("fly", rand(3, 5));
      else if (kind === "cat") p.perform(p.has("sit") ? "sit" : "idle", 5);
      else if (kind === "rooster") speech.shout(p, CALLS.rooster);
    }
    const talkers = free.filter((p) => p.canTalk && p.config.kind !== "rooster");
    if (talkers.length > 0) speech.react(pick(talkers), null, "flockSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    const { width: W } = this.host.stage;
    this.lx += this.dir * this.speed * this.rate * dt;
    if (this.scatter < SCATTER) this.scatter += dt;
    const k = this.scatter < SCATTER ? Math.sin((Math.PI * this.scatter) / SCATTER) : 0;
    const s = this.s;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < this.n; i++) {
      const x = Math.round((this.lx + this.offX[i] + this.sx[i] * k) / s) * s;
      const y = Math.round((this.ly + this.offY[i] + this.sy[i] * k) / s) * s;
      this.bx[i] = x;
      this.by[i] = y;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + BIRD_W * s);
      y1 = Math.max(y1, y + BIRD_H * s);
    }
    const out = this.dir > 0 ? x0 > W : x1 < 0;
    if (out) {
      this.done = true;
      return;
    }
    const rect = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    this.hit.x = x0;
    this.hit.y = y0;
    this.hit.width = rect.width;
    this.hit.height = rect.height;
    const beat = Math.floor(this.time * FPS);
    this.areas = [new FlockArea(rect, `fl|${Math.round(this.lx / s)}|${beat & 1}|${this.seq}|${Math.round(k * 16)}`, this)];
  }

  drawBirds(ctx: CanvasRenderingContext2D): void {
    const images = this.images;
    if (!images) return;
    const beat = Math.floor(this.time * FPS);
    const s = this.s;
    for (let i = 0; i < this.n; i++) {
      blit(ctx, images[(beat + i) & 1], { x: this.bx[i], y: this.by[i], width: BIRD_W * s, height: BIRD_H * s }, false);
    }
  }

  click(p: Point): boolean {
    if (this.scatter < SCATTER || this.rate > 1 || !contains(this.hit, p)) return false;
    this.scatter = 0;
    this.seq++;
    const reach = 40 * this.s;
    for (let i = 0; i < this.n; i++) {
      this.sx[i] = rand(-reach, reach);
      this.sy[i] = rand(-reach, reach * 0.6);
    }
    return true;
  }

  stop(): void {
    this.rate = 6;
    this.hitRects = NO_RECTS;
  }

  dispose(): void {
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
