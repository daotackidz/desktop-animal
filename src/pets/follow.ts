import type { Pet } from "./pet";

const GAP = 0.9; // × bề rộng pet
const GAP_TIGHT = 0.6; // đoàn hamster đi sát như đoàn tàu
const RUN_LAG = 1.2; // × bề rộng: tụt xa hơn thì chạy
const SETTLED = 4; // px: tới sát chỗ thì đứng, cùng hướng với đầu đàn

/**
 * B6: xếp `members` thành hàng sau điểm dẫn `from` đang đi theo `dir` (`leadWidth`: bề rộng đầu đàn).
 * Bị tụt lại thì chạy, đã sát thì đứng cùng hướng. Gọi mỗi frame được; con nào walkTo rồi thì chỉ đổi đích.
 */
export function lineUp(from: number, dir: 1 | -1, leadWidth: number, members: readonly Pet[], tight: boolean, stageWidth: number): void {
  const gap = tight ? GAP_TIGHT : GAP;
  let prevX = from;
  let prevW = leadWidth;
  for (const m of members) {
    const ideal = prevX - dir * gap * (prevW + m.width) * 0.5;
    prevX = ideal;
    prevW = m.width;
    const target = Math.min(stageWidth - m.width / 2, Math.max(m.width / 2, ideal));
    const dx = target - m.centerX;
    if (Math.abs(dx) > SETTLED) m.walkTo(target, Math.abs(dx) > RUN_LAG * m.width);
    else m.facing = dir;
  }
}
