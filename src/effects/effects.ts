import type { Stage } from "../core/stage";

interface Particle {
  kind: "dust" | "zzz" | "heart" | "star" | "treat";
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
}

const HEART = [".oo.oo.", "oppoppo", "oppppwo", ".opppo.", "..opo..", "...o..."];
const Z = ["oooo", "..o.", ".o..", "oooo"];
const STAR = ["..o..", ".oyo.", "oyyyo", ".oyo.", "..o.."];
const TREAT = [".oooo.", "oyyoyo", "oyyyyo", "ooyyoo", ".oooo."];
const TREAT_LIFE = 30;
const TREAT_GRAVITY = 1400;
const STAR_SPIN = 7; // rad/s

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

  /** Screen area covered by live particles (generously padded), or null when there are none. */
  bounds(): { x: number; y: number; width: number; height: number } | null {
    if (this.particles.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of this.particles) {
      // hearts/Z are drawn centered above (x, y) and grow with size
      const r = p.kind === "dust" ? p.size + 2 : p.size * 9 + 4 + (p.radius ?? 0);
      minX = Math.min(minX, p.x - r);
      maxX = Math.max(maxX, p.x + r);
      minY = Math.min(minY, p.y - r);
      maxY = Math.max(maxY, p.y + r);
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.age += dt;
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
        const spin = p.kind === "star" ? Math.round(p.age * STAR_SPIN * 3) : 0;
        return `${p.kind}${Math.round(p.x / cell)},${Math.round(p.y / cell)},${cell},${Math.round(alpha(p) * 8)},${spin}`;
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
  return p.kind === "treat" ? Math.min(1, (1 - t) * 10) : Math.max(0, 1 - t * t);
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
