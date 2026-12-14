import type { Animation, Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của ngón chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Beak = "shut" | "open" | "down" | "crow";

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
  /** Đầu nghiêng hẳn (1 mắt) khi đi/chạy ngang. */
  side?: boolean;
}

const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);
const mirror = (g: Grid): Grid => g.map((r) => [...r].reverse());
const darken = (g: Grid): Grid => {
  for (const row of g) row.forEach((c, x) => c !== "." && (row[x] = c === "l" ? "b" : c === "b" ? "s" : c));
  return g;
};

/** Đổi toạ độ (u dọc trục, v vuông góc) sang lưới, trục xoay `deg` độ quanh `o` (y hướng xuống). */
function along(o: Point, deg: number, uv: readonly Point[]): Point[] {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return uv.map(([u, v]) => [o[0] + u * c - v * s, o[1] + u * s + v * c]);
}
const round = (pts: Point[]): Point[] => pts.map(([x, y]) => [Math.round(x), Math.round(y)]);

/** Mào 3 thuỳ đỏ, điểm sáng hồng trên đỉnh thuỳ. */
function combGrid(): Grid {
  const g = grid(14, 9);
  for (const [x, y, r] of [[2.6, 5.2, 1.8], [5.6, 3.2, 2], [8.9, 2.7, 2.1], [11.9, 4.6, 1.8]]) put(g, ellipse(x, y, r, r), "a");
  put(g, polygon([[2, 6], [13, 6], [12, 9], [3, 9]]), "a");
  put(g, [[2, 4], [5, 2], [8, 1], [11, 3]], "p", true);
  return g;
}

/** Đầu tròn 20x17 nghiêng 3/4: hai mắt to, má hồng, vệt lông cổ sáng ở gáy. */
function headGrid({ eyes = "open" }: Face): Grid {
  const g = grid(20, 17);
  put(g, ellipse(10, 9, 9.2, 7.9, 2.2), "b");
  shade(g);
  put(g, [[1, 11], [2, 12], [1, 13]], "l", true);
  put(g, [[1, 12], [2, 12]], "p", true);
  stamp(g, EYE[eyes], 3, 4);
  stamp(g, EYE[eyes], 11, 4);
  return g;
}

/** Đầu nghiêng hẳn sang phải: 1 mắt, má hồng sát mỏ, vệt cổ sáng ở gáy. */
function headSideGrid({ eyes = "open" }: Face): Grid {
  const g = grid(20, 17);
  put(g, ellipse(10, 9, 9.2, 7.9, 2.2), "b");
  shade(g);
  put(g, [[1, 11], [2, 12], [1, 13]], "l", true);
  put(g, [[14, 12], [15, 12]], "p", true);
  stamp(g, EYE[eyes], 11, 4);
  return g;
}

function beakGrid(b: Beak): Grid {
  const g = grid(7, 8);
  if (b === "shut") put(g, polygon([[0, 0.5], [5, 2], [0, 3.6]]), "y");
  if (b === "open") {
    put(g, polygon([[0, 0], [5, 1.2], [0, 2.4]]), "y");
    put(g, polygon([[0, 2.4], [3, 2.8], [0, 4]]), "p");
    put(g, polygon([[0, 4], [4, 4.6], [0, 5.6]]), "y");
  }
  if (b === "crow") {
    put(g, polygon([[0, 0], [5, -1.5], [6, 0], [0, 2.4]]), "y");
    put(g, polygon([[0, 2.4], [4, 3.2], [0, 5]]), "p");
    put(g, polygon([[0, 5], [4, 7], [0, 7]]), "y");
  }
  if (b === "down") put(g, polygon([[0, 0], [3.5, 0], [1.5, 5]]), "y");
  return g;
}

/** Yếm đỏ thõng dưới mỏ; lắc theo `jig`. */
function wattleGrid(jig = 0): Grid {
  const g = grid(5, 7);
  put(g, ellipse(2 + jig * 0.5, 3, 1.7, 2.9), "a");
  return g;
}

/** Mào + đầu + yếm + mỏ (mỗi phần một part để có viền tách). */
function head(x0: number, y0: number, face: Face = {}, flip = false, jig = 0): Part[] {
  const x = Math.round(x0);
  const y = Math.round(y0);
  const h = face.side ? headSideGrid(face) : headGrid(face);
  if (flip) return [part(mirror(combGrid()), x + 4, y - 4), part(mirror(h), x, y)];
  const beak = face.beak ?? "shut";
  const down = beak === "down";
  return [
    part(combGrid(), x + 2, y - 4),
    part(h, x, y),
    part(wattleGrid(jig), x + (down ? 14 : 15), y + (down ? 13 : 12)),
    part(beakGrid(beak), x + (down ? 15 : 17), y + (down ? 13 : beak === "crow" ? 7 : 8)),
  ];
}

/** Thân trứng, ngực ưỡn về trước; vệt lông bờm cổ sáng gần gáy. */
function body(cx: number, cy: number, rx: number, ry: number, puff = 0): Part {
  const g = layer();
  put(g, ellipse(cx, cy, rx, ry, 2.1), "b");
  put(g, ellipse(cx + rx * 0.45 + puff * 0.5, cy - ry * 0.3, rx * 0.55 + puff, ry * 0.8 + puff), "b");
  shade(g);
  for (const k of [0, 2, 4]) put(g, stroke([[cx + 2 + k, cy - ry + 1], [cx + 1 + k, cy - ry + 3]], 1), "l", true);
  return whole(g);
}

/** Cánh hình lá xoay quanh vai; vạch 's' tách lông bay, chóp tối. */
function wing(o: Point, deg: number, len = 11, wid = 4.5, far = false): Part {
  const g = layer();
  const L = len;
  const w = wid;
  put(g, polygon(along(o, deg, [[-2, -w * 0.85], [L * 0.35, -w], [L * 0.8, -w * 0.6], [L + 1, 0], [L * 0.75, w * 0.5], [L * 0.3, w * 0.8], [-2, w * 0.7]])), "b");
  shade(g);
  for (const v of [-0.35, 0.2]) put(g, stroke(along(o, deg, [[L * 0.5, v * w], [L * 0.95, v * w * 0.3]]), 1), "s", true);
  put(g, round(along(o, deg, [[L * 0.15, -w * 0.3], [L * 0.2, w * 0.1]])), "l", true);
  if (far) darken(g);
  return whole(g);
}

// Lông đuôi cong vồng (toạ độ so với gốc đuôi, x hướng ra sau): [điểm, màu, dày].
const FEATHERS: [Point[], string][] = [
  [[[0, 0], [0, -7], [-2, -13], [-5, -16], [-8, -16], [-10, -13], [-10, -10]], "e"],
  [[[0, 1], [-3, -5], [-6, -10], [-9, -11], [-11, -9], [-11, -6]], "g"],
  [[[0, 2], [-4, -2], [-8, -5], [-10, -4], [-11, -1]], "e"],
  [[[0, 3], [-4, 1], [-8, 1], [-10, 3]], "s"],
];
/** Đuôi lông vồng cao: mỗi lông một part (viền tách), gốc dày 3 thon còn 2; `sway` xoay cả chùm quanh gốc. */
function tail(o: Point, sway = 0, lift = 0): Part[] {
  return FEATHERS.map(([pts, c], i) => {
    const g = layer();
    const p = round(along(o, sway - lift * (i + 1) * 0.6, pts.map(([x, y]) => [x, y] as Point)));
    const mid = Math.ceil(p.length / 2);
    put(g, stroke(p.slice(0, mid + 1), 3), c);
    put(g, stroke(p.slice(mid), 2), c);
    if (c === "e") put(g, stroke(p.slice(1, -1), 1), "g", true);
    if (c === "s") put(g, stroke(p.slice(1), 1), "b", true);
    return whole(g);
  });
}

/** Chân 'y' dày 2px có cựa; 3 ngón trước + 1 ngón sau. `lift` > 0 thì ngón cụp. */
function leg(hip: Point, foot: Point, lifted = false): Part {
  const g = layer();
  const [fx, fy] = foot;
  put(g, stroke([hip, [fx, fy]], 2), "y");
  put(g, [[fx - 2, fy - 3]], "y");
  if (lifted) put(g, [[fx + 1, fy], [fx + 1, fy + 1], [fx - 2, fy]], "y");
  else put(g, [[fx + 1, fy], [fx + 2, fy], [fx + 3, fy], [fx - 2, fy]], "y");
  return whole(g);
}

interface Pose extends Face {
  dx?: number;
  dy?: number;
  /** Phồng lông khi nhún: thân thấp và bè hơn. */
  squash?: number;
  hdx?: number;
  hdy?: number;
  wingA?: number;
  wingL?: number;
  wingW?: number;
  farWingA?: number;
  /** Cánh gần vẽ đè lên đầu (khi giơ cao). */
  wingOver?: boolean;
  shoulderDx?: number;
  tailA?: number;
  tailLift?: number;
  /** (dx, nhấc) bàn chân xa, gần. */
  feet?: [Point, Point];
  jig?: number;
  /** Ưỡn ngực thêm (px). */
  puff?: number;
  extra?: Part[];
}

function pose({ dx = 0, dy = 0, squash = 0, hdx = 0, hdy = 0, wingA = 178, wingL = 11, wingW = 4.5, farWingA, wingOver = false, shoulderDx = 0, tailA = 0, tailLift = 0, feet = [[0, 0], [0, 0]], jig = 0, puff = 0, extra = [], ...face }: Pose): Frame {
  const cx = 21 + dx;
  const cy = 25 + dy + squash * 0.5;
  const rx = 10 + squash * 0.5;
  const ry = 7.5 - squash * 0.4;
  const hipY = Math.round(cy + ry - 2);
  const legAt = ([fdx, lift]: Point, x: number) => leg([x, hipY], [x + fdx, Math.max(FLOOR - lift, hipY + 2)], lift > 0);
  const shoulder: Point = [cx + 3 + shoulderDx, cy - 3];
  const hd = head(23 + dx + hdx, 5 + dy + hdy + squash, face, false, jig);
  const wings = [wing(shoulder, wingA, wingL, wingW)];
  return compose(W, H, [
    ...(farWingA !== undefined ? [wing([shoulder[0] + 2, shoulder[1] - 1], farWingA, wingL, wingW, true)] : []),
    ...tail([cx - 7, cy - 3], tailA, tailLift),
    legAt(feet[0], cx - 2),
    body(cx, cy, rx, ry, puff),
    legAt(feet[1], cx + 2),
    ...(wingOver ? [...hd, ...wings] : [...wings, ...hd]),
    ...extra,
  ]);
}

const IDLE: Pose[] = [
  {}, {}, { squash: 1 }, { squash: 1 }, {}, { tailA: -4 }, { eyes: "blink" }, {}, { hdx: 1, jig: 1 }, { hdx: 1, jig: -1 },
  {}, {}, { squash: 1 }, { squash: 1, tailA: 4 }, {}, { hdx: -1, hdy: -1 }, { hdx: -1, hdy: -1, eyes: "blink" }, { hdx: -1, hdy: -1 },
  {}, { wingA: 172 }, {}, {},
];
const idle = IDLE.map((p) => pose(p));

// Bước oai vệ: chân nhấc cao, đầu nhô tới/lui theo nhịp, đuôi lay.
const STEP: Point[] = [[3, 0], [2, 0], [0, 0], [-2, 0], [-3, 0], [-3, 2], [0, 4], [3, 2]];
const walk = Array.from({ length: 8 }, (_, f) =>
  pose({
    side: true,
    feet: [STEP[f], STEP[(f + 4) % 8]],
    dy: [0, -1, -1, 0][f % 4] as number,
    hdx: [2, 1, 0, -1, 2, 1, 0, -1][f],
    tailA: [0, -3, 0, 3][f % 4] as number,
    jig: f % 4 === 0 ? 1 : 0,
  }),
);

// Chạy: chúi tới, sải dài, cánh xoè vỗ.
const RUN: Pose[] = [
  { dy: 0, hdx: 2, hdy: 3, feet: [[-5, 1], [5, 0]], wingA: 200, farWingA: 215, tailA: -8, jig: -1 },
  { dy: -2, hdx: 2, hdy: 2, feet: [[-2, 4], [2, 3]], wingA: 230, farWingA: 245, wingOver: true, shoulderDx: -4, tailA: -12 },
  { dy: -1, hdx: 2, hdy: 3, feet: [[5, 0], [-5, 1]], wingA: 205, farWingA: 220, tailA: -8, jig: -1 },
  { dy: -2, hdx: 2, hdy: 2, feet: [[2, 3], [-2, 4]], wingA: 165, farWingA: 185, tailA: -12 },
];
const run = RUN.map((p) => pose({ ...p, side: true }));

/** Soi nửa trái lưới sang nửa phải (dáng ngồi chính diện). */
function symmetric(g: Grid): Grid {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}

/** Đầu nhìn thẳng 22x18 tại (x, y): mào giữa đỉnh, mỏ nhỏ chúc xuống, hai yếm đỏ dưới mỏ. */
function headFront(x: number, y: number, { eyes = "open", beak = "shut" }: Face, jig = 0): Part[] {
  const g = grid(22, 18);
  put(g, ellipse(11, 9.5, 9.6, 8, 2.2), "b");
  shade(g);
  for (const row of g) for (let i = 0; i < 11; i++) row[21 - i] = row[i];
  put(g, [[2, 13], [3, 13], [18, 13], [19, 13]], "p", true);
  stamp(g, EYE[eyes], 4, 5);
  stamp(g, EYE[eyes], 13, 5);
  const comb = grid(12, 8);
  for (const [cx, cy, r] of [[2.5, 4.6, 2.2], [6, 2.8, 2.6], [9.5, 4.6, 2.2]]) put(comb, ellipse(cx, cy, r, r), "a");
  put(comb, polygon([[1, 5], [11, 5], [10, 8], [2, 8]]), "a");
  put(comb, [[2, 3], [5, 1], [6, 1], [9, 3]], "p", true);
  const wat = grid(8, 8);
  put(wat, ellipse(2.8 - jig * 0.4, 3, 1.3, 2.4), "a");
  put(wat, ellipse(5.2 - jig * 0.4, 3, 1.3, 2.4), "a");
  const b = grid(6, 5);
  if (beak === "open") stamp(b, ["yyyyyy", "pppppp", "pppppp", ".yyyy."], 0, 0);
  else stamp(b, [".yyyy.", "..yy.."], 0, 0);
  return [part(comb, x + 5, y - 4), part(g, x, y), part(wat, x + 7, y + 13), part(b, x + 8, y + (beak === "open" ? 10 : 11))];
}

interface Rest extends Face {
  /** Nhịp thở: thân bè thêm 1px hai bên. */
  breath?: number;
  /** Chỉ đầu lắc ngang (dizzy). */
  sway?: number;
  tailA?: number;
  jig?: number;
  headParts?: Part[];
  /** Cánh phải (người xem) xoè nhẹ ra. */
  lift?: number;
}
/** Ngồi ấp chính diện: thân tròn chạm đất, hai cánh ôm hai bên, ngón chân ló dưới bụng, đuôi vồng sau lưng. */
function perch({ breath = 0, sway = 0, tailA = 0, jig = 0, headParts, lift = 0, ...face }: Rest): Frame {
  const cy = 28;
  const g = layer();
  put(g, ellipse(24, cy, 11.5 + breath * 0.6, 9.5, 2.1), "b");
  shade(g);
  for (const k of [-4, -2, 0, 2, 4]) put(g, [[24 + k, cy - 6], [24 + k, cy - 5]], "l", true);
  const toes = put(layer(), [[19, FLOOR], [20, FLOOR], [21, FLOOR]], "y");
  const left = wing([15, cy - 5], 98, 11, 4);
  const right = wing([32, cy - 5], 82 - lift * 40, 11, 4 + lift * 0.5);
  return compose(W, H, [
    ...tail([16, cy - 1], tailA),
    whole(symmetric(g)),
    whole(symmetric(toes)),
    left,
    right,
    ...(headParts ?? headFront(13 + sway, 5, face, jig)),
  ]);
}

const SIT: Rest[] = [
  {}, {}, { breath: 1 }, { breath: 1 }, {}, {}, { tailA: 4 }, { tailA: 4 },
  {}, { breath: 1 }, { breath: 1 }, { eyes: "blink" }, {}, { jig: 1 }, { eyes: "happy" }, { eyes: "happy", breath: 1 },
];
const sit = SIT.map((p) => perch(p));

const dizzy = [0, 1, 0, -1].map((s, i) => perch({ sway: s, jig: -s, eyes: "dizzy", beak: i % 2 ? "open" : "shut" }));

/** Thân xù lông tròn sát đất (ngủ/nằm). */
function puffBody(cx: number, cy: number, rx: number, ry: number): Part {
  const g = layer();
  put(g, ellipse(cx, cy, rx, ry, 2.1), "b");
  shade(g);
  for (const k of [0, 2, 4]) put(g, [[Math.round(cx + rx * 0.45) + k, Math.round(cy - ry + 1)]], "l", true);
  return whole(g);
}

// Ngủ: rúc đầu ra sau vào lông lưng, đuôi rủ; ngực phập phồng.
const sleep = [0, 1, 2, 1].map((b) => {
  const ry = 8.6 + b * 0.4;
  const cy = FLOOR + 0.5 - ry;
  return compose(W, H, [
    ...tail([14, cy - 1], -18 + b, 0),
    puffBody(23, cy, 12.5 + b * 0.3, ry),
    ...head(9, 13 - (b > 1 ? 1 : 0), { eyes: "sleep" }, true),
    wing([25, cy - 1], 172, 12, 5),
  ]);
});

// Nằm ấp sát đất: thân bẹt, cổ rụt, cánh xếp; lim dim, đuôi khẽ lay.
const LIE: [number, number, Eyes][] = [[0, 0, "sleep"], [1, 0, "sleep"], [2, 2, "sleep"], [1, 2, "sleep"], [0, 0, "sleep"], [1, 0, "lid"], [2, 2, "sleep"], [1, 2, "sleep"]];
const lie = LIE.map(([b, sw, eyes]) => {
  const ry = 7 + b * 0.3;
  const cy = FLOOR + 0.5 - ry;
  return compose(W, H, [
    ...tail([12, cy - 2], -10 + sw * 2, 0),
    puffBody(21, cy, 13.5, ry),
    wing([22, cy - 2], 174, 13, 4.5),
    ...head(23, 15 - (b > 1 ? 1 : 0), { eyes }),
  ]);
});

const fall = [0, 1].map((k) =>
  pose({ dy: -2, hdy: 1, feet: [[-1, 2], [1, 3]], eyes: "wide", beak: "open", wingA: 230 + k * 25, farWingA: 250 + k * 25, wingL: 13, wingOver: true, shoulderDx: -6, tailA: 8 - k * 10, tailLift: k, jig: k ? 1 : -1 }),
);

// Bị xách: thân dựng, chân lủng lẳng, cánh rũ, đuôi chĩa xuống.
const drag = [0, 1, 0, -1, 0, 1, 0, -1].map((d, i) => {
  const cx = 24;
  const cy = 26;
  return compose(W, H, [
    wing([cx + 4, cy - 4], 75 - d * 5, 10, 4, true),
    ...tail([cx - 2, cy + 6], -70 + d * 6, 0),
    leg([cx - 2, cy + 6], [cx - 2 + d, FLOOR - 1], true),
    body(cx, cy, 8, 8.5),
    leg([cx + 2, cy + 6], [cx + 2 + d, FLOOR], true),
    wing([cx - 3, cy - 4], 115 - d * 5, 10, 4),
    ...head(15, 5, { eyes: i === 4 ? "blink" : "lid" }, false, d),
  ]);
});

/** Thóc rơi trên đất: 'y' 2x1. */
function grains(n: number): Part {
  const g = layer();
  const at: Point[] = [[43, 37], [39, 38], [41, 38], [45, 38]];
  for (const [x, y] of at.slice(0, n)) put(g, [[x, y], [x + 1, y]], "y");
  return whole(g);
}
// Mổ thóc: cúi gập mổ xuống đất, ngẩng nuốt.
const PECK: [number, number][] = [[0, 4], [1, 4], [0, 3], [1, 3], [0, 3], [1, 2], [0, 2], [0, 2]];
const eat = PECK.map(([down, n], i) =>
  pose(
    down
      ? { hdx: 5, hdy: 15, beak: "down", eyes: "happy", tailA: -6, tailLift: 1, dy: 1, extra: [grains(n)] }
      : { hdx: 1, hdy: i % 4 === 0 ? 1 : 2, eyes: i === 6 ? "blink" : "open", tailA: -4, jig: 1, extra: [grains(n)] },
  ),
);

// Nhảy tưng vỗ cánh đuổi bắt vật vô hình: chân nhấc đúng độ cao thân, đáp xuống thì mổ chúi tới; lần nhảy thứ hai co một chân (lò cò).
const HOP = (dy: number, tuck = 0): [Point, Point] => [[0, -dy], [0, -dy + tuck]];
const PLAY: Pose[] = [
  { squash: 1, hdx: 1, hdy: 1, wingA: 178, tailA: -4 },
  { dy: -2, feet: HOP(-2), hdx: 1, hdy: 2, wingA: 215, farWingA: 230, tailA: -6, eyes: "happy" },
  { dy: -3, feet: HOP(-3), hdx: 2, hdy: 3, wingA: 240, farWingA: 255, wingOver: true, shoulderDx: -4, tailA: -10, eyes: "happy", beak: "open", jig: 1 },
  { dy: -2, feet: HOP(-2), hdx: 2, hdy: 2, wingA: 200, farWingA: 215, tailA: -6, eyes: "happy" },
  { squash: 1, hdx: 2, hdy: 2, wingA: 190, tailA: -2, beak: "open" },
  { dy: -2, feet: HOP(-2, 3), hdx: 1, hdy: 2, wingA: 225, farWingA: 240, tailA: -6, eyes: "happy" },
  { dy: -3, feet: HOP(-3, 3), hdx: 1, hdy: 3, wingA: 245, farWingA: 260, wingOver: true, shoulderDx: -4, tailA: -10, eyes: "happy", beak: "open", jig: -1 },
  { dy: -1, feet: HOP(-1, 2), hdx: 1, hdy: 1, wingA: 200, farWingA: 215, tailA: -4, eyes: "happy" },
];
const play = PLAY.map((p) => pose(p));

// Ngồi xổm đi vệ sinh: thân hạ, chúi về trước, đuôi chổng lên; khung 2 rặn (nhắm chặt, thấp thêm 1).
const squat = [
  pose({ squash: 2, dy: 1, hdx: 2, hdy: 2, tailA: 18, wingA: 172 }),
  pose({ squash: 2, dy: 2, hdx: 2, hdy: 2, tailA: 22, wingA: 172, eyes: "lid", jig: 1 }),
];

// Gáy: ngửa đầu → vươn cổ há mỏ → ưỡn ngực, vỗ cánh lên.
const call = [
  pose({ hdx: -1, hdy: -1, tailA: 4 }),
  pose({ hdx: -2, hdy: -1, tailA: 6, eyes: "happy", beak: "crow", jig: -1 }),
  pose({ hdx: -2, hdy: -1, tailA: 8, eyes: "happy", beak: "crow", jig: 1, puff: 1, wingA: 235, farWingA: 250, wingL: 12, wingOver: true, shoulderDx: -4 }),
];

// Vươn: duỗi cánh + chân cùng phía ra sau-xuống, ngáp.
const STRETCH: Pose[] = [
  {},
  { wingA: 165, wingL: 12, wingW: 5, tailA: -4, feet: [[0, 0], [-3, 1]] },
  { wingA: 150, wingL: 14, wingW: 6, tailA: -6, feet: [[0, 0], [-6, 2]], eyes: "blink", hdx: 1 },
  { wingA: 145, wingL: 15, wingW: 6, tailA: -8, feet: [[0, 0], [-7, 3]], eyes: "blink", beak: "open", hdx: 1, hdy: -1 },
  { wingA: 145, wingL: 15, wingW: 6, tailA: -8, feet: [[0, 0], [-7, 3]], eyes: "blink", beak: "open", hdx: 1, hdy: -1 },
  { wingA: 150, wingL: 14, wingW: 6, tailA: -6, feet: [[0, 0], [-6, 2]], eyes: "blink", hdx: 1 },
  { wingA: 165, wingL: 12, wingW: 5, tailA: -4, feet: [[0, 0], [-3, 1]], eyes: "blink" },
  { squash: 1, eyes: "happy", jig: 1 },
  {},
];
const stretch = STRETCH.map((p) => pose(p));

const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 12, 9.5, 9.5), "b");
  put(g, stroke([[3, 9], [6, 14], [10, 18]], 2), "s");
  stamp(g, ["o...o", ".o.o.", "o...o"], 11, 9);
  put(g, polygon([[18, 11], [22, 12.5], [18, 14]]), "y");
  put(g, [[9, 14], [17, 14]], "p");
  for (const [x, y, r] of [[9, 3.5, 1.8], [12, 2.2, 2.2], [15, 3.5, 1.8]]) put(g, ellipse(x, y, r, r), "a");
  put(g, ellipse(16, 18, 1.2, 2), "a");
  put(g, stroke([[2, 13], [0, 9], [1, 5]], 2), "e");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

// Bay thấp: thân nằm ngang, chân co, vỗ cánh mạnh.
const FLAP = [255, 230, 200, 170, 140, 120, 160, 220];
const fly = FLAP.map((a, i) => {
  const bob = [0, 0, 1, 1, 1, 0, -1, -1][i];
  return compose(W, H, [
    wing([26, 21 + bob], a + 12, 14, 5.5, true),
    ...tail([15, 21 + bob], -8 - bob * 3, 0),
    leg([19, 28 + bob], [16, 31 + bob], true),
    body(20, 24 + bob, 10, 6.5),
    leg([22, 29 + bob], [19, 32 + bob], true),
    ...head(23, 7 + bob, { eyes: "open" }, false, -bob),
    wing([23, 21 + bob], a, 14, 5.5),
  ]);
});

/** Chân quắp tường: cẳng ngang ra mép phải, ngón dựng dọc tường. */
function grip(y: number): Part {
  const g = layer();
  put(g, stroke([[40, y], [45, y]], 2), "y");
  put(g, [[46, y - 2], [46, y - 1], [46, y], [46, y + 1]], "y");
  return whole(g);
}

/** Leo tường phải: thân dựng, đuôi chống xuống, hai chân thay nhau quắp lên, cánh vỗ giữ thăng bằng. */
const REACH = [-3, -2, -1, 0, 0, -2];
const CLIMB_WING = [110, 125, 145, 130, 115, 105];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const by = f % 3 === 1 ? -1 : 0;
  return compose(W, H, [
    wing([36, 21 + by], CLIMB_WING[(f + 1) % 6] + 10, 10, 4, true),
    grip(31 + REACH[(f + 3) % 6]),
    ...tail([36, 31 + by], -75 + [0, 4, 8, 4, 0, -4][f], 0),
    body(37, 25 + by, 7, 9.5),
    grip(28 + REACH[f]),
    ...head(22, 5 + by, { eyes: f === 4 ? "blink" : "open" }, false, f % 2),
    wing([30, 21 + by], CLIMB_WING[f], 10, 4),
  ]);
});

// Ngáp khi ngồi: nhắm mắt, há mỏ rồi khép.
const yawn = ([
  {},
  { eyes: "blink" },
  { eyes: "sleep", beak: "open", breath: 1 },
  { eyes: "sleep", beak: "open", breath: 1 },
  { eyes: "blink" },
  {},
] as Rest[]).map((p) => perch(p));

// Rỉa lông: đầu quay nghiêng, mỏ chúc vào cánh phải đang xoè nhẹ; mỏ trượt lên xuống.
const groom = ([[9, 1, "happy"], [10, 0.9, "sleep"], [11, 0.8, "happy"], [10, 0.9, "sleep"]] as [number, number, Eyes][]).map(([y, lift, eyes]) =>
  perch({ lift, headParts: head(19, y, { eyes, beak: "down" }) }),
);

// Bới đất: cúi đầu nhìn đất, hai chân thay nhau cào mạnh ra sau.
const SCRATCH: [Point, Point][] = [
  [[0, 0], [2, 2]],
  [[0, 0], [-6, 1]],
  [[0, 0], [0, 0]],
  [[2, 2], [0, 0]],
  [[-6, 1], [0, 0]],
  [[0, 0], [0, 0]],
];
const dig = SCRATCH.map((feet, f) =>
  pose({ feet, hdx: 4, hdy: 9 + (f % 3 === 2 ? 1 : 0), tailA: -8, tailLift: 1, dy: 1, eyes: f % 3 === 2 ? "happy" : "open", jig: f % 2 ? 1 : -1 }),
);

// Frame trùng nội dung dùng chung một object để cache sprite chia sẻ.
const seen = new Map<string, Frame>();
const anim = (frames: Frame[], fps: number, loop = true): Animation => ({
  frames: frames.map((f) => {
    const k = f.join("\n");
    const hit = seen.get(k);
    if (hit) return hit;
    seen.set(k, f);
    return f;
  }),
  fps,
  loop,
});

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  perch({ breath: 1, headParts: headFront(13, 4, { eyes: "blink" }) }),
  perch({ headParts: headFront(13, 8, { eyes: "blink", beak: "open" }) }),
  perch({ headParts: headFront(13, 6, { eyes: "blink" }) }),
];

const rooster: PetSpriteSet = {
  kind: "rooster",
  name: "Gà trống",
  width: W,
  height: H,
  defaultColors: { body: "#c8642a", accent: "#d8342c" },
  animations: {
    idle: anim(idle, 5),
    walk: anim(walk, 10),
    run: anim(run, 12),
    sit: anim(sit, 4),
    sleep: anim(sleep, 2),
    fall: anim(fall, 8),
    drag: anim(drag, 6),
    lie: anim(lie, 3),
    eat: anim(eat, 6),
    play: anim(play, 6, true),
    stretch: anim(stretch, 5, false),
    dizzy: anim(dizzy, 4),
    tumble: anim(tumble, 12),
    fly: anim(fly, 12),
    climb: anim(climb, 8),
    yawn: anim(yawn, 5, false),
    groom: anim(groom, 4),
    dig: anim(dig, 8),
    squat: anim(squat, 3),
    sneeze: { frames: sneeze, fps: 4, loop: false },
    call: anim(call, 5, false),
  },
};
export default rooster;
