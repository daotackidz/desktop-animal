import type { MoodName } from "./phrases";

export type MoodEvent =
  | "pat" | "patTooMuch" | "eat" | "lostFood" | "nibble" | "thrown" | "dizzy" | "dragSleeping" | "woken"
  | "summon" | "social" | "butterfly" | "butterflyGone" | "climb" | "chase" | "cursorNear" | "bubbleClick"
  | "relieved" | "cleaned" | "cleanedOther" | "disgust" | "zoomies" | "shake"
  | "toy" | "scratch" | "roll" | "pounce" | "drink" | "sneeze" | "hiccup" | "dustbath"
  | "slide" | "wallow" | "swim" | "ruminate" | "crow" | "call" | "worm"
  | "gift" | "giftFood" | "festive" | "scared" | "rescued" | "wet" | "wish";

/** [vui, năng lượng, no, chán, bực, phấn khích] cộng ngay khi có sự kiện. */
const EFFECT: Record<MoodEvent, [number, number, number, number, number, boolean?]> = {
  pat: [8, 0, 0, -20, -10],
  patTooMuch: [0, 0, 0, 0, 15],
  eat: [15, 5, 45, -30, -20, true],
  lostFood: [-5, 0, 0, 0, 10],
  nibble: [0, 0, 5, 0, 0],
  thrown: [-5, 0, 0, -20, 20, true],
  dizzy: [-5, -5, 0, 0, 10],
  dragSleeping: [0, 0, 0, 0, 25],
  woken: [0, 0, 0, 0, 15],
  summon: [3, 0, 0, -15, 0],
  social: [10, -3, 0, -40, -10, true],
  butterfly: [5, 0, 0, -30, 0, true],
  butterflyGone: [-3, -5, 0, 0, 5],
  climb: [3, -5, 0, -10, 0],
  chase: [10, -5, 0, -40, 0, true],
  cursorNear: [2, 0, 0, -5, 0],
  bubbleClick: [3, 0, 0, 0, 0],
  relieved: [3, 0, 0, 0, -5],
  cleaned: [5, 0, 0, 0, -5],
  cleanedOther: [0, 0, 0, -5, 0],
  disgust: [0, 0, 0, 0, 3],
  zoomies: [5, -8, 0, -30, 0],
  shake: [0, 0, 0, 0, -5],
  toy: [8, -5, 0, -35, 0],
  scratch: [0, 0, 0, 0, -15],
  roll: [5, 0, 0, -15, 0],
  pounce: [0, 0, 0, -15, 0],
  drink: [0, 5, 0, 0, -5],
  sneeze: [2, 0, 0, 0, 0],
  hiccup: [0, 0, 0, 0, 2],
  dustbath: [3, 0, 0, 0, -15],
  slide: [6, -2, 0, 0, 0],
  wallow: [8, 5, 0, 0, -25],
  swim: [8, 0, 0, -30, 0],
  ruminate: [0, 0, 0, 0, -10],
  crow: [5, 0, 0, 0, 0],
  call: [2, 0, 0, 0, 0],
  worm: [0, 0, 3, -10, 0],
  gift: [15, 0, 0, -30, 0, true],
  giftFood: [15, 0, 10, -30, 0, true],
  festive: [5, 0, 0, -15, 0],
  scared: [-5, 0, 0, 0, 10],
  rescued: [10, 0, 0, 0, -10, true],
  wet: [-3, 0, 0, 0, 5],
  wish: [10, 0, 0, -20, 0],
};

const EXCITED_TIME = 15;
const PAT_WINDOW = 10;
const PAT_LIMIT = 5;
const QUIET_BORED = 60; // s không có sự kiện nào thì bắt đầu chán dần
const LONELY_AFTER = 600; // s chưa gặp con nào
const ACTIVE = new Set(["run", "climb", "play", "chase", "seek", "fly", "spin", "zoomies"]);
const RESTING = new Set(["sleep", "lie"]);
const STORAGE_KEY = "desktop-animal.mood.v1";
const FULL_FLOOR = 35;
const LONG_ABSENCE = 8 * 3600; // s

/** F10: điểm "no" mất mỗi giây khi bật tính năng đói; 0 = tắt, dùng cách trôi cũ. */
export const hungerState = { perSec: 0 };

const clamp100 =(v: number) => Math.min(100, Math.max(0, v));

export interface MoodSnapshot {
  vui: number;
  nl: number;
  no: number;
  chan: number;
  t: number;
}

/** Năm chỉ số tâm trạng của một pet (0–100) và tâm trạng trội tính từ chúng. */
export class Mood {
  happy = 60;
  energy = 80;
  full = 80;
  bored = 20;
  annoyed = 0;
  excitedUntil = -Infinity;
  private lastEvent = 0;
  lastMet = 0;
  private pats: number[] = [];
  /** Tâm trạng trội ở lần tính gần nhất (chóng mặt xét riêng theo state). */
  name: MoodName = "normal";

  /** Cộng trừ theo sự kiện; trả về true nếu đây là lần vuốt thứ 5 trong 10 giây. */
  apply(ev: MoodEvent, now: number): boolean {
    let tooMuch = false;
    if (ev === "pat") {
      this.pats = this.pats.filter((t) => now - t < PAT_WINDOW);
      this.pats.push(now);
      tooMuch = this.pats.length >= PAT_LIMIT;
      if (tooMuch) this.pats = [];
    }
    const [h, e, f, b, a, x] = EFFECT[ev];
    this.happy = clamp100(this.happy + h);
    this.energy = clamp100(this.energy + e);
    this.full = ev === "eat" && hungerState.perSec > 0 ? 100 : clamp100(this.full + f);
    this.bored = clamp100(this.bored + b);
    this.annoyed = clamp100(this.annoyed + a);
    if (x) this.excitedUntil = now + EXCITED_TIME;
    if (ev === "social") this.lastMet = now;
    this.lastEvent = now;
    if (tooMuch) this.apply("patTooMuch", now);
    return tooMuch;
  }

  /** Trôi tự nhiên, gọi mỗi 5 giây. */
  tick(state: string, now: number, night: boolean): void {
    this.happy += Math.sign(50 - this.happy) * Math.min(0.5, Math.abs(50 - this.happy));
    const drain = RESTING.has(state) ? -0.6 : ACTIVE.has(state) ? 0.25 : 0.1;
    this.energy = clamp100(this.energy - drain * (night && drain > 0 ? 2 : 1));
    this.full = clamp100(this.full - (hungerState.perSec > 0 ? hungerState.perSec * 5 : 0.05));
    if (now - this.lastEvent >= QUIET_BORED) this.bored = clamp100(this.bored + 0.2);
    this.annoyed = clamp100(this.annoyed - 1);
  }

  /** Tính lại tâm trạng trội; `alone`: chỉ có một pet trên màn hình. */
  refresh(now: number, alone: boolean): MoodName {
    this.name =
      this.annoyed >= 50 ? "annoyed"
      : this.full < 30 ? "hungry"
      : this.energy < 25 ? "tired"
      : now < this.excitedUntil ? "excited"
      : this.bored >= 60 ? (alone || now - this.lastMet >= LONELY_AFTER ? "lonely" : "bored")
      : this.happy >= 75 ? "happy"
      : "normal";
    return this.name;
  }

  snapshot(): MoodSnapshot {
    return { vui: this.happy, nl: this.energy, no: this.full, chan: this.bored, t: Date.now() };
  }

  /** Nạp lại sau khi app tắt: coi như đã ngủ, hết bực; đói dần nửa tốc độ nhưng không dưới 35. Trả về true nếu vắng ≥ 8 giờ. */
  restore(s: MoodSnapshot): boolean {
    const away = Math.max(0, (Date.now() - s.t) / 1000);
    this.happy = clamp100(s.vui);
    this.energy = 80;
    this.full = clamp100(
      hungerState.perSec > 0 ? s.no - away * hungerState.perSec : Math.max(Math.min(s.no, FULL_FLOOR), s.no - away * 0.005),
    );
    this.bored = 30;
    this.annoyed = 0;
    return away >= LONG_ABSENCE;
  }
}

export interface MoodStore {
  pets: Record<string, MoodSnapshot>;
  /** Khung giờ đã nói trong ngày: khóa khung → "YYYY-MM-DD" (khuya: kèm số lần). */
  said: Record<string, string>;
}

export function loadMoods(): MoodStore {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as MoodStore | null;
    if (raw && typeof raw.pets === "object" && raw.pets) {
      const pets: Record<string, MoodSnapshot> = {};
      for (const [id, s] of Object.entries(raw.pets)) {
        if (s && [s.vui, s.nl, s.no, s.chan, s.t].every((v) => typeof v === "number" && Number.isFinite(v))) pets[id] = s;
      }
      return { pets, said: typeof raw.said === "object" && raw.said ? raw.said : {} };
    }
  } catch {
    // dữ liệu hỏng: bắt đầu lại
  }
  return { pets: {}, said: {} };
}

export function saveMoods(store: MoodStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // hết chỗ hoặc bị chặn: bỏ qua
  }
}
