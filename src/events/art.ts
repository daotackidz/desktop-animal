/**
 * Sprite sự kiện (GĐ1): xe tuần lộc, hộp quà, kẹo gậy, bóng, bông tuyết, UFO.
 * Lưới chuỗi ký tự như sprite pet nhưng dùng bảng màu cố định EVENT_PALETTE.
 * Mặc định quay sang phải; '.' là trong suốt.
 */
export type EventFrame = readonly string[];

/** Hộp quà dùng B/D (hộp sáng/tối) và X/Z (nơ sáng/tối); giá trị trong EVENT_PALETTE là biến thể 0. */
export const GIFT_VARIANTS: readonly Readonly<Record<"B" | "D" | "X" | "Z", string>>[] = [
  { B: "#e63946", D: "#a4243b", X: "#ffd23f", Z: "#f58a1f" }, // đỏ / nơ vàng
  { B: "#5fb84a", D: "#2f7d3a", X: "#e63946", Z: "#a4243b" }, // xanh lá / nơ đỏ
  { B: "#5aa9e6", D: "#2f6bb0", X: "#ffffff", Z: "#b9bcc8" }, // xanh dương / nơ trắng
];

export const EVENT_PALETTE: Readonly<Record<string, string>> = {
  o: "#2a1b2e", // viền tối
  e: "#1a1423", // mắt
  w: "#ffffff",
  k: "#b9bcc8",
  K: "#6f7387",
  r: "#e63946",
  R: "#a4243b",
  y: "#ffd23f",
  Y: "#f58a1f",
  g: "#5fb84a",
  G: "#2f7d3a",
  u: "#7cc0f0",
  U: "#2f6bb0",
  n: "#b5703a",
  N: "#7a4526",
  p: "#f49ac1",
  v: "#9b6be0",
  f: "#ffd2b0", // da
  t: "#e8c79a", // bụng tuần lộc
  ...GIFT_VARIANTS[0],
};

/** Lưới nhỏ để ghép sprite lớn từ mảnh; chỉ dùng lúc khởi tạo module. */
class Grid {
  private rows: string[][];
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.rows = Array.from({ length: h }, () => Array<string>(w).fill("."));
  }
  stamp(art: readonly string[], x: number, y: number): this {
    art.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (c !== "." && y + j >= 0 && y + j < this.h && x + i >= 0 && x + i < this.w) this.rows[y + j][x + i] = c;
      }),
    );
    return this;
  }
  put(x: number, y: number, c: string): this {
    return this.stamp([c], x, y);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
    return this;
  }
  done(): EventFrame {
    return this.rows.map((r) => r.join(""));
  }
}

// ---------- Xe tuần lộc: 72x28, 4 frame ----------
export const SLEIGH_W = 72;
export const SLEIGH_H = 28;

// Tuần lộc 16x12 (thân + đầu có gạc), chân ghép theo frame
const DEER_BODY = [
  ".........N...N..",
  ".........NN.NN..",
  "..........NNN...",
  "..........ooooo.",
  ".........onnnnno",
  "...oooo..onewnno",
  "..onnnnoonnnnnrr",
  "w.onnnnnnnnnnno.",
  "wonnnnnnnnnnoo..",
  ".ottttttnnnoo...",
  ".ontttttnnno....",
  "..oonnnnnoo.....",
];

// Độ lệch chân dưới (sau-xa, sau-gần, trước-xa, trước-gần) theo 4 pha phi
const DEER_LEGS = [
  [-3, -2, 3, 2],
  [-1, 0, 1, 0],
  [2, 3, -2, -3],
  [0, 1, 0, -1],
] as const;

function deer(frame: number): EventFrame {
  const g = new Grid(16, 17);
  g.stamp(DEER_BODY, 0, 0);
  const [bf, bn, ff, fn] = DEER_LEGS[frame];
  const leg = (x0: number, dx: number, c: string) => {
    g.line(x0, 12, x0 + dx, 15, c);
    g.line(x0 + 1, 12, x0 + dx + 1, 15, c);
    g.put(x0 + dx, 16, "o");
    g.put(x0 + dx + 1, 16, "o");
  };
  leg(3, bf, "N");
  leg(10, ff, "N");
  leg(4, bn, "n");
  leg(11, fn, "n");
  return g.done();
}

// Xe 32x20 quay phải: người lái, bao quà phía sau, thân đỏ cong, bàn trượt vàng
const SLEIGH_BODY = [
  "............w...................",
  "...........orro.................",
  "..........orrrro................",
  "..........owwwwo................",
  "..........offfffo...............",
  "..........ofefefo...............",
  ".........owwwwwwwo..............",
  "..oooo...owwwwwwwo..............",
  ".onnnno.orrrrrrrrro...........oo",
  "onnyynnoorrrrrrrrrro.........oyo",
  "onnnnnoorrrrrrrrrrrr........oyyo",
  ".oNNNoooooooooooooooooooooooooRo",
  "..oRRrrrrrrrrrrrrrrrrrrrrrrrrRRo",
  "..oRrrrrrrrrrrrrrrrrrrrrrrrrrrRo",
  "..oyyyyyyyyyyyyyyyyyyyyyyyyyyyyo",
  "...oRRRRRRRRRRRRRRRRRRRRRRRRRRo.",
  "....ooooooooooooooooooooooooo...",
  "...o.......................o....",
  "..oyyyyyyyyyyyyyyyyyyyyyyyyyyyyo",
  ".oyoooooooooooooooooooooooooooo.",
  "oyo............................o",
].map((r) => r.padEnd(32, "."));

function sleighFrame(frame: number): EventFrame {
  const g = new Grid(SLEIGH_W, SLEIGH_H);
  const bob = frame === 1 || frame === 3 ? 0 : 1;
  // dây cương
  g.line(33, 18, 56, 14 - bob, "N");
  g.stamp(deer((frame + 2) % 4), 38, 10 - bob);
  g.stamp(deer(frame), 55, 10 - bob);
  g.stamp(SLEIGH_BODY, 0, 8);
  return g.done();
}

export const SLEIGH_FRAMES: readonly EventFrame[] = [0, 1, 2, 3].map(sleighFrame);

// ---------- Hộp quà: 12x16, 6 frame ----------
export const GIFT_W = 12;
export const GIFT_H = 16;
export const GIFT_FRAME_NAMES = ["closed", "shakeL", "shakeR", "lidPop", "lidFly", "open"] as const;

const BOW = [
  "..ooo..ooo..",
  ".oXXXooXXXo.",
  ".oXZXXXXZXo.",
  "..ooXXXXoo..",
];
const LID_BAND = ["oBBBBXXBBBBo", "oDDDDXXDDDDo"];
const BOX = [
  ".oBwBXXBBBo.",
  ".oBBBXXBBBo.",
  ".oBBBXXBBBo.",
  ".oBBBXXBBDo.",
  ".oDDDXZDDDo.",
  "..oooooooo..",
];
const MOUTH = ["oBBBBXXBBBBo", ".oDDDDDDDDo."];
const SPARK_A = ["....y..y....", "...yyYyyy...", "....y..y....", "..y....y.y.."];
const SPARK_B = ["..y..yy..y..", ".yYy.yy.yYy.", "..y..yy..y.."];

function gift(parts: [readonly string[], number][]): EventFrame {
  const g = new Grid(GIFT_W, GIFT_H);
  parts.forEach(([art, y]) => g.stamp(art, 0, y));
  return g.done();
}
const shift = (f: EventFrame, dx: number, dy = 0): EventFrame => {
  const g = new Grid(GIFT_W, GIFT_H);
  return g.stamp(f, dx, dy).done();
};

const GIFT_CLOSED = gift([[BOW, 4], [LID_BAND, 8], [BOX, 10]]);

export const GIFT_FRAMES: readonly EventFrame[] = [
  GIFT_CLOSED,
  shift(GIFT_CLOSED, -1),
  shift(GIFT_CLOSED, 1),
  gift([[SPARK_B.slice(0, 1), 6], [BOW, 2], [LID_BAND, 6], [BOX, 10]]),
  gift([[BOW, 0], [LID_BAND, 4], [SPARK_B, 6], [MOUTH, 9], [BOX, 10]]),
  gift([[SPARK_A, 3], [MOUTH, 9], [BOX, 10]]),
];

// ---------- Kẹo gậy 6x10 ----------
export const CANDY_CANE: EventFrame = [
  ".oooo.",
  "orwwro",
  "orooro",
  "owo.oo",
  "oro...",
  "owo...",
  "oro...",
  "owo...",
  "oro...",
  ".oo...",
];

// ---------- Bóng 7x7, 2 frame lăn ----------
export const BALL_FRAMES: readonly EventFrame[] = [
  ["..ooo..", ".orwro.", "orrwrro", "orrwrro", "orrwrRo", ".oRwRo.", "..ooo.."],
  ["..ooo..", ".orrwo.", "orrwwro", "orwwrro", "owwrrRo", ".owRRo.", "..ooo.."],
];

// ---------- Bông tuyết 1x1, 3x3, 5x5 ----------
export const SNOWFLAKE_1: EventFrame = ["w"];
export const SNOWFLAKE_3: EventFrame = [".w.", "www", ".w."];
export const SNOWFLAKE_5: EventFrame = ["u.w.u", ".uwu.", "wwwww", ".uwu.", "u.w.u"];

// ---------- UFO 40x16, 4 frame (đèn viền chạy vòng) ----------
export const UFO_W = 40;
export const UFO_H = 16;

const ctr = (s: string) => {
  const l = Math.floor((UFO_W - s.length) / 2);
  return ".".repeat(l) + s + ".".repeat(UFO_W - s.length - l);
};
const UFO_TOP = [
  "oooooooo",
  "owwuuuuuuo",
  "ouuugggguuuo",
  "ougeggggeguo",
  "ouugggggguuo",
  "ookkkkkkkkoo",
  "oowwkkkkkkkkkkkkoo",
  "ookkkkkkkkkkkkkkkkkkkkoo",
].map(ctr);
const UFO_LIGHT_ROW = 8;
const UFO_BOTTOM = [
  "oKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKo",
  "ooKKKKKKKKKKKKKKKKKKKKKKKKKKKKoo",
  "..oooKKKKKKKKKKKKKKKKKKKKooo",
  "....ooooooooooooooooooo",
].map(ctr);
const LIGHT_COLORS = ["y", "p", "w", "K"];

function ufoFrame(frame: number): EventFrame {
  const g = new Grid(UFO_W, UFO_H);
  g.stamp(UFO_TOP, 0, 0);
  // hàng đèn thân: viền + 8 bóng đèn cách 4px, màu đổi theo frame
  g.stamp([ctr("o".repeat(40))], 0, UFO_LIGHT_ROW);
  g.stamp(UFO_BOTTOM, 0, UFO_LIGHT_ROW + 1);
  for (let i = 0; i < 8; i++) g.put(4 + i * 4, UFO_LIGHT_ROW, LIGHT_COLORS[(i + frame) % 4]);
  // 3 đèn đáy nhấp nháy
  for (let i = 0; i < 3; i++) g.put(14 + i * 5, 13, LIGHT_COLORS[(i + frame) % 3]);
  return g.done();
}

export const UFO_FRAMES: readonly EventFrame[] = [0, 1, 2, 3].map(ufoFrame);

// ---------- Bánh nhỏ 8x7 (đồ trong hộp quà) ----------
export const CAKE: EventFrame = [
  "..oooo..",
  ".opwwpo.",
  "oppppppo",
  "onnnnnno",
  "onNnnNno",
  ".onnnno.",
  "..oooo..",
];
