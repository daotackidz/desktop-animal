import { ClickThroughController } from "./core/clickThrough";
import { Stage } from "./core/stage";
import { Pet } from "./pets/pet";
import { PET_KINDS } from "./sprites/registry";

const stage = new Stage(document.getElementById("stage") as HTMLCanvasElement);
// Phase 2 demo: one of each kind, spread across the screen. Phase 4 replaces this with user-chosen pets.
const pets = PET_KINDS.map((kind, i) => new Pet({ kind, x: ((i + 0.5) / PET_KINDS.length) * stage.width }));
const clickThrough = new ClickThroughController(() => pets.map((p) => p.hitbox));

let last = performance.now();
function frame(now: number) {
  // Schedule first so one bad frame can't stop the loop for good.
  requestAnimationFrame(frame);
  // Clamp dt so a backgrounded/suspended webview doesn't teleport pets on resume.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  stage.clear();
  for (const pet of pets) {
    pet.update(dt, stage);
    pet.draw(stage);
  }
  clickThrough.refresh();
}

clickThrough.start().catch((err) => console.error(err));
requestAnimationFrame(frame);
