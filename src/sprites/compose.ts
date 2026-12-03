import type { Frame } from "./types";

/** Một bộ phận: các hàng ký tự role ('.' = trong suốt), đặt tại (x, y) trên lưới. */
export interface Part {
  px: readonly string[];
  x: number;
  y: number;
}

export type Point = readonly [number, number];
/** Lưới vẽ tạm của một bộ phận (toạ độ cục bộ). */
export type Grid = string[][];

/**
 * Ghép các part theo thứ tự (part sau đè part trước). Mỗi part được viền 'o' 1px
 * (4 hướng) trước khi tô; viền đè lên lớp dưới nên tạo nét phân tách giữa các bộ phận.
 */
export function compose(width: number, height: number, parts: readonly Part[]): Frame {
  const out = Array.from({ length: height }, () => new Array<string>(width).fill("."));
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && x < width && y >= 0 && y < height) out[y][x] = c;
  };
  for (const { px, x, y } of parts) {
    const filled = (cx: number, cy: number) => (px[cy]?.[cx] ?? ".") !== ".";
    px.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (!filled(rx, ry)) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!filled(rx + dx, ry + dy)) set(x + rx + dx, y + ry + dy, "o");
        }
      }
    });
    px.forEach((row, ry) => [...row].forEach((c, rx) => c !== "." && set(x + rx, y + ry, c)));
  }
  return out.map((r) => r.join(""));
}

export const grid = (w: number, h: number): Grid => Array.from({ length: h }, () => new Array<string>(w).fill("."));

/** Tô các điểm bằng role `c`; `onlyFilled` chỉ tô lên ô đã có màu (chi tiết bên trong). */
export function put(g: Grid, pts: readonly Point[], c: string, onlyFilled = false): Grid {
  for (const [x, y] of pts) {
    if (y < 0 || y >= g.length || x < 0 || x >= g[0].length) continue;
    if (!onlyFilled || g[y][x] !== ".") g[y][x] = c;
  }
  return g;
}

/** Đè các hàng ký tự (bỏ qua '.') tại (x, y). */
export function stamp(g: Grid, rows: readonly string[], x: number, y: number): Grid {
  rows.forEach((r, i) => [...r].forEach((c, j) => c !== "." && put(g, [[x + j, y + i]], c)));
  return g;
}

/** Điểm trong siêu elip tâm (cx, cy), bán trục rx, ry, bậc p (2 = elip). */
export function ellipse(cx: number, cy: number, rx: number, ry: number, p = 2): Point[] {
  const out: Point[] = [];
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (Math.abs((x + 0.5 - cx) / rx) ** p + Math.abs((y + 0.5 - cy) / ry) ** p <= 1) out.push([x, y]);
    }
  return out;
}

/** Điểm trong đa giác (xét tâm ô). */
export function polygon(vs: readonly Point[]): Point[] {
  const xs = vs.map((v) => v[0]);
  const ys = vs.map((v) => v[1]);
  const out: Point[] = [];
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
        const [xi, yi] = vs[i];
        const [xj, yj] = vs[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) out.push([x, y]);
    }
  return out;
}

/** Nét dày `t` px qua polyline: đoạn dốc dày theo ngang, đoạn thoải dày theo dọc. */
export function stroke(pts: readonly Point[], t = 2): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[Math.max(0, i - 1)];
    const [x1, y1] = pts[i];
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const steep = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
    for (let s = 0; s <= n; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / n);
      const y = Math.round(y0 + ((y1 - y0) * s) / n);
      for (let k = 0; k < t; k++) out.push(steep ? [x + k - (t >> 1), y] : [x, y + k - (t >> 1)]);
    }
  }
  return out;
}

/**
 * Đổ bóng 3 tông cho các ô 'b' theo hình khối, nguồn sáng trên-trái:
 * mép trên → 'l', mép dưới/phải → 's'.
 */
export function shade(g: Grid): Grid {
  const on = (x: number, y: number) => (g[y]?.[x] ?? ".") !== ".";
  const src = g.map((r) => [...r]);
  src.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== "b") return;
      const lit = !on(x, y - 1) || (!on(x, y - 2) && !on(x - 2, y)) || (!on(x - 1, y) && !on(x, y - 3));
      const dark = !on(x, y + 1) || !on(x, y + 2) || (!on(x + 1, y) && on(x, y - 3));
      if (dark) g[y][x] = "s";
      else if (lit) g[y][x] = "l";
    }),
  );
  return g;
}

/** Xoay lưới 90° theo chiều kim đồng hồ `turns` lần. */
export function rotate(rows: readonly string[], turns: number): string[] {
  let r = [...rows];
  for (let t = 0; t < ((turns % 4) + 4) % 4; t++) {
    r = Array.from({ length: r[0].length }, (_, x) => Array.from({ length: r.length }, (_, y) => r[r.length - 1 - y][x]).join(""));
  }
  return r;
}

export const part = (g: Grid, x: number, y: number): Part => ({ px: g.map((r) => r.join("")), x, y });
