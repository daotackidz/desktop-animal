import { listen } from "@tauri-apps/api/event";

/**
 * Surfaces pets can stand on besides the floor: the top edges of other apps' windows,
 * in overlay CSS pixels. Filled from the Rust side (see initPlatforms).
 */
export interface Platform {
  left: number;
  right: number;
  top: number;
}

/** Feet may sink this far below a surface and still count as standing on it. */
const TOLERANCE_PX = 4;

let platforms: Platform[] = [];

/** Start receiving window edges from the backend. */
export async function initPlatforms(): Promise<void> {
  await listen<Platform[]>("platforms", (e) => {
    platforms = e.payload;
  });
}

/**
 * Y of the nearest surface at or below `feetY` (small tolerance) whose span contains `centerX`;
 * `stageHeight` (the floor) when there is none.
 */
export function floorBelow(centerX: number, feetY: number, stageHeight: number): number {
  let best = stageHeight;
  for (const p of platforms) {
    if (p.top >= feetY - TOLERANCE_PX && p.top < best && p.left <= centerX && centerX <= p.right) {
      best = p.top;
    }
  }
  return best;
}

/** Visible part of another app's window side, in overlay CSS pixels (see `Wall` in lib.rs). */
export interface Wall {
  x: number;
  top: number;
  bottom: number;
  /** The window's left side: reached by a pet walking right. */
  left: boolean;
  /** Reaches the window's top edge: a pet climbing to the top can step onto it. */
  over: boolean;
}

let walls: Wall[] = [];

/** Start receiving window sides from the backend. */
export async function initWalls(): Promise<void> {
  await listen<Wall[]>("walls", (e) => {
    walls = e.payload;
  });
}

/**
 * Side a pet `petHeight` tall walking `facing` meets while its leading edge moves from `from` to `to`:
 * its bottom must be within reach (half the pet's height above the feet) and its top above the pet's head.
 */
export function wallAhead(from: number, to: number, facing: 1 | -1, feetY: number, petHeight: number): Wall | null {
  for (const w of walls) {
    if (w.left !== (facing === 1)) continue;
    const crossed = facing === 1 ? from < w.x && w.x <= to : to <= w.x && w.x < from;
    if (crossed && w.bottom >= feetY - petHeight / 2 && w.top <= feetY - petHeight) return w;
  }
  return null;
}

/** Cạnh cửa sổ dẫn lên một nóc rộng ít nhất `minWidth` (nơi mèo, chim leo lên ngủ). */
export function perchWalls(minWidth: number): Wall[] {
  return walls.filter(
    (w) => w.over && platforms.some((p) => Math.abs(p.top - w.top) < 1 && p.left - 2 <= w.x && w.x <= p.right + 2 && p.right - p.left >= minWidth),
  );
}

/** Whether `wall` is still there (its window has not moved, closed or been covered at the top). */
export function wallStillThere(wall: Wall): boolean {
  return walls.some((w) => w.left === wall.left && Math.abs(w.x - wall.x) < 1 && Math.abs(w.top - wall.top) < 1);
}
