import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "dizzy";
type Ears = "up" | "flop" | "back" | "flat" | "twitch";
type Mouth = "w" | "chew" | "open";

// Mắt 5x6 nhìn nghiêng: 2 điểm sáng 'w'.
const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeeee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", ".....", "....."],
  sleep: [".....", ".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo.", "....."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o", "....."],
};
// Miệng cạnh mũi (toạ độ theo đầu).
const MOUTH: Record<Mouth, [number, number, string[]]> = {
  w: [19, 12, ["..o", ".o.", "o.."]],
  chew: [19, 12, [".o", "o."]],
  open: [18, 12, [".oo", "opo", ".oo"]],
};
// Góc nghiêng (độ, âm = ngả ra sau) của tai xa, tai gần.
const EARS: Record<Ears, [number, number]> = {
  up: [-8, -22],
  flop: [-8, -105],
  back: [-50, -62],
  flat: [-80, -88],
  twitch: [-8, -40],
};

interface Face {
  eyes?: Eyes;
  ears?: Ears;
  mouth?: Mouth;
  /** Mũi khịt: lệch mũi 1px. */
  sniff?: boolean;
}

const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);

/** Điểm trong elip xoay góc `deg` (0 = trục dài thẳng đứng). */
function tilted(cx: number, cy: number, rx: number, ry: number, deg: number): Point[] {
  const a = (deg * Math.PI) / 180;
  const r = Math.max(rx, ry) + 1;
  const out: Point[] = [];
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const u = dx * Math.cos(a) + dy * Math.sin(a);
      const v = -dx * Math.sin(a) + dy * Math.cos(a);
      if ((u / rx) ** 2 + (v / ry) ** 2 <= 1) out.push([x, y]);
    }
  return out;
}

function darken(g: Grid): Grid {
  for (const row of g) row.forEach((c, x) => (row[x] = c === "l" ? "b" : c === "b" ? "s" : c));
  return g;
}

/** Tai dài có lòng hồng, gốc tại (rx, ry), dài 15px. */
function ear(rx: number, ry: number, deg: number, far: boolean): Part {
  const a = (deg * Math.PI) / 180;
  const cx = rx + Math.sin(-a) * -7;
  const cy = ry - Math.cos(a) * 7;
  const g = layer();
  put(g, tilted(cx, cy, 2.9, 7.8, deg), "b");
  shade(g);
  if (far) darken(g);
  put(g, tilted(cx + Math.sin(-a) * 0.6, cy + Math.cos(a) * 0.8, 1.2, 5.8, deg), "p", true);
  return whole(g);
}

/** Đầu thỏ nhìn nghiêng 26x20 tại (hx, hy): tai xa, đầu, tai gần. */
function head({ eyes = "open", ears = "up", mouth = "w", sniff = false }: Face, hx: number, hy: number): Part[] {
  const [farDeg, nearDeg] = EARS[ears];
  const g = grid(26, 20);
  put(g, ellipse(11, 10.5, 9.5, 8.2), "b");
  put(g, ellipse(17.5, 12.5, 5.6, 5.2), "b");
  put(g, [[3, 16], [5, 18], [8, 19], [2, 14]], "b");
  shade(g);
  put(g, ellipse(20, 13.5, 3.4, 2.8), "a", true);
  put(g, [[15, 15], [16, 15], [17, 15]], "p");
  put(g, sniff ? [[22, 10], [22, 11], [21, 10]] : [[22, 11], [22, 12], [21, 11]], "p");
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, mx, my);
  stamp(g, EYE[eyes], 11, 5);
  return [ear(hx + 10, hy + 4, farDeg, true), part(g, hx, hy), ear(hx + 7, hy + 4, nearDeg, false)];
}

/** Bàn chân sau to nằm dọc mặt đất (hoặc theo hướng). */
function foot(x0: number, y0: number, x1: number, y1: number, far = false): Part {
  const g = layer();
  put(g, stroke([[x0, y0], [x1, y1]], 3), "b");
  shade(g);
  if (far) darken(g);
  put(g, [[x1 + 1, y1 + 1], [x1 + 2, y1 + 1]], "a", true);
  return whole(g);
}

function paw(sx: number, sy: number, fx: number, fy: number, far = false): Part {
  const g = layer();
  put(g, stroke([[sx, sy], [fx, fy]], 3), "b");
  put(g, ellipse(fx + 1, fy + 0.6, 2, 1.3), "b");
  shade(g);
  if (far) darken(g);
  return whole(g);
}

/** Đuôi bông tròn có lông xù. */
function puff(cx: number, cy: number): Part {
  const g = layer();
  put(g, ellipse(cx, cy, 3.3, 3.1), "a");
  put(g, [[Math.round(cx) - 4, Math.round(cy) - 1], [Math.round(cx) - 2, Math.round(cy) - 4], [Math.round(cx) - 3, Math.round(cy) + 2]], "a");
  put(g, [[Math.round(cx) - 1, Math.round(cy) - 1]], "w");
  return whole(g);
}

type Hind = "fold" | "push" | "tuck" | "kick";
type Front = "down" | "reach" | "tuck" | "stretch";
interface Pose extends Face {
  /** Độ nâng khỏi mặt đất (âm = lên cao). */
  dy?: number;
  /** Mức duỗi người. */
  s?: number;
  /** Đầu/ngực chúi xuống. */
  t?: number;
  squash?: number;
  hind?: Hind;
  front?: Front;
  x?: number;
}

function hop({ dy = 0, s = 0, t = 0, squash = 0, hind = "fold", front = "down", x = 0, ...face }: Pose, extra: Part[] = []): Frame {
  const g = layer();
  const hcx = 17 - s + x;
  const hcy = 30 + dy + squash;
  put(g, ellipse(hcx, hcy, 11 + s * 0.4, 8.5 - squash - s * 0.4), "b");
  put(g, ellipse(27 + s + x, 30.5 + dy + t * 0.6 + squash, 6.5, 7.5 - squash), "b");
  shade(g);
  put(g, ellipse(29.5 + s + x, 33.5 + dy + t * 0.6, 3.2, 4), "a", true);
  put(g, ellipse(hcx - 3, hcy + 2, 6.5, 5.5).filter(([px, py]) => px > hcx - 3 && py < hcy + 3 && Math.hypot((px + 0.5 - hcx + 3) / 6.5, (py + 0.5 - hcy - 2) / 5.5) > 0.8), "s", true);
  const ground = (y: number) => Math.min(37, y);
  const sy = 32 + dy + t;
  const sx = 30 + s + x;
  const fronts: Record<Front, [number, number]> = {
    down: [sx + 1, ground(sy + 5)],
    reach: [sx + 6, sy + 3],
    tuck: [sx + 2, sy + 2],
    stretch: [sx + 9, 37],
  };
  const hy = 36.5 + dy;
  const feet: Record<Hind, [number, number, number, number]> = {
    fold: [hcx - 2, ground(hy + 0.5), hcx + 7, ground(hy + 0.5)],
    push: [hcx - 4, hcy + 4, hcx - 12, ground(hcy + 7)],
    tuck: [hcx - 1, hcy + 5, hcx + 7, hcy + 6],
    kick: [hcx - 6, hcy + 3, hcx - 14, hcy + 1],
  };
  const [fx, fy] = fronts[front];
  const [a, b, c, d] = feet[hind];
  return compose(W, H, [
    paw(sx + 3, sy, fx + 3, fy, true),
    foot(a + 3, b - 1, c + 3, d - 1, true),
    whole(g),
    foot(a, b, c, d),
    puff(6.5 - s + x, 27 + dy + squash),
    paw(sx, sy, fx, fy),
    ...head(face, 21 + s + x, 13 + dy + t),
    ...extra,
  ]);
}

// Nhảy: co → bật → bay → đỉnh → hạ → chạm chân trước → nhún → đứng.
const walk = [
  hop({ squash: 1 }),
  hop({ dy: -1, s: 2, t: -1, hind: "push", front: "reach", ears: "back" }),
  hop({ dy: -3, s: 3, hind: "push", front: "reach", ears: "back" }),
  hop({ dy: -4, s: 2, t: 1, hind: "tuck", front: "reach", ears: "back" }),
  hop({ dy: -3, s: 1, t: 2, hind: "tuck", front: "down" }),
  hop({ dy: -1, s: 1, t: 2, hind: "tuck", front: "down" }),
  hop({ squash: 1, t: 1 }),
  hop({}),
];
const run = [
  hop({ squash: 1, ears: "back" }),
  hop({ dy: -2, s: 3, t: -1, hind: "push", front: "reach", ears: "back" }),
  hop({ dy: -5, s: 4, hind: "kick", front: "reach", ears: "flat" }),
  hop({ dy: -4, s: 2, t: 2, hind: "tuck", front: "down", ears: "flat" }),
  hop({ dy: -1, s: 1, t: 2, hind: "tuck", front: "down", ears: "back" }),
  hop({ squash: 1, t: 1, ears: "back" }),
];

// Idle: khịt mũi liên tục, thở, chớp mắt, cụp một tai.
const IDLE: Pose[] = [
  {}, { sniff: true }, {}, { sniff: true }, { squash: 1 }, { squash: 1 }, {}, { eyes: "blink" }, {}, { sniff: true }, {},
  { ears: "flop" }, { ears: "flop" }, { ears: "flop", sniff: true }, { ears: "flop" }, {}, { squash: 1 }, { squash: 1 },
];
const idle = IDLE.map((p) => hop(p));

/** Ngồi kiểu thỏ: đùi sau tròn phía sau, lưng gù dựng chéo lên, hai chân trước chống thẳng xuống. */
function upright(face: Face, { br = 0, sway = 0, tail = 0 } = {}): Frame {
  const g = layer();
  put(g, ellipse(14, 31.5 - br * 0.5, 9, 7 + br * 0.5), "b");
  put(g, tilted(22 + sway * 0.5, 25.5 - br, 7.5, 11, 32), "b");
  shade(g);
  put(g, tilted(27 + sway * 0.5, 28.5 - br, 3, 7, 25), "a", true);
  // Nếp đùi sau: cung tối tách đùi khỏi thân.
  put(g, stroke([[20, 34], [20, 30], [17, 27], [13, 26]], 1).filter(([x, y]) => g[y]?.[x] !== "."), "s");
  return compose(W, H, [
    paw(31 + sway, 28 - br, 32 + sway, 36, true),
    whole(g),
    foot(8, 37, 21, 37),
    puff(5.5 + tail, 31),
    ...head(face, 19 + sway, 11 - br),
    paw(29 + sway, 29 - br, 29 + sway, 36),
  ]);
}
// Ngồi: thở (ngực nhô 1px), khịt mũi, giật tai, chớp mắt, vẫy đuôi bông.
const SIT: [Face, number, number][] = [
  [{}, 0, 0], [{ sniff: true }, 0, 0], [{}, 1, 0], [{ sniff: true }, 1, 0], [{}, 0, 1], [{ ears: "twitch" }, 0, 0],
  [{}, 0, 0], [{ sniff: true }, 1, 0], [{ eyes: "blink" }, 1, 0], [{}, 0, 0], [{ sniff: true }, 0, -1], [{ eyes: "happy" }, 1, 0],
];
const sit = SIT.map(([f, br, tail]) => upright(f, { br, tail }));

const dizzy = [0, 1, 0, -1].map((s, i) => upright({ eyes: "dizzy", ears: i % 2 ? "flop" : "back", mouth: "open" }, { sway: s }));

/** Ngủ cuộn tròn kiểu bánh mì: lưng gù tròn, đầu rúc xuống, tai ép dọc lưng; ngực phập phồng. */
const sleep = [0, 1, 1, 0].map((b) => {
  const g = layer();
  put(g, ellipse(19, 31 - b * 0.5, 14, 7.5 + b * 0.5), "b");
  shade(g);
  put(g, ellipse(26, 37, 8, 1.5), "a", true);
  return compose(W, H, [whole(g), puff(5.5, 31), ...head({ eyes: "sleep", ears: "flat", mouth: "chew" }, 21, 19)]);
});

/** Nằm sấp duỗi dài (flop): cằm gác lên hai chân trước duỗi ra trước, chân sau duỗi ra sau. */
const lie = [0, 1, 2, 1].map((b) => {
  const g = layer();
  put(g, ellipse(18, 32.5 - b * 0.25, 14.5, 5.8 + b * 0.25), "b");
  shade(g);
  return compose(W, H, [
    foot(8, 36, 1, 37, true),
    paw(34, 36, 44, 36, true),
    whole(g),
    foot(10, 37, 3, 37),
    puff(5.5, 30),
    ...head({ eyes: b === 2 ? "sleep" : "blink", ears: "flat", mouth: "w" }, 20, 18),
    paw(31, 37, 42, 37),
  ]);
});

/** Cà rốt 'y' dựng trước miệng, lá 'g'; `bite` làm củ ngắn dần. */
function carrot(bite: number): Part[] {
  const g = layer();
  put(g, polygon([[40, 26 + bite], [42.5, 25 + bite], [47, 34], [43, 36]]), "y");
  put(g, [[42, 28 + bite], [43, 31], [45, 33]], "w", true);
  const leaves = layer();
  put(leaves, stroke([[44, 36], [41, 38]], 2), "g");
  put(leaves, stroke([[45, 35], [47, 37]], 2), "g");
  return [whole(leaves), whole(g)];
}
const eat = [0, 0, 1, 1, 2, 2, 3, 3].map((b, i) =>
  hop({ x: -3, t: 1 + (i % 2), mouth: i % 2 ? "chew" : "w", eyes: "happy", ears: i === 5 ? "flop" : "up" }, carrot(b)),
);

/** Binky: bật cao, vặn mình (lật ngang giữa không trung), đáp. */
const mirror = (f: Frame): Frame => f.map((r) => [...r].reverse().join(""));
const play = [
  hop({ squash: 1 }),
  hop({ dy: -2, s: 2, hind: "push", front: "reach", ears: "back" }),
  mirror(hop({ dy: -4, s: 1, hind: "kick", front: "tuck", ears: "back", eyes: "happy" })),
  hop({ dy: -4, s: 1, hind: "kick", front: "tuck", ears: "flat", eyes: "happy" }),
  hop({ dy: -2, t: 2, hind: "tuck", front: "down", eyes: "happy" }),
  hop({ squash: 1, eyes: "happy" }),
];

const stretch = [
  hop({}),
  hop({ s: 1, t: 2, front: "stretch" }),
  hop({ s: 2, t: 3, front: "stretch", eyes: "blink" }),
  hop({ s: 2, t: 3, front: "stretch", eyes: "blink", mouth: "open", ears: "back" }),
  hop({ s: 2, t: 3, front: "stretch", eyes: "blink", mouth: "open", ears: "back" }),
  hop({ s: 1, t: 2, front: "stretch", eyes: "blink" }),
  hop({ eyes: "blink" }),
  hop({}),
];

const fall = [0, 1].map((k) => hop({ dy: -2, s: 1, hind: "kick", front: k ? "reach" : "tuck", eyes: "wide", mouth: "open", ears: k ? "up" : "back" }));

/** Treo dọc: đầu ở giữa, chân sau to buông thõng. */
const drag = [0, 1, 0, -1, 0, 1, 0, -1].map((d, i) => {
  const g = layer();
  put(g, ellipse(24, 28.5, 7, 8.5, 2.2), "b");
  shade(g);
  put(g, ellipse(25, 29.5, 4, 5.8), "a", true);
  return compose(W, H, [
    foot(27, 33, 28 + d, 38, true),
    whole(g),
    puff(20, 34),
    foot(21, 33, 21 + d, 38),
    paw(28, 23, 29 + d, 27),
    ...head({ eyes: i === 4 ? "blink" : "open", ears: "up" }, 12, 11),
  ]);
});

const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11.5, 10, 10), "b");
  put(g, stroke([[3, 6], [6, 2], [11, 1], [16, 2]], 3), "s");
  put(g, stroke([[5, 4], [10, 2]], 2), "p");
  put(g, ellipse(14, 12.5, 4, 2.8), "a");
  stamp(g, ["o...o", ".o.o.", "o...o"], 9, 8);
  put(g, [[15, 12], [16, 12]], "p");
  put(g, ellipse(4, 15, 2.5, 2.5), "a");
  put(g, ellipse(11, 18, 3, 1.6), "a");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

/** Leo tường phải: lưng cong, bụng áp tường, bàn chân sau dài dựng dọc tường; cặp chân chéo thay nhau vươn lên. */
const REACH = [-4, -3, -1, 0, 0, -2];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const a = REACH[f];
  const c = REACH[(f + 3) % 6];
  const by = f % 3 === 1 ? -1 : 0;
  const g = layer();
  put(g, ellipse(37, 29 + by, 7.5, 9), "b");
  shade(g);
  put(g, ellipse(41.5, 30 + by, 2.8, 6.5), "a", true);
  return compose(W, H, [
    paw(40, 24 + by, 43, 18 + c, true),
    foot(45, 30 + a, 45, 36 + a, true),
    whole(g),
    puff(30.5 + [0, 0.5, 1, 0.5, 0, -0.5][f], 35 + by),
    foot(45, 31 + c, 45, 37 + c),
    ...head({ ears: "up", sniff: f % 2 === 1, eyes: f === 4 ? "blink" : "open" }, 21, 11 + by),
    paw(40, 26 + by, 43, 20 + a),
  ]);
});

const rabbit: PetSpriteSet = {
  kind: "rabbit",
  name: "Thỏ",
  width: W,
  height: H,
  defaultColors: { body: "#e8e1d9", accent: "#ffffff" },
  animations: {
    idle: { frames: idle, fps: 5, loop: true },
    walk: { frames: walk, fps: 11, loop: true },
    run: { frames: run, fps: 13, loop: true },
    sit: { frames: sit, fps: 5, loop: true },
    sleep: { frames: sleep, fps: 2, loop: true },
    fall: { frames: fall, fps: 8, loop: true },
    drag: { frames: drag, fps: 6, loop: true },
    lie: { frames: lie, fps: 2, loop: true },
    eat: { frames: eat, fps: 5, loop: true },
    play: { frames: play, fps: 9, loop: true },
    stretch: { frames: stretch, fps: 5, loop: false },
    dizzy: { frames: dizzy, fps: 4, loop: true },
    tumble: { frames: tumble, fps: 12, loop: true },
    climb: { frames: climb, fps: 8, loop: true },
  },
};
export default rabbit;
