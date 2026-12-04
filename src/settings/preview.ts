import { Animator } from "../sprites/animator";
import { SPRITE_SETS } from "../sprites/registry";
import { spriteCache } from "../sprites/spriteCache";
import type { AnimationName, PetColors, PetKind } from "../sprites/types";

export interface PreviewSpec {
  kind: PetKind;
  colors: PetColors;
  /** Canvas pixels per sprite pixel. */
  pixel: number;
}

export interface PreviewOptions {
  /** Animations played in order, each for `stepMs`. A single entry loops forever. */
  cycle: readonly AnimationName[];
  stepMs: number;
}

interface Mount {
  canvas: HTMLCanvasElement;
  spec: () => PreviewSpec;
  options: PreviewOptions;
  kind: PetKind | null;
  animator: Animator | null;
  step: number;
  elapsedMs: number;
}

/** All live previews share one animation loop; mounts whose canvas left the DOM are dropped. */
const mounts = new Set<Mount>();
let rafId = 0;
let lastTime: number | null = null;

/** Renders a sprite into `canvas`, re-reading `spec` every frame so edits show immediately. */
export function mountPreview(canvas: HTMLCanvasElement, options: PreviewOptions, spec: () => PreviewSpec): void {
  mounts.add({ canvas, spec, options, kind: null, animator: null, step: 0, elapsedMs: 0 });
  if (rafId === 0) rafId = requestAnimationFrame(onFrame);
}

function onFrame(now: number): void {
  const dt = lastTime === null ? 0 : Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  const active: PreviewSpec[] = [];
  for (const m of mounts) {
    if (!m.canvas.isConnected) {
      mounts.delete(m);
      continue;
    }
    const spec = m.spec();
    active.push(spec);
    draw(m.canvas, spec, advance(m, spec, dt));
  }
  spriteCache.prune(active);
  if (mounts.size > 0) {
    rafId = requestAnimationFrame(onFrame);
  } else {
    rafId = 0;
    lastTime = null;
  }
}

function advance(m: Mount, spec: PreviewSpec, dt: number): Animator {
  const { cycle, stepMs } = m.options;
  if (!m.animator || m.kind !== spec.kind) {
    m.kind = spec.kind;
    m.animator = new Animator(SPRITE_SETS[spec.kind]);
    m.step = 0;
    m.elapsedMs = 0;
    m.animator.play(cycle[0]);
  }
  if (cycle.length > 1) {
    m.elapsedMs += dt * 1000;
    if (m.elapsedMs >= stepMs) {
      m.elapsedMs -= stepMs;
      m.step = (m.step + 1) % cycle.length;
      m.animator.play(cycle[m.step]);
    }
  }
  m.animator.update(dt);
  return m.animator;
}

function draw(canvas: HTMLCanvasElement, spec: PreviewSpec, animator: Animator): void {
  const set = SPRITE_SETS[spec.kind];
  const dpr = window.devicePixelRatio || 1;
  const cssW = set.width * spec.pixel;
  const cssH = set.height * spec.pixel;
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  const img = spriteCache.get(set, animator.frame, spec.colors);
  ctx.drawImage(img.image, img.x, img.y, set.width, set.height, 0, 0, w, h);
}
