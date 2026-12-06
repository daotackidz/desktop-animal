import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { SPRITE_SETS } from "./sprites/registry";
import type { PetColors, PetKind } from "./sprites/types";

/**
 * Shared contract between the settings window (writer) and the overlay (reader).
 * Both windows share the same origin, so localStorage is the store; an event
 * notifies the overlay to re-sync immediately.
 */
export interface PetConfig {
  /** Stable unique id (used to keep a pet's on-screen state across config edits). */
  id: string;
  kind: PetKind;
  name: string;
  colors: PetColors;
  /** Screen pixels per sprite pixel, 1..4. */
  scale: number;
  /** Speed multiplier, 0.5..2. */
  speed: number;
  /** Pet vẫn được lưu nhưng không hiện trên màn hình. */
  hidden: boolean;
}

export interface AppConfig {
  pets: PetConfig[];
  /** Mức sôi động của các tương tác giữa pet: 0 ít, 1 vừa, 2 nhiều. */
  liveliness: number;
  /** Cho pet nói chuyện (bong bóng chữ). Tắt thì vẫn còn bong bóng ký hiệu. */
  talk: boolean;
  talkLang: TalkLang;
  /** Nhắc nghỉ mắt, uống nước, vận động. */
  reminders: boolean;
  /** Mỗi ngày tải thêm câu tiếng Anh từ Internet. */
  onlineLines: boolean;
  /** Cho pet đi vệ sinh (chất thải trên sàn, click để dọn). */
  potty: boolean;
  /** Sự kiện bất ngờ trên màn hình (xe tuần lộc, UFO...). */
  events: boolean;
  /** Hiệu ứng thời tiết (tuyết, mưa, lá rơi); chỉ có tác dụng khi `events` bật. */
  weather: boolean;
  /** Chế độ yên tĩnh: pet chủ yếu ngồi, nằm, ngủ; tắt zoomies, sự kiện, tiếng kêu. */
  quiet: boolean;
  /** Nhịp ngày đêm: đêm ngủ nhiều, sáng hay vươn vai. */
  daily: boolean;
  /** Tự ẩn pet khi có ứng dụng toàn màn hình hoặc đang trình chiếu. */
  autoHide: boolean;
  /** Pet đói dần và nhớ chủ (chỉ biểu hiện, không có hậu quả xấu). */
  hunger: boolean;
  /** Số giờ từ no tới đói. */
  hungerHours: HungerHours;
  /** Ngày sinh của người dùng "MM-DD" (chưa nhập: ""); đúng ngày có sự kiện bánh kem. */
  birthday: string;
}

export type HungerHours = 2 | 4 | 8;
export const HUNGER_HOURS: readonly HungerHours[] = [8, 4, 2];

export type TalkLang = "vi" | "en" | "mix";
export const TALK_LANGS: readonly TalkLang[] = ["vi", "en", "mix"];

export const LIMITS = {
  scale: { min: 1, max: 4, default: 1 },
  speed: { min: 0.5, max: 2, default: 1 },
  liveliness: { min: 0, max: 2, default: 1 },
  maxPets: 12,
} as const;

/** Event gọi pet về, gửi tới overlay; `id` null = mọi pet đang hiện. */
export const SUMMON_EVENT = "summon";
export interface SummonPayload {
  id: string | null;
  /** Vùng màn hình (px vật lý) pet không rơi vào: cửa sổ cài đặt lúc bấm "Gọi về". */
  avoid?: { x: number; y: number; width: number; height: number };
}

/** "Mèo" → "Mèo" nếu chưa ai dùng, ngược lại "Mèo n" với n nhỏ nhất (từ 2) chưa dùng. */
export function uniqueName(base: string, taken: readonly string[]): string {
  const names = new Set(taken.map((n) => n.trim()));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

const STORAGE_KEY = "desktop-animal.config.v1";
/** Id pet mà cửa sổ cài đặt cần chọn sẵn (đặt từ menu chuột phải của pet). */
export const SELECT_PET_KEY = "desktop-animal.select-pet";
const CHANGED_EVENT = "config-changed";

export function newPetConfig(kind: PetKind, name?: string): PetConfig {
  const set = SPRITE_SETS[kind];
  return {
    id: crypto.randomUUID(),
    kind,
    name: name ?? set.name,
    colors: { ...set.defaultColors },
    scale: LIMITS.scale.default,
    speed: LIMITS.speed.default,
    hidden: false,
  };
}

export function defaultConfig(): AppConfig {
  return { pets: [newPetConfig("cat")], liveliness: LIMITS.liveliness.default, ...DEFAULT_TALK, potty: true, events: true, weather: true, quiet: false, daily: true, autoHide: true, hunger: true, hungerHours: 4, birthday: "" };
}

const DEFAULT_TALK = { talk: true, talkLang: "vi" as TalkLang, reminders: false, onlineLines: false };

function sanitizeTalk(raw: Partial<AppConfig>): Pick<AppConfig, "talk" | "talkLang" | "reminders" | "onlineLines"> {
  return {
    talk: typeof raw.talk === "boolean" ? raw.talk : DEFAULT_TALK.talk,
    talkLang: TALK_LANGS.includes(raw.talkLang as TalkLang) ? (raw.talkLang as TalkLang) : DEFAULT_TALK.talkLang,
    reminders: raw.reminders === true,
    onlineLines: raw.onlineLines === true,
  };
}

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
/** "MM-DD" hợp lệ (cho phép 29/2), nếu không thì "". */
function cleanBirthday(v: unknown): string {
  if (typeof v !== "string" || !/^d{2}-d{2}$/.test(v)) return "";
  const m = Number(v.slice(0, 2));
  const d = new Date(2000, m - 1, Number(v.slice(3)));
  return d.getMonth() + 1 === m && d.getDate() === Number(v.slice(3)) ? v : "";
}
const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** Validates untrusted (stored) data, dropping or repairing invalid entries. */
export function sanitizeConfig(raw: unknown): AppConfig {
  const pets = (raw as AppConfig | null)?.pets;
  if (!Array.isArray(pets)) return defaultConfig();
  const clean: PetConfig[] = [];
  for (const p of pets.slice(0, LIMITS.maxPets)) {
    if (!p || !(p.kind in SPRITE_SETS)) continue;
    const set = SPRITE_SETS[p.kind as PetKind];
    clean.push({
      id: typeof p.id === "string" && p.id ? p.id : crypto.randomUUID(),
      kind: p.kind,
      name: typeof p.name === "string" ? p.name.trim().slice(0, 40) : set.name,
      colors: {
        body: isHex(p.colors?.body) ? p.colors.body : set.defaultColors.body,
        accent: isHex(p.colors?.accent) ? p.colors.accent : set.defaultColors.accent,
      },
      scale: clamp(p.scale, LIMITS.scale.min, LIMITS.scale.max, LIMITS.scale.default),
      speed: clamp(p.speed, LIMITS.speed.min, LIMITS.speed.max, LIMITS.speed.default),
      hidden: p.hidden === true,
    });
  }
  const { min, max, default: fallback } = LIMITS.liveliness;
  return {
    pets: clean,
    liveliness: Math.round(clamp((raw as AppConfig).liveliness, min, max, fallback)),
    ...sanitizeTalk(raw as AppConfig),
    potty: (raw as AppConfig).potty !== false,
    events: (raw as AppConfig).events !== false,
    weather: (raw as AppConfig).weather !== false,
    quiet: (raw as AppConfig).quiet === true,
    daily: (raw as AppConfig).daily !== false,
    autoHide: (raw as AppConfig).autoHide !== false,
    hunger: (raw as AppConfig).hunger !== false,
    hungerHours: HUNGER_HOURS.includes((raw as AppConfig).hungerHours) ? (raw as AppConfig).hungerHours : 4,
    birthday: cleanBirthday((raw as AppConfig).birthday),
  };
}

export function loadConfig(): AppConfig {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text) return sanitizeConfig(JSON.parse(text));
  } catch {
    // fall through to defaults
  }
  // Persist defaults right away so every window starts from the same pet ids.
  const config = defaultConfig();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  return config;
}

/** Persist and broadcast to all windows. */
export async function saveConfig(config: AppConfig): Promise<void> {
  const clean = sanitizeConfig(config);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  await emit(CHANGED_EVENT, clean);
}

export function onConfigChanged(cb: (config: AppConfig) => void): Promise<UnlistenFn> {
  return listen<AppConfig>(CHANGED_EVENT, (e) => cb(sanitizeConfig(e.payload)));
}
