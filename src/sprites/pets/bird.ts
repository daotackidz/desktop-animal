import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của ngón chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Beak = "shut" | "open" | "down" | "tuck";

const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeeee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", ".....", "....."],
  sleep: [".....", ".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo.", "....."],
  lid: [".....", "ooooo", "eeeee", "ewwee", "eeeee", ".eee."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o", "....."],
};

interface Face {
  eyes?: Eyes;
  beak?: Beak;
}

const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);
const mirror = (g: Grid): Grid => g.map((r) => [...r].reverse());
const darken = (g: Grid): Grid => {
  for (const row of g) row.forEach((c, x) => c !== "." && (row[x] = c === "l" ? "b" : "s"));
  return g;
};

/** Đổi toạ độ (u dọc trục, v vuông góc) sang lưới, trục xoay `deg` độ quanh `o` (y hướng xuống). */
function along(o: Point, deg: number, uv: readonly Point[]): Point[] {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return uv.map(([u, v]) => [o[0] + u * c - v * s, o[1] + u * s + v * c]);
}

/** Đầu tròn 24x20 có chỏm lông, má accent, mắt to. */
function headGrid({ eyes = "open" }: Face): Grid {
  const g = grid(24, 20);
  put(g, ellipse(10.5, 10.8, 10.2, 8.9, 2.2), "b");
  put(g, polygon([[7, 3.5], [8, 0], [10.5, 2.2], [12.5, 0.4], [13.5, 3.5]]), "b");
  shade(g);
  put(g, ellipse(12.5, 15.6, 7.5, 4.2), "a", true);
  put(g, [[9, 2], [11, 2]], "s", true);
  put(g, [[2, 14], [3, 14], [17, 14], [18, 14]], "p", true);
  stamp(g, EYE[eyes], 4, 7);
  stamp(g, EYE[eyes], 12, 7);
  return g;
}

/** Đầu nghiêng hẳn sang phải: 1 mắt, chỏm lông chĩa ra sau. */
function headSideGrid({ eyes = "open" }: Face): Grid {
  const g = grid(24, 20);
  put(g, ellipse(10.5, 10.8, 10.2, 8.9, 2.2), "b");
  put(g, polygon([[3, 4], [2, 0.5], [5.5, 2], [7.5, 0.2], [9.5, 3.5]]), "b");
  shade(g);
  put(g, ellipse(14, 15.6, 6.5, 4.2), "a", true);
  put(g, [[5, 2], [7, 2]], "s", true);
  put(g, [[15, 14], [16, 14]], "p", true);
  stamp(g, EYE[eyes], 12, 7);
  return g;
}

function beakGrid(b: Beak): Grid {
  const g = grid(7, 7);
  if (b === "shut") put(g, polygon([[0, 0.5], [5, 2], [0, 3.5]]), "y");
  if (b === "open") {
    put(g, polygon([[0, 0], [5, 1.2], [0, 2.4]]), "y");
    put(g, polygon([[0, 2.4], [3, 2.8], [0, 4]]), "p");
    put(g, polygon([[0, 4], [4, 4.6], [0, 5.6]]), "y");
  }
  if (b === "down") put(g, polygon([[0, 0], [3.5, 0], [1.5, 5]]), "y");
  if (b === "tuck") put(g, polygon([[0, 0], [5.5, 0.5], [5, 2.5], [3.5, 4.5]]), "y");
  return g;
}

/** Đầu + mỏ (mỏ là part riêng để có viền tách khỏi đầu). */
function head(x0: number, y0: number, face: Face = {}, flip = false, side = false): Part[] {
  const x = Math.round(x0);
  const y = Math.round(y0);
  const h = side ? headSideGrid(face) : headGrid(face);
  const beak = face.beak ?? "shut";
  if (flip) return [part(mirror(h), x, y)];
  return [part(h, x, y), part(beakGrid(beak), x + (beak === "down" || beak === "tuck" ? 16 : 19), y + (beak === "down" || beak === "tuck" ? 15 : 10))];
}

/** Thân tròn, bụng accent. */
function body(cx: number, cy: number, rx: number, ry: number): Part {
  const g = layer();
  put(g, ellipse(cx, cy, rx, ry, 2.1), "b");
  shade(g);
  put(g, ellipse(cx + rx * 0.3, cy + ry * 0.45, rx * 0.62, ry * 0.68), "a", true);
  return whole(g);
}

/** Cánh hình lá xoay quanh vai; vạch 's' tách lông bay, chóp tối. */
function wing(o: Point, deg: number, len = 12, wid = 4.5, far = false): Part {
  const g = layer();
  const L = len;
  const w = wid;
  put(g, polygon(along(o, deg, [[-2, -w * 0.85], [L * 0.35, -w], [L * 0.8, -w * 0.6], [L + 1, 0], [L * 0.75, w * 0.5], [L * 0.3, w * 0.8], [-2, w * 0.7]])), "b");
  shade(g);
  for (const v of [-0.35, 0.2]) put(g, stroke(along(o, deg, [[L * 0.5, v * w], [L * 0.95, v * w * 0.3]]), 1), "s", true);
  put(g, along(o, deg, [[L * 0.15, -w * 0.3], [L * 0.2, w * 0.1]]).map(([x, y]) => [Math.round(x), Math.round(y)] as Point), "l", true);
  if (far) darken(g);
  return whole(g);
}

/** Đuôi xoè đầu chẻ. */
function tail(o: Point, deg: number, len = 8): Part {
  const g = layer();
  put(g, polygon(along(o, deg, [[-2, -2], [len, -3.4], [len - 1.2, 0], [len, 3.4], [-2, 2]])), "b");
  shade(g);
  put(g, stroke(along(o, deg, [[1, 0], [len - 2, 0]]), 1), "s", true);
  return whole(g);
}

/** Chân mảnh 'y' và 3 ngón; `top` là điểm nối thân. */
function leg(x: number, top: number, foot: number, far = false): Part {
  const g = layer();
  put(g, stroke([[x, top], [x, foot]], 1), "y");
  put(g, [[x - 1, foot], [x + 1, foot], [x + 2, foot]], "y");
  if (far) put(g, [[x, foot]], "y");
  return whole(g);
}

interface Pose extends Face {
  dx?: number;
  dy?: number;
  /** Phồng lông khi ngồi/nhún: thân thấp và bè hơn. */
  squash?: number;
  hdx?: number;
  hdy?: number;
  wingA?: number;
  wingL?: number;
  wingW?: number;
  farWingA?: number;
  tailA?: number;
  /** Độ nhấc bàn chân khỏi đất. */
  lift?: number;
  flip?: boolean;
  side?: boolean;
  /** Cánh gần vẽ đè lên đầu (khi giơ cao). */
  wingOver?: boolean;
  /** Dời vai ra sau để cánh giơ cao không che mặt. */
  shoulderDx?: number;
  extra?: Part[];
}

function pose({ dx = 0, dy = 0, squash = 0, hdx = 0, hdy = 0, wingA = 160, wingL = 12, wingW = 4.5, farWingA, tailA = 200, lift = 0, flip = false, side = false, wingOver = false, shoulderDx = 0, extra = [], ...face }: Pose): Frame {
  const cx = 21 + dx;
  const cy = 27 + dy + squash * 0.5;
  const rx = 11 + squash * 0.6;
  const ry = 8.5 - squash * 0.4;
  const bottom = Math.round(cy + ry);
  const foot = Math.max(FLOOR - lift, bottom + 1);
  const legs = bottom < FLOOR ? [leg(cx - 2, bottom - 2, foot, true), leg(cx + 3, bottom - 2, foot)] : [];
  const shoulder: Point = [cx + 5 + shoulderDx, cy - 3];
  const hd = head(16 + dx + hdx, 5 + dy + squash + hdy, face, flip, side);
  const wings = [wing(shoulder, wingA, wingL, wingW)];
  return compose(W, H, [
    ...(farWingA !== undefined ? [wing([shoulder[0] + 2, shoulder[1] - 1], farWingA, wingL, wingW, true)] : []),
    tail([cx - 9, cy - 1], tailA),
    ...legs.slice(0, 1),
    body(cx, cy, rx, ry),
    ...legs.slice(1),
    ...(wingOver ? [...hd, ...wings] : [...wings, ...hd]),
    ...extra,
  ]);
}

const IDLE: Pose[] = [
  {}, {}, { squash: 1 }, { squash: 1 }, {}, {}, { eyes: "blink" }, {}, { squash: 1 }, { squash: 1 },
  { tailA: 210 }, { tailA: 195 }, {}, {}, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1, eyes: "blink" },
  { hdx: 1, hdy: 1 }, {}, { squash: 1 }, { squash: 1, wingA: 155 }, {},
];
const idle = IDLE.map((p) => pose(p));

// Nhảy lò cò 2 chân: nhún → bật → bay → đáp.
const HOP: Pose[] = [
  { squash: 2, dy: 1, tailA: 205 },
  { dy: -2, tailA: 195, wingA: 170 },
  { dy: -5, lift: 4, tailA: 190, wingA: 185 },
  { dy: -6, lift: 5, tailA: 195, wingA: 175 },
  { dy: -3, lift: 2, tailA: 205, wingA: 160 },
  { squash: 1, tailA: 210 },
];
const walk = HOP.map((p) => pose({ ...p, side: true }));

const RUN: Pose[] = [
  { squash: 2, dy: 1, tailA: 205, wingA: 165 },
  { dy: -3, tailA: 190, wingA: 215, wingL: 14, farWingA: 230, wingOver: true, shoulderDx: -3 },
  { dy: -6, lift: 5, tailA: 185, wingA: 240, wingL: 14, farWingA: 255, wingOver: true, shoulderDx: -5 },
  { dy: -5, lift: 4, tailA: 195, wingA: 150, wingL: 14, farWingA: 200, wingOver: true },
  { dy: -2, lift: 1, tailA: 205, wingA: 170 },
];
const run = RUN.map((p) => pose({ ...p, side: true }));

/** Thân xù lông tròn: các chỏm lông dựng quanh lưng; `ruff` đổi pha chỏm để lông lay nhẹ. */
function puffBody(cx: number, cy: number, rx: number, ry: number, ruff: number): Part {
  const g = layer();
  put(g, ellipse(cx, cy, rx, ry, 2.1), "b");
  for (let k = 0; k < 6; k++) {
    const t = Math.PI * (0.95 + k * 0.14 + (ruff % 2) * 0.05);
    put(g, ellipse(cx + Math.cos(t) * (rx - 0.5), cy + Math.sin(t) * (ry - 0.5), 1.8, 1.6), "b");
  }
  shade(g);
  put(g, ellipse(cx + rx * 0.3, cy + ry * 0.4, rx * 0.62, ry * 0.7), "a", true);
  return whole(g);
}

/** Đầu nhìn thẳng 24x20: nửa trái soi gương, mỏ nhỏ chúc xuống giữa mặt (part riêng có viền). */
function headFront(x: number, y: number, { eyes = "open", beak = "shut" }: Face): Part[] {
  const g = grid(24, 20);
  put(g, ellipse(12, 10.8, 10.2, 8.9, 2.2), "b");
  put(g, polygon([[9.5, 3.5], [10.5, 0], [12, 2.2], [13.5, 0], [14.5, 3.5]]), "b");
  shade(g);
  for (const row of g) for (let i = 0; i < 12; i++) row[23 - i] = row[i];
  put(g, ellipse(12, 15.4, 7.5, 4.2), "a", true);
  put(g, [[11, 2], [12, 2]], "s", true);
  put(g, [[3, 14], [4, 14], [19, 14], [20, 14]], "p", true);
  stamp(g, EYE[eyes], 5, 7);
  stamp(g, EYE[eyes], 14, 7);
  const b = grid(6, 4);
  if (beak === "open") stamp(b, ["yyyyyy", "pppppp", "pppppp", ".yyyy."], 0, 0);
  else stamp(b, [".yyyy.", "..yy.."], 0, 0);
  return [part(g, x, y), part(b, x + 9, y + 12)];
}

/** Soi nửa trái lưới sang nửa phải (dáng ngồi chính diện). */
function symmetric(g: Grid): Grid {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}

interface Rest extends Face {
  /** Nhịp thở: thân bè thêm 1px hai bên; đầu và đáy đứng yên. */
  breath?: number;
  /** Chỉ đầu lắc ngang (dizzy). */
  sway?: number;
  /** Chóp đuôi khẽ lay. */
  tailA?: number;
  /** Thay đầu nhìn thẳng bằng các part khác (rỉa cánh). */
  headParts?: Part[];
  /** Cánh phải (người xem) xoè nhẹ ra. */
  lift?: number;
}
/** Ngồi chính diện: thân tròn xù chạm đất, hai cánh ôm hai bên, ngón chân ló dưới bụng, đuôi chĩa ra một bên. */
function perch({ breath = 0, sway = 0, tailA = 150, headParts, lift = 0, ...face }: Rest): Frame {
  const cy = 27.5;
  const g = layer();
  put(g, ellipse(24, cy, 12 + breath * 0.6, 10, 2.1), "b");
  shade(g);
  put(g, ellipse(24, cy + 2.5, 7.5, 7), "a", true);
  const toes = put(layer(), [[19, FLOOR], [20, FLOOR], [21, FLOOR]], "y");
  const left = wing([15, cy - 5], 98, 12, 4);
  const right = wing([32, cy - 5], 82 - lift * 40, 12, 4 + lift * 0.5);
  return compose(W, H, [
    tail([16, cy + 6], tailA, 8),
    whole(symmetric(g)),
    whole(symmetric(toes)),
    left,
    right,
    ...(headParts ?? headFront(12 + sway, 2, face)),
  ]);
}

const SIT: Rest[] = [
  {}, {}, { breath: 1 }, { breath: 1 }, {}, {}, { tailA: 156 }, { tailA: 156 },
  {}, { breath: 1 }, { breath: 1 }, { eyes: "blink" }, {}, {}, { eyes: "happy" }, { eyes: "happy", breath: 1 },
];
const sit = SIT.map((p) => perch(p));

const dizzy = [0, 1, 0, -1].map((s, i) => perch({ sway: s, eyes: "dizzy", beak: i % 2 ? "open" : "shut" }));

// Rúc đầu ra sau vào lông lưng: thân tròn xù, đầu lật ngược gối lên lưng, ngực phập phồng.
const sleep = [0, 1, 2, 1].map((b) => {
  const ry = 8.8 + b * 0.4;
  const cy = FLOOR + 0.5 - ry;
  return compose(W, H, [
    tail([12, cy + 2], 168, 8),
    puffBody(22, cy, 13 + b * 0.3, ry, b),
    ...head(8, 10 - (b > 1 ? 1 : 0), { eyes: "sleep" }, true),
    wing([24, cy - 1], 172, 13, 5),
  ]);
});

// Nằm ấp sát đất kiểu bánh mì: thân dài bẹt chạm đất, cổ rụt, cánh xếp; thở phập phồng, chỏm lông và đuôi khẽ lay.
const LIE: [number, number, Eyes][] = [[0, 0, "sleep"], [1, 0, "sleep"], [2, 1, "sleep"], [1, 1, "sleep"], [0, 0, "sleep"], [1, 0, "lid"], [2, 1, "sleep"], [1, 1, "sleep"]];
const lie = LIE.map(([b, ruff, eyes]) => {
  const ry = 7 + b * 0.3;
  const cy = FLOOR + 0.5 - ry;
  return compose(W, H, [
    tail([9, cy + 1], 180 - ruff * 6, 9),
    puffBody(22, cy, 15, ry, ruff),
    wing([22, cy - 2], 172, 14, 4.5),
    ...head(19, 11 - (b > 1 ? 1 : 0), { eyes }),
  ]);
});

const fall = [0, 1].map((k) => pose({ dy: -2, lift: 1, eyes: "wide", beak: "open", wingA: 230 + k * 25, farWingA: 250 + k * 25, wingL: 14, wingOver: true, shoulderDx: -8, tailA: 170 + k * 15 }));

const drag = [0, 1, 0, -1, 0, 1, 0, -1].map((d, i) => {
  const cx = 24;
  const cy = 28;
  return compose(W, H, [
    wing([cx + 4, cy - 4], 75 - d * 5, 11, 4, true),
    tail([cx - 1, cy + 6], 100 + d * 8, 7),
    leg(cx - 3 + d, cy + 6, FLOOR, true),
    body(cx, cy, 8.5, 8.5),
    leg(cx + 2 + d, cy + 6, FLOOR),
    wing([cx - 3, cy - 4], 115 - d * 5, 11, 4),
    ...head(13, 0, { eyes: i === 4 ? "blink" : "lid" }),
  ]);
});

/** Hạt rơi trên đất: 'y' có điểm sáng. */
function seeds(n: number): Part {
  const g = layer();
  const at: Point[] = [[44, 37], [39, 37], [42, 37], [46, 37]];
  for (const [x, y] of at.slice(0, n)) put(g, [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]], "y");
  return whole(g);
}
const PECK: [number, number][] = [[0, 4], [1, 4], [0, 3], [1, 3], [0, 3], [1, 2], [0, 2], [0, 2]];
const eat = PECK.map(([down, n], i) =>
  pose(
    down
      ? { hdx: 6, hdy: 10, beak: "down", eyes: "happy", tailA: 225, dy: 1, extra: [seeds(n)] }
      : { hdx: 2, hdy: i % 4 === 0 ? 1 : 2, eyes: i === 6 ? "blink" : "open", tailA: 205, extra: [seeds(n)] },
  ),
);

// Lắc lư hót líu lo.
const play = [0, 1, 1, 0, -1, -1].map((s, i) => pose({ dx: s, hdx: s, hdy: i % 3 === 0 ? 1 : 0, beak: i % 2 ? "open" : "shut", eyes: "happy", tailA: 200 + s * 10 }));

// Duỗi một cánh ra sau-xuống, kèm ngáp.
const STRETCH: Pose[] = [
  {},
  { wingA: 150, wingL: 13, wingW: 5, tailA: 205 },
  { wingA: 140, wingL: 15, wingW: 6, tailA: 210, eyes: "blink" },
  { wingA: 135, wingL: 16, wingW: 6, tailA: 215, eyes: "blink", beak: "open", hdy: -1 },
  { wingA: 135, wingL: 16, wingW: 6, tailA: 215, eyes: "blink", beak: "open", hdy: -1 },
  { wingA: 135, wingL: 16, wingW: 6, tailA: 215, eyes: "blink", beak: "open", hdy: -1 },
  { wingA: 145, wingL: 14, wingW: 5, tailA: 210, eyes: "blink" },
  { squash: 1, eyes: "blink" },
  { eyes: "happy" },
  {},
];
const stretch = STRETCH.map((p) => pose(p));

const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11, 10, 10), "b");
  put(g, polygon([[8, 3], [9, 0], [11, 2], [13, 0], [14, 3]]), "b");
  put(g, ellipse(13, 14, 6, 5), "a");
  put(g, stroke([[3, 9], [6, 14], [10, 18]], 2), "s");
  put(g, polygon([[18, 9], [22, 10.5], [18, 12]]), "y");
  stamp(g, ["o...o", ".o.o.", "o...o"], 11, 7);
  put(g, [[9, 12], [17, 12]], "p");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

// Bay: thân nằm ngang hơn, chân co; cánh gần + cánh xa lệch pha nhẹ.
const FLAP = [255, 230, 200, 170, 140, 120, 160, 220];
const fly = FLAP.map((a, i) => {
  const bob = [0, 0, 1, 1, 1, 0, -1, -1][i];
  return compose(W, H, [
    wing([27, 19 + bob], a + 12, 15, 5.5, true),
    tail([12, 22 + bob], 185 - bob * 4, 9),
    whole(put(layer(), [[19, 30 + bob], [20, 30 + bob], [22, 30 + bob], [23, 30 + bob]], "y")),
    body(21, 23 + bob, 11, 7.5),
    ...head(20, 6 + bob, { eyes: "open" }),
    wing([24, 20 + bob], a, 15, 5.5),
  ]);
});

/** Chân quắp tường: cẳng ngang ra mép phải, 3 ngón dựng dọc tường. */
function grip(y: number, far = false): Part {
  const g = layer();
  put(g, stroke([[40, y], [45, y]], 1), "y");
  put(g, [[46, y - 1], [46, y], [46, y + 1], [45, y + 1]], "y");
  if (far) put(g, [[44, y - 1]], "y");
  return whole(g);
}

/** Leo tường phải kiểu chim gõ kiến: thân dựng, đuôi chống xuống, hai chân thay nhau quắp lên, cánh vỗ nhẹ. */
const REACH = [-3, -2, -1, 0, 0, -2];
const CLIMB_WING = [110, 125, 145, 130, 115, 105];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const by = f % 3 === 1 ? -1 : 0;
  return compose(W, H, [
    wing([36, 20 + by], CLIMB_WING[(f + 1) % 6] + 10, 11, 4, true),
    grip(31 + REACH[(f + 3) % 6], true),
    tail([35, 31 + by], 98 + [0, 4, 8, 4, 0, -4][f], 6),
    body(37, 24 + by, 7, 9.5),
    grip(28 + REACH[f]),
    ...head(21, 3 + by, { eyes: f === 4 ? "blink" : "open" }),
    wing([30, 20 + by], CLIMB_WING[f], 11, 4),
  ]);
});

// Ngáp khi ngồi: nhắm mắt, há mỏ to rồi khép lại.
const yawn = ([
  {},
  { eyes: "blink" },
  { eyes: "sleep", beak: "open", breath: 1 },
  { eyes: "sleep", beak: "open", breath: 1 },
  { eyes: "blink" },
  {},
] as Rest[]).map((p) => perch(p));

// Rỉa cánh: đầu quay nghiêng sang cánh phải, mỏ chúc xuống chạm lông cánh, cánh xoè nhẹ; mỏ trượt lên xuống.
const groom = ([[7, 1, "happy"], [8, 0.9, "sleep"], [9, 0.8, "happy"], [8, 0.9, "sleep"]] as [number, number, Eyes][]).map(([y, lift, eyes]) =>
  perch({ lift, headParts: head(18, y, { eyes, beak: "tuck" }) }),
);

// Ngồi xổm: thân hạ, đầu chúi về trước, đuôi chổng lên; chân giữ cột như idle.
const squat = ([[0, "open"], [1, "lid"]] as [number, Eyes][]).map(([dy, eyes]) =>
  pose({ dy, squash: 2, hdx: 2, hdy: 1, tailA: 228, wingA: 168, eyes }),
);

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  perch({ breath: 1, headParts: headFront(12, 1, { eyes: "blink" }) }),
  perch({ headParts: headFront(12, 5, { eyes: "blink", beak: "open" }) }),
  perch({ headParts: headFront(12, 3, { eyes: "blink" }) }),
];

const bird: PetSpriteSet = {
  kind: "bird",
  name: "Chim",
  width: W,
  height: H,
  defaultColors: { body: "#7fc4e0", accent: "#fff6d6" },
  animations: {
    idle: { frames: idle, fps: 5, loop: true },
    walk: { frames: walk, fps: 10, loop: true },
    run: { frames: run, fps: 12, loop: true },
    sit: { frames: sit, fps: 4, loop: true },
    sleep: { frames: sleep, fps: 2, loop: true },
    fall: { frames: fall, fps: 8, loop: true },
    drag: { frames: drag, fps: 6, loop: true },
    lie: { frames: lie, fps: 3, loop: true },
    eat: { frames: eat, fps: 6, loop: true },
    play: { frames: play, fps: 5, loop: true },
    stretch: { frames: stretch, fps: 5, loop: false },
    dizzy: { frames: dizzy, fps: 4, loop: true },
    tumble: { frames: tumble, fps: 12, loop: true },
    fly: { frames: fly, fps: 12, loop: true },
    climb: { frames: climb, fps: 8, loop: true },
    yawn: { frames: yawn, fps: 5, loop: false },
    groom: { frames: groom, fps: 4, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
    sneeze: { frames: sneeze, fps: 4, loop: false },
  },
};
export default bird;
