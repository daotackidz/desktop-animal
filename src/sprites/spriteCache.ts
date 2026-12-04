import { buildPalette, hexToRgb } from "./palette";
import type { Frame, PetColors, PetKind, PetSpriteSet, Role } from "./types";

/** Vị trí một khung trong atlas; `image` đổi khi atlas nới thêm hàng. */
export interface Sprite {
  image: HTMLCanvasElement;
  x: number;
  y: number;
}

/** Số khung mỗi hàng atlas; 1 px trong suốt ngăn giữa các khung. */
const COLS = 16;
const PAD = 1;

interface Atlas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cellW: number;
  cellH: number;
  colors: Map<string, [number, number, number]>;
  slots: Map<number, Sprite>;
}

/**
 * Rasterizes role-grid frames (1 canvas px per sprite px) into one atlas canvas per sprite set + palette,
 * filled lazily as frames are first drawn. Drawing then is a single scaled drawImage of a source rect with
 * smoothing off. Một canvas lớn thay cho hàng trăm canvas nhỏ: ít đối tượng canvas và ít texture GPU hơn.
 */
export class SpriteCache {
  private readonly atlases = new Map<string, Atlas>();

  get(sprites: PetSpriteSet, frame: Frame, colors: PetColors): Sprite {
    const key = atlasKey(sprites.kind, colors);
    let atlas = this.atlases.get(key);
    if (!atlas) {
      atlas = createAtlas(sprites.width, sprites.height, colors);
      this.atlases.set(key, atlas);
    }
    const id = frameId(frame);
    let sprite = atlas.slots.get(id);
    if (!sprite) {
      sprite = place(atlas, frame, atlas.slots.size);
      atlas.slots.set(id, sprite);
    }
    return sprite;
  }

  /** Drop atlases for sprite sets / colors no longer in use (call after recoloring). */
  prune(active: readonly { kind: PetKind; colors: PetColors }[]): void {
    const keep = new Set(active.map((a) => atlasKey(a.kind, a.colors)));
    for (const key of this.atlases.keys()) if (!keep.has(key)) this.atlases.delete(key);
  }
}

const atlasKey = (kind: PetKind, colors: PetColors) => `${kind}|${colors.body}|${colors.accent}`;

function createAtlas(width: number, height: number, colors: PetColors): Atlas {
  const canvas = document.createElement("canvas");
  canvas.width = COLS * (width + PAD);
  canvas.height = height + PAD;
  const palette = buildPalette(colors);
  return {
    canvas,
    ctx: context(canvas),
    cellW: width + PAD,
    cellH: height + PAD,
    colors: new Map(Object.entries(palette).map(([role, hex]) => [role, hexToRgb(hex)])),
    slots: new Map(),
  };
}

// willReadFrequently giữ atlas trên CPU: mất context GPU cũng không mất hình đã vẽ.
const context = (canvas: HTMLCanvasElement) => canvas.getContext("2d", { willReadFrequently: true })!;

function place(atlas: Atlas, frame: Frame, slot: number): Sprite {
  const x = (slot % COLS) * atlas.cellW;
  const y = Math.floor(slot / COLS) * atlas.cellH;
  if (y + atlas.cellH > atlas.canvas.height) grow(atlas, y + atlas.cellH);
  atlas.ctx.putImageData(rasterize(frame, atlas.colors), x, y);
  return { image: atlas.canvas, x, y };
}

/** Nới atlas (gấp đôi số hàng), chép hình cũ sang canvas mới và trỏ các khung sang đó. */
function grow(atlas: Atlas, minHeight: number): void {
  const canvas = document.createElement("canvas");
  canvas.width = atlas.canvas.width;
  canvas.height = Math.max(minHeight, atlas.canvas.height * 2);
  const ctx = context(canvas);
  ctx.drawImage(atlas.canvas, 0, 0);
  atlas.canvas = canvas;
  atlas.ctx = ctx;
  for (const sprite of atlas.slots.values()) sprite.image = canvas;
}

function rasterize(frame: Frame, colors: Map<string, [number, number, number]>): ImageData {
  const h = frame.length;
  const w = frame[0]?.length ?? 0;
  const img = new ImageData(Math.max(1, w), Math.max(1, h));
  const data = img.data;
  for (let y = 0; y < h; y++) {
    const row = frame[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x] as Role | ".";
      if (ch === ".") continue;
      const [r, g, b] = colors.get(ch) ?? MISSING;
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return img;
}

const MISSING: [number, number, number] = [255, 0, 255];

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
