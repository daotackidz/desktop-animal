import { invoke } from "@tauri-apps/api/core";
import { Menu } from "@tauri-apps/api/menu";
import { loadConfig, saveConfig, SELECT_PET_KEY } from "../config";
import { SPRITE_SETS } from "../sprites/registry";
import type { Pet } from "./pet";
import type { PetManager } from "./petManager";

/** Menu chuột phải của một pet (menu gốc của Windows). */
export async function openPetMenu(pet: Pet, manager: PetManager): Promise<void> {
  const sleeping = pet.state === "sleep" || pet.state === "lie";
  const chasing = pet.state === "chase";
  const menu = await Menu.new({
    items: [
      { text: pet.config.name.trim() || SPRITE_SETS[pet.config.kind].name, enabled: false },
      { item: "Separator" },
      { text: "Cho ăn", action: () => manager.feedPet(pet) },
      { text: sleeping ? "Thức dậy" : "Đi ngủ", action: () => pet.toggleSleep() },
      { text: chasing ? "Thôi chạy theo chuột" : "Chạy theo chuột", action: () => pet.toggleChase() },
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
