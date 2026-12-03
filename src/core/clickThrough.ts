import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

const contains = (r: Rect, p: Point) =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

/**
 * Keeps the overlay click-through everywhere except over pets.
 * The Rust side streams the global cursor position (overlay-relative, CSS px);
 * we only call into the window API when the hover state actually changes.
 */
export class ClickThroughController {
  private interactive = false;
  private cursor: Point | null = null;
  /** While true (e.g. during a drag) the overlay keeps receiving input even off-pet. */
  hold = false;

  constructor(private readonly getHitboxes: () => Rect[]) {}

  async start(): Promise<void> {
    await listen<Point>("cursor-pos", (e) => {
      this.cursor = e.payload;
      this.refresh();
    });
  }

  get cursorPosition(): Point | null {
    return this.cursor;
  }

  /** Re-evaluate hover state; call every frame since pets move under a still cursor. */
  refresh(): void {
    const c = this.cursor;
    const hovering = this.hold || (c !== null && this.getHitboxes().some((r) => contains(r, c)));
    if (hovering === this.interactive) return;
    this.interactive = hovering;
    document.body.classList.toggle("pet-hover", hovering);
    getCurrentWindow()
      .setIgnoreCursorEvents(!hovering)
      .catch((err) => console.error("setIgnoreCursorEvents failed", err));
  }
}
