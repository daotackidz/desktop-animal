import type { PetKind } from "../sprites/types";

/** Tính cách loài dùng cho phản ứng với sự kiện (docs/pm-random-events-plan.md mục 2.0). */
export interface Traits {
  /** 0 nhát, 1 bình thường, 2 gan. */
  brave: 0 | 1 | 2;
  /** Tuyết: -1 ghét, 0 bình thường, 1 thích, 2 rất thích. */
  snow: -1 | 0 | 1 | 2;
  /** Có tai thính: ngẩng đầu khi nghe xe tuần lộc. */
  ears?: boolean;
}

export const TRAITS: Record<PetKind, Traits> = {
  cat: { brave: 1, snow: 1, ears: true },
  dog: { brave: 2, snow: 2, ears: true },
  bird: { brave: 0, snow: -1 },
  rabbit: { brave: 0, snow: 1, ears: true },
  hamster: { brave: 0, snow: 0 },
  dragon: { brave: 2, snow: 0 },
  penguin: { brave: 2, snow: 2 },
  rooster: { brave: 2, snow: -1 },
  buffalo: { brave: 1, snow: -1 },
  pig: { brave: 1, snow: 0 },
  cow: { brave: 1, snow: 0 },
  duck: { brave: 1, snow: 0 },
};
