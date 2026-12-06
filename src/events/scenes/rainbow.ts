import type { Point, Rect } from "../../core/clickThrough";
import { available, clamp, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const COLORS = ["#e63946", "#f58a1f", "#ffd23f", "#5fb84a", "#7cc0f0", "#2f6bb0", "#9b6be0"];
const FADE_IN = 2;
const HOLD = 15;
const FADE_OUT = 3;
const LEVELS = 6; // số bậc alpha: key chỉ đổi tối đa 6 lần mỗi chiều
const MAX_ALPHA = 0.55;
const PAD = 4;

/** Cung 7 màu vẽ một lần ra canvas, chỉ đổi alpha theo 6 bậc. */
class RainbowArea implements SceneArea {
  readonly under = true;
  readonly key: string;
  constructor(readonly rect: Rect, private readonly img: HTMLCanvasElement, private readonly lvl: number) {
    this.key = `rb|${lvl}|${rect.x}`;
  }
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.globalAlpha = (this.lvl / LEVELS) * MAX_ALPHA;
    ctx.drawImage(this.img, this.rect.x, this.rect.y);
    ctx.globalAlpha = 1;
  }
}

/** W2: cầu vồng hiện dần 2 s, giữ 15 s, mờ dần 3 s; pet đang thức ngồi quay mặt về phía nó. */
export class RainbowScene implements EventScene {
  readonly id = "rainbow";
  done = false;
  areas: readonly SceneArea[] = [];
  readonly hitRects = NO_RECTS;
  private img: HTMLCanvasElement | null;
  private readonly rect: Rect;
  private readonly cx: number;
  private time = 0;
  private lvl = 0;
  private readonly end = FADE_IN + HOLD + FADE_OUT;

  constructor(private readonly host: SceneHost) {
    const { width: W, height: H } = host.stage;
    const R = Math.round(clamp(Math.min(W * 0.28, H * 0.55), 120, 700));
    const band = Math.max(4, Math.round(R * 0.045));
    this.cx = Math.round(rand(Math.min(R + 10, W / 2), Math.max(W - R - 10, W / 2)));
    this.rect = { x: this.cx - R - PAD, y: H - R - PAD, width: 2 * R + 2 * PAD, height: R + PAD };
    const canvas = document.createElement("canvas");
    canvas.width = this.rect.width;
    canvas.height = this.rect.height;
    const ctx = canvas.getContext("2d")!;
    ctx.lineWidth = band;
    COLORS.forEach((color, i) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(R + PAD, R + PAD, R - band * (i + 0.5), Math.PI, 2 * Math.PI);
      ctx.stroke();
    });
    this.img = canvas;
    this.notice();
  }

  private notice(): void {
    const { stage, speech } = this.host;
    const free = this.host.pets().filter((p) => available(p, stage));
    for (const p of free) {
      p.faceTo(this.cx);
      p.perform(p.has("sit") ? "sit" : "idle", rand(6, 10));
      speech.react(p, "festive");
    }
    const talkers = free.filter((p) => p.canTalk);
    if (talkers.length > 0) speech.react(pick(talkers), null, "rainbowSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    const level = t < FADE_IN ? t / FADE_IN : t < FADE_IN + HOLD ? 1 : Math.max(0, 1 - (t - FADE_IN - HOLD) / FADE_OUT);
    const lvl = Math.ceil(level * LEVELS - 1e-6);
    if (lvl !== this.lvl && this.img) {
      this.lvl = lvl;
      this.areas = lvl > 0 ? [new RainbowArea(this.rect, this.img, lvl)] : [];
    }
    if (t >= this.end) this.done = true;
  }

  click(_p: Point): boolean {
    return false;
  }

  stop(): void {
    this.time = Math.max(this.time, FADE_IN + HOLD + FADE_OUT - 0.8);
  }

  dispose(): void {
    this.img = null;
    this.areas = [];
    this.done = true;
  }
}
