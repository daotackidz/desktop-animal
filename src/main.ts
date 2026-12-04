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
// setTimeout thay cho requestAnimationFrame: rAF đánh thức renderer mỗi vsync (60 lần/s) dù chỉ vẽ 30.
function frame() {
  // Schedule first so one bad frame can't stop the loop for good.
  setTimeout(frame, FRAME_INTERVAL_MS);
  const now = performance.now();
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
frame();
