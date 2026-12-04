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

export interface FrameBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const frameIds = new WeakMap<Frame, number>();
const idsByContent = new Map<string, number>();

/** Khung trùng pixel (kể cả của animation khác) dùng chung một id, để renderKey không đổi khi hình không đổi. */
export function frameId(frame: Frame): number {
  let id = frameIds.get(frame);
  if (id === undefined) {
    const content = frame.join("\n");
    id = idsByContent.get(content) ?? idsByContent.size;
    idsByContent.set(content, id);
    frameIds.set(frame, id);
  }
  return id;
}

const boundsCache = new WeakMap<Frame, FrameBounds>();

/** Tight bounding box of the non-transparent pixels of a frame, in sprite pixels. */
export function frameBounds(frame: Frame): FrameBounds {
  let b = boundsCache.get(frame);
  if (b) return b;
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  frame.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  });
  b = maxX < 0 ? { x: 0, y: 0, width: 0, height: 0 } : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  boundsCache.set(frame, b);
  return b;
}
