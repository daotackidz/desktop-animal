import { emit } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  LIMITS,
  loadConfig,
  newPetConfig,
  onConfigChanged,
  sanitizeConfig,
  saveConfig,
  SELECT_PET_KEY,
  SUMMON_EVENT,
  uniqueName,
  type AppConfig,
  type PetConfig,
  type SummonPayload,
} from "../config";
import { SPRITE_SETS } from "../sprites/registry";
import type { PetColors, PetKind } from "../sprites/types";
import { mountAutostartToggle } from "./autostart";
import { SettingsUi } from "./ui";

const SAVE_DEBOUNCE_MS = 150;
const UNDO_MS = 6000;

const config: AppConfig = loadConfig();
let selectedId: string | null = config.pets[0]?.id ?? null;
let saveTimer: number | undefined;
/** Lần xóa gần nhất còn hoàn tác được (chỉ trong bộ nhớ). */
let removed: { pet: PetConfig; index: number } | null = null;
let undoTimer: number | undefined;

let lastSaved = "";

function persistNow(): void {
  window.clearTimeout(saveTimer);
  saveTimer = undefined;
  lastSaved = JSON.stringify(sanitizeConfig(config));
  saveConfig(config).catch((err: unknown) => console.error("Không lưu được cấu hình:", err));
}

/** For continuous inputs (typing, color drag, sliders). */
function persistSoon(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(persistNow, SAVE_DEBOUNCE_MS);
}

function selectedPet(): PetConfig | null {
  return config.pets.find((p) => p.id === selectedId) ?? null;
}

/** Names as shown in the list (an empty name shows the kind name). */
function takenNames(except?: PetConfig): string[] {
  return config.pets.filter((p) => p !== except).map((p) => p.name.trim() || SPRITE_SETS[p.kind].name);
}

/** "Mèo 2" → ["Mèo", "2"]; a name without a number suffix → [name, null]. */
function splitNumber(name: string): [string, string | null] {
  const m = /^(.*\S) (\d+)$/.exec(name.trim());
  return m ? [m[1], m[2]] : [name.trim(), null];
}

function renderAll(): void {
  ui.renderList(config.pets, selectedId);
  ui.renderEditor(selectedPet());
  ui.renderGeneral(config.liveliness, config, config.potty, config);
  ui.renderUndo(removed && { name: removed.pet.name || SPRITE_SETS[removed.pet.kind].name, full: config.pets.length >= LIMITS.maxPets });
}

function insertAndSelect(pet: PetConfig, index: number): void {
  config.pets.splice(index, 0, pet);
  selectedId = pet.id;
  renderAll();
  persistNow();
}

function clearUndo(): void {
  window.clearTimeout(undoTimer);
  removed = null;
}

const ui = new SettingsUi(document.getElementById("app")!, {
  select(id) {
    selectedId = id;
    renderAll();
  },

  add(kind: PetKind) {
    if (config.pets.length >= LIMITS.maxPets) return;
    insertAndSelect(newPetConfig(kind, uniqueName(SPRITE_SETS[kind].name, takenNames())), config.pets.length);
  },

  duplicate(pet) {
    if (config.pets.length >= LIMITS.maxPets) return;
    const copy: PetConfig = {
      ...pet,
      id: crypto.randomUUID(),
      name: uniqueName(splitNumber(pet.name || SPRITE_SETS[pet.kind].name)[0], takenNames()),
      colors: { ...pet.colors },
      hidden: false,
    };
    insertAndSelect(copy, config.pets.indexOf(pet) + 1);
  },

  remove(id) {
    const index = config.pets.findIndex((p) => p.id === id);
    if (index < 0) return;
    const [pet] = config.pets.splice(index, 1);
    if (selectedId === id) {
      selectedId = config.pets[Math.min(index, config.pets.length - 1)]?.id ?? null;
    }
    clearUndo();
    removed = { pet, index };
    undoTimer = window.setTimeout(() => {
      removed = null;
      ui.renderUndo(null);
    }, UNDO_MS);
    renderAll();
    persistNow();
  },

  undoRemove() {
    if (!removed || config.pets.length >= LIMITS.maxPets) return;
    const { pet, index } = removed;
    clearUndo();
    insertAndSelect(pet, Math.min(index, config.pets.length));
  },

  setHidden(pet, hidden) {
    pet.hidden = hidden;
    renderAll();
    persistNow();
    // Con trỏ đang ở trên cửa sổ cài đặt: gọi về để pet vừa hiện rơi cạnh cửa sổ chứ không rơi lên nó.
    if (!hidden) this.summon(pet);
  },

  summon(pet) {
    if (pet.hidden) return;
    const win = getCurrentWindow();
    Promise.all([win.outerPosition(), win.outerSize()])
      .then(([pos, size]) => {
        const payload: SummonPayload = { id: pet.id, avoid: { x: pos.x, y: pos.y, width: size.width, height: size.height } };
        return emit(SUMMON_EVENT, payload);
      })
      .catch((err: unknown) => console.error(err));
  },

  setKind(pet, kind: PetKind) {
    if (pet.kind === kind) return;
    const from = SPRITE_SETS[pet.kind];
    const to = SPRITE_SETS[kind];
    // Giá trị còn là mặc định của loại cũ thì theo mặc định của loại mới; đã chỉnh thì giữ.
    const [base, number] = splitNumber(pet.name);
    if (base === from.name) {
      const numbered = number && `${to.name} ${number}`;
      const taken = takenNames(pet);
      pet.name = numbered && !taken.includes(numbered) ? numbered : uniqueName(to.name, taken);
    }
    const colors = { ...pet.colors };
    for (const role of ["body", "accent"] as const) {
      if (colors[role].toLowerCase() === from.defaultColors[role].toLowerCase()) colors[role] = to.defaultColors[role];
    }
    pet.kind = kind;
    pet.colors = colors;
    renderAll();
    persistNow();
  },

  setName(pet, name) {
    pet.name = name;
    ui.renderList(config.pets, selectedId);
    persistSoon();
  },

  setColor(pet, role: keyof PetColors, hex) {
    pet.colors = { ...pet.colors, [role]: hex };
    persistSoon();
  },

  resetColors(pet) {
    pet.colors = { ...SPRITE_SETS[pet.kind].defaultColors };
    ui.renderEditor(pet);
    persistNow();
  },

  setScale(pet, scale) {
    pet.scale = scale;
    persistSoon();
  },

  setSpeed(pet, speed) {
    pet.speed = speed;
    persistSoon();
  },

  setLiveliness(level) {
    config.liveliness = level;
    persistSoon();
  },

  setTalk(patch) {
    Object.assign(config, patch);
    renderAll();
    persistNow();
  },

  setPotty(on) {
    config.potty = on;
    renderAll();
    persistNow();
  },

  setEvents(patch) {
    Object.assign(config, patch);
    renderAll();
    persistNow();
  },

  setFlags(patch) {
    Object.assign(config, patch);
    persistNow();
  },

  setBirthday(birthday) {
    config.birthday = birthday;
    persistNow();
  },

  setHunger(patch) {
    Object.assign(config, patch);
    renderAll();
    persistNow();
  },
});

renderAll();
mountAutostartToggle(document.querySelector<HTMLElement>(".autostart-slot")!).catch((err: unknown) => console.error(err));
// Store the config shown here so the overlay and this window start from the same pet ids.
persistNow();
window.addEventListener("pagehide", () => {
  if (saveTimer !== undefined) persistNow();
});

/** Chọn sẵn pet mà menu chuột phải của overlay yêu cầu (lúc mở cửa sổ hoặc khi đang mở). */
function selectRequested(): void {
  const id = localStorage.getItem(SELECT_PET_KEY);
  if (id === null) return;
  localStorage.removeItem(SELECT_PET_KEY);
  if (!config.pets.some((p) => p.id === id)) return;
  selectedId = id;
  renderAll();
}
selectRequested();
window.addEventListener("storage", (e) => {
  if (e.key === SELECT_PET_KEY) selectRequested();
});

// Overlay cũng sửa cấu hình (vd. "Ẩn con này"); bỏ qua bản do chính cửa sổ này phát ra.
onConfigChanged((next) => {
  if (saveTimer !== undefined || JSON.stringify(next) === lastSaved) return;
  config.pets = next.pets;
  config.liveliness = next.liveliness;
  config.talk = next.talk;
  config.talkLang = next.talkLang;
  config.reminders = next.reminders;
  config.onlineLines = next.onlineLines;
  config.potty = next.potty;
  config.events = next.events;
  config.weather = next.weather;
  config.quiet = next.quiet;
  config.daily = next.daily;
  config.autoHide = next.autoHide;
  config.hunger = next.hunger;
  config.hungerHours = next.hungerHours;
  config.birthday = next.birthday;
  if (!selectedPet()) selectedId = config.pets[0]?.id ?? null;
  renderAll();
}).catch((err: unknown) => console.error(err));
