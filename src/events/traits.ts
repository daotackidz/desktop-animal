import type { PetKind } from "../sprites/types";

/** Tính cách loài dùng cho phản ứng với sự kiện (docs/pm-random-events-plan.md mục 2.0). */
export interface Traits {
  /** 0 nhát, 1 bình thường, 2 gan. */
  brave: 0 | 1 | 2;
  /** Tuyết: -1 ghét, 0 bình thường, 1 thích, 2 rất thích. */
  snow: -1 | 0 | 1 | 2;
  /** Mưa: -1 ghét (chạy ra khỏi vùng mưa), 0 bình thường, 1 thích (chạy vào). */
  rain: -1 | 0 | 1;
  /** Có tai thính: ngẩng đầu khi nghe xe tuần lộc. */
  ears?: boolean;
}

export const TRAITS: Record<PetKind, Traits> = {
  cat: { brave: 1, snow: 1, rain: -1, ears: true },
  dog: { brave: 2, snow: 2, rain: 0, ears: true },
  bird: { brave: 0, snow: -1, rain: -1 },
  rabbit: { brave: 0, snow: 1, rain: -1, ears: true },
  hamster: { brave: 0, snow: 0, rain: -1 },
  dragon: { brave: 2, snow: 0, rain: -1 },
  penguin: { brave: 2, snow: 2, rain: 1 },
  rooster: { brave: 2, snow: -1, rain: -1 },
  buffalo: { brave: 1, snow: -1, rain: 1 },
  pig: { brave: 1, snow: 0, rain: 1 },
  cow: { brave: 1, snow: 0, rain: 0 },
  duck: { brave: 1, snow: 0, rain: 1 },
};
