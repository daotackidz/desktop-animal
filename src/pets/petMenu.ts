import { invoke } from "@tauri-apps/api/core";
import { Menu } from "@tauri-apps/api/menu";
import { loadConfig, saveConfig, SELECT_PET_KEY } from "../config";
import { SPRITE_SETS } from "../sprites/registry";
import { satietyDots } from "./hunger";
import { MOOD_LABELS } from "./phrases";
import type { Pet } from "./pet";
import type { PetManager } from "./petManager";

/** Menu chuột phải của một pet (menu gốc của Windows). */
export async function openPetMenu(pet: Pet, manager: PetManager): Promise<void> {
  const sleeping = pet.state === "sleep" || pet.state === "lie";
  const chasing = pet.state === "chase";
  const silenced = manager.speech.isSilenced(pet);
  const waste = manager.wasteCount;
  const dots = satietyDots(pet.mood.full);
  const menu = await Menu.new({
    items: [
      { text: pet.config.name.trim() || SPRITE_SETS[pet.config.kind].name, enabled: false },
      { text: `Tâm trạng: ${MOOD_LABELS[pet.moodName]}`, enabled: false },
      ...(manager.hunger.enabled ? [{ text: `No: ${"●".repeat(dots)}${"○".repeat(5 - dots)}`, enabled: false }] : []),
      { item: "Separator" },
      { text: "Cho ăn", action: () => manager.feedPet(pet) },
      { text: sleeping ? "Thức dậy" : "Đi ngủ", action: () => pet.toggleSleep() },
      { text: chasing ? "Thôi chạy theo chuột" : "Chạy theo chuột", action: () => pet.toggleChase() },
      ...(waste > 0 ? [{ text: `Dọn dẹp (${waste})`, action: () => manager.cleanAll() }] : []),
      { item: "Separator" },
      { text: "Thả bóng", action: () => manager.dropBall() },
      { text: "Nói gì đi!", action: () => manager.speech.sayNow(pet) },
      { text: "Gọi sự kiện bất ngờ", action: () => manager.events.trigger(null, pet) },
      { text: silenced ? "Cho nói lại" : "Im lặng 10 phút", action: () => manager.speech.setSilenced(pet, !silenced) },
      { item: "Separator" },
      { text: "Ẩn con này", action: () => hidePet(pet.id) },
      { text: "Cài đặt con này…", action: () => openSettings(pet.id) },
    ],
  });
  await menu.popup();
}

async function hidePet(id: string): Promise<void> {
  const config = loadConfig();
  const target = config.pets.find((p) => p.id === id);
  if (!target) return;
  target.hidden = true;
  await saveConfig(config);
}

async function openSettings(id: string): Promise<void> {
  // Cửa sổ cài đặt đọc khóa này lúc mở, hoặc qua sự kiện "storage" nếu đang mở sẵn.
  localStorage.setItem(SELECT_PET_KEY, id);
  await invoke("open_settings");
}
