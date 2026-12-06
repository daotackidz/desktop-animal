import type { Animation, Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của móng (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "up" | "flop" | "back";
type Mouth = "w" | "chew" | "open" | "yawn";

// Mắt hạt đậu 4x4 (mặt nhìn thẳng).
const EYE: Record<Eyes, string[]> = {
  open: [".ee.", "ewwe", "ewee", ".ee."],
  blink: ["....", "....", "oooo", "...."],
  happy: ["....", ".oo.", "o..o", "...."],
  sleep: ["....", "o..o", ".oo.", "...."],
  wide: [".oo.", "owwo", "oweo", ".oo."],
  lid: ["oooo", "eeee", "ewee", ".ee."],
  dizzy: ["o..o", ".oo.", ".oo.", "o..o"],
};
// Mắt nhìn nghiêng 5x5, 2 điểm sáng.
const SEYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", "....."],
  sleep: [".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo."],
  lid: [".....", "ooooo", "eeeee", "ewwee", ".eee."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o"],
};
// Miệng dưới mõm (gốc = tâm đĩa mõm).
const MOUTH: Record<Mouth, [number, number, string[]]> = {
  w: [-5, 3, ["o..", ".oo"]],
  chew: [-5, 3, [".o.", "o.o"]],
  open: [-5, 3, [".oo.", "oppo", ".oo."]],
  yawn: [-6, 3, [".ooo.", "opppo", "opppo", ".ooo."]],
};

interface Face {
  eyes?: Eyes;
  ears?: Ears;
  mouth?: Mouth;
}

const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);
/** Tông tối cho bộ phận phía xa: b → s, l → b. */
function darken(g: Grid): Grid {
  for (const row of g) row.forEach((c, x) => (row[x] = c === "l" ? "b" : c === "b" ? "s" : c));
  return g;
}

/** Tai lá rộng chĩa lên-trước; "flop" gập rủ về trước trán, "back" cụp ra sau. Tai xa lùi sau và tối hơn. */
function ear([hx, hy]: Point, ears: Ears, far: boolean): Part {
  const g = layer();
  const ox = far ? -4 : 0;
  const oy = far ? -1 : 0;
  const shape: Record<Ears, Point[]> = {
    up: [[-5, -6], [-2, -13], [6, -14], [3, -6.5]],
    flop: [[-5, -6], [1, -11], [9, -6], [3, -5]],
    back: [[-5, -6], [-10, -11], [-6, -12.5], [2, -7]],
  };
  const pts = shape[ears].map(([x, y]) => [hx + x + ox, hy + y + oy] as Point);
  put(g, polygon(pts), "b");
  shade(g);
  if (ears !== "flop") {
    const mid: Point = [pts.reduce((s, p) => s + p[0], 0) / 4, pts.reduce((s, p) => s + p[1], 0) / 4];
    put(g, polygon(pts.map(([x, y]) => [mid[0] + (x - mid[0]) * 0.45, mid[1] + (y - mid[1]) * 0.45] as Point)), "s", true);
  }
  if (far) darken(g);
  return whole(g);
}

/** Đĩa mõm nhìn nghiêng: oval sáng có 2 lỗ mũi. */
function snout(sx: number, sy: number): Part {
  const g = layer();
  put(g, ellipse(sx, sy, 2.7, 3.3), "a");
  put(g, [[Math.round(sx - 1.4), Math.round(sy - 0.6)], [Math.round(sx + 0.4), Math.round(sy - 0.6)]], "s", true);
  put(g, [[Math.round(sx - 1.4), Math.round(sy + 0.4)], [Math.round(sx + 0.4), Math.round(sy + 0.4)]], "s", true);
  return whole(g);
}

/** Đuôi xoắn lò xo; `k` đổi pha xoắn để đuôi ngoe nguẩy. */
function tail(x: number, y: number, k = 0): Part {
  const g = layer();
  const curl: Point[][] = [
    [[0, 0], [-2, -1], [-3, -3], [-2, -5], [0, -4], [-1, -2]],
    [[0, 0], [-2, 0], [-4, -2], [-3, -4], [-1, -4], [-1, -2]],
    [[0, 0], [-1, -2], [-3, -4], [-5, -3], [-4, -1], [-2, -2]],
  ];
  put(g, stroke(curl[k % 3].map(([dx, dy]) => [x + dx, y + dy] as Point), 1), "b");
  return whole(g);
}

/** Chân ngắn mập 4px, móng 's' 2 hàng; chân xa tối hơn. */
function leg(far: boolean, hip: Point, f: Point): Part {
  const g = layer();
  put(g, stroke([hip, [f[0], f[1] - 2]], 4), "b");
  shade(g);
  put(g, [[f[0] - 2, f[1] - 1], [f[0] - 1, f[1] - 1], [f[0], f[1] - 1], [f[0] + 1, f[1] - 1], [f[0] - 2, f[1]], [f[0] - 1, f[1]], [f[0], f[1]], [f[0] + 1, f[1]]], "s");
  put(g, [[f[0] - 1, f[1]]], "o");
  if (far) darken(g);
  return whole(g);
}

interface Blob extends Face {
  /** Thân: tâm và bán trục. */
  b: [number, number, number, number];
  /** Tâm đầu. */
  h: Point;
  /** Mõm chúi xuống (+) / hếch lên (-). */
  tilt?: number;
  /** Đuôi: pha xoắn; vị trí lệch thêm (dx, dy). */
  curl?: number;
  tailAt?: Point;
}

/** Thân thùng phi + đầu liền khối (lợn không có cổ), mõm và tai là part riêng. Trả về [đuôi, tai xa, thân, mõm, tai gần]. */
function blob({ b: [bx, by, brx, bry], h: [hx, hy], tilt = 0, curl = 0, tailAt, eyes = "open", ears = "up", mouth = "w" }: Blob): Part[] {
  const g = layer();
  put(g, ellipse(bx, by, brx, bry, 2.4), "b");
  put(g, ellipse(hx, hy, 9, 8.2, 2.1), "b");
  put(g, ellipse(hx + 4.5, hy + 3 + tilt * 0.5, 5, 4), "b");
  shade(g);
  put(g, ellipse(bx + brx * 0.15, by + bry * 0.8, brx * 0.72, bry * 0.42), "a", true);
  const sx = hx + 9.5;
  const sy = hy + 2.5 + tilt;
  put(g, [[Math.round(hx - 3), Math.round(hy + 3)], [Math.round(hx - 2), Math.round(hy + 3)]], "p", true);
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, Math.round(sx + mx), Math.round(sy + my - 1));
  stamp(g, SEYE[eyes], Math.round(hx - 0.5), Math.round(hy - 3.5));
  const [tx, ty] = tailAt ?? [bx - brx + 0.5, by - bry * 0.35];
  return [tail(Math.round(tx), Math.round(ty), curl), ear([hx, hy], ears, true), whole(g), snout(sx, sy), ear([hx, hy], ears, false)];
}

interface Pose extends Face {
  bx?: number;
  by?: number;
  brx?: number;
  bry?: number;
  hx?: number;
  hy?: number;
  tilt?: number;
  curl?: number;
  /** (dx, nhấc) của móng so với vị trí đứng: sau-xa, trước-xa, sau-gần, trước-gần. */
  feet?: Point[];
  ground?: number;
  extra?: Part[];
}

/** Dáng đứng 4 chân nhìn nghiêng. */
function pose({ bx = 19, by = 27, brx = 12.5, bry = 8.5, hx, hy, tilt = 0, curl = 0, feet = [[0, 0], [0, 0], [0, 0], [0, 0]], ground = FLOOR, extra = [], ...face }: Pose): Frame {
  const hipY = Math.round(by + bry - 4);
  const xs = [bx - 6, bx + 6, bx - 8, bx + 4];
  const legs = xs.map((x, i) => leg(i < 2, [x, hipY + (i < 2 ? 0 : 1)], [x + feet[i][0], ground - feet[i][1]]));
  const [t, farEar, body, sn, nearEar] = blob({ b: [bx, by, brx, bry], h: [hx ?? bx + 13, hy ?? by - 6], tilt, curl, ...face });
  return compose(W, H, [legs[0], legs[1], t, farEar, body, sn, nearEar, legs[2], legs[3], ...extra]);
}

// Idle: thở, chớp mắt, khụt khịt mõm, vẫy tai, đuôi ngoe nguẩy.
const IDLE: Pose[] = [
  {}, {}, { bry: 8.9, by: 26.6 }, { bry: 8.9, by: 26.6 }, { curl: 1 }, { curl: 2 }, {}, { eyes: "blink" },
  {}, { tilt: -1 }, {}, { tilt: -1, mouth: "chew" }, {}, { bry: 8.9, by: 26.6 }, { bry: 8.9, by: 26.6, ears: "flop" }, { ears: "flop" },
  {}, { curl: 1 }, { curl: 2 }, { eyes: "happy" }, { eyes: "happy", bry: 8.9, by: 26.6 }, {},
];
const idle = IDLE.map((p) => pose(p));

// Lũn cũn: chân đối chéo, thân nhún, tai nảy.
const STEP: Point[] = [[3, 0], [2, 0], [0, 0], [-1, 0], [-3, 0], [-2, 1], [1, 2], [3, 1]];
const BOB = [0, -1, -1, 0, 0, -1, -1, 0];
const walk = Array.from({ length: 8 }, (_, f) =>
  pose({
    by: 27 + BOB[f],
    hy: 21 + BOB[(f + 7) % 8],
    feet: [4, 0, 0, 4].map((ph) => STEP[(f + ph) % 8]),
    ears: f % 4 === 1 ? "flop" : "up",
    curl: f % 3,
  }),
);

// Chạy: thân dẹt dài, nảy; chân gom/duỗi, tai bật ra sau.
const RUN: [number, number, number, Point[]][] = [
  [27, 13.5, 7.8, [[-5, 2], [6, 2], [-6, 1], [7, 1]]],
  [25, 12.5, 8.4, [[1, 3], [0, 3], [0, 3], [-1, 3]]],
  [26, 13, 8, [[3, 0], [-4, 0], [2, 0], [-5, 0]]],
  [27, 13.5, 7.8, [[-4, 1], [5, 3], [-5, 0], [6, 2]]],
];
const run = RUN.map(([by, brx, bry, feet], f) => pose({ by, brx, bry, hx: 33, hy: by - 5, feet, ears: "back", eyes: f === 1 ? "lid" : "open", mouth: "open", curl: f % 3 }));

// Mắt nhìn thẳng dùng chung bộ 4x4.
const FMOUTH: Record<Mouth, string[]> = {
  w: ["o..o", ".oo."],
  chew: [".oo.", "o..o"],
  open: [".oo.", "oppo", ".oo."],
  yawn: [".oooo.", "oppppo", "oppppo", ".oooo."],
};

/** Soi nửa trái lưới sang nửa phải. */
function symmetric(g: Grid): Grid {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}
const flipPart = (p: Part): Part => ({ ...p, px: p.px.map((r) => [...r].reverse().join("")) });

/** Đầu nhìn thẳng tâm (24 + dx, 16 + dy): tai tam giác hai bên, mõm tròn giữa mặt có 2 lỗ mũi. */
function frontHead({ eyes = "open", ears = "up", mouth = "w" }: Face, dx = 0, dy = 0): Part[] {
  const cx = 24 + dx;
  const cy = 16 + dy;
  const earG = layer();
  const tip: Point = ears === "up" ? [cx - 12, cy - 13] : ears === "flop" ? [cx - 13, cy - 2] : [cx - 14, cy - 8];
  const pts: Point[] = [[cx - 9, cy - 3], tip, [cx - 3, cy - 7.5]];
  put(earG, polygon(pts), "b");
  shade(earG);
  const mid: Point = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
  put(earG, polygon(pts.map(([x, y]) => [mid[0] + (x - mid[0]) * 0.5, mid[1] + (y - mid[1]) * 0.5] as Point)), "s", true);
  const leftEar = part(earG.map((r) => [...r]), 0, 0);
  // Tai phải soi gương quanh trục cx.
  const rightEarG = layer();
  earG.forEach((row, y) => row.forEach((c, x) => c !== "." && put(rightEarG, [[Math.round(2 * cx) - 1 - x, y]], c)));
  const g = layer();
  put(g, ellipse(cx, cy, 10.5, 8.8, 2.1), "b");
  put(g, ellipse(cx, cy + 3.5, 11.2, 5.2), "b");
  shade(g);
  const half = Math.round(cx);
  for (const row of g) for (let i = 0; i < 12; i++) row[2 * half - 1 - (half - 12 + i)] = row[half - 12 + i];
  put(g, [[cx - 8, cy + 3], [cx - 7, cy + 3], [cx + 7, cy + 3], [cx + 8, cy + 3]], "p", true);
  stamp(g, FMOUTH[mouth], cx - FMOUTH[mouth][0].length / 2, cy + 6);
  stamp(g, EYE[eyes], cx - 7, cy - 3);
  stamp(g, EYE[eyes], cx + 3, cy - 3);
  const sn = layer();
  put(sn, ellipse(cx, cy + 2.5, 4.2, 2.9), "a");
  put(sn, [[cx - 2, cy + 2], [cx - 2, cy + 3], [cx + 1, cy + 2], [cx + 1, cy + 3]], "s");
  return [whole(g), whole(sn), leftEar, whole(rightEarG)];
}

interface Sit extends Face {
  /** Thở: ngực nở 1px. */
  br?: number;
  hdx?: number;
  hdy?: number;
  /** Móng trước bên phải (người xem) giơ lên tới điểm này. */
  paw?: Point;
}
/** Ngồi chính diện: đùi sau tròn hai bên có móng ló ở đáy, bụng sáng, hai chân trước thẳng, đầu to trên ngực. */
function sitFrame({ br = 0, hdx = 0, hdy = 0, paw, ...face }: Sit, over: Part[] = []): Frame {
  const thighs = layer();
  put(thighs, ellipse(14, 32, 6.5, 6), "b");
  shade(thighs);
  put(thighs, [[10, FLOOR], [11, FLOOR], [12, FLOOR], [13, FLOOR], [10, FLOOR - 1], [11, FLOOR - 1], [12, FLOOR - 1], [13, FLOOR - 1]], "s");
  const g = layer();
  put(g, ellipse(24, 29 - br * 0.5, 9.5 + br * 0.5, 9 + br * 0.5, 2.2), "b");
  shade(g);
  put(g, ellipse(24, 31, 6, 6), "a", true);
  const left = leg(false, [20, 30], [20, FLOOR]);
  const right = paw ? leg(false, [27, 30], paw) : flipPart(left);
  return compose(W, H, [whole(symmetric(thighs)), whole(symmetric(g)), left, ...(paw ? [] : [right]), ...frontHead(face, hdx, hdy), ...(paw ? [right] : []), ...over]);
}

const SIT: Sit[] = [
  {}, {}, { br: 1 }, { br: 1 }, {}, {}, { eyes: "blink" }, {}, { br: 1 }, { br: 1, ears: "flop" }, { ears: "flop" }, {},
  { mouth: "chew" }, {}, { br: 1 }, { br: 1 }, { eyes: "happy" }, { eyes: "happy", br: 1 },
];
const sit = SIT.map((s) => sitFrame(s));

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ hdx: s, eyes: "dizzy", mouth: i % 2 ? "open" : "w", ears: i % 2 ? "flop" : "up" }));

// Ngáp: hé miệng → há to, nhắm mắt, tai cụp → khép.
const yawn = ([
  {},
  { eyes: "blink", mouth: "open" },
  { eyes: "sleep", mouth: "yawn", ears: "back", hdy: -1, br: 1 },
  { eyes: "sleep", mouth: "yawn", ears: "back", hdy: -1, br: 1 },
  { eyes: "blink", mouth: "chew" },
  {},
] as Sit[]).map((s) => sitFrame(s));

// Gãi mõm: móng trước giơ lên dụi mõm, mắt nhắm tít.
const groom = ([[[29, 25], "happy"], [[28, 23], "happy"], [[29, 25], "sleep"], [[28, 23], "happy"]] as [Point, Eyes][]).map(([paw, eyes], k) =>
  sitFrame({ paw, eyes, mouth: k % 2 ? "chew" : "w", hdy: 1 }),
);

/** Nằm: thân bẹt sát đất, chân trước duỗi ra trước, chân sau duỗi ra sau, cằm gác đất. */
function lying(b: number, face: Face, curl = 0, extra: Part[] = []): Frame {
  const [t, farEar, body, sn, nearEar] = blob({ b: [20, 32 - b * 0.3, 14, 6.3 + b * 0.3], h: [33, 30.5], tilt: 1, curl, ...face });
  return compose(W, H, [
    leg(true, [12, 34], [6, FLOOR - 1]),
    leg(true, [30, 34], [39, FLOOR - 1]),
    t,
    farEar,
    body,
    sn,
    nearEar,
    leg(false, [10, 36], [4, FLOOR]),
    leg(false, [28, 36], [37, FLOOR]),
    ...extra,
  ]);
}
const LIE: [number, Ears, number][] = [[0, "flop", 0], [1, "flop", 0], [2, "flop", 1], [1, "flop", 1], [0, "flop", 0], [1, "up", 2], [2, "flop", 0], [1, "flop", 0]];
const lie = LIE.map(([b, ears, curl]) => lying(b, { eyes: "sleep", mouth: "w", ears }, curl));

/** Ngủ: nằm cuộn bánh mì, chân gập dưới bụng, đầu gục, tai rủ; lưng phập phồng. */
const sleep = [0, 1, 2, 1].map((b) => {
  const [t, farEar, body, sn, nearEar] = blob({ b: [21, 30.6 - b * 0.4, 13.5, 7.9 + b * 0.4], h: [32, 30.5], tilt: 1, eyes: "sleep", mouth: "chew", ears: "flop" });
  return compose(W, H, [t, farEar, body, sn, nearEar]);
});

const fall = [0, 1].map((k) => {
  const [t, farEar, body, sn, nearEar] = blob({ b: [20, 25, 12, 8.2], h: [32, 19], eyes: "wide", mouth: "open", ears: "back", curl: k });
  return compose(W, H, [
    leg(true, [15, 29], [10 - k, 33 + k]),
    leg(true, [26, 29], [32 + k, 33 - k]),
    t,
    farEar,
    body,
    sn,
    nearEar,
    leg(false, [13, 30], [7 + k, 37 - k]),
    leg(false, [24, 31], [29 - k, FLOOR - k]),
  ]);
});

// Bị xách: đầu trên, thân thõng, bốn chân lủng lẳng đung đưa.
const drag = ([[0, "lid"], [1, "lid"], [0, "lid"], [-1, "lid"], [0, "blink"], [1, "lid"], [0, "lid"], [-1, "lid"]] as [number, Eyes][]).map(([d, eyes], i) => {
  const [t, farEar, body, sn, nearEar] = blob({ b: [24, 25, 8, 10], h: [22.5, 12.5], eyes, mouth: "w", ears: "flop", tailAt: [23, 35], curl: i % 3 });
  return compose(W, H, [
    leg(true, [27, 31], [27 + d, FLOOR]),
    leg(true, [29, 20], [31 + d, 26]),
    t,
    farEar,
    body,
    sn,
    nearEar,
    leg(false, [22, 32], [21 + d, FLOOR]),
    leg(false, [27, 21], [29 + d, 27]),
  ]);
});

/** Bắp ngô: hạt 'y', bẹ 'g'; `bite` hạt đã gặm mất ở đầu bắp. */
function corn(bite: number): Part {
  const g = layer();
  put(g, ellipse(41.5, 35.8, 5.5, 2.4).filter(([x]) => x >= 38 + bite), "y");
  for (let x = 37 + bite; x < 47; x += 2) put(g, [[x, 35], [x + 1, 36]], "w", true);
  put(g, polygon([[44, 33.5], [47.5, 32], [47.5, 38.5], [44, 38.5]]), "g");
  return whole(g);
}
// Ăn ngô: cúi mõm xuống ủn rồi nhai, ngô ngắn dần, cuối cùng ngẩng lên nhai mãn nguyện (vòng lặp liền nhờ khung cuối giống khung đầu).
const EAT: [number, Mouth, Eyes, number][] = [
  [1, "w", "open", 0], [1, "chew", "happy", 1], [0, "chew", "happy", 1], [1, "w", "happy", 2], [1, "chew", "happy", 3], [0, "chew", "happy", 3],
  [1, "w", "happy", 4], [1, "chew", "happy", 5], [0, "chew", "happy", 5], [0, "w", "blink", 5],
];
const eat = EAT.map(([down, mouth, eyes, bite], i) =>
  pose({ hx: 34, hy: down ? 29 : 26, tilt: down ? 1 : 0, mouth, eyes, ears: down ? "flop" : "up", curl: i % 3, extra: [corn(bite)] }),
);

// Ủi đất: mông cao, đầu cúi, mõm cày sát đất đẩy tới lui, tai rủ.
const ROOT: [number, number][] = [[0, 0], [1, 1], [2, 0], [1, 1]];
const dig = ROOT.map(([push, bob], f) =>
  pose({ by: 24 + bob, hx: 33 + push, hy: 32 + bob, tilt: 1, ears: "flop", eyes: f % 2 ? "happy" : "open", mouth: f % 2 ? "chew" : "w", curl: f % 3, feet: [[0, 0], [push, 0], [0, 0], [push, 0]] }),
);

// Vui: nảy tưng tưng, tai bật.
const play = (
  [
    [0, 28, 8, "open", 0],
    [-4, 25, 8.8, "happy", 1],
    [-7, 22, 8.6, "happy", 2],
    [-5, 23, 8.6, "happy", 2],
    [-1, 27, 8.4, "open", 1],
    [0, 29, 7.6, "happy", 0],
  ] as [number, number, number, Eyes, number][]
).map(([j, by, bry, eyes, sp], i) =>
  pose({ by, bry, hy: by - 5, eyes, mouth: j ? "open" : "w", ears: j < -3 ? "back" : "up", ground: FLOOR + j, curl: i % 3, feet: [[-sp, sp], [sp, sp], [-sp - 1, sp], [sp + 1, sp]] }),
);

/** Vươn: chúi ngực, duỗi chân trước ra trước, mông cao; ngáp. */
function bow(k: number, face: Face, curl = 0): Frame {
  return pose({ by: 26 + k, bry: 8.5 - k * 0.3, brx: 12.5 + k * 0.7, hx: 33 + k, hy: 23 + k * 3, tilt: -k * 0.5, curl, feet: [[-k, 0], [k * 2, 0], [-k, 0], [k * 2 + 1, 0]], ...face });
}
const stretch = [
  pose({}),
  bow(1, {}),
  bow(2, { eyes: "blink" }),
  bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }),
  bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }),
  bow(1, { eyes: "blink", mouth: "chew" }, 1),
  pose({ eyes: "happy", curl: 2 }),
  pose({}),
];

/** Lợn cuộn tròn 22x22: tai, mõm, đuôi xoắn, 4 móng; xoay 90° mỗi frame cho dáng lăn tròn. */
const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11, 10, 10), "b");
  put(g, polygon([[4, 6], [3, 0.5], [9, 3]]), "b");
  put(g, ellipse(13, 15, 6.5, 4.5), "a");
  put(g, ellipse(17.5, 9.5, 3.4, 3.2), "o");
  put(g, ellipse(17.5, 9.5, 2.5, 2.3), "a");
  put(g, [[16, 9], [18, 9], [16, 10], [18, 10]], "o");
  stamp(g, ["oo", "oo", "oo"], 10, 7);
  put(g, [[8, 11], [9, 11]], "p");
  for (const [x, y] of [[8, 18], [12, 19], [16, 18]] as Point[]) put(g, [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]], "s");
  put(g, [[2, 13], [1, 12], [1, 10], [3, 10]], "s");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

/** Chân bám tường: móng dựng đứng áp cột cuối. */
function wallLeg(far: boolean, hip: Point, y: number): Part {
  const g = layer();
  put(g, stroke([hip, [43, y]], 4), "b");
  shade(g);
  put(g, [[45, y - 1], [46, y - 1], [45, y], [46, y], [45, y + 1], [46, y + 1]], "s");
  if (far) darken(g);
  return whole(g);
}
/** Leo tường phải: thân dựng, bụng áp tường; cặp chân chéo thay nhau vươn, đầu trên nhìn sang tường. */
const REACH = [-4, -3, -1, 0, 0, -2];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const a = REACH[f];
  const c = REACH[(f + 3) % 6];
  const by = f % 3 === 1 ? -1 : 0;
  const [t, farEar, body, sn, nearEar] = blob({
    b: [37, 27 + by, 7.5, 10],
    h: [31.5, 17],
    eyes: f === 4 ? "blink" : "open",
    ears: f === 2 ? "flop" : "up",
    tilt: f % 2 ? -1 : 0,
    tailAt: [34, 37],
    curl: f % 3,
  });
  return compose(W, H, [
    wallLeg(true, [39, 20 + by], 16 + c),
    wallLeg(true, [39, 32 + by], 34 + a),
    t,
    farEar,
    body,
    sn,
    nearEar,
    wallLeg(false, [41, 21 + by], 18 + a),
    wallLeg(false, [41, 33 + by], 36 + c),
  ]);
});

// Ngồi xổm: mông hạ thấp đẩy ra sau, đuôi dựng; khung 2 nhắm chặt, thân thấp thêm 1.
const squat = [0, 1].map((k) => {
  const [t, farEar, body, sn, nearEar] = blob({
    b: [18, 30 + k, 11.5, 7.5],
    h: [31, 22 + k],
    eyes: k ? "lid" : "open",
    ears: k ? "flop" : "up",
    mouth: k ? "chew" : "w",
    tailAt: [9, 25 + k],
    curl: 2,
  });
  return compose(W, H, [
    leg(true, [12, 34 + k], [12, FLOOR]),
    leg(true, [26, 30], [27, FLOOR]),
    t,
    farEar,
    body,
    sn,
    nearEar,
    leg(false, [10, 35 + k], [9, FLOOR]),
    leg(false, [24, 31], [25, FLOOR]),
  ]);
});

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
  sitFrame({ eyes: "blink", hdy: -1, br: 1 }),
  sitFrame({ eyes: "blink", mouth: "open", ears: "back", hdy: 2 }),
  sitFrame({ eyes: "blink", hdy: 1 }),
];

const pig: PetSpriteSet = {
  kind: "pig",
  name: "Lợn",
  width: W,
  height: H,
  defaultColors: { body: "#f2a7b5", accent: "#f7c6cf" },
  animations: {
    idle: anim(idle, 5),
    walk: anim(walk, 10),
    run: anim(run, 14),
    sit: anim(sit, 5),
    sleep: anim(sleep, 2),
    fall: anim(fall, 8),
    drag: anim(drag, 6),
    lie: anim(lie, 2),
    eat: anim(eat, 5),
    play: anim(play, 9),
    stretch: anim(stretch, 5, false),
    dizzy: anim(dizzy, 4),
    tumble: anim(tumble, 12),
    climb: anim(climb, 8),
    yawn: anim(yawn, 5, false),
    groom: anim(groom, 4),
    dig: anim(dig, 8),
    squat: anim(squat, 3),
    sneeze: { frames: sneeze, fps: 4, loop: false },
  },
};
export default pig;
