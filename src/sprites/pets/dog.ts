import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "flop" | "perk" | "back" | "flap";
type Mouth = "w" | "tongue" | "chew" | "open" | "yawn";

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
};
// Tai cụp hình giọt nước (toạ độ theo đầu): tai gần đè lên mặt, tai xa nấp sau đầu.
const EARS: Record<Ears, [Point[], Point[]]> = {
  flop: [[[1, 1], [6, 0], [5, 6], [3, 13], [-2, 12], [-3, 6]], [[18, 1], [23, 1], [27, 6], [26, 12], [23, 9]]],
  perk: [[[1, 1], [6, 0], [4, 5], [-1, 8], [-4, 6], [-3, 2]], [[18, 1], [23, 0], [27, 3], [27, 8], [24, 6]]],
  back: [[[1, 1], [6, 0], [3, 5], [-4, 7], [-5, 3]], [[18, 1], [23, 1], [23, 5], [19, 4]]],
  flap: [[[1, 1], [6, 0], [4, -4], [0, -5]], [[18, 1], [23, 1], [27, 6], [26, 12], [23, 9]]],
};

interface Face {
  eyes?: Eyes;
  ears?: Ears;
  mouth?: Mouth;
}

/** Tô tông tối cho tai: b → s, l → b. */
function darken(g: Grid): Grid {
  for (const row of g) row.forEach((c, x) => (row[x] = c === "l" ? "b" : c === "b" ? "s" : c));
  return g;
}

/** Đầu cún 26x20 nghiêng 3/4: tai xa, mặt, tai gần (mỗi phần một lớp có viền). */
function head({ eyes = "open", ears = "flop", mouth = "w" }: Face, hx: number, hy: number): Part[] {
  const [near, far] = EARS[ears];
  const earPart = (pts: Point[]) => part(darken(shade(put(grid(34, 30), polygon(pts.map(([x, y]) => [x + 6, y + 6] as Point)), "b"))), hx - 6, hy - 6);
  const g = grid(26, 20);
  put(g, ellipse(13, 10.5, 11.8, 9.2, 2.2), "b");
  put(g, [[0, 12], [0, 14], [1, 15], [24, 13], [25, 14], [24, 16], [11, 19], [15, 19]], "b");
  shade(g);
  put(g, ellipse(16.5, 14.6, 5.6, 3.7), "a", true);
  put(g, [[6, 5], [7, 5], [16, 5], [17, 5]], "a", true);
  put(g, [[3, 13], [4, 13], [5, 13], [21, 13], [22, 13]], "p");
  put(g, [[16, 12], [17, 12], [18, 12], [17, 13]], "e");
  put(g, [[16, 12]], "w");
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, mx, my);
  stamp(g, EYE[eyes], 6, 6);
  stamp(g, EYE[eyes], 15, 6);
  return [earPart(far), part(g, hx, hy), earPart(near)];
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
const run = RUN.map(([bx, by, bw, bh, feet], f) => pose({ bx, by, bw, bh, feet, ears: "back", mouth: "tongue", wag: f % 2 ? -1 : 1 }));

/** Thân ngồi dựng chéo: đùi sau tròn phía sau, lưng xiên lên đầu, ngực accent ưỡn ra trước. */
function sitBody(dx: number, breath: number): Part {
  const g = layer();
  put(g, ellipse(13 + dx, 31.5, 8, 7), "b");
  put(g, ellipse(18 + dx, 25.5 - breath, 6.5, 8.5), "b");
  put(g, ellipse(24 + dx, 22.5 - breath, 6.2 + breath * 0.3, 9.5), "b");
  shade(g);
  put(g, ellipse(27.5 + dx, 25.5 - breath, 3.6 + breath * 0.3, 7.5), "a", true);
  // Cung bóng tách đùi sau khỏi thân.
  put(g, ellipse(13 + dx, 31.5, 6.6, 6).filter(([x, y]) => x > 10 + dx && y < 36 && Math.hypot((x + 0.5 - 13 - dx) / 6.6, (y + 0.5 - 31.5) / 6) > 0.8), "s", true);
  return whole(g);
}

interface Sit extends Face {
  wag?: number;
  sway?: number;
  /** Nhịp thở: ngực nhô lên 1px, đầu nhích theo. */
  breath?: number;
  paw?: Point;
}
function sitFrame({ wag = 0, sway = 0, breath = 0, paw, ...face }: Sit, extra: Part[] = []): Frame {
  return compose(W, H, [
    tail([[8, 34], [4, 33], [2 + wag, 29 - Math.abs(wag) + (wag < 0 ? 3 : 0)]]),
    leg(true, [29 + sway, 28], [29 + sway, FLOOR]),
    sitBody(sway, breath),
    whole(put(layer(), ellipse(20 + sway, 37.6, 3.6, 1.4), "a")),
    leg(false, [25 + sway, 28], paw ?? [25 + sway, FLOOR]),
    ...extra,
    ...head(face, 17 + sway * 2, 2 - breath),
  ]);
}

const SIT: Sit[] = [
  { mouth: "tongue" }, { mouth: "tongue", breath: 1 }, { mouth: "tongue", eyes: "happy" }, { mouth: "tongue", eyes: "happy", breath: 1 },
  {}, { breath: 1 }, { eyes: "blink" }, { breath: 1 }, { ears: "perk" }, { ears: "perk", breath: 1 }, { mouth: "tongue", eyes: "happy" }, { mouth: "tongue", breath: 1 },
];
const sit = SIT.map((s, i) => sitFrame({ ...s, wag: [0, 2, 3, 2, 0, -2][i % 6] }));

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ sway: s, eyes: "dizzy", mouth: "tongue", ears: i % 2 ? "flap" : "flop" }));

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
    ...head({ ears: f === 2 ? "perk" : "flop", mouth: f % 3 ? "w" : "tongue" }, 21, 1 + by),
    wallLeg(false, [41, 20 + by], 16 + a),
    wallLeg(false, [41, 33 + by], 36 + c),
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
  },
};
export default dog;
