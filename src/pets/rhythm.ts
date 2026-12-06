import type { AutoState } from "./pet";

/** Chế độ yên tĩnh (F7) và nhịp ngày đêm (F9): trạng thái dùng chung cho mọi pet, đặt từ `PetManager.sync`. */
const state = { quiet: false, daily: true, hour: null as number | null };

/** Việc chạy/bay/nhảy bị cấm khi yên tĩnh. */
const QUIET_BANNED: ReadonlySet<AutoState> = new Set<AutoState>(["run", "fly", "spin", "pounce"]);
const QUIET_WEIGHT: Partial<Record<AutoState, number>> = { walk: 0.3, dig: 0.3, play: 0.5 };
const NIGHT_WEIGHT: Partial<Record<AutoState, number>> = { sleep: 2, run: 0.5, fly: 0.5, walk: 0.5 };
/** Cơ hội vươn vai mỗi lần chọn việc mới trong buổi sáng. */
export const MORNING_STRETCH = 0.2;
/** Hệ số cơ hội zoomies ban đêm. */
const NIGHT_ZOOMIES = 0.3;

export const rhythm = {
  get quiet(): boolean {
    return state.quiet;
  },

  configure(quiet: boolean, daily: boolean): void {
    state.quiet = quiet;
    state.daily = daily;
  },

  /** Giờ giả để thử (0–23); null trả về giờ máy. Dùng từ console khi bật DEBUG. */
  setHour(hour: number | null): void {
    state.hour = hour;
  },

  night(): boolean {
    if (!state.daily) return false;
    const h = state.hour ?? new Date().getHours();
    return h >= 22 || h < 6;
  },

  morning(): boolean {
    if (!state.daily) return false;
    const h = state.hour ?? new Date().getHours();
    return h >= 6 && h < 9;
  },

  allows(s: AutoState): boolean {
    return !(state.quiet && QUIET_BANNED.has(s));
  },

  /** Hệ số trọng số của việc `s` theo yên tĩnh và giờ trong ngày. */
  weight(s: AutoState): number {
    let w = 1;
    if (state.quiet) w *= QUIET_WEIGHT[s] ?? 1;
    if (this.night()) w *= NIGHT_WEIGHT[s] ?? 1;
    return w;
  },

  /** Hệ số cơ hội zoomies. */
  zoomies(): number {
    return state.quiet ? 0 : this.night() ? NIGHT_ZOOMIES : 1;
  },
};
