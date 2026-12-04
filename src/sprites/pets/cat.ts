import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "up" | "near" | "far" | "back";
type Mouth = "w" | "chew" | "open" | "yawn";

// Mắt 5x6: 2 điểm sáng 'w'; '.' giữ nguyên lông.
const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeeee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", ".....", "....."],
  sleep: [".....", ".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo.", "....."],
  lid: [".....", "ooooo", "eeeee", "ewwee", "eeeee", ".eee."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o", "....."],
};
const MOUTH: Record<Mouth, [number, number, string[]]> = {
  w: [12, 17, ["o.oo.o", ".o..o."]],
  chew: [13, 17, ["o..o", ".oo."]],
  open: [13, 17, [".oo.", "oppo", ".oo."]],
  yawn: [12, 17, [".oooo.", "oppppo", "oppppo", ".oooo."]],
};
// Tam giác tai (gốc trong, đỉnh, gốc ngoài) theo trạng thái tai.
const EARS: Record<Ears, [Point, Point][]> = {
  up: [[[3, 0], [4.5, 3]], [[23.5, 0], [22.5, 3]]],
  near: [[[1, 2], [3.5, 4]], [[23.5, 0], [22.5, 3]]],
  far: [[[3, 0], [4.5, 3]], [[26, 2], [23.5, 4]]],
  back: [[[0, 4], [3, 5.5]], [[21, 2], [20.5, 4.5]]],
};

interface Face {
  eyes?: Eyes;
  ears?: Ears;
  mouth?: Mouth;
}

/** Đầu chibi 28x22 nghiêng 3/4 sang phải. */
function head({ eyes = "open", ears = "up", mouth = "w" }: Face = {}): string[][] {
  const g = grid(28, 22);
  const [[nt, ni], [ft, fi]] = EARS[ears];
  put(g, ellipse(14, 13.2, 12.6, 8.6, 2.3), "b");
  put(g, polygon([[2, 11], nt, [12, 5.5]]), "b");
  put(g, polygon([[16, 5.5], ft, [26, 11]]), "b");
  // Lông xù ở má và cằm.
  put(g, [[0, 14], [0, 15], [1, 16], [0, 17], [1, 18], [27, 15], [27, 16], [26, 18], [27, 18], [11, 21], [16, 21]], "b");
  shade(g);
  put(g, polygon([[4, 9.5], ni, [10, 6]]), "p", true);
  put(g, polygon([[18, 6], fi, [24, 9.5]]), "p", true);
  put(g, [[12, 6], [12, 7], [14, 5], [14, 6], [14, 7], [16, 6], [16, 7]], "s", true);
  put(g, ellipse(14.6, 18, 4.2, 2.8), "a", true);
  put(g, [[3, 17], [4, 17], [5, 17], [23, 17], [24, 17], [25, 17]], "p");
  put(g, [[14, 16], [15, 16]], "p");
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, mx, my);
  stamp(g, EYE[eyes], 6, 10);
  stamp(g, EYE[eyes], 18, 10);
  return g;
}

const layer = () => grid(W, H);
const whole = (g: string[][]): Part => part(g, 0, 0);

/** Chân mập dày 4px có bàn chân tròn; chân xa tối hơn. */
function leg(far: boolean, hip: Point, foot: Point): Part {
  const g = layer();
  put(g, stroke([hip, [foot[0], foot[1] - 1]], 4), "b");
  put(g, ellipse(foot[0] + 0.8, foot[1] + 0.2, 3, 1.7), "b");
  shade(g);
  if (far) for (const row of g) row.forEach((c, x) => c !== "." && (row[x] = c === "l" ? "b" : "s"));
  return whole(g);
}

/** Đuôi dày thon dần, chóp xù màu accent. */
function tail(pts: Point[]): Part {
  const g = layer();
  put(g, stroke(pts.slice(0, 2), 4), "b");
  put(g, stroke(pts.slice(1), 3), "b");
  shade(g);
  const [tx, ty] = pts[pts.length - 1];
  put(g, ellipse(tx + 0.5, ty + 0.5, 2.2, 2.2), "a");
  return whole(g);
}

/** Thân hạt đậu: vằn lưng, bụng accent phía trước. */
function body(bx: number, by: number, bw: number, bh: number): Part {
  const g = layer();
  put(g, ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 2.3), "b");
  shade(g);
  for (const k of [0.3, 0.45, 0.6]) {
    const x = Math.round(bx + bw * k);
    put(g, [[x, by + 1], [x, by + 2], [x + 1, by + 3]], "s", true);
  }
  put(g, ellipse(bx + bw * 0.72, by + bh * 0.95, bw * 0.24, bh * 0.35), "a", true);
  return whole(g);
}

interface Pose extends Face {
  bx: number;
  by: number;
  bw?: number;
  bh?: number;
  hx?: number;
  hy?: number;
  /** (dx, nhấc) của bàn chân so với hông: sau-xa, trước-xa, sau-gần, trước-gần. */
  feet?: [number, number][];
  tail: Point[];
}

function pose({ bx, by, bw = 22, bh = 13, hx, hy, feet = [[0, 0], [0, 0], [0, 0], [0, 0]], tail: t, ...face }: Pose): Frame {
  const hips: Point[] = [
    [bx + Math.round(bw * 0.36), by + bh - 4],
    [bx + Math.round(bw * 0.8), by + bh - 4],
    [bx + Math.round(bw * 0.22), by + bh - 3],
    [bx + Math.round(bw * 0.66), by + bh - 3],
  ];
  const legs = hips.map(([x, y], i) => leg(i < 2, [x, y], [x + feet[i][0], FLOOR - feet[i][1]]));
  return compose(W, H, [
    legs[0],
    legs[1],
    tail(t),
    body(bx, by, bw, bh),
    legs[2],
    legs[3],
    part(head(face), hx ?? bx + bw - 12, Math.max(0, hy ?? by - 19)),
  ]);
}

/** Đuôi chữ S dựng lên từ mông; s0..s2 lệch ngang các khúc trên để tạo sóng. */
const sTail = (bx: number, by: number, s0 = 0, s1 = 0, s2 = 0): Point[] => [
  [bx + 3, by + 5],
  [bx - 2, by + 3],
  [bx - 4 + s0, by - 2],
  [bx - 2 + s1, by - 7],
  [bx - 4 + s2, by - 11],
];

interface Stand extends Face {
  bob?: number;
  hdx?: number;
  hdy?: number;
  wave?: number[];
  feet?: [number, number][];
}
function stand({ bob = 0, hdx = 0, hdy = 0, wave = [0, 0, 0], feet, ...face }: Stand): Frame {
  const by = 20 + bob;
  return pose({ bx: 8, by, hx: 18 + hdx, hy: 1 + bob + hdy, feet, tail: sTail(8, by, wave[0], wave[1], wave[2]), ...face });
}

// Sóng đuôi: các khúc trên trễ pha dần so với khúc dưới.
const WAVE = [0, 1, 2, 1, 0, -1, -2, -1];
const waveAt = (i: number, n = WAVE.length): number[] => [0, 1, 2].map((k) => WAVE[(((i - k) % n) + n) % n]);

// Mỗi chân: trượt về sau khi chạm đất, nhấc lên khi đưa về trước; pha lệch 0/2/4/6.
const STEP: [number, number][] = [[3, 0], [2, 0], [0, 0], [-1, 0], [-3, 0], [-2, 1], [1, 2], [3, 1]];
const BOB = [0, -1, -2, -1, 0, -1, -2, -1];
const walk = Array.from({ length: 8 }, (_, f) =>
  stand({
    feet: [4, 6, 0, 2].map((ph) => STEP[(f - ph + 8) % 8]),
    bob: BOB[f],
    hdy: BOB[(f + 7) % 8] - BOB[f],
    wave: waveAt(f),
    ears: f === 3 ? "near" : f === 7 ? "far" : "up",
  }),
);

// Idle: chuỗi khung có nhịp giữ không đều (thở, chớp mắt, giật tai, nghiêng đầu).
const IDLE: Stand[] = [
  {}, {}, { bob: 1 }, { bob: 1 }, {}, {}, { eyes: "blink" }, {}, { bob: 1 }, { bob: 1 },
  {}, { ears: "near" }, {}, {}, { bob: 1 }, { bob: 1 }, { hdx: 1, hdy: 1, ears: "far" },
  { hdx: 1, hdy: 1, ears: "far" }, { hdx: 1, hdy: 1, ears: "far", eyes: "blink" }, { hdx: 1, hdy: 1, ears: "far" }, {}, { bob: 1 },
];
const idle = IDLE.map((s, i) => stand({ ...s, wave: [0, 1, 2].map((k) => Math.round(1.5 * Math.sin(((i - k) / IDLE.length) * Math.PI * 4))) }));

// Phi nước đại có co/duỗi thân: duỗi bay → chân trước chạm → gom (nén) → chân sau chạm → đạp → bật.
const RUN: [number, number, number, number, [number, number][]][] = [
  [5, 20, 27, 11, [[-7, 3], [7, 3], [-8, 3], [8, 2]]],
  [6, 20, 25, 12, [[-5, 4], [4, 1], [-6, 4], [3, 0]]],
  [9, 19, 19, 15, [[1, 4], [-2, 0], [0, 4], [-3, 0]]],
  [9, 20, 19, 15, [[3, 0], [-4, 3], [4, 0], [-5, 3]]],
  [7, 20, 22, 13, [[-1, 0], [0, 4], [-2, 0], [1, 4]]],
  [5, 19, 26, 12, [[-6, 1], [6, 4], [-7, 2], [7, 3]]],
];
const run = RUN.map(([bx, by, bw, bh, feet], f) =>
  pose({ bx, by, bw, bh, feet, ears: "back", tail: [[bx + 3, by + 4], [bx - 2, by + 3], [Math.max(2, bx - 7), by + 2 - (f % 2)]] }),
);

/** Thân ngồi: đùi sau tròn (cung bóng 's'), ngực accent phía trước. dx/dy để lắc lư. */
function sitBody(dx = 0, dy = 0): Part {
  const g = layer();
  put(g, ellipse(14 + dx, 31.5, 8.5, 7.5), "b");
  put(g, ellipse(21 + dx, 27 + dy, 6.5, 10.5), "b");
  shade(g);
  put(g, ellipse(25 + dx, 27 + dy, 3, 8), "a", true);
  const arc = ellipse(14 + dx, 31.5, 7.5, 6.6).filter(([x, y]) => x > 14 + dx && y < 33 && Math.hypot((x + 0.5 - 14 - dx) / 7.5, (y + 0.5 - 31.5) / 6.6) > 0.82);
  put(g, arc, "s", true);
  return whole(g);
}

interface Sit extends Face {
  tip?: number;
  sway?: number;
  /** Bàn chân trước gần: điểm cuối (mặc định chạm đất). */
  paw?: Point;
}
function sitFrame({ tip = 0, sway = 0, paw, ...face }: Sit, extra: Part[] = []): Frame {
  return compose(W, H, [
    sitBody(sway),
    whole(put(layer(), ellipse(22 + sway, 37.6, 3.4, 1.4), "b")),
    tail([[8, 35], [10, 37], [27, 37], [31, 35 - tip]]),
    leg(true, [28 + sway, 28], [28 + sway, FLOOR]),
    leg(false, [24 + sway, 28], paw ?? [24 + sway, FLOOR]),
    ...extra,
    part(head(face), 13 + sway * 2, 1),
  ]);
}

const SIT: Sit[] = [
  {}, {}, { tip: 1 }, {}, { eyes: "happy" }, { eyes: "happy", tip: 1 }, { eyes: "happy" }, {}, { eyes: "blink" }, { tip: 1 }, {}, { ears: "far" },
];
const sit = SIT.map((s) => sitFrame(s));

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ sway: s, eyes: "dizzy", mouth: i % 2 ? "chew" : "w", ears: i % 2 ? "near" : "far" }));

/** Cuộn tròn ngủ: thân bầu dục, đầu gối lên, đuôi quấn phía trước. */
const sleep = [0, 1].map((b) =>
  compose(W, H, [
    whole(shade(put(layer(), ellipse(21, 32.4 - b * 0.4, 15, 6.6 + b * 0.5), "b"))),
    part(head({ eyes: "sleep", ears: "up", mouth: "chew" }), 19, 17),
    tail([[6, 33], [9, 37], [30, 37], [36, 36]]),
  ]),
);

/** Nằm duỗi dài: chân sau duỗi ra sau, cằm gối lên hai bàn chân trước, bụng phập phồng. */
const lie = [0, 1, 2, 1].map((b) => {
  const g = layer();
  put(g, ellipse(15, 33 - b * 0.25, 13.5, 5 + b * 0.5, 2.2), "b");
  shade(g);
  put(g, ellipse(17, 37.5, 9, 1.6 + b * 0.4), "a", true);
  const paws = layer();
  put(paws, ellipse(27, 37.4, 3.4, 1.7), "b");
  put(paws, ellipse(35, 37.6, 3.4, 1.6), "b");
  shade(paws);
  return compose(W, H, [
    tail([[4, 32], [1, 29], [2, 24]]),
    leg(true, [8, 35], [1, 36]),
    whole(g),
    leg(false, [10, 36], [3, FLOOR]),
    part(head({ eyes: "sleep", mouth: "chew", ears: b === 2 ? "near" : "up" }), 19, 16),
    whole(paws),
  ]);
});

const fall = [0, 1].map((k) =>
  compose(W, H, [
    leg(true, [16, 29], [9 - k, 33]),
    leg(true, [26, 29], [35 + k, 32]),
    tail([[11, 25], [6, 23], [5 + k, 17], [7, 12], [5 - k, 7]]),
    body(8, 20, 22, 13),
    leg(false, [13, 30], [6 + k, 36]),
    leg(false, [23, 30], [31 - k, 36]),
    part(head({ eyes: "wide", mouth: "open" }), 18, 1),
  ]),
);

const drag = ([[0, "lid"], [1, "lid"], [0, "lid"], [-1, "lid"], [0, "blink"], [1, "lid"], [0, "lid"], [-1, "lid"]] as [number, Eyes][]).map(([d, eyes]) => {
  const g = layer();
  put(g, ellipse(24, 29.5, 7.5, 8.5, 2.2), "b");
  shade(g);
  put(g, ellipse(24, 30.5, 4.2, 5.8), "a", true);
  return compose(W, H, [
    tail([[29, 34], [34, 35], [36 - d, 38]]),
    whole(g),
    leg(false, [20, 34], [19 + d, FLOOR]),
    leg(false, [28, 34], [28 + d, FLOOR]),
    leg(false, [17, 23], [15 + d, 30]),
    leg(false, [31, 23], [32 + d, 30]),
    part(head({ eyes, mouth: "w" }), 10, 1),
  ]);
});

/** Bát cá: thức ăn 'y' + 'w', bát 'p' viền 'w'. */
function bowl(food: boolean, chomp: number): Part[] {
  const f = grid(W, H);
  if (food) put(f, ellipse(40, 33.5, 5.5 - chomp * 0.5, 2.4), "y");
  put(f, [[38, 32], [41, 32], [43, 33]], "w", true);
  const b = grid(W, H);
  put(b, polygon([[32.5, 34.5], [47, 34.5], [45, 39], [34.5, 39]]), "p");
  put(b, stroke([[33, 35], [46, 35]], 1), "w");
  put(b, [[36, 37], [37, 37]], "w");
  return [whole(f), whole(b)];
}

const eat = [0, 1, 0, 1, 0, 0].map((d, i) => {
  const [food, front] = bowl(true, i % 2);
  const by = 21;
  return compose(W, H, [
    food,
    leg(true, [14, by + 9], [14, FLOOR]),
    leg(true, [23, by + 9], [24, FLOOR]),
    tail(sTail(6, by, ...waveAt(i * 2))),
    body(6, by, 22, 13),
    leg(false, [11, by + 10], [11, FLOOR]),
    leg(false, [20, by + 10], [21, FLOOR]),
    part(head({ eyes: "happy", mouth: d ? "chew" : "w", ears: i === 4 ? "far" : "up" }), 17, 15 + d),
    front,
  ]);
});

/** Cuộn len 'p' có sợi 'w'. */
function yarn(x: number, squash: number): Part {
  const g = layer();
  put(g, ellipse(x, 35 + squash * 0.5, 4.2 + squash * 0.4, 3.6 - squash * 0.5), "p");
  put(g, [[x - 2, 34], [x - 1, 35], [x, 36], [x + 1, 37], [x - 1, 33], [x + 1, 34], [x + 2, 35]], "w", true);
  put(g, stroke([[x + 3, 38], [x + 6, 38]], 1), "p");
  return whole(g);
}
const PLAY: [Point, number, number][] = [
  [[30, 27], 37, 0],
  [[33, 29], 37, 0],
  [[35, 33], 37, 1],
  [[34, 34], 38, 0],
  [[31, 30], 39, 0],
  [[29, 28], 38, 0],
];
const play = PLAY.map(([paw, bx, sq], i) => sitFrame({ paw, ears: i < 2 ? "up" : "far", eyes: i === 2 ? "happy" : "open", tip: i % 2 }, [yarn(bx, sq)]));

/** Vươn vai: chổng mông, duỗi chân trước; `k` 0..2 là mức cúi. */
function bow(k: number, face: Face): Frame {
  const g = layer();
  put(g, ellipse(15, 24 + k * 0.5, 8, 6.5), "b");
  put(g, ellipse(25, 27 + k * 2, 8.5, 6), "b");
  shade(g);
  put(g, ellipse(28, 31 + k * 2, 5, 2), "a", true);
  return compose(W, H, [
    leg(true, [16, 28], [17, FLOOR]),
    leg(true, [29, 30 + k], [33 + k * 3, FLOOR]),
    tail(sTail(9, 20 - k, 1, 2, 1)),
    whole(g),
    leg(false, [12, 28], [12, FLOOR]),
    leg(false, [26, 31 + k], [31 + k * 4, FLOOR]),
    part(head(face), 18 + k, 3 + k * 6),
  ]);
}
const stretch = [
  stand({}),
  bow(1, {}),
  bow(2, { eyes: "blink" }),
  bow(2, { eyes: "blink" }),
  bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }),
  bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }),
  bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }),
  bow(1, { eyes: "blink" }),
  stand({ eyes: "blink" }),
  stand({}),
];

/** Quả bóng cuộn tròn 22x22: thân, tai, chân và đuôi gom lại; xoay 90° mỗi frame. */
const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11.5, 10, 10), "b");
  put(g, polygon([[9, 3], [11, -1], [15, 2]]), "b");
  put(g, polygon([[15, 3], [20, 1], [19.5, 7]]), "b");
  put(g, polygon([[10.5, 2.5], [11.3, 0.8], [13.5, 2.5]]), "p");
  put(g, polygon([[16.5, 4], [19, 2.6], [18.8, 5.5]]), "p");
  put(g, [[5, 5], [5, 6], [4, 8], [4, 9]], "s");
  put(g, ellipse(14, 12.5, 4, 2.8), "a");
  stamp(g, ["o...o", ".o.o.", "o...o"], 9, 8);
  put(g, [[13, 12], [14, 12]], "p");
  put(g, stroke([[3, 13], [5, 17], [10, 19.5], [15, 19]], 2), "s");
  put(g, ellipse(16, 18.5, 1.8, 1.4), "a");
  put(g, ellipse(8, 15.5, 2.2, 1.6), "a");
  put(g, ellipse(12.5, 16.5, 2.2, 1.6), "a");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

/** Chân bám tường: bàn chân dựng đứng áp vào cột cuối của lưới. */
function wallLeg(far: boolean, hip: Point, y: number): Part {
  const g = layer();
  put(g, stroke([hip, [44, y]], 4), "b");
  put(g, ellipse(45, y + 0.5, 1.8, 2.6), "b");
  shade(g);
  if (far) for (const row of g) row.forEach((c, x) => c !== "." && (row[x] = c === "l" ? "b" : "s"));
  return whole(g);
}

/**
 * Leo tường phải: thân dựng đứng, bụng áp tường, 4 chân bám mép phải.
 * Cặp chéo (trước-gần + sau-xa) và (trước-xa + sau-gần) thay nhau vươn lên.
 */
const REACH = [-4, -3, -1, 0, 0, -2];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const a = REACH[f];
  const c = REACH[(f + 3) % 6];
  const by = f % 3 === 1 ? -1 : 0;
  const g = layer();
  put(g, ellipse(37, 26 + by, 7, 10, 2.3), "b");
  shade(g);
  put(g, ellipse(41.5, 27 + by, 2.5, 7), "a", true);
  return compose(W, H, [
    wallLeg(true, [39, 19 + by], 14 + c),
    wallLeg(true, [39, 32 + by], 35 + a),
    tail([[34, 32 + by], [31, 35], [28 + [0, 1, 2, 1, 0, -1][f], 36]]),
    whole(g),
    part(head({ ears: f === 2 ? "near" : "up" }), 20, 1 + by),
    wallLeg(false, [41, 20 + by], 16 + a),
    wallLeg(false, [41, 33 + by], 36 + c),
  ]);
});

const cat: PetSpriteSet = {
  kind: "cat",
  name: "Mèo",
  width: W,
  height: H,
  defaultColors: { body: "#f4a261", accent: "#fff1e0" },
  animations: {
    idle: { frames: idle, fps: 5, loop: true },
    walk: { frames: walk, fps: 11, loop: true },
    run: { frames: run, fps: 14, loop: true },
    sit: { frames: sit, fps: 4, loop: true },
    sleep: { frames: sleep, fps: 1.2, loop: true },
    fall: { frames: fall, fps: 8, loop: true },
    drag: { frames: drag, fps: 6, loop: true },
    lie: { frames: lie, fps: 2, loop: true },
    eat: { frames: eat, fps: 4, loop: true },
    play: { frames: play, fps: 7, loop: true },
    stretch: { frames: stretch, fps: 5, loop: false },
    dizzy: { frames: dizzy, fps: 4, loop: true },
    tumble: { frames: tumble, fps: 12, loop: true },
    climb: { frames: climb, fps: 8, loop: true },
  },
};
export default cat;
