import { LIMITS, loadConfig, newPetConfig, saveConfig, type AppConfig, type PetConfig } from "../config";
import { PET_KINDS, SPRITE_SETS } from "../sprites/registry";
import type { PetColors, PetKind } from "../sprites/types";
import { mountAutostartToggle } from "./autostart";
import { SettingsUi } from "./ui";

const SAVE_DEBOUNCE_MS = 150;

const config: AppConfig = loadConfig();
let selectedId: string | null = config.pets[0]?.id ?? null;
let saveTimer: number | undefined;

function persistNow(): void {
  window.clearTimeout(saveTimer);
  saveTimer = undefined;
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

function renderAll(): void {
  ui.renderList(config.pets, selectedId);
  ui.renderEditor(selectedPet());
}

const ui = new SettingsUi(document.getElementById("app")!, {
  select(id) {
    selectedId = id;
    renderAll();
  },

  add() {
    if (config.pets.length >= LIMITS.maxPets) return;
    const kind = PET_KINDS[config.pets.length % PET_KINDS.length];
    const pet = newPetConfig(kind);
    config.pets.push(pet);
    selectedId = pet.id;
    renderAll();
    persistNow();
  },

  remove(id) {
    const index = config.pets.findIndex((p) => p.id === id);
    if (index < 0) return;
    config.pets.splice(index, 1);
    if (selectedId === id) {
      selectedId = config.pets[Math.min(index, config.pets.length - 1)]?.id ?? null;
    }
    renderAll();
    persistNow();
  },

  setKind(pet, kind: PetKind) {
    if (pet.kind === kind) return;
    // Keep the name only if it was still the previous kind's default name.
    if (pet.name === SPRITE_SETS[pet.kind].name) pet.name = SPRITE_SETS[kind].name;
    pet.kind = kind;
    pet.colors = { ...SPRITE_SETS[kind].defaultColors };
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
});

renderAll();
mountAutostartToggle(document.querySelector<HTMLElement>(".sidebar")!).catch((err: unknown) => console.error(err));
// Store the config shown here so the overlay and this window start from the same pet ids.
persistNow();
window.addEventListener("pagehide", () => {
  if (saveTimer !== undefined) persistNow();
});
