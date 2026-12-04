import { listen } from "@tauri-apps/api/event";
import { loadConfig, onConfigChanged } from "./config";
import { ClickThroughController } from "./core/clickThrough";
import { initPlatforms } from "./core/platforms";
import { Stage } from "./core/stage";
import { attachPetPointer } from "./pets/interaction";
import { PetManager } from "./pets/petManager";

const stage = new Stage(document.getElementById("stage") as HTMLCanvasElement);
const pets = new PetManager(stage);
pets.sync(loadConfig());
onConfigChanged((config) => pets.sync(config)).catch((err) => console.error(err));

const clickThrough = new ClickThroughController(() => pets.hitboxes);
attachPetPointer(stage.canvas, pets, clickThrough);
// Resizing the canvas wipes it, so the next render must repaint everything.
window.addEventListener("resize", () => pets.invalidate());

/** Pixel-art animations run at <= 12 fps, so 30 simulation/render steps per second look identical at a fraction of the cost. */
const FRAME_INTERVAL_MS = 1000 / 30;

let last = performance.now();
function frame(now: number) {
  // Schedule first so one bad frame can't stop the loop for good.
  requestAnimationFrame(frame);
  // small tolerance so a 60 Hz display reliably ticks every 2nd vsync
  if (now - last < FRAME_INTERVAL_MS - 4) return;
  // Clamp dt so a backgrounded/suspended webview doesn't teleport pets on resume.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  pets.update(dt, clickThrough.cursorPosition);
  pets.render();
  clickThrough.refresh();
}

clickThrough.start().catch((err) => console.error(err));
initPlatforms().catch((err) => console.error(err));
listen("feed", () => pets.feed()).catch((err) => console.error(err));
requestAnimationFrame(frame);
