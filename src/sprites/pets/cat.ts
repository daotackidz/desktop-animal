import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "up" | "near" | "far" | "back";
type Mouth = "w" | "chew" | "open" | "yawn" | "gape";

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
  gape: [11, 16, [".oooooo.", "oppppppo", "oppppppo", "oppppppo", ".oppppo.", "..oooo.."]],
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
  /** Mặt nhìn thẳng ra người xem (dáng ngồi). */
  front?: boolean;
  /** Mặt nghiêng hẳn sang phải, chỉ thấy 1 mắt (đi/chạy ngang). */
  side?: boolean;
}

/** Đầu nghiêng profile 28x22: mõm chìa phải, 1 mắt, 2 tai chồng nhau. */
function sideHead({ eyes = "open", ears = "up" }: Face): string[][] {
  const g = grid(28, 22);
  const back = ears === "back";
  const [t1, t2]: [Point, Point] = back ? [[2, 4], [9, 3]] : [[5, 0.5], [13, 0.5]];
  put(g, ellipse(12.5, 13.2, 11.6, 8.6, 2.3), "b");
  put(g, ellipse(21.5, 16.2, 6, 4.4, 2), "b");
  put(g, polygon([[2.5, 10], t1, [11, 6]]), "b");
  put(g, polygon([[10, 6], t2, [18, 8]]), "b");
  put(g, [[1, 15], [0, 16], [1, 17], [1, 18], [11, 21], [14, 21]], "b");
  shade(g);
  put(g, polygon([[4.5, 9], back ? [3, 5] : [5.5, 3.5], [9, 6.5]]), "p", true);
  put(g, polygon([[12, 6.5], back ? [9, 4.5] : [13, 3.5], [16, 7.5]]), "p", true);
  put(g, [[10, 6], [10, 7], [12, 5], [12, 6], [12, 7]], "s", true);
  put(g, ellipse(22, 18.2, 3.8, 2.4), "a", true);
  put(g, [[26, 14], [27, 14], [26, 15], [27, 15]], "p");
  stamp(g, EYE[eyes], 15, 9);
  stamp(g, ["o.o", ".o."], 22, 18);
  return g;
}

/** Đầu chibi 28x22 nghiêng 3/4 sang phải. */
function head({ eyes = "open", ears = "up", mouth = "w", front = false, side = false }: Face = {}): string[][] {
  if (side) return sideHead({ eyes, ears });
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
  // Nhìn thẳng: lấy nửa trái soi gương sang phải cho đầu đối xứng, rồi đặt mắt/mũi/miệng cân giữa.
  if (front) for (const row of g) for (let x = 0; x < 14; x++) row[27 - x] = row[x];
  const c = front ? 1 : 0;
  put(g, [[14 - c, 16], [15 - c, 16]], "p");
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, front ? Math.round(13.5 - m[0].length / 2) : mx, my);
  stamp(g, EYE[eyes], 6, 10);
  stamp(g, EYE[eyes], 18 - c, 10);
  return g;
}

/** Lật ngang một part phủ cả lưới (dùng cho bộ phận đối xứng trái/phải). */
const flipPart = (p: Part): Part => ({ ...p, px: p.px.map((r) => [...r].reverse().join("")) });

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
    side: true,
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
  pose({ bx, by, bw, bh, feet, ears: "back", side: true, tail: [[bx + 3, by + 4], [bx - 2, by + 3], [Math.max(2, bx - 7), by + 2 - (f % 2)]] }),
);

/** Soi nửa trái lưới sang nửa phải (dáng ngồi chính diện). */
function symmetric(g: string[][]): string[][] {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}

/** Ngồi chính diện: hai đùi sau tròn hai bên có bàn chân ló ở đáy; thân giữa, ngực accent; thở = vai bè ra 1px. */
function sitBody(breath: number): Part[] {
  const thighs = layer();
  put(thighs, ellipse(14.5, 31.5, 7, 6.5), "b");
  put(thighs, ellipse(12, 37.2, 3.6, 1.7), "b");
  shade(thighs);
  const g = layer();
  put(g, ellipse(24, 27.5, 9 + breath * 0.6, 10.5, 2.2), "b");
  shade(g);
  put(g, ellipse(24, 26, 4.5, 7), "a", true);
  return [whole(symmetric(thighs)), whole(symmetric(g))];
}

interface Sit extends Face {
  tip?: number;
  /** Chỉ đầu lắc ngang (dizzy). */
  sway?: number;
  /** Nhịp thở: vai bè thêm 1px; đầu và đáy đứng yên. */
  breath?: number;
  /** Bàn chân trước bên phải (người xem): điểm cuối (mặc định chạm đất). */
  paw?: Point;
  /** Chân giơ vẽ đè lên đầu (liếm lông). */
  pawOver?: boolean;
  /** Đầu hạ xuống (liếm lông). */
  hdy?: number;
}
function sitFrame({ tip = 0, sway = 0, breath = 0, paw, pawOver = false, hdy = 0, ...face }: Sit, extra: Part[] = [], over: Part[] = []): Frame {
  const left = leg(false, [20, 28], [19, FLOOR]);
  const right = paw ? leg(false, [27, 28], paw) : flipPart(left);
  return compose(W, H, [
    tail([[17, 35], [10, 37], [5, 37], [3 + Math.min(tip, 1), 34 - tip]]),
    ...sitBody(breath),
    left,
    ...(pawOver ? [] : [right]),
    ...extra,
    part(head({ front: true, ...face }), 10 + sway, hdy),
    ...(pawOver ? [right] : []),
    ...over,
  ]);
}

const SIT: Sit[] = [
  {}, {}, { breath: 1 }, { breath: 1 }, {}, {}, { tip: 1 }, { tip: 1 },
  {}, { breath: 1 }, { breath: 1 }, { eyes: "blink" }, {}, {}, { breath: 1 }, { breath: 1 },
];
const sit = SIT.map((s) => sitFrame(s));

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ sway: s, eyes: "dizzy", mouth: i % 2 ? "chew" : "w", ears: i % 2 ? "near" : "far" }));

/** Cuộn tròn ngủ: lưng cong tròn, đùi sau phía trái, đầu cúi gối lên đuôi quấn trước ngực; lưng phồng xẹp theo nhịp thở. */
const sleep = [0, 1, 2, 1].map((b) => {
  const g = layer();
  put(g, ellipse(20, 30.5 - b * 0.4, 16, 7.8 + b * 0.4, 2.1), "b");
  put(g, ellipse(11, 30.5 - b * 0.4, 8, 7.8 + b * 0.4), "b");
  shade(g);
  const arc = ellipse(11, 31, 6.3, 6).filter(([x, y]) => x > 9 && y < 36 && Math.hypot((x + 0.5 - 11) / 6.3, (y + 0.5 - 31) / 6) > 0.8);
  put(g, arc, "s", true);
  return compose(W, H, [
    whole(g),
    part(head({ eyes: "sleep", ears: b === 2 ? "near" : "up", mouth: "chew" }), 20, 17 - (b > 0 ? 1 : 0)),
    tail([[4, 32], [6, 37], [32, 37], [40, 35 - (b === 2 ? 1 : 0)]]),
  ]);
});

/** Nằm sấp kiểu bánh mì: thân dài tròn, hai chân trước duỗi ra trước, cằm gác lên bàn chân; lưng phập phồng. */
const LIE: [number, Ears, number][] = [[0, "up", 0], [1, "up", 0], [2, "up", 1], [1, "up", 0], [0, "near", 0], [1, "up", 0], [2, "up", 0], [1, "up", 1]];
const lie = LIE.map(([b, ears, flick]) => {
  const g = layer();
  put(g, ellipse(18, 31 - b * 0.3, 16, 7 + b * 0.3, 2.4), "b");
  put(g, ellipse(10, 30.5 - b * 0.3, 7.5, 7.8 + b * 0.3), "b");
  shade(g);
  const arc = ellipse(10, 31, 6, 6).filter(([x, y]) => x > 8 && y < 36 && Math.hypot((x + 0.5 - 10) / 6, (y + 0.5 - 31) / 6) > 0.8);
  put(g, arc, "s", true);
  put(g, ellipse(24, 37.6, 8, 1.4), "a", true);
  const paws = layer();
  put(paws, stroke([[27, 36], [43, 36]], 3), "b");
  put(paws, ellipse(44, 36.4, 2.6, 1.8), "b");
  shade(paws);
  const farPaw = layer();
  put(farPaw, stroke([[28, 34], [40, 34]], 3), "b");
  put(farPaw, ellipse(41, 34.2, 2.4, 1.6), "b");
  shade(farPaw);
  for (const row of farPaw) row.forEach((c, x) => c !== "." && (row[x] = c === "l" ? "b" : "s"));
  return compose(W, H, [
    tail([[5, 34], [3, 37], [16, 37], [20 + flick, 36 - flick]]),
    whole(farPaw),
    whole(g),
    whole(shade(put(layer(), ellipse(15, 37.4, 3.6, 1.5), "b"))),
    part(head({ eyes: "sleep", mouth: "chew", ears }), 18, 13),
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
  [[29, 30], 40, 0],
  [[32, 32], 40, 0],
  [[35, 35], 40, 1],
  [[34, 36], 41, 0],
  [[31, 33], 42, 0],
  [[29, 31], 41, 0],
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

// Ngáp khi ngồi: hé miệng → há to, nhắm mắt, tai cụp → khép lại.
const yawn = ([
  {},
  { eyes: "blink", mouth: "yawn" },
  { eyes: "sleep", mouth: "gape", ears: "back", breath: 1 },
  { eyes: "sleep", mouth: "gape", ears: "back", breath: 1 },
  { eyes: "blink", mouth: "chew" },
  {},
] as Sit[]).map((s) => sitFrame(s));

/** Liếm lông: đầu hơi cúi, chân trước phải giơ sát miệng (vẽ đè lên đầu), lưỡi 'p' thè ra liếm. */
function groomFrame(lift: number, lick: boolean, eyes: Eyes): Frame {
  const tongue = layer();
  put(tongue, [[23, 22], [24, 22], [24, 23]], "p");
  return sitFrame({ eyes, mouth: lick ? "open" : "w", hdy: 2, paw: [26, 23 - lift], pawOver: true }, [], lick ? [whole(tongue)] : []);
}
const groom = [groomFrame(0, false, "happy"), groomFrame(1, true, "happy"), groomFrame(0, true, "sleep"), groomFrame(1, false, "happy")];

/** Ngồi xổm: chân trước thẳng, mông hạ sát đất lùi ra sau, đùi sau gập tròn, đuôi dựng; bàn chân giữ cột như idle. */
function squatFrame(d: number, eyes: Eyes): Frame {
  const g = layer();
  put(g, ellipse(14, 31 + d, 8, 5.5), "b");
  put(g, ellipse(23, 26 + d, 7.5, 6.5, 2.2), "b");
  shade(g);
  put(g, ellipse(27, 29 + d, 3.5, 3.5), "a", true);
  const thigh = layer();
  put(thigh, ellipse(15, 33 + d, 5, 4.2), "b");
  shade(thigh);
  return compose(W, H, [
    leg(true, [17, 34 + d], [16, FLOOR]),
    leg(true, [26, 29 + d], [26, FLOOR]),
    tail([[9, 30 + d], [5, 27 + d], [4, 21 + d], [6, 16 + d]]),
    whole(g),
    whole(thigh),
    leg(false, [14, 35 + d], [13, FLOOR]),
    leg(false, [23, 30 + d], [23, FLOOR]),
    part(head({ eyes, ears: d ? "back" : "up" }), 18, 4 + d),
  ]);
}
const squat = [squatFrame(0, "open"), squatFrame(1, "lid")];

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  stand({ hdx: -1, hdy: -1, eyes: "blink", ears: "up" }),
  stand({ bob: 1, hdx: 2, hdy: 3, eyes: "blink", mouth: "open", ears: "back", wave: [0, 1, 2] }),
  stand({ hdy: 1, eyes: "blink" }),
];

/** Rình mồi: thân hạ thấp, mông nhổm lắc, mắt mở to, đuôi quét; bàn chân giữ cột như idle. */
const pounce = [0, 1].map((k) => {
  const g = layer();
  put(g, ellipse(14, 24 - k * 0.5, 8, 6.5), "b");
  put(g, ellipse(25, 29, 8.5, 5), "b");
  shade(g);
  put(g, ellipse(28, 32, 5, 2), "a", true);
  return compose(W, H, [
    leg(true, [16, 28], [17, FLOOR]),
    leg(true, [29, 32], [33, FLOOR]),
    tail([[9, 24], [4, 23 + k * 2], [2, 19 + k * 4]]),
    whole(g),
    leg(false, [12, 28], [12, FLOOR]),
    leg(false, [27, 33], [31, FLOOR]),
    part(head({ eyes: "wide", ears: "up" }), 19, 13),
  ]);
});

/** Đào đất: đứng, mông chổng, đầu cúi sát đất, hai chân trước cào xen kẽ, đuôi vẫy. */
const SCRAPE: [Point, Point, number][] = [
  [[37, FLOOR], [30, FLOOR - 3], 3],
  [[33, FLOOR - 2], [34, FLOOR - 1], 0],
  [[30, FLOOR - 3], [37, FLOOR], -3],
  [[34, FLOOR - 1], [33, FLOOR - 2], 0],
];
const dig = SCRAPE.map(([near, far, wag], f) => {
  const g = layer();
  put(g, ellipse(15, 21, 8, 6.5), "b");
  put(g, ellipse(25, 28, 8.5, 6), "b");
  shade(g);
  put(g, ellipse(28, 32, 5, 2), "a", true);
  return compose(W, H, [
    leg(true, [16, 25], [17, FLOOR]),
    leg(true, [29, 31], far),
    tail([[10, 19], [6, 15], [6 + wag, 9]]),
    whole(g),
    leg(false, [12, 25], [12, FLOOR]),
    part(head({ eyes: f % 2 ? "happy" : "open", ears: "up" }), 20, 14 + (f % 2)),
    leg(false, [27, 32], near),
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
    sleep: { frames: sleep, fps: 2, loop: true },
    fall: { frames: fall, fps: 8, loop: true },
    drag: { frames: drag, fps: 6, loop: true },
    lie: { frames: lie, fps: 3, loop: true },
    eat: { frames: eat, fps: 4, loop: true },
    play: { frames: play, fps: 7, loop: true },
    stretch: { frames: stretch, fps: 5, loop: false },
    dizzy: { frames: dizzy, fps: 4, loop: true },
    tumble: { frames: tumble, fps: 12, loop: true },
    climb: { frames: climb, fps: 8, loop: true },
    yawn: { frames: yawn, fps: 5, loop: false },
    groom: { frames: groom, fps: 4, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
    sneeze: { frames: sneeze, fps: 4, loop: false },
    pounce: { frames: pounce, fps: 6, loop: true },
    dig: { frames: dig, fps: 8, loop: true },
  },
};
export default cat;
