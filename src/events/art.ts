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

// ---------- GĐ2: Tết + Valentine ----------
/** Cành mai/đào: F cánh, H cánh tối, C nhụy; biến thể 0 = mai vàng (có trong EVENT_PALETTE). */
export const BLOSSOM_VARIANTS: readonly Readonly<Record<"F" | "H" | "C", string>>[] = [
  { F: "#ffd23f", H: "#f2a81d", C: "#c8641a" }, // mai vàng
  { F: "#f9a8c9", H: "#e0699b", C: "#ffe36e" }, // đào hồng
];
/** Bóng bay tim: Q thân, q phần tối; biến thể 0 = đỏ (có trong EVENT_PALETTE). */
export const BALLOON_VARIANTS: readonly Readonly<Record<"Q" | "q", string>>[] = [
  { Q: "#e63946", q: "#a4243b" }, // đỏ
  { Q: "#f49ac1", q: "#d9578f" }, // hồng
];
Object.assign(EVENT_PALETTE, BLOSSOM_VARIANTS[0], BALLOON_VARIANTS[0]);

// ---------- Phong bao lì xì 8x12, 2 frame (lắc) ----------
export const LIXI_W = 8;
export const LIXI_H = 12;
const LIXI_BASE = [
  "ooooooo",
  "orrrrro",
  "oRRRRRo",
  "orryrro",
  "orryyro",
  "oryYyro",
  "orryyro",
  "orryrro",
  "orrrrro",
  "oryyyro",
  "orrrrro",
  "ooooooo",
];
export const LIXI_FRAMES: readonly EventFrame[] = [
  LIXI_BASE.map((r) => r.padEnd(LIXI_W, ".")),
  // nghiêng: nửa trên lệch phải 1 ô
  LIXI_BASE.map((r, i) => (i < 6 ? "." + r : r).padEnd(LIXI_W, ".")),
];

// ---------- Lân 40x28, 4 frame (đầu gật, chân bước) ----------
export const LION_W = 40;
export const LION_H = 28;

// Đầu lân 18x16 quay phải: sừng vàng, bờm vàng, mắt to, râu trắng
const LION_HEAD = [
  ".......oyo",
  "......oyYo",
  "..oooooyyooooo",
  ".oyyyyyyyrrrrro",
  "oyYyyyyyrrrrrrro",
  "oyyYyyrrwwrrwwrrro",
  "oyYyyyrweewrweerRo",
  "oyyyyyrweewrweerRo",
  "oyYyyyrrwwrrrwwrRo",
  ".oyyyrpprrYYrpprRo",
  ".oyyyrrorrrrrorRo",
  "..oyyyrroooorRo",
  "...oyyyrrrrRo",
  "....owwwwwwo",
  ".....owwwwo",
  "......owwo",
].map((r) => r.padEnd(18, "."));

function lionBody(): EventFrame {
  const g = new Grid(34, 15);
  for (let x = 0; x < 34; x++) {
    const top = x < 8 ? 4 + Math.floor(x / 2) : 8;
    for (let y = top; y < 13; y++) g.put(x, y, y >= 11 ? "R" : "r");
    g.put(x, top, "o");
    g.put(x, 13, x % 4 < 3 ? "y" : "Y"); // viền vải vàng
    g.put(x, 14, "o");
    if (x % 2 === 0 && top > 4) g.put(x, top + 1, "y"); // tua bờm sống lưng
  }
  for (let y = 4; y < 14; y++) g.put(0, y, "o");
  // hoa văn thoi vàng
  for (const cx of [5, 12, 19, 26]) g.stamp([".y.", "yYy", ".y."], cx - 1, 9);
  // đuôi: chùm vàng vểnh lên
  g.stamp(["..oyo", ".oyYo", "oyYyo", "oyyYo", ".oyo."], 0, 0);
  return g.done();
}
const LION_BODY = lionBody();

// Chân quần: cặp xa (tối) và gần, bước lệch pha
function lionFrame(f: number): EventFrame {
  const g = new Grid(LION_W, LION_H);
  const dyHead = [4, 5, 6, 5][f];
  const step = [-2, 0, 2, 0][f];
  const leg = (x: number, c: string) => {
    for (let y = 24; y < 27; y++) {
      g.put(x - 1, y, "o");
      g.line(x, y, x + 2, y, c);
      g.put(x + 3, y, "o");
    }
    g.line(x - 1, 27, x + 3, 27, "N");
  };
  leg(4 + step, "Y");
  leg(10 - step, "y");
  leg(25 - step, "Y");
  leg(31 + step, "y");
  g.stamp(LION_BODY, 0, 9);
  g.stamp(LION_HEAD, 22, dyHead);
  return g.done();
}
export const LION_FRAMES: readonly EventFrame[] = [0, 1, 2, 3].map(lionFrame);

// ---------- Cành mai/đào 32x48, 4 frame nở dần ----------
export const BLOSSOM_W = 32;
export const BLOSSOM_H = 48;

// [x, y tâm hoa, trễ nở 0|1]
const BLOOM_SITES: readonly [number, number, number][] = [
  [26, 6, 0], [16, 5, 1], [7, 10, 0], [22, 15, 1], [28, 21, 0],
  [13, 19, 0], [5, 25, 1], [19, 27, 1], [27, 32, 1], [11, 33, 0],
];
const BLOOM_LV = [
  ["HH", "HF"],
  [".F.", "FCF", ".F."],
  [".FFF.", "FFHFF", "FHCHF", "FFHFF", ".FFF."],
];

function blossomFrame(f: number): EventFrame {
  const g = new Grid(BLOSSOM_W, BLOSSOM_H);
  const wood = (x0: number, y0: number, x1: number, y1: number, thick: boolean) => {
    g.line(x0, y0, x1, y1, "N");
    g.line(x0 + 1, y0, x1 + 1, y1, "n");
    if (thick) g.line(x0 + 2, y0, x1 + 2, y1, "n");
  };
  // thân chính cong lên phải, rồi các nhánh phụ
  wood(8, 47, 9, 40, true);
  wood(9, 40, 12, 33, true);
  wood(12, 33, 17, 27, false);
  wood(17, 27, 22, 17, false);
  wood(22, 17, 26, 7, false);
  wood(12, 33, 5, 26, false);
  wood(12, 33, 11, 34, false);
  wood(19, 27, 27, 32, false);
  wood(20, 21, 14, 19, false);
  wood(22, 17, 28, 21, false);
  wood(21, 14, 16, 6, false);
  wood(14, 19, 7, 11, false);
  for (const [cx, cy, delay] of BLOOM_SITES) {
    const art = BLOOM_LV[Math.min(2, Math.max(0, f - delay))];
    g.stamp(art, cx - Math.floor(art[0].length / 2), cy - Math.floor(art.length / 2));
  }
  return g.done();
}
export const BLOSSOM_FRAMES: readonly EventFrame[] = [0, 1, 2, 3].map(blossomFrame);

// ---------- Cánh hoa 3x3, 2 frame (lật); dùng palette BLOSSOM_VARIANTS ----------
export const PETAL_W = 3;
export const PETAL_H = 3;
export const PETAL_FRAMES: readonly EventFrame[] = [
  ["FF.", "FFH", ".H."],
  ["...", "HFH", "..."],
];

// ---------- Bóng bay tim 10x14 (dây 1x8 vẽ bằng code, màu k) ----------
export const BALLOON_W = 10;
export const BALLOON_H = 14;
export const BALLOON_STRING_LEN = 8;
export const HEART_BALLOON: EventFrame = [
  ".ooo..ooo.",
  "oQQQooQQQo",
  "oQwwQQQQQo",
  "oQwQQQQQQo",
  "oQQQQQQQqo",
  "oQQQQQQQqo",
  ".oQQQQQqo.",
  "..oQQQqo..",
  "...oQQqo..",
  "....oqo...",
  "...oqqqo..",
  "....ooo...",
  ".....o....",
  ".....o....",
];

// ---------- GĐ3: đám mây xám 48x20 (2 biến thể), lá 5x5, chim 7x5, bong bóng xà phòng 3 cỡ ----------
export const CLOUD_W = 48;
export const CLOUD_H = 20;

/** Ghép đám mây từ các hình tròn, đáy phẳng ở hàng 18; viền o, phần dưới tối K. */
function cloud(circles: readonly (readonly [number, number, number])[]): EventFrame {
  const inside = (x: number, y: number) =>
    x >= 0 && x < CLOUD_W && y >= 0 && y <= 18 && circles.some(([cx, cy, r]) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r);
  return Array.from({ length: CLOUD_H }, (_, y) =>
    Array.from({ length: CLOUD_W }, (_, x) => {
      if (!inside(x, y)) return ".";
      if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) return "o";
      return y >= 13 ? "K" : "k";
    }).join(""),
  );
}
export const CLOUD_FRAMES: readonly EventFrame[] = [
  cloud([[10, 13, 6], [19, 9, 8], [30, 10, 9], [39, 13, 6], [24, 15, 6]]),
  cloud([[8, 14, 5], [16, 10, 7], [26, 8, 7], [34, 11, 8], [42, 14, 5], [25, 15, 6]]),
];

/** Lá dùng palette LEAF_VARIANTS (L sáng, l gân lá): vàng, cam, nâu. */
export const LEAF_VARIANTS: readonly Readonly<Record<"L" | "l", string>>[] = [
  { L: "#f2c94c", l: "#b8860b" },
  { L: "#f08a24", l: "#a64b10" },
  { L: "#b5703a", l: "#7a4526" },
];
export const LEAF_SIZE = 5;
export const LEAF_FRAMES: readonly EventFrame[] = [
  [".LLL.", "LLlLL", "LLlLL", ".LlL.", "..l.."],
  ["..L..", ".LlL.", ".LlL.", "..l..", "..l.."],
];

export const BIRD_W = 7;
export const BIRD_H = 5;
export const BIRD_FRAMES: readonly EventFrame[] = [
  ["o.....o", "oo...oo", ".ooooo.", "..ooo..", "......."],
  [".......", "..ooo..", ".ooooo.", "oo...oo", "o.....o"],
];

/** Bong bóng xà phòng: vòng u, đốm sáng w, ánh tím v; 3 cỡ. */
function bubble(n: number): EventFrame {
  const c = (n - 1) / 2;
  const hi = Math.round(c - c * 0.5);
  const lo = Math.round(c + c * 0.55);
  return Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => {
      if ((x === hi && y === hi) || (x === hi + 1 && y === hi && n > 5)) return "w";
      if (x === lo && y === lo) return "v";
      const d = Math.hypot(x - c, y - c);
      return d <= c + 0.4 && d >= c - 0.9 ? "u" : ".";
    }).join(""),
  );
}
export const BUBBLE_FRAMES: readonly EventFrame[] = [5, 7, 9].map(bubble);
