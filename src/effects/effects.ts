import type { Stage } from "../core/stage";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Particle {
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
  /** Chỉ cho bubble: chữ trong bong bóng và id pet nói. */
  text?: string;
  owner?: string;
  /** Chỉ cho butterfly: điểm xuất phát; (x, y) được tính lại theo nhịp vỗ cánh. */
  x0?: number;
  y0?: number;
}

const HEART = [".oo.oo.", "oppoppo", "oppppwo", ".opppo.", "..opo..", "...o..."];
const Z = ["oooo", "..o.", ".o..", "oooo"];
const STAR = ["..o..", ".oyo.", "oyyyo", ".oyo.", "..o.."];
const TREAT = [".oooo.", "oyyoyo", "oyyyyo", "ooyyoo", ".oooo."];
const TREAT_LIFE = 30;
const TREAT_GRAVITY = 1400;
const STAR_SPIN = 7; // rad/s
const BUBBLE_FADE = 0.25; // phần cuối đời bong bóng mờ dần
const BUTTERFLY = [
  ["oo.oo", "pyoyp", ".pop.", "..o.."],
  [".....", "oyoyo", "pyoyp", "..o.."],
];
const BUTTERFLY_FPS = 8; // vỗ cánh và bước di chuyển: vẽ lại tối đa chừng này lần/giây
const BUTTERFLY_SPEED = 45; // px/s
const BUTTERFLY_LEAVE = 2.5; // giây cuối bay vút lên rồi biến mất

/** Lightweight pixel-style particle system shared by all pets. */
export class Effects {
  private particles: Particle[] = [];

  dust(x: number, y: number, count = 3, dir = 0): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 10,
        y: y - Math.random() * 4,
        vx: -dir * (20 + Math.random() * 30) + (Math.random() - 0.5) * 30,
        vy: -(10 + Math.random() * 25),
        age: 0,
        life: 0.4 + Math.random() * 0.3,
        size: 2 + Math.floor(Math.random() * 3),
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

  /** Bong bóng có chữ hoặc ký hiệu, đáy đuôi ở (x, y); thay bong bóng cũ của cùng `owner`. */
  bubble(owner: string, x: number, y: number, text: string, size: number, life: number): void {
    this.particles = this.particles.filter((p) => p.owner !== owner);
    this.particles.push({ kind: "bubble", x, y, vx: 0, vy: 0, age: 0, life, size, text, owner });
  }

  /** Bướm bay ngang từ (x, y) theo hướng `dir` trong `life` giây (dùng chung, mỗi lúc một con). */
  releaseButterfly(x: number, y: number, dir: 1 | -1, size: number, life: number): void {
    this.particles = this.particles.filter((p) => p.kind !== "butterfly");
    this.particles.push({ kind: "butterfly", x, y, vx: dir * BUTTERFLY_SPEED, vy: 0, age: 0, life, size, x0: x, y0: y });
  }

  get butterfly(): { x: number; y: number } | null {
    return this.particles.find((p) => p.kind === "butterfly") ?? null;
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

  /** Screen areas covered by live particles (generously padded); empty when there are none. */
  bounds(): Box[] {
    // hạt chồng lên nhau gộp chung một vùng; hạt ở xa nhau (Zzz của hai pet) thì tách vùng, khỏi xóa cả khoảng giữa
    const boxes: Box[] = [];
    for (const p of this.particles) {
      // hearts/Z are drawn centered above (x, y) and grow with size
      const r =
        p.kind === "dust" ? p.size + 2
        : p.kind === "bubble" ? bubbleFont(p) * ((p.text ?? "").length * 0.5 + 2)
        : p.size * 9 + 4 + (p.radius ?? 0);
      const b = { x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r };
      const hit = boxes.find((o) => o.x <= b.x + b.width && b.x <= o.x + o.width && o.y <= b.y + b.height && b.y <= o.y + o.height);
      if (!hit) {
        boxes.push(b);
        continue;
      }
      const right = Math.max(hit.x + hit.width, b.x + b.width);
      const bottom = Math.max(hit.y + hit.height, b.y + b.height);
      hit.x = Math.min(hit.x, b.x);
      hit.y = Math.min(hit.y, b.y);
      hit.width = right - hit.x;
      hit.height = bottom - hit.y;
    }
    return boxes;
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
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  /** Changes only when some particle moved a whole pixel cell, faded visibly or grew; otherwise no repaint is needed. */
  get renderKey(): string {
    return this.particles
      .map((p) => {
        const cell = Math.max(1, Math.round(p.kind === "zzz" ? zzzSize(p) : p.size));
        const spin = p.kind === "star" ? Math.round(p.age * STAR_SPIN * 3) : p.kind === "butterfly" ? wingFrame(p) : 0;
        return `${p.kind}${Math.round(p.x / cell)},${Math.round(p.y / cell)},${cell},${Math.round(alpha(p) * 8)},${spin}${p.text ?? ""}`;
      })
      .join("|");
  }

  draw(stage: Stage): void {
    const { ctx } = stage;
    for (const p of this.particles) {
      const t = p.age / p.life;
      ctx.globalAlpha = alpha(p);
      if (p.kind === "dust") {
        ctx.fillStyle = "#d8cbb8";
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
        drawBubble(ctx, p);
      } else if (p.kind === "butterfly") {
        drawPixels(ctx, BUTTERFLY[wingFrame(p)], p.x, p.y, p.size);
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

function alpha(p: Particle): number {
  const t = p.age / p.life;
  // bánh chỉ mờ dần ở 10% cuối đời
  if (p.kind === "treat") return Math.min(1, (1 - t) * 10);
  if (p.kind === "bubble" || p.kind === "butterfly") return Math.min(1, (1 - t) / BUBBLE_FADE);
  return Math.max(0, 1 - t * t);
}

function bubbleFont(p: Particle): number {
  return 9 + 2 * p.size;
}

function wingFrame(p: Particle): number {
  return Math.floor(p.age * BUTTERFLY_FPS) % 2;
}

/** Vị trí chỉ đổi theo bước BUTTERFLY_FPS để vùng vẽ lại không đổi mỗi frame. */
function moveButterfly(p: Particle): void {
  const t = Math.floor(p.age * BUTTERFLY_FPS) / BUTTERFLY_FPS;
  const leave = Math.max(0, t - (p.life - BUTTERFLY_LEAVE));
  p.x = (p.x0 ?? 0) + p.vx * t;
  p.y = (p.y0 ?? 0) + Math.sin(t * 2.5) * 12 * p.size - leave * leave * 120;
}

function drawBubble(ctx: CanvasRenderingContext2D, p: Particle): void {
  const text = p.text ?? "";
  const font = bubbleFont(p);
  const s = Math.max(1, Math.round(p.size));
  ctx.font = `bold ${font}px sans-serif`;
  const pad = 2 * s + 1;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  const h = font + pad * 2;
  const tail = 2 * s;
  const x0 = Math.round(p.x - w / 2);
  const y0 = Math.round(p.y - tail - h);
  // viền pixel: hộp góc cắt + đuôi nhọn ở giữa đáy
  ctx.fillStyle = COLORS.o;
  ctx.fillRect(x0 + s, y0, w - 2 * s, h);
  ctx.fillRect(x0, y0 + s, w, h - 2 * s);
  ctx.fillRect(Math.round(p.x) - s, y0 + h, 2 * s, tail);
  ctx.fillStyle = COLORS.w;
  ctx.fillRect(x0 + s, y0 + s, w - 2 * s, h - 2 * s);
  ctx.fillRect(Math.round(p.x) - Math.max(1, s - 1), y0 + h - s, Math.max(1, s - 1) * 2, s);
  ctx.fillStyle = text.includes("♥") ? COLORS.p : COLORS.o;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, Math.round(p.x), y0 + h / 2 + 1);
}

function zzzSize(p: Particle): number {
  return p.size * (1 + (p.age / p.life) * 0.5);
}

const COLORS: Record<string, string> = { o: "#3a2340", p: "#ff6b8b", w: "#ffffff", y: "#ffd84a" };

function drawPixels(ctx: CanvasRenderingContext2D, grid: string[], cx: number, cy: number, size: number, color?: string): void {
  const s = Math.max(1, Math.round(size));
  const x0 = Math.round(cx - (grid[0].length * s) / 2);
  const y0 = Math.round(cy - grid.length * s);
  grid.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = color ?? COLORS[ch] ?? "#fff";
      ctx.fillRect(x0 + x * s, y0 + y * s, s, s);
    }),
  );
}
