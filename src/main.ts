import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow, primaryMonitor } from "@tauri-apps/api/window";
import { loadConfig, onConfigChanged, saveConfig, SUMMON_EVENT, type SummonPayload } from "./config";
import { ClickThroughController } from "./core/clickThrough";
import { initPlatforms, initWalls } from "./core/platforms";
import { Stage } from "./core/stage";
import { attachPetPointer } from "./pets/interaction";
import type { EventId } from "./events/scene";
import { PetManager } from "./pets/petManager";
import { DEBUG } from "./pets/potty";
import { rhythm } from "./pets/rhythm";

const stage = new Stage(document.getElementById("stage") as HTMLCanvasElement);
const pets = new PetManager(stage);
const clickThrough = new ClickThroughController(() => pets.hitboxes);

/** Overlay x (CSS px) of the primary monitor's center, refreshed at startup and on resize. */
let primaryCenterX = stage.width / 2;
/** Đổi x vật lý của màn hình sang x CSS của overlay. */
let toOverlayX = (x: number) => x;
async function refreshPrimaryCenter(): Promise<void> {
  const win = getCurrentWindow();
  const [monitor, origin, scale] = await Promise.all([primaryMonitor(), win.innerPosition(), win.scaleFactor()]);
  toOverlayX = (x) => (x - origin.x) / scale;
  if (monitor) primaryCenterX = toOverlayX(monitor.workArea.position.x + monitor.workArea.size.width / 2);
}

/** Cách mép cửa sổ cần tránh, đủ cho cả nhóm pet rơi cạnh nhau. */
const AVOID_MARGIN = 120;

/**
 * Pet hiện lại / được gọi về rơi ngay trên con trỏ; chưa biết con trỏ thì rơi giữa màn hình chính.
 * Con trỏ nằm trong vùng `avoid` (cửa sổ cài đặt) thì rơi sát bên cạnh vùng đó, phía gần con trỏ hơn.
 */
function dropX(avoid?: SummonPayload["avoid"]): number {
  const x = clickThrough.cursorPosition?.x ?? primaryCenterX;
  if (!avoid) return x;
  const left = toOverlayX(avoid.x) - AVOID_MARGIN;
  const right = toOverlayX(avoid.x + avoid.width) + AVOID_MARGIN;
  if (x < left || x > right) return x;
  const sides = [left, right].filter((s) => s >= AVOID_MARGIN && s <= stage.width - AVOID_MARGIN);
  if (sides.length === 0) return x;
  return sides.reduce((a, b) => (Math.abs(a - x) <= Math.abs(b - x) ? a : b));
}

let autoHide = true;
/** Giá trị quiet đã báo cho mục khay. */
let quietSent: boolean | null = null;
const config0 = loadConfig();
autoHide = config0.autoHide;
pets.sync(config0);
syncQuietItem(config0.quiet);
onConfigChanged((config) => {
  pets.sync(config, () => dropX());
  autoHide = config.autoHide;
  syncQuietItem(config.quiet);
  applyVisibility();
}).catch((err) => console.error(err));

/** Dấu tích của mục khay theo config (chỉ gọi khi giá trị đổi). */
function syncQuietItem(on: boolean): void {
  if (on === quietSent) return;
  quietSent = on;
  invoke("set_quiet_checked", { on }).catch((err) => console.error(err));
}

attachPetPointer(stage.canvas, pets, clickThrough);
// thử nhanh trong devtools: pets.debug(tên hành động, chỉ số pet) (xem DebugAction trong petManager.ts), pets.event("sleigh" | "snow" | "ufo" | "fireworks" | "lion" | "blossom" | "balloons" | "rain" | "rainbow" | "leaves" | "meteor" | "firefly" | "flock" | "bubbles" | "guest" | "midautumn" | "halloween" | "bouquet" | "birthday" | "hotair" | "plane" | "icecart" | "wind"), pets.dropBall()
// giả lập: setHour(23) / setHour(null) đổi giờ; fakeFullscreen(true) giả có ứng dụng toàn màn hình
if (DEBUG) Object.assign(window, { pets, setHour: (h: number | null) => rhythm.setHour(h), fakeFullscreen: (on: boolean) => setFullscreen(on) });
window.addEventListener("beforeunload", () => pets.speech.save());
// Resizing the canvas wipes it, so the next render must repaint everything.
// Mất context GPU thì canvas bị xoá; pet đứng yên sẽ không tự vẽ lại.
stage.canvas.addEventListener("contextrestored", () => pets.invalidate());
window.addEventListener("resize", () => {
  pets.invalidate();
  refreshPrimaryCenter().catch((err) => console.error(err));
});

/** Pixel-art animations run at <= 12 fps, so 30 simulation/render steps per second look identical at a fraction of the cost. */
const FRAME_INTERVAL_MS = 1000 / 30;

let last = performance.now();
let frameTimer: number | undefined;
// setTimeout thay cho requestAnimationFrame: rAF đánh thức renderer mỗi vsync (60 lần/s) dù chỉ vẽ 30.
function frame() {
  // Schedule first so one bad frame can't stop the loop for good.
  frameTimer = window.setTimeout(frame, FRAME_INTERVAL_MS);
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
listen("drop-ball", () => pets.dropBall()).catch((err) => console.error(err));
listen<{ id: string | null }>("trigger-event", (e) => pets.event(e.payload.id as EventId | null)).catch((err) => console.error(err));
/** Ẩn do người dùng (mục khay) và do ứng dụng toàn màn hình; overlay chỉ hiện khi cả hai đều không. */
let userHidden = false;
let fullscreen = false;
let shown = true;

/** `force`: cửa sổ vừa bị Rust hiện lên (khay, gọi về); đang phải ẩn thì ẩn lại. */
function applyVisibility(force = false): void {
  const show = !userHidden && !(autoHide && fullscreen);
  if (show === shown) {
    if (force && !show) getCurrentWindow().hide().catch((err) => console.error(err));
    return;
  }
  shown = show;
  const win = getCurrentWindow();
  if (show) {
    // dt bị chặn nên pet tiếp tục từ chỗ cũ, không nhảy cóc
    last = performance.now();
    frame();
    pets.invalidate();
    win.show().catch((err) => console.error(err));
  } else {
    window.clearTimeout(frameTimer);
    win.hide().catch((err) => console.error(err));
  }
}

listen<{ busy: boolean; fullscreen: boolean }>("busy-changed", (e) => {
  pets.events.setBusy(e.payload.busy);
  setFullscreen(e.payload.fullscreen);
}).catch((err) => console.error(err));
function setFullscreen(on: boolean): void {
  fullscreen = on;
  applyVisibility();
}
listen("tray-toggle", () => {
  userHidden = !userHidden;
  pets.events.setHidden(userHidden);
  applyVisibility(true);
}).catch((err) => console.error(err));
listen(SUMMON_EVENT, () => {
  userHidden = false;
  applyVisibility(true);
}).catch((err) => console.error(err));
listen<boolean>("quiet-toggle", (e) => {
  const next = loadConfig();
  next.quiet = e.payload;
  saveConfig(next).catch((err) => console.error(err));
}).catch((err) => console.error(err));
listen<SummonPayload>(SUMMON_EVENT, (e) => pets.summon(e.payload.id, dropX(e.payload.avoid))).catch((err) => console.error(err));
refreshPrimaryCenter().catch((err) => console.error(err));
frame();
