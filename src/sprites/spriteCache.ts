import { buildPalette } from "./palette";
import type { Frame, PetColors, Role } from "./types";

/**
 * Rasterizes role-grid frames into offscreen canvases (1 canvas px per sprite px),
 * cached per frame + palette. Drawing then is a single scaled drawImage with smoothing off.
 */
export class SpriteCache {
  private readonly cache = new Map<string, Map<Frame, HTMLCanvasElement>>();

  get(frame: Frame, colors: PetColors): HTMLCanvasElement {
    const key = `${colors.body}|${colors.accent}`;
    let byFrame = this.cache.get(key);
    if (!byFrame) {
      byFrame = new Map();
      this.cache.set(key, byFrame);
    }
    let canvas = byFrame.get(frame);
    if (!canvas) {
      canvas = rasterize(frame, buildPalette(colors));
      byFrame.set(frame, canvas);
    }
    return canvas;
  }

  /** Drop cached canvases for colors no longer in use (call after recoloring). */
  prune(activeColors: PetColors[]): void {
    const keep = new Set(activeColors.map((c) => `${c.body}|${c.accent}`));
    for (const key of this.cache.keys()) if (!keep.has(key)) this.cache.delete(key);
  }
}

function rasterize(frame: Frame, palette: Record<Role, string>): HTMLCanvasElement {
  const h = frame.length;
  const w = frame[0]?.length ?? 0;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  for (let y = 0; y < h; y++) {
    const row = frame[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x] as Role | ".";
      if (ch === ".") continue;
      ctx.fillStyle = palette[ch] ?? "#ff00ff";
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

export const spriteCache = new SpriteCache();
