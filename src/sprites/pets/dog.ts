import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "flop" | "perk" | "back" | "flap";
type Mouth = "w" | "tongue" | "chew" | "open" | "yawn" | "gape";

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
  w: [15, 14, ["..o..", "o.o.o", ".o.o."]],
  tongue: [15, 14, ["..o..", "o.o.o", ".opp.", ".opp.", "..oo."]],
  chew: [15, 14, ["..o..", ".o.o."]],
  open: [15, 14, ["..o..", ".ooo.", "opppo", ".ooo."]],
  yawn: [14, 14, [".oooo.", "oppppo", "oppppo", ".oooo."]],
  gape: [13, 13, [".oooooo.", "oppppppo", "oppppppo", "oppppppo", ".oppppo.", "..oooo.."]],
};
// Tai cụp hình giọt nước (toạ độ theo đầu): tai gần đè lên mặt, tai xa nấp sau đầu.
const EARS: Record<Ears, [Point[], Point[]]> = {
  flop: [[[1, 1], [6, 0], [5, 6], [3, 13], [-2, 12], [-3, 6]], [[18, 1], [23, 1], [27, 6], [26, 12], [23, 9]]],
  perk: [[[1, 1], [6, 0], [4, 5], [-1, 8], [-4, 6], [-3, 2]], [[18, 1], [23, 0], [27, 3], [27, 8], [24, 6]]],
  back: [[[1, 1], [6, 0], [3, 5], [-4, 7], [-5, 3]], [[18, 1], [23, 1], [23, 5], [19, 4]]],
  flap: [[[0, 6], [8, 3], [6, -4], [1, -5], [-1, 0]], [[18, 1], [23, 1], [27, 6], [26, 12], [23, 9]]],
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

// Tai đầu nghiêng: chỉ một tai gần, tai xa ló nhẹ sau đầu.
const SIDE_EARS: Record<Ears, [Point[], Point[]]> = {
  flop: [[[5, 1], [11, 1], [11, 7], [8, 13], [3, 12], [2, 6]], [[13, 2], [17, 0], [18, 5], [14, 5]]],
  perk: [[[5, 2], [11, 2], [10, -3], [6, -4]], [[13, 2], [17, 0], [18, 5], [14, 5]]],
  back: [[[5, 2], [11, 3], [3, 8], [-4, 7], [-4, 3]], [[13, 3], [13, 3], [13, 3]]],
  flap: [[[5, 6], [11, 3], [9, -4], [4, -5], [2, 0]], [[13, 2], [17, 0], [18, 5], [14, 5]]],
};

/** Đầu cún nghiêng profile: mõm chìa phải, 1 mắt, 1 tai gần. */
function sideHead({ eyes = "open", ears = "flop", mouth = "w" }: Face, hx: number, hy: number): Part[] {
  const [near, far] = SIDE_EARS[ears];
  const earGrid = (pts: Point[]) => darken(shade(put(grid(38, 30), polygon(pts.map(([x, y]) => [x + 6, y + 6] as Point)), "b")));
  const earPart = (g: Grid) => part(g, hx - 6, hy - 6);
  const g = grid(26, 20);
  put(g, ellipse(11, 10.5, 10.4, 9, 2.2), "b");
  put(g, ellipse(19.5, 13.6, 6, 4.4, 2), "b");
  put(g, [[0, 13], [0, 14], [1, 15], [10, 19], [14, 19]], "b");
  shade(g);
  put(g, ellipse(20, 15, 4.6, 3), "a", true);
  put(g, [[23, 10], [24, 10], [25, 10], [23, 11], [24, 11], [25, 11], [24, 12]], "e");
  put(g, [[23, 10]], "w");
  stamp(g, mouth === "tongue" ? ["o.", ".o", ".pp", ".pp"] : ["o.o", ".o."], 17, 15);
  stamp(g, EYE[eyes], 12, 5);
  return [earPart(earGrid(far)), part(g, hx, hy), earPart(earGrid(near))];
}

/** Tô tông tối cho tai: b → s, l → b. */
function darken(g: Grid): Grid {
  for (const row of g) row.forEach((c, x) => (row[x] = c === "l" ? "b" : c === "b" ? "s" : c));
  return g;
}

/** Đầu cún 26x20 nghiêng 3/4: tai xa, mặt, tai gần (mỗi phần một lớp có viền). */
function head({ eyes = "open", ears = "flop", mouth = "w", front = false, side = false }: Face, hx: number, hy: number): Part[] {
  if (side) return sideHead({ eyes, ears, mouth }, hx, hy);
  const [near, far] = EARS[ears];
  const earGrid = (pts: Point[]) => darken(shade(put(grid(38, 30), polygon(pts.map(([x, y]) => [x + 6, y + 6] as Point)), "b")));
  const earPart = (g: Grid) => part(g, hx - 6, hy - 6);
  const g = grid(26, 20);
  put(g, ellipse(13, 10.5, 11.8, 9.2, 2.2), "b");
  put(g, [[0, 12], [0, 14], [1, 15], [24, 13], [25, 14], [24, 16], [11, 19], [15, 19]], "b");
  shade(g);
  // Nhìn thẳng: soi nửa trái sang phải, mõm/mũi/miệng cân giữa, hai tai cụp đối xứng hai bên.
  if (front) {
    for (const row of g) for (let x = 0; x < 13; x++) row[25 - x] = row[x];
    put(g, ellipse(13, 14.8, 5.4, 3.7), "a", true);
    put(g, [[6, 5], [7, 5], [18, 5], [19, 5]], "a", true);
    put(g, [[3, 13], [4, 13], [5, 13], [20, 13], [21, 13], [22, 13]], "p");
    put(g, [[11, 12], [12, 12], [13, 12], [14, 12], [12, 13], [13, 13]], "e");
    put(g, [[12, 12]], "w");
  } else {
    put(g, ellipse(16.5, 14.6, 5.6, 3.7), "a", true);
    put(g, [[6, 5], [7, 5], [16, 5], [17, 5]], "a", true);
    put(g, [[3, 13], [4, 13], [5, 13], [21, 13], [22, 13]], "p");
    put(g, [[16, 12], [17, 12], [18, 12], [17, 13]], "e");
    put(g, [[16, 12]], "w");
  }
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, front ? Math.round(12.5 - m[0].length / 2) : mx, my);
  stamp(g, EYE[eyes], 6, 6);
  stamp(g, EYE[eyes], 15, 6);
  const nearEar = earGrid(near);
  const farEar = front ? nearEar.map((r) => [...r].reverse()) : earGrid(far);
  return front ? [part(g, hx, hy), earPart(nearEar), earPart(farEar)] : [earPart(farEar), part(g, hx, hy), earPart(nearEar)];
}

const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);

/** Chân mập dày 4px, bàn chân tròn màu accent; chân xa tối hơn. */
function leg(far: boolean, hip: Point, foot: Point): Part {
  const g = layer();
  put(g, stroke([hip, [foot[0], foot[1] - 1]], 4), "b");
  shade(g);
  put(g, ellipse(foot[0] + 0.8, foot[1] + 0.2, 3, 1.7), "a");
  if (far) darken(g);
  return whole(g);
}

/** Đuôi ngắn cong lên, thon dần về chóp; cùng màu lông để không bị nhìn nhầm thành bàn chân. */
function tail(pts: Point[]): Part {
  const g = layer();
  put(g, stroke(pts.slice(0, 2), 4), "b");
  put(g, stroke(pts.slice(1), 2), "b");
  shade(g);
  return whole(g);
}
/** Đuôi vẫy: w là góc lệch chóp đuôi (-3..3). */
const wagTail = (bx: number, by: number, w: number): Point[] => [[bx + 3, by + 4], [bx - 1, by + 1], [bx - 2 + w, by - 5]];

function body(bx: number, by: number, bw: number, bh: number): Part {
  const g = layer();
  put(g, ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 2.3), "b");
  shade(g);
  put(g, ellipse(bx + bw * 0.78, by + bh * 0.75, bw * 0.24, bh * 0.45), "a", true);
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
  wag: number;
}

function pose({ bx, by, bw = 22, bh = 13, hx, hy, feet = [[0, 0], [0, 0], [0, 0], [0, 0]], wag, ...face }: Pose): Frame {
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
    tail(wagTail(bx, by, wag)),
    body(bx, by, bw, bh),
    legs[2],
    legs[3],
    ...head(face, hx ?? bx + bw - 10, Math.max(1, hy ?? by - 18)),
  ]);
}

interface Stand extends Face {
  bob?: number;
  hdx?: number;
  hdy?: number;
  wag?: number;
  feet?: [number, number][];
}
function stand({ bob = 0, hdx = 0, hdy = 0, wag = 0, feet, ...face }: Stand): Frame {
  const by = 20 + bob;
  return pose({ bx: 8, by, hx: 20 + hdx, hy: 2 + bob + hdy, feet, wag, ...face });
}

const STEP: [number, number][] = [[3, 0], [2, 0], [0, 0], [-1, 0], [-3, 0], [-2, 1], [1, 2], [3, 1]];
const BOB = [0, -1, -2, -1, 0, -1, -2, -1];
const walk = Array.from({ length: 8 }, (_, f) =>
  stand({
    feet: [4, 6, 0, 2].map((ph) => STEP[(f - ph + 8) % 8]),
    bob: BOB[f],
    hdy: BOB[(f + 7) % 8] - BOB[f],
    wag: [2, 0, -2, 0][f % 4],
    ears: f % 4 === 2 ? "perk" : "flop",
    side: true,
  }),
);

// Idle: thở hổn hển thè lưỡi, đuôi vẫy lia lịa, chớp mắt, vẩy tai, nghiêng đầu.
const IDLE: Stand[] = [
  { mouth: "tongue" }, { mouth: "tongue", bob: 1 }, { mouth: "tongue" }, { mouth: "tongue", bob: 1 },
  {}, {}, { eyes: "blink" }, {}, { ears: "flap" }, { ears: "flap" }, {},
  { hdx: 1, hdy: 1, ears: "perk" }, { hdx: 1, hdy: 1, ears: "perk" }, { hdx: 1, hdy: 1, ears: "perk", eyes: "blink" }, {},
  { mouth: "tongue", eyes: "happy" }, { mouth: "tongue", eyes: "happy", bob: 1 }, { mouth: "tongue", eyes: "happy" }, { mouth: "tongue", eyes: "happy", bob: 1 },
];
const idle = IDLE.map((s, i) => stand({ ...s, wag: i % 2 ? -3 : 3 }));

const RUN: [number, number, number, number, [number, number][]][] = [
  [5, 20, 27, 11, [[-7, 3], [7, 3], [-8, 3], [8, 2]]],
  [6, 20, 25, 12, [[-5, 4], [4, 1], [-6, 4], [3, 0]]],
  [9, 19, 19, 15, [[1, 4], [-2, 0], [0, 4], [-3, 0]]],
  [9, 20, 19, 15, [[3, 0], [-4, 3], [4, 0], [-5, 3]]],
  [7, 20, 22, 13, [[-1, 0], [0, 4], [-2, 0], [1, 4]]],
  [5, 19, 26, 12, [[-6, 1], [6, 4], [-7, 2], [7, 3]]],
];
const run = RUN.map(([bx, by, bw, bh, feet], f) => pose({ bx, by, bw, bh, feet, ears: "back", mouth: "tongue", side: true, wag: f % 2 ? -1 : 1 }));

/** Soi nửa trái lưới sang nửa phải (dáng ngồi chính diện). */
function symmetric(g: Grid): Grid {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}
/** Lật ngang một part phủ cả lưới. */
const flipPart = (p: Part): Part => ({ ...p, px: p.px.map((r) => [...r].reverse().join("")) });

/** Ngồi chính diện: hai đùi sau tròn hai bên có bàn chân accent ló ở đáy; thân giữa, ngực accent; thở = vai bè ra 1px. */
function sitBody(breath: number): Part[] {
  const thighs = layer();
  put(thighs, ellipse(14.5, 31.5, 7, 6.5), "b");
  shade(thighs);
  put(thighs, ellipse(12, 37.2, 3.6, 1.7), "a");
  const g = layer();
  put(g, ellipse(24, 27.5, 9 + breath * 0.6, 10.5, 2.2), "b");
  shade(g);
  put(g, ellipse(24, 26, 4.5, 7), "a", true);
  return [whole(symmetric(thighs)), whole(symmetric(g))];
}

interface Sit extends Face {
  wag?: number;
  /** Chỉ đầu lắc ngang (dizzy). */
  sway?: number;
  /** Nhịp thở: vai bè thêm 1px; đầu và đáy đứng yên. */
  breath?: number;
  /** Bàn chân trước bên phải (người xem): điểm cuối (mặc định chạm đất). */
  paw?: Point;
  /** Chân giơ vẽ đè lên đầu (liếm chân). */
  pawOver?: boolean;
  /** Đầu hạ xuống (liếm chân). */
  hdy?: number;
}
function sitFrame({ wag = 0, sway = 0, breath = 0, paw, pawOver = false, hdy = 0, ...face }: Sit, extra: Part[] = [], over: Part[] = []): Frame {
  const left = leg(false, [20, 28], [19, FLOOR]);
  const right = paw ? leg(false, [27, 28], paw) : flipPart(left);
  return compose(W, H, [
    tail([[18, 34], [9, 36], [4, 33 - wag]]),
    ...sitBody(breath),
    left,
    ...(pawOver ? [] : [right]),
    ...extra,
    ...head({ front: true, ...face }, 11 + sway, 2 + hdy),
    ...(pawOver ? [right] : []),
    ...over,
  ]);
}

const SIT: Sit[] = [
  { mouth: "tongue" }, { mouth: "tongue" }, { mouth: "tongue", breath: 1 }, { mouth: "tongue", breath: 1 }, { mouth: "tongue", wag: 2 }, { mouth: "tongue" },
  {}, {}, { breath: 1 }, { breath: 1, eyes: "blink" }, {}, { wag: 2 }, { mouth: "tongue", eyes: "happy" }, { mouth: "tongue", eyes: "happy", breath: 1 },
];
const sit = SIT.map((s) => sitFrame(s));

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ sway: s, eyes: "dizzy", mouth: "tongue", ears: i % 2 ? "perk" : "flop" }));

/** Cuộn tròn ngủ: lưng cong tròn, đùi sau phía trái, mõm gối lên đuôi quấn trước; lưng phồng xẹp theo nhịp thở. */
const sleep = [0, 1, 2, 1].map((b) => {
  const g = layer();
  put(g, ellipse(20, 30.5 - b * 0.4, 16, 7.8 + b * 0.4, 2.1), "b");
  put(g, ellipse(11, 30.5 - b * 0.4, 8, 7.8 + b * 0.4), "b");
  shade(g);
  put(g, ellipse(11, 31, 6.3, 6).filter(([x, y]) => x > 9 && y < 36 && Math.hypot((x + 0.5 - 11) / 6.3, (y + 0.5 - 31) / 6) > 0.8), "s", true);
  return compose(W, H, [
    whole(g),
    ...head({ eyes: "sleep", mouth: "chew", ears: b === 2 ? "perk" : "flop" }, 21, 18 - (b > 0 ? 1 : 0)),
    tail([[5, 33], [8, 37], [28, 37], [34, 36 - (b === 2 ? 1 : 0)]]),
  ]);
});

/** Nằm sấp kiểu bánh mì: thân dài tròn, hai chân trước duỗi ra trước, cằm gác lên bàn chân; lưng phập phồng. */
function lying(b: number, face: Face, extra: Part[] = [], dy = 0, wag = 0): Frame {
  const g = layer();
  put(g, ellipse(18, 31 - b * 0.3, 16, 7 + b * 0.3, 2.4), "b");
  put(g, ellipse(10, 30.5 - b * 0.3, 7.5, 7.8 + b * 0.3), "b");
  shade(g);
  put(g, ellipse(10, 31, 6, 6).filter(([x, y]) => x > 8 && y < 36 && Math.hypot((x + 0.5 - 10) / 6, (y + 0.5 - 31) / 6) > 0.8), "s", true);
  put(g, ellipse(24, 37.6, 8, 1.4), "a", true);
  return compose(W, H, [
    tail([[4, 34], [1, 35], [1 + wag, 31 - wag]]),
    leg(true, [28, 34], [40, 35]),
    whole(g),
    whole(put(layer(), ellipse(15, 37.6, 3.6, 1.4), "a")),
    ...head(face, 19, 14 + dy),
    leg(false, [27, 36], [42, 37]),
    ...extra,
  ]);
}
const LIE: [number, Ears, number][] = [[0, "flop", 0], [1, "flop", 0], [2, "flop", 2], [1, "flop", 0], [0, "perk", 0], [1, "flop", 0], [2, "flop", 0], [1, "flop", 2]];
const lie = LIE.map(([b, ears, wag]) => lying(b, { eyes: "sleep", mouth: "chew", ears }, [], 0, wag));

/** Xương 'w' nằm giữa hai bàn chân. */
function bone(dx: number): Part {
  const g = layer();
  put(g, stroke([[29 + dx, 36], [39 + dx, 36]], 2), "w");
  for (const [x, y] of [[28, 35], [28, 37], [40, 35], [40, 37]] as Point[]) put(g, ellipse(x + dx + 0.5, y + 0.5, 1.6, 1.4), "w");
  return whole(g);
}
const eat = [0, 1, 0, 1, 0, 0].map((d, i) => lying(1, { eyes: "happy", mouth: d ? "chew" : "w", ears: i === 4 ? "flap" : "flop" }, [bone(d)], d));

/** Hạ ngực chổng mông (kiểu chó); `k` 0..2 là mức cúi. */
function bow(k: number, face: Face, wag: number, extra: Part[] = [], hx = 18 + k): Frame {
  const g = layer();
  put(g, ellipse(15, 24 + k * 0.5, 8, 6.5), "b");
  put(g, ellipse(25, 27 + k * 2, 8.5, 6), "b");
  shade(g);
  put(g, ellipse(28, 31 + k * 2, 5, 2), "a", true);
  return compose(W, H, [
    leg(true, [16, 28], [17, FLOOR]),
    leg(true, [29, 30 + k], [33 + k * 3, FLOOR]),
    tail([[10, 22 - k], [6, 18 - k], [6 + wag, 12 - k]]),
    whole(g),
    leg(false, [12, 28], [12, FLOOR]),
    leg(false, [26, 31 + k], [31 + k * 4, FLOOR]),
    ...head(face, hx, 4 + k * 6),
    ...extra,
  ]);
}
const stretch = [
  stand({}),
  bow(1, {}, 0),
  bow(2, { eyes: "blink" }, 0),
  bow(2, { eyes: "blink" }, 0),
  bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }, 0),
  bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }, 0),
  bow(1, { eyes: "blink" }, 0),
  stand({ eyes: "blink" }),
  stand({}),
];

/** Bóng 'y' có sọc 'w', nảy trước mặt. */
function ball(y: number, squash: number): Part {
  const g = layer();
  put(g, ellipse(43.5, y, 3.8 + squash * 0.5, 3.8 - squash * 0.8), "y");
  put(g, stroke([[42, Math.round(y) - 1], [46, Math.round(y) + 1]], 1), "w", true);
  return whole(g);
}
const play = ([[35.5, 1], [31, 0], [27, 0], [31, 0], [35.5, 1], [35.5, 1]] as [number, number][]).map(([y, sq], i) =>
  bow(1, { eyes: i === 2 ? "happy" : "open", mouth: "tongue", ears: i % 3 === 1 ? "perk" : "flop" }, i % 2 ? -3 : 3, [ball(y, sq)], 16),
);

const fall = [0, 1].map((k) =>
  compose(W, H, [
    leg(true, [16, 29], [9 - k, 33]),
    leg(true, [26, 29], [35 + k, 32]),
    tail([[11, 24], [7, 20], [7 + k, 14]]),
    body(8, 20, 22, 13),
    leg(false, [13, 30], [6 + k, 36]),
    leg(false, [23, 30], [31 - k, 36]),
    ...head({ eyes: "wide", mouth: "open", ears: k ? "flap" : "perk" }, 20, 2),
  ]),
);

const drag = ([[0, "lid"], [1, "lid"], [0, "lid"], [-1, "lid"], [0, "blink"], [1, "lid"], [0, "lid"], [-1, "lid"]] as [number, Eyes][]).map(([d, eyes]) => {
  const g = layer();
  put(g, ellipse(24, 29.5, 7.5, 8.5, 2.2), "b");
  shade(g);
  put(g, ellipse(24, 30.5, 4.2, 5.8), "a", true);
  return compose(W, H, [
    tail([[29, 34], [33, 35], [35 - d, 38]]),
    whole(g),
    leg(false, [20, 34], [19 + d, FLOOR]),
    leg(false, [28, 34], [28 + d, FLOOR]),
    leg(false, [17, 23], [15 + d, 30]),
    leg(false, [31, 23], [32 + d, 30]),
    ...head({ eyes, mouth: "w", ears: d ? "flop" : "back" }, 11, 1),
  ]);
});

/** Quả bóng cuộn tròn 22x22 có tai cụp, xoay 90° mỗi frame. */
const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11.5, 10, 10), "b");
  put(g, ellipse(14, 12.5, 4, 2.8), "a");
  stamp(g, ["o...o", ".o.o.", "o...o"], 9, 8);
  put(g, [[14, 11], [15, 11], [14, 12]], "e");
  put(g, polygon([[5, 2], [11, 2], [8, 9], [4, 8]]), "s");
  put(g, stroke([[3, 13], [5, 17], [10, 19.5]], 2), "s");
  put(g, ellipse(8, 15.5, 2.2, 1.6), "a");
  put(g, ellipse(13, 17, 2.2, 1.6), "a");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

/** Chân bám tường: bàn chân accent dựng đứng áp vào cột cuối của lưới. */
function wallLeg(far: boolean, hip: Point, y: number): Part {
  const g = layer();
  put(g, stroke([hip, [44, y]], 4), "b");
  shade(g);
  put(g, ellipse(45, y + 0.5, 1.8, 2.6), "a");
  if (far) darken(g);
  return whole(g);
}

/** Leo tường phải: thân dựng đứng, bụng áp tường; cặp chân chéo thay nhau vươn lên. */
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
    tail([[34, 32 + by], [31, 35], [29 + [0, 1, 2, 1, 0, -1][f], 37]]),
    whole(g),
    ...head({ ears: f === 2 ? "perk" : "flop", mouth: f % 3 ? "w" : "tongue" }, 21, 3 + by),
    wallLeg(false, [41, 20 + by], 16 + a),
    wallLeg(false, [41, 33 + by], 36 + c),
  ]);
});

// Ngáp khi ngồi: hé miệng → há to, nhắm mắt, tai cụp ra sau → khép lại.
const yawn = ([
  {},
  { eyes: "blink", mouth: "yawn" },
  { eyes: "sleep", mouth: "gape", ears: "back", breath: 1 },
  { eyes: "sleep", mouth: "gape", ears: "back", breath: 1 },
  { eyes: "blink", mouth: "chew" },
  {},
] as Sit[]).map((s) => sitFrame(s));

/** Liếm chân: đầu hơi cúi, chân trước phải giơ sát mõm (vẽ đè lên đầu), lưỡi 'p' thè xuống liếm. */
function groomFrame(lift: number, lick: boolean, eyes: Eyes): Frame {
  const tongue = layer();
  put(tongue, [[22, 22], [23, 22], [22, 23], [23, 23]], "p");
  return sitFrame({ eyes, mouth: lick ? "tongue" : "w", hdy: 2, paw: [26, 24 - lift], pawOver: true }, [], lick ? [whole(tongue)] : []);
}
const groom = [groomFrame(0, false, "happy"), groomFrame(1, true, "happy"), groomFrame(0, true, "sleep"), groomFrame(1, false, "happy")];

/** Đào đất: mông chổng cao, ngực hạ, đầu cúi sát đất; hai chân trước cào xen kẽ, đuôi vẫy. */
const DIG: [Point, Point, number][] = [
  [[37, FLOOR], [30, FLOOR - 3], 3],
  [[33, FLOOR - 2], [34, FLOOR - 1], 0],
  [[30, FLOOR - 3], [37, FLOOR], -3],
  [[34, FLOOR - 1], [33, FLOOR - 2], 0],
];
const dig = DIG.map(([near, far, wag], f) => {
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
    ...head({ eyes: f % 2 ? "happy" : "open", mouth: "w", ears: "flop" }, 21, 14 + (f % 2)),
    leg(false, [27, 32], near),
  ]);
});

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
    tail([[9, 30 + d], [5, 26 + d], [6, 20 + d]]),
    whole(g),
    whole(thigh),
    leg(false, [14, 35 + d], [13, FLOOR]),
    leg(false, [23, 30 + d], [23, FLOOR]),
    ...head({ eyes }, 19, 6 + d),
  ]);
}
const squat = [squatFrame(0, "open"), squatFrame(1, "lid")];

/** Sủa: đầu ngửa sát mép trên, thân hạ `sink` để cổ vươn dài thêm; `puff` phồng ngực 1px. Bàn chân giữ cột như idle. */
function callFrame(sink: number, hx: number, puff: number, face: Face): Frame {
  const by = 20 + sink;
  // Cổ và thân chung một lớp để không có viền ngăn ở chỗ nối.
  const bw = 22, bh = 13 + puff, bx = 8, byy = by - puff;
  const torso = layer();
  put(torso, ellipse(bx + bw / 2, byy + bh / 2, bw / 2, bh / 2, 2.3), "b");
  put(torso, stroke([[25, by + 4], [hx + 9, 13]], 7), "b");
  shade(torso);
  put(torso, ellipse(bx + bw * 0.78, byy + bh * 0.75, bw * 0.24, bh * 0.45), "a", true);
  return compose(W, H, [
    leg(true, [16, by + 9], [16, FLOOR]),
    leg(true, [26, by + 9], [26, FLOOR]),
    tail(wagTail(8, by, 3)),
    whole(torso),
    leg(false, [13, by + 10], [13, FLOOR]),
    leg(false, [23, by + 10], [23, FLOOR]),
    ...head(face, hx, 0),
  ]);
}
const call = [
  callFrame(0, 20, 0, { ears: "perk" }),
  callFrame(1, 21, 0, { eyes: "happy", mouth: "gape", ears: "perk" }),
  callFrame(1, 21, 1, { eyes: "happy", mouth: "gape", ears: "perk" }),
];

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  stand({ hdx: -1, hdy: -1, eyes: "blink" }),
  stand({ bob: 1, hdx: 2, hdy: 3, eyes: "blink", mouth: "open", ears: "back" }),
  stand({ hdy: 1, eyes: "blink" }),
];

/** Rình mồi: thân hạ thấp, mông nhổm lắc, mắt mở to; bàn chân giữ cột như idle. */
const pounce = [0, 1].map((k) => {
  const g = layer();
  put(g, ellipse(14, 24 - k * 0.5, 8, 6.5), "b");
  put(g, ellipse(25, 29, 8.5, 5), "b");
  shade(g);
  put(g, ellipse(28, 32, 5, 2), "a", true);
  return compose(W, H, [
    leg(true, [16, 28], [17, FLOOR]),
    leg(true, [29, 32], [33, FLOOR]),
    tail([[9, 24], [5, 21 + k * 2], [4, 16 + k * 3]]),
    whole(g),
    leg(false, [12, 28], [12, FLOOR]),
    leg(false, [27, 33], [31, FLOOR]),
    ...head({ eyes: "wide", ears: "perk" }, 21, 15),
  ]);
});

const dog: PetSpriteSet = {
  kind: "dog",
  name: "Chó",
  width: W,
  height: H,
  defaultColors: { body: "#a9703f", accent: "#fbeedc" },
  animations: {
    idle: { frames: idle, fps: 8, loop: true },
    walk: { frames: walk, fps: 11, loop: true },
    run: { frames: run, fps: 14, loop: true },
    sit: { frames: sit, fps: 5, loop: true },
    sleep: { frames: sleep, fps: 2, loop: true },
    fall: { frames: fall, fps: 8, loop: true },
    drag: { frames: drag, fps: 6, loop: true },
    lie: { frames: lie, fps: 3, loop: true },
    eat: { frames: eat, fps: 4, loop: true },
    play: { frames: play, fps: 8, loop: true },
    stretch: { frames: stretch, fps: 5, loop: false },
    dizzy: { frames: dizzy, fps: 4, loop: true },
    tumble: { frames: tumble, fps: 12, loop: true },
    climb: { frames: climb, fps: 8, loop: true },
    yawn: { frames: yawn, fps: 5, loop: false },
    groom: { frames: groom, fps: 4, loop: true },
    dig: { frames: dig, fps: 8, loop: true },
    sneeze: { frames: sneeze, fps: 4, loop: false },
    pounce: { frames: pounce, fps: 6, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
    call: { frames: call, fps: 5, loop: false },
  },
};
export default dog;
