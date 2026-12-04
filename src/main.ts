import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow, primaryMonitor } from "@tauri-apps/api/window";
import { loadConfig, onConfigChanged, SUMMON_EVENT, type SummonPayload } from "./config";
import { ClickThroughController } from "./core/clickThrough";
import { initPlatforms, initWalls } from "./core/platforms";
import { Stage } from "./core/stage";
import { attachPetPointer } from "./pets/interaction";
import { PetManager } from "./pets/petManager";

const stage = new Stage(document.getElementById("stage") as HTMLCanvasElement);
const pets = new PetManager(stage);
const clickThrough = new ClickThroughController(() => pets.hitboxes);

/** Overlay x (CSS px) of the primary monitor's center, refreshed at startup and on resize. */
let primaryCenterX = stage.width / 2;
async function refreshPrimaryCenter(): Promise<void> {
  const win = getCurrentWindow();
  const [monitor, origin, scale] = await Promise.all([primaryMonitor(), win.innerPosition(), win.scaleFactor()]);
  if (monitor) primaryCenterX = (monitor.workArea.position.x + monitor.workArea.size.width / 2 - origin.x) / scale;
}

/** Pet hiện lại / được gọi về rơi ngay trên con trỏ; chưa biết con trỏ thì rơi giữa màn hình chính. */
function dropX(): number {
  return clickThrough.cursorPosition?.x ?? primaryCenterX;
}

pets.sync(loadConfig());
onConfigChanged((config) => pets.sync(config, dropX)).catch((err) => console.error(err));

attachPetPointer(stage.canvas, pets, clickThrough);
// Resizing the canvas wipes it, so the next render must repaint everything.
window.addEventListener("resize", () => {
  pets.invalidate();
  refreshPrimaryCenter().catch((err) => console.error(err));
});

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
initWalls().catch((err) => console.error(err));
listen("feed", () => pets.feed()).catch((err) => console.error(err));
listen<SummonPayload>(SUMMON_EVENT, (e) => pets.summon(e.payload.id, dropX())).catch((err) => console.error(err));
refreshPrimaryCenter().catch((err) => console.error(err));
frame();
