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
