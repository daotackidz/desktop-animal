import type { Point } from "../core/clickThrough";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Chỗ đặt bong bóng: đuôi ở (x, top) trên đầu pet; sát mép trên thì đặt dưới chân `bottom`. */
export interface BubbleAnchor {
  x: number;
  top: number;
  bottom: number;
}

export interface BubbleStyle {
  /** Màu nền (mặc định trắng). */
  bg?: string;
  /** Câu nhắc nhở: thêm vạch xanh bên trái. */
  reminder?: boolean;
  /** Nói mớ: chữ nghiêng, nền mờ. */
  dream?: boolean;
  /** Nâng bong bóng lên chừng này px (đuôi kéo dài thành vạch) để không che bong bóng khác. */
  lift?: number;
}

export interface FxCluster {
  rect: Box;
  key: string;
  items: Particle[];
}

/** Phần Effects cần của Stage (mô phỏng không có canvas thì chỉ ước lượng bề rộng chữ). */
interface Screen {
  width: number;
  ctx?: CanvasRenderingContext2D;
}

export interface Particle {
  kind: "dust" | "zzz" | "heart" | "star" | "treat" | "bubble" | "butterfly";
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  /** Chỉ cho star: (x, y) là tâm quỹ đạo, phase là góc lúc age = 0. */
  phase?: number;
  radius?: number;
  /** Chỉ cho treat: y của mặt đất nó rơi xuống. */
  floor?: number;
  /** Chỉ cho bubble: chữ, id pet nói, các dòng, bề rộng chữ đo lúc tạo, chân pet và kiểu. (x, y) là đầu đuôi. */
  text?: string;
  owner?: string;
  lines?: string[];
  textW?: number;
  icon?: string[];
  bottom?: number;
  style?: BubbleStyle;
  /** Chỉ cho butterfly: điểm xuất phát; (x, y) được tính lại theo nhịp vỗ cánh. */
  x0?: number;
  y0?: number;
  /** Chỉ cho butterfly: kiểu vật bay (mặc định bướm). */
  variant?: FlierKind;
  /** leaf: giây lúc lá chạm đất, sau đó nằm yên; soap/leaf dùng floor làm mặt đỡ. */
  land?: number;
  /** dust: màu riêng (giọt nước, tia lửa, bọt vỡ). */
  color?: string;
}

/** Vật bay dùng chung luồng đuổi của bướm. */
export type FlierKind = "butterfly" | "leaf" | "soap";

const HEART = [".oo.oo.", "oppoppo", "oppppwo", ".opppo.", "..opo..", "...o..."];
const Z = ["oooo", "..o.", ".o..", "oooo"];
const STAR = ["..o..", ".oyo.", "oyyyo", ".oyo.", "..o.."];
const TREAT = [".oooo.", "oyyoyo", "oyyyyo", "ooyyoo", ".oooo."];
const TREAT_LIFE = 30;
const TREAT_GRAVITY = 1400;
const STAR_SPIN = 7; // rad/s
const BUBBLE_FADE = 0.25; // phần cuối đời bong bóng mờ dần
const BUBBLE_POP = 0.1; // s đầu tiên vẽ ở 70% kích thước
const WORD_STEP = 0.12; // s giữa hai lần hiện thêm chữ
const WORD_STEPS = 5; // gõ theo từ: tối đa chừng này lần vẽ lại
const MAX_LINE = 24;
const ICONS: Record<string, string[]> = {
  "{lửa}": ["..r..", ".ryr.", "ryyyr", "ryyyr", ".rrr."],
  "{hạt}": ["..o..", ".owo.", ".owo.", ".owo.", "..o.."],
};
const BUTTERFLY = [
  ["oo.oo", "pyoyp", ".pop.", "..o.."],
  [".....", "oyoyo", "pyoyp", "..o.."],
];
const LEAF = [
  ["..mkk.", ".mkkkm", "mkkkm.", "kkmm..", ".m...."],
  [".kkm..", "mkkkm.", ".mkkkm", "..mmkk", "....m."],
  ["......", ".mkkm.", "mkkkkm", ".mmmm."],
];
const SOAP = ["..qqq..", ".quwuq.", "quwuuuq", "quuuuvq", "quuuvvq", ".quuvq.", "..qqq.."];
const LEAF_FALL = 18; // px/s mỗi ô hiệu ứng
const LEAF_SWAY = 7;
const LEAF_REST = 5; // s nằm yên dưới đất
const SOAP_RISE = 6; // px/s mỗi ô hiệu ứng
const SOAP_DRIFT = 5;
const FLIER_FADE = 0.8;
const MAX_PARTICLES = 60;
const BUTTERFLY_FPS = 8; // vỗ cánh và bước di chuyển: vẽ lại tối đa chừng này lần/giây
const BUTTERFLY_SPEED = 45; // px/s
const BUTTERFLY_LEAVE = 2.5; // giây cuối bay vút lên rồi biến mất

/** Lightweight pixel-style particle system shared by all pets. */
export class Effects {
  private particles: Particle[] = [];

  dust(x: number, y: number, count = 3, dir = 0, color?: string): void {
    for (let i = 0; i < count; i++) {
      // trần số hạt: vượt thì bỏ hạt bụi cũ nhất
      if (this.particles.length >= MAX_PARTICLES) {
        const old = this.particles.findIndex((p) => p.kind === "dust");
        if (old < 0) return;
        this.particles.splice(old, 1);
      }
      this.particles.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 10,
        y: y - Math.random() * 4,
        vx: -dir * (20 + Math.random() * 30) + (Math.random() - 0.5) * 30,
        vy: -(10 + Math.random() * 25),
        age: 0,
        life: 0.4 + Math.random() * 0.3,
        size: 2 + Math.floor(Math.random() * 3),
        color,
      });
    }
  }

  zzz(x: number, y: number, size: number): void {
    this.particles.push({ kind: "zzz", x, y, vx: 12, vy: -18, age: 0, life: 2.2, size });
  }

  heart(x: number, y: number, size: number): void {
    this.particles.push({
      kind: "heart",
      x: x + (Math.random() - 0.5) * 16,
      y,
      vx: (Math.random() - 0.5) * 20,
      vy: -40 - Math.random() * 20,
      age: 0,
      life: 1.2,
      size,
    });
  }

  /** `count` stars orbiting (x, y) for `life` seconds; `elapsed` keeps the spin continuous across repeated calls. */
  stars(x: number, y: number, radius: number, size: number, life: number, elapsed: number, count = 3): void {
    for (let i = 0; i < count; i++) {
      const a = elapsed * STAR_SPIN + (i * Math.PI * 2) / count;
      this.particles.push({ kind: "star", x, y, vx: 0, vy: 0, age: 0, life, size, phase: a, radius });
    }
  }

  constructor(private readonly screen: Screen = { width: Infinity }) {}

  /** Bong bóng có chữ hoặc ký hiệu; thay bong bóng cũ của cùng `owner`. Câu dài hơn 24 ký tự xuống 2 dòng. */
  bubble(owner: string, at: BubbleAnchor, text: string, size: number, life: number, style: BubbleStyle = {}): void {
    this.particles = this.particles.filter((p) => p.owner !== owner);
    this.particles.push(this.makeBubble(owner, at, text, size, life, style));
  }

  /** Bong bóng đi theo pet; renderKey lượng tử theo ô nên nhích dưới một ô không phải vẽ lại. */
  moveBubble(owner: string, at: BubbleAnchor): void {
    const p = this.particles.find((q) => q.owner === owner);
    if (!p) return;
    p.x = at.x;
    p.y = at.top;
    p.bottom = at.bottom;
  }

  clearBubble(owner: string): void {
    this.particles = this.particles.filter((p) => p.owner !== owner);
  }

  /** Chủ các bong bóng chữ đang hiện (bong bóng ký hiệu một ký tự không tính). */
  get talkers(): string[] {
    return this.particles.filter(isText).map((p) => p.owner ?? "");
  }

  /**
   * Độ nâng để bong bóng mới không chạm bong bóng chữ khác: 0, hoặc một tầng trên bong bóng bị chạm;
   * null nếu nâng rồi vẫn chạm hoặc chạm mép trên.
   */
  fit(owner: string, at: BubbleAnchor, text: string, size: number): number | null {
    const others = this.particles.filter((p) => isText(p) && p.owner !== owner).map((p) => this.box(p));
    const probe = this.makeBubble(owner, at, text, size, 1, {});
    const box = this.box(probe);
    const hit = others.find((o) => touches(o, box));
    if (!hit) return 0;
    if (box.below) return null;
    const lift = box.y + box.height - hit.y + 2 * box.s;
    probe.style = { lift };
    const raised = this.box(probe);
    return raised.below || others.some((o) => touches(o, raised)) ? null : lift;
  }

  /** Chủ bong bóng chữ dưới điểm `pt`. */
  bubbleAt(pt: Point): string | null {
    for (const p of this.particles) {
      if (!isText(p)) continue;
      const b = this.box(p);
      if (pt.x >= b.x && pt.x <= b.x + b.width && pt.y >= b.y && pt.y <= b.y + b.height) return p.owner ?? null;
    }
    return null;
  }

  get bubbleRects(): Box[] {
    return this.particles.filter(isText).map((p) => this.box(p));
  }

  private makeBubble(owner: string, at: BubbleAnchor, text: string, size: number, life: number, style: BubbleStyle): Particle {
    const token = Object.keys(ICONS).find((k) => text.includes(k));
    const plain = token ? text.replace(token, "").trim() : text;
    const lines = [...plain].length > MAX_LINE ? splitLine(plain) : [plain];
    const p: Particle = { kind: "bubble", x: at.x, y: at.top, bottom: at.bottom, vx: 0, vy: 0, age: 0, life, size, text: plain, owner, lines, style };
    if (token) p.icon = ICONS[token];
    const font = bubbleFont(p);
    const ctx = this.screen.ctx;
    if (ctx) ctx.font = fontOf(p, font);
    // đo một lần lúc tạo; không có canvas (mô phỏng) thì ước lượng
    const widths = lines.map((l) => (ctx ? ctx.measureText(l).width : [...l].length * font * 0.55));
    p.textW = Math.max(...widths) + (token ? iconWidth(font) : 0);
    return p;
  }

  private box(p: Particle): Box & { below: boolean; s: number } {
    const l = bubbleLayout(p, this.screen.width);
    return { x: l.x0, y: l.below ? l.y0 - l.tail : l.y0, width: l.w, height: l.h + l.tail, below: l.below, s: l.s };
  }

  /** Bướm bay ngang từ (x, y) theo hướng `dir` trong `life` giây (dùng chung, mỗi lúc một con). */
  releaseButterfly(x: number, y: number, dir: 1 | -1, size: number, life: number, variant: FlierKind = "butterfly", floor = y): void {
    this.particles = this.particles.filter((p) => p.kind !== "butterfly");
    const p: Particle = { kind: "butterfly", x, y, vx: dir * BUTTERFLY_SPEED, vy: 0, age: 0, life, size, x0: x, y0: y, variant };
    if (variant === "leaf") {
      // lá rơi từ trên cao xuống mặt đỡ `floor`, nằm yên LEAF_REST giây
      const fall = (LEAF_FALL * size);
      p.land = Math.max(0, floor - y) / fall;
      p.floor = floor;
      p.life = p.land + LEAF_REST;
    }
    this.particles.push(p);
  }

  get butterfly(): { x: number; y: number; variant: FlierKind; landed: boolean } | null {
    const p = this.particles.find((q) => q.kind === "butterfly");
    return p ? { x: p.x, y: p.y, variant: p.variant ?? "butterfly", landed: p.land !== undefined && p.age >= p.land } : null;
  }

  /** Hộp của bong bóng xà phòng đang bay (để bấm và để pet chạm). */
  get soapRect(): Box | null {
    const p = this.particles.find((q) => q.kind === "butterfly" && q.variant === "soap");
    if (!p) return null;
    const s = Math.max(1, Math.round(p.size));
    return { x: p.x - 3.5 * s, y: p.y - 7 * s, width: 7 * s, height: 7 * s };
  }

  /** Bong bóng xà phòng vỡ thành 4 chấm; false nếu không có. */
  popSoap(): boolean {
    const r = this.soapRect;
    if (!r) return false;
    this.particles = this.particles.filter((p) => p.variant !== "soap");
    this.dust(r.x + r.width / 2, r.y + r.height / 2, 4, 0, "#bfe6ff");
    return true;
  }

  /** A treat dropping from the top of the screen at `x` onto the floor `floor`. */
  dropTreat(x: number, floor: number, size: number): void {
    this.particles.push({ kind: "treat", x, y: 0, vx: 0, vy: 0, age: 0, life: TREAT_LIFE, size, floor });
  }

  get hasTreat(): boolean {
    return this.particles.some((p) => p.kind === "treat");
  }

  get treatLanded(): boolean {
    return this.particles.some((p) => p.kind === "treat" && p.y >= (p.floor ?? 0));
  }

  eatTreat(): void {
    this.particles = this.particles.filter((p) => p.kind !== "treat");
  }

  get active(): boolean {
    return this.particles.length > 0;
  }

  /**
   * Vùng màn hình của các hạt (có lề), kèm khóa đổi khi hình trong vùng đổi. Hạt chồng lên nhau gộp chung một vùng;
   * hạt ở xa nhau (Zzz của hai pet, bong bóng) thì tách vùng, để chỉ vẽ lại vùng nào đổi.
   */
  clusters(): FxCluster[] {
    const out: FxCluster[] = [];
    for (const p of this.particles) {
      // hearts/Z are drawn centered above (x, y) and grow with size
      const r = p.kind === "dust" ? p.size + 2 : p.size * 9 + 4 + (p.radius ?? 0);
      const b = p.kind === "bubble" ? this.box(p) : { x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r };
      const hit = out.find(({ rect: o }) => o.x <= b.x + b.width && b.x <= o.x + o.width && o.y <= b.y + b.height && b.y <= o.y + o.height);
      if (!hit) {
        out.push({ rect: b, key: particleKey(p), items: [p] });
        continue;
      }
      const o = hit.rect;
      const right = Math.max(o.x + o.width, b.x + b.width);
      const bottom = Math.max(o.y + o.height, b.y + b.height);
      o.x = Math.min(o.x, b.x);
      o.y = Math.min(o.y, b.y);
      o.width = right - o.x;
      o.height = bottom - o.y;
      hit.key += `|${particleKey(p)}`;
      hit.items.push(p);
    }
    return out;
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.age += dt;
      if (p.kind === "butterfly") {
        moveButterfly(p);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "dust") p.vy += 60 * dt;
      if (p.kind === "zzz") p.vx = 12 * Math.cos(p.age * 3);
      if (p.kind === "treat") {
        const floor = p.floor ?? 0;
        if (p.y >= floor) {
          p.y = floor;
          p.vy = 0;
        } else p.vy += TREAT_GRAVITY * dt;
      }
    }
    if (this.particles.some((p) => p.age >= p.life)) this.particles = this.particles.filter((p) => p.age < p.life);
  }

  /** Vẽ các hạt `items` (mặc định tất cả). */
  draw(ctx: CanvasRenderingContext2D, items: readonly Particle[] = this.particles): void {
    for (const p of items) {
      const t = p.age / p.life;
      ctx.globalAlpha = alpha(p);
      if (p.kind === "dust") {
        ctx.fillStyle = p.color ?? "#d8cbb8";
        const s = Math.max(1, Math.round(p.size * (1 - t * 0.5)));
        ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
      } else if (p.kind === "zzz") {
        const size = zzzSize(p);
        const s = Math.max(1, Math.round(size));
        // dark drop shadow keeps the white Z readable on light and dark wallpapers
        drawPixels(ctx, Z, p.x + s, p.y + s, size, "#3a2340");
        drawPixels(ctx, Z, p.x, p.y, size, "#ffffff");
      } else if (p.kind === "treat") {
        drawPixels(ctx, TREAT, p.x, p.y, p.size);
      } else if (p.kind === "bubble") {
        drawBubble(ctx, p, this.screen.width);
      } else if (p.kind === "butterfly") {
        const v = p.variant ?? "butterfly";
        drawPixels(ctx, v === "leaf" ? LEAF[leafFrame(p)] : v === "soap" ? SOAP : BUTTERFLY[wingFrame(p)], p.x, p.y, p.size);
      } else if (p.kind === "star") {
        const a = (p.phase ?? 0) + p.age * STAR_SPIN;
        const r = p.radius ?? 0;
        drawPixels(ctx, STAR, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.35, p.size);
      } else {
        drawPixels(ctx, HEART, p.x, p.y, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Đổi chỉ khi hạt nhích đủ một ô pixel, mờ đi thấy được hoặc đổi hình; không đổi thì không cần vẽ lại. */
function particleKey(p: Particle): string {
  const cell = Math.max(1, Math.round(p.kind === "zzz" ? zzzSize(p) : p.size));
  const spin =
    p.kind === "star" ? Math.round(p.age * STAR_SPIN * 3)
    : p.kind === "butterfly" ? (p.variant === "leaf" ? leafFrame(p) : p.variant === "soap" ? 0 : wingFrame(p))
    : p.kind === "bubble" ? `${p.age < BUBBLE_POP ? "p" : ""}${shownWords(p)},${Math.round((p.bottom ?? 0) / cell)},${p.style?.lift ?? 0}`
    : 0;
  return `${p.kind}${Math.round(p.x / cell)},${Math.round(p.y / cell)},${cell},${Math.round(alpha(p) * 8)},${spin}${p.text ?? ""}`;
}

function alpha(p: Particle): number {
  const t = p.age / p.life;
  // bánh chỉ mờ dần ở 10% cuối đời
  if (p.kind === "treat") return Math.min(1, (1 - t) * 10);
  if (p.kind === "butterfly" && p.variant && p.variant !== "butterfly") return Math.max(0, Math.min(1, (p.life - p.age) / FLIER_FADE));
  if (p.kind === "bubble" || p.kind === "butterfly") return Math.min(1, (1 - t) / BUBBLE_FADE);
  return Math.max(0, 1 - t * t);
}

function bubbleFont(p: Particle): number {
  return 9 + 2 * p.size;
}

function wingFrame(p: Particle): number {
  return Math.floor(p.age * BUTTERFLY_FPS) % 2;
}

/** Lá: hai khung nghiêng xen kẽ khi rơi, khung nằm phẳng khi đã chạm đất. */
function leafFrame(p: Particle): number {
  return p.land !== undefined && p.age >= p.land ? 2 : Math.floor(p.age * 3) % 2;
}

/** Vị trí chỉ đổi theo bước BUTTERFLY_FPS để vùng vẽ lại không đổi mỗi frame. */
function moveButterfly(p: Particle): void {
  const t = Math.floor(p.age * BUTTERFLY_FPS) / BUTTERFLY_FPS;
  if (p.variant === "leaf") {
    const fall = Math.min(t, p.land ?? 0);
    p.x = (p.x0 ?? 0) + Math.sin(fall * 1.8) * LEAF_SWAY * p.size;
    p.y = (p.y0 ?? 0) + fall * LEAF_FALL * p.size;
    return;
  }
  if (p.variant === "soap") {
    p.x = (p.x0 ?? 0) + p.vx * t * 0.3 + Math.sin(t * 1.5) * SOAP_DRIFT * p.size;
    p.y = (p.y0 ?? 0) - t * SOAP_RISE * p.size;
    return;
  }
  const leave = Math.max(0, t - (p.life - BUTTERFLY_LEAVE));
  p.x = (p.x0 ?? 0) + p.vx * t;
  p.y = (p.y0 ?? 0) + Math.sin(t * 2.5) * 12 * p.size - leave * leave * 120;
}

function isText(p: Particle): boolean {
  return p.kind === "bubble" && [...(p.text ?? "")].length > 1;
}

function touches(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function fontOf(p: Particle, px: number): string {
  return `${p.style?.dream ? "italic " : ""}bold ${px}px "Segoe UI", sans-serif`;
}

function iconCell(font: number): number {
  return Math.max(1, Math.round(font / 6));
}

function iconWidth(font: number): number {
  return 6 * iconCell(font);
}

/** Tách câu dài thành 2 dòng ở khoảng trắng gần giữa nhất. */
function splitLine(text: string): string[] {
  const mid = text.length / 2;
  let cut = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === " " && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i;
  return cut < 0 ? [text] : [text.slice(0, cut), text.slice(cut + 1)];
}

/** Gõ theo từ: số từ đã hiện, tối đa WORD_STEPS bước; Infinity = hiện hết. */
function shownWords(p: Particle): number {
  if (!isText(p)) return Infinity;
  const words = (p.text ?? "").split(" ").length;
  const steps = Math.min(words, WORD_STEPS);
  const step = Math.floor(Math.max(0, p.age - BUBBLE_POP) / WORD_STEP) + 1;
  return step >= steps ? Infinity : Math.ceil((words * step) / steps);
}

/** Hộp bong bóng: kẹp trong màn hình; sát mép trên thì xuống dưới chân, đuôi chỉ lên. */
function bubbleLayout(p: Particle, screenW: number) {
  const s = Math.max(1, Math.round(p.size));
  const font = bubbleFont(p);
  const lines = p.lines ?? [p.text ?? ""];
  const bar = p.style?.reminder ? 2 * s : 0;
  const pad = 2 * s + 1;
  const lineH = font + s;
  const w = Math.ceil(p.textW ?? 0) + pad * 2 + bar;
  const h = font + (lines.length - 1) * lineH + pad * 2;
  let tail = 2 * s + (p.style?.lift ?? 0);
  let y0 = Math.round(p.y - tail - h);
  const below = y0 < 2;
  if (below) {
    tail = 2 * s;
    y0 = Math.round((p.bottom ?? p.y) + tail);
  }
  const x0 = Math.round(Math.min(screenW - w - 2, Math.max(2, p.x - w / 2)));
  const tailX = Math.round(Math.min(x0 + w - 3 * s, Math.max(x0 + 3 * s, p.x)));
  return { s, font, lines, bar, pad, lineH, w, h, tail, x0, y0, below, tailX };
}

function drawBubble(ctx: CanvasRenderingContext2D, p: Particle, screenW: number): void {
  const l = bubbleLayout(p, screenW);
  const { s, x0, y0, w, h, tailX } = l;
  const popping = p.age < BUBBLE_POP;
  if (popping) {
    // "pop": vẽ 70% quanh đầu đuôi
    const tipY = l.below ? y0 - l.tail : y0 + h + l.tail;
    ctx.save();
    ctx.translate(tailX, tipY);
    ctx.scale(0.7, 0.7);
    ctx.translate(-tailX, -tipY);
  }
  const fade = ctx.globalAlpha;
  const inner = Math.max(1, s - 1);
  // viền pixel: hộp góc cắt + đuôi nhọn ở giữa đáy (hoặc giữa đỉnh khi đặt dưới chân)
  ctx.fillStyle = COLORS.o;
  ctx.fillRect(x0 + s, y0, w - 2 * s, h);
  ctx.fillRect(x0, y0 + s, w, h - 2 * s);
  if (l.below) ctx.fillRect(tailX - s, y0 - l.tail, 2 * s, l.tail);
  else {
    ctx.fillRect(tailX - s, y0 + h, 2 * s, 2 * s);
    if (l.tail > 2 * s) ctx.fillRect(tailX - Math.ceil(s / 2), y0 + h + 2 * s, s, l.tail - 2 * s);
  }
  if (p.style?.dream) ctx.globalAlpha = fade * 0.7;
  ctx.fillStyle = p.style?.bg ?? COLORS.w;
  ctx.fillRect(x0 + s, y0 + s, w - 2 * s, h - 2 * s);
  ctx.fillRect(tailX - inner, l.below ? y0 : y0 + h - s, inner * 2, s);
  ctx.globalAlpha = fade;
  if (l.bar) {
    ctx.fillStyle = "#4caf50";
    ctx.fillRect(x0 + s + 1, y0 + s + 1, s, h - 2 * s - 2);
  }
  ctx.fillStyle = p.text === "♥" ? COLORS.p : COLORS.o;
  ctx.font = fontOf(p, l.font);
  ctx.textBaseline = "middle";
  const words = shownWords(p);
  if (!isText(p)) {
    ctx.textAlign = "center";
    ctx.fillText(p.text ?? "", x0 + w / 2, y0 + h / 2 + 1);
  } else {
    ctx.textAlign = "left";
    let before = 0;
    l.lines.forEach((line, i) => {
      const parts = line.split(" ");
      const visible = parts.slice(0, Math.max(0, words - before));
      before += parts.length;
      if (visible.length) ctx.fillText(visible.join(" "), x0 + l.pad + l.bar, y0 + l.pad + i * l.lineH + l.font / 2 + 1);
    });
  }
  if (p.icon && words === Infinity) {
    const c = iconCell(l.font);
    drawPixels(ctx, p.icon, x0 + w - l.pad - 2.5 * c, y0 + h - l.pad - (l.font - 5 * c) / 2, c);
  }
  if (popping) ctx.restore();
}

function zzzSize(p: Particle): number {
  return p.size * (1 + (p.age / p.life) * 0.5);
}

const COLORS: Record<string, string> = {
  o: "#3a2340", p: "#ff6b8b", w: "#ffffff", y: "#ffd84a", r: "#ff6a3d",
  m: "#a8481a", k: "#e8842c", q: "#6fb5e8", u: "#d7f0ff", v: "#ffd6f0",
};

function drawPixels(ctx: CanvasRenderingContext2D, grid: string[], cx: number, cy: number, size: number, color?: string): void {
  const s = Math.max(1, Math.round(size));
  const x0 = Math.round(cx - (grid[0].length * s) / 2);
  const y0 = Math.round(cy - grid.length * s);
  // lưới chỉ có ký tự ASCII nên đánh chỉ số thẳng vào chuỗi; chỉ gán fillStyle khi màu đổi
  let fill = "";
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      const c = color ?? COLORS[ch] ?? "#fff";
      if (c !== fill) ctx.fillStyle = fill = c;
      ctx.fillRect(x0 + x * s, y0 + y * s, s, s);
    }
  }
}
