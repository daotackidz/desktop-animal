import type { ClickThroughController, Point } from "../core/clickThrough";
import type { GroundItem } from "../effects/groundItems";
import type { Pet } from "./pet";
import type { PetManager } from "./petManager";
import { openPetMenu } from "./petMenu";

const DRAG_THRESHOLD = 5; // px of movement before a press becomes a drag
const VELOCITY_WINDOW_MS = 80; // throw velocity is measured over the last N ms
const DOUBLE_CLICK_MS = 350;

interface Press {
  pet: Pet;
  start: Point;
  dragging: boolean;
  history: { p: Point; t: number }[];
  /** Bấm trúng chất thải dưới chân pet: nhả ra không kéo thì dọn thay vì vuốt. */
  waste: GroundItem | null;
}

/**
 * Mouse interaction with pets: click = pat (hearts), double-click = chase the cursor,
 * press-and-move = pick up by the scruff, release = throw with the pointer's velocity.
 * Right-click = the pet's menu. Click chất thải = dọn (kéo qua thì không).
 */
export function attachPetPointer(canvas: HTMLCanvasElement, manager: PetManager, clickThrough: ClickThroughController): void {
  let press: Press | null = null;
  let lastClick: { pet: Pet; t: number } | null = null;
  /** Đang nhấc đồ chơi (không phải pet): thả ra thì ném. */
  let toyHold: { history: { p: Point; t: number }[] } | null = null;

  const point = (e: MouseEvent): Point => ({ x: e.clientX, y: e.clientY });

  const finishDrag = (current: Press, velocity: Point) => {
    current.pet.endDrag(velocity);
    clickThrough.hold = false;
    document.body.classList.remove("dragging");
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const p = point(e);
    const pet = manager.petAt(p);
    const waste = manager.wasteAt(p);
    if (!pet && waste) {
      manager.clean(waste);
      return;
    }
    if (!pet && manager.popSoap(p)) return;
    if (!pet && manager.species.click(p)) return;
    if (!pet && manager.toyAt(p)) {
      canvas.setPointerCapture(e.pointerId);
      manager.play.grabToy(p);
      clickThrough.hold = true;
      toyHold = { history: [{ p, t: e.timeStamp }] };
      return;
    }
    if (!pet && manager.eventClick(p)) return;
    if (!pet) {
      const owner = manager.effects.bubbleAt(p);
      if (owner) manager.speech.bubbleClicked(owner);
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    press = { pet, start: p, dragging: false, history: [{ p, t: e.timeStamp }], waste };
  });

  const toyVelocity = (e: PointerEvent): Point => {
    const first = toyHold!.history[0];
    const dt = (e.timeStamp - first.t) / 1000;
    const p = point(e);
    return dt > 0.005 ? { x: (p.x - first.p.x) / dt, y: (p.y - first.p.y) / dt } : { x: 0, y: 0 };
  };

  canvas.addEventListener("pointermove", (e) => {
    if (toyHold) {
      const p = point(e);
      toyHold.history.push({ p, t: e.timeStamp });
      while (toyHold.history.length > 2 && e.timeStamp - toyHold.history[0].t > VELOCITY_WINDOW_MS) toyHold.history.shift();
      manager.play.dragToy(p);
      return;
    }
    if (!press) return;
    const p = point(e);
    press.history.push({ p, t: e.timeStamp });
    while (press.history.length > 2 && e.timeStamp - press.history[0].t > VELOCITY_WINDOW_MS) press.history.shift();
    if (!press.dragging && Math.hypot(p.x - press.start.x, p.y - press.start.y) > DRAG_THRESHOLD) {
      if (press.pet.state === "fall") return;
      press.dragging = true;
      press.pet.startDrag(p);
      clickThrough.hold = true;
      document.body.classList.add("dragging");
    }
    if (press.dragging) press.pet.dragTo(p);
  });

  canvas.addEventListener("pointerup", (e) => {
    if (toyHold) {
      manager.play.throwToy(toyVelocity(e));
      toyHold = null;
      clickThrough.hold = false;
      return;
    }
    if (!press) return;
    const current = press;
    press = null;
    if (current.dragging) {
      const first = current.history[0];
      const dt = (e.timeStamp - first.t) / 1000;
      const p = point(e);
      finishDrag(current, dt > 0.005 ? { x: (p.x - first.p.x) / dt, y: (p.y - first.p.y) / dt } : { x: 0, y: 0 });
      return;
    }
    if (current.waste) {
      manager.clean(current.waste);
      return;
    }
    const isDouble = lastClick?.pet === current.pet && e.timeStamp - lastClick.t < DOUBLE_CLICK_MS;
    if (isDouble) {
      current.pet.toggleChase();
      lastClick = null;
    } else {
      current.pet.pat(manager.effects);
      lastClick = { pet: current.pet, t: e.timeStamp };
    }
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const pet = manager.petAt(point(e));
    if (!pet || press || pet.busy) return;
    pet.interrupt();
    openPetMenu(pet, manager).catch((err) => console.error(err));
  });

  canvas.addEventListener("pointercancel", () => {
    if (toyHold) {
      manager.play.throwToy({ x: 0, y: 0 });
      toyHold = null;
      clickThrough.hold = false;
    }
    if (press?.dragging) finishDrag(press, { x: 0, y: 0 });
    press = null;
  });
}
