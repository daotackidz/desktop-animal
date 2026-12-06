import type { Point } from "../core/clickThrough";
import type { HungerHours } from "../config";
import { hungerState } from "./mood";
import type { Pet } from "./pet";
import { DEBUG } from "./potty";
import { rhythm } from "./rhythm";
import type { SpeechDirector } from "./speech";

/** Mức no từ 100 xuống ngưỡng đói (khớp `Mood.refresh`: < 30) trong `hours` giờ. */
const HUNGRY_BELOW = 30;
const MISS_BELOW = 15; // đói lâu: bắt đầu nhớ chủ
const STEP = 5; // s giữa hai lần xét
const BUBBLE_GAP = DEBUG ? 20 : 600; // s giữa hai bong bóng đói của một pet
const BUBBLE_CHANCE = 0.4;
const MISS_GAP = DEBUG ? 30 : 900; // s giữa hai lần đi tìm chủ của một pet
const MISS_CHANCE = 0.3;
const MISS_WALK: [number, number] = [4, 8]; // s
const MISS_MIN_DIST = 2; // chiều rộng pet; gần hơn thì không cần đi

/** Điểm no mất mỗi giây. Bản DEBUG: từ no tới đói trong 1 phút. */
export function hungerPerSec(hours: HungerHours): number {
  return (100 - HUNGRY_BELOW) / (DEBUG ? 60 : hours * 3600);
}

/** Số chấm no 0–5 cho menu; đói (< 30) luôn ≤ 1 chấm. */
export function satietyDots(full: number): number {
  return Math.round(full / 20);
}

/** F10: pet đói thì thỉnh thoảng hiện bong bóng bánh, đói lâu thì đi về phía con trỏ. Không có hậu quả xấu. */
export class Hunger {
  private on = false;
  get enabled(): boolean {
    return this.on;
  }
  private timer = STEP;
  private readonly bubbleAt = new Map<string, number>();
  private readonly missAt = new Map<string, number>();

  configure(on: boolean, hours: HungerHours): void {
    this.on = on;
    hungerState.perSec = on ? hungerPerSec(hours) : 0;
    if (!on) {
      this.bubbleAt.clear();
      this.missAt.clear();
    }
  }

  step(dt: number, clock: number, pets: readonly Pet[], cursor: Point | null, speech: SpeechDirector): void {
    if (!this.on || (this.timer -= dt) > 0) return;
    this.timer = STEP;
    for (const pet of pets) {
      if (pet.mood.full >= HUNGRY_BELOW || !pet.sociable) continue;
      if (clock >= (this.bubbleAt.get(pet.id) ?? 0) && Math.random() < BUBBLE_CHANCE && speech.hungry(pet)) {
        this.bubbleAt.set(pet.id, clock + BUBBLE_GAP * (0.7 + Math.random() * 0.6));
      }
      if (pet.mood.full < MISS_BELOW) this.seekOwner(pet, clock, cursor);
    }
  }

  /** Đi về phía con trỏ vài giây, nhẹ nhàng; không làm khi yên tĩnh. */
  private seekOwner(pet: Pet, clock: number, cursor: Point | null): void {
    if (rhythm.quiet || !cursor || clock < (this.missAt.get(pet.id) ?? 0) || !pet.has("walk")) return;
    if (pet.state !== "idle" && pet.state !== "sit") return;
    if (Math.abs(cursor.x - pet.centerX) < MISS_MIN_DIST * pet.width || Math.random() > MISS_CHANCE) return;
    this.missAt.set(pet.id, clock + MISS_GAP * (0.7 + Math.random() * 0.6));
    pet.perform("walk", MISS_WALK[0] + Math.random() * (MISS_WALK[1] - MISS_WALK[0]));
    pet.faceTo(cursor.x);
  }
}
