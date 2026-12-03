import { loadConfig, onConfigChanged } from "./config";
import { ClickThroughController } from "./core/clickThrough";
import { Stage } from "./core/stage";
import { attachPetPointer } from "./pets/interaction";
import { PetManager } from "./pets/petManager";

const stage = new Stage(document.getElementById("stage") as HTMLCanvasElement);
const pets = new PetManager(stage);
pets.sync(loadConfig());
onConfigChanged((config) => pets.sync(config)).catch((err) => console.error(err));

const clickThrough = new ClickThroughController(() => pets.hitboxes);
attachPetPointer(stage.canvas, pets, clickThrough);

let last = performance.now();
function frame(now: number) {
  // Schedule first so one bad frame can't stop the loop for good.
  requestAnimationFrame(frame);
  // Clamp dt so a backgrounded/suspended webview doesn't teleport pets on resume.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  stage.clear();
  pets.update(dt, clickThrough.cursorPosition);
  pets.draw();
  clickThrough.refresh();
}

clickThrough.start().catch((err) => console.error(err));
requestAnimationFrame(frame);
