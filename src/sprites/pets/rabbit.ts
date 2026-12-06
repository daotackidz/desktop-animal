import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "up" | "flop" | "back" | "flat" | "twitch";
type Mouth = "w" | "chew" | "open" | "yawn";

// Mắt 5x6 nhìn nghiêng: 2 điểm sáng 'w'.
const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeeee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", ".....", "....."],
  sleep: [".....", ".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo.", "....."],
  lid: [".....", "ooooo", "eeeee", "ewwee", "eeeee", ".eee."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o", "....."],
};
// Miệng cạnh mũi (toạ độ theo đầu).
const MOUTH: Record<Mouth, [number, number, string[]]> = {
  w: [19, 12, ["..o", ".o.", "o.."]],
  chew: [19, 12, [".o", "o."]],
  open: [18, 12, [".oo", "opo", ".oo"]],
  yawn: [17, 12, [".ooo.", "owppo", "opppo", "opppo", "oppwo", ".ooo."]],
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
  /** Đuôi bông dựng lên (px). */
  tail?: number;
  hind?: Hind;
  front?: Front;
  x?: number;
}

function hop({ dy = 0, s = 0, t = 0, squash = 0, tail = 0, hind = "fold", front = "down", x = 0, ...face }: Pose, extra: Part[] = []): Frame {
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
    puff(6.5 - s + x, 27 + dy + squash - tail),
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

// Mặt nhìn thẳng: mắt 4x5, miệng canh giữa trục x = 24.
const FEYE: Record<Eyes, string[]> = {
  open: [".ee.", "ewwe", "ewee", "eeee", ".ee."],
  blink: ["....", "....", "....", "oooo", "...."],
  happy: ["....", ".oo.", "o..o", "....", "...."],
  sleep: ["....", "....", "o..o", ".oo.", "...."],
  wide: [".oo.", "owwo", "oweo", "owwo", ".oo."],
  lid: ["....", "oooo", "eeee", "ewee", ".ee."],
  dizzy: ["o..o", ".oo.", ".oo.", "o..o", "...."],
};
const FMOUTH: Record<Mouth, string[]> = {
  w: ["o..o", ".oo."],
  chew: [".oo.", "o..o"],
  open: [".oo.", "oppo", ".oo."],
  yawn: [".oooo.", "owppwo", "oppppo", "oppppo", ".oooo."],
};
// Góc nghiêng tai trái, tai phải (độ, dương = ngả sang phải).
const FEARS: Record<Ears, [number, number]> = {
  up: [-9, 9],
  twitch: [-9, 30],
  flop: [-9, 95],
  back: [-30, 30],
  flat: [-65, 65],
};

/** Tai dựng nhìn thẳng, gốc tại (rx, ry). */
function frontEar(rx: number, ry: number, deg: number): Part {
  const a = (deg * Math.PI) / 180;
  const [cx, cy] = [rx + Math.sin(a) * 6, ry - Math.cos(a) * 6];
  const g = layer();
  put(g, tilted(cx, cy, 2.6, 6.6, deg), "b");
  shade(g);
  put(g, tilted(cx + Math.sin(a) * 0.4, cy + 0.6, 1.1, 4.8, deg), "p", true);
  return whole(g);
}

/** Đầu thỏ nhìn thẳng, tâm (24 + dx, 19 + dy). */
function frontHead({ eyes = "open", ears = "up", mouth = "w" }: Face, dx = 0, dy = 0): Part[] {
  const [l, r] = FEARS[ears];
  const g = layer();
  put(g, ellipse(24 + dx, 18.5 + dy, 9.5, 7.6), "b");
  put(g, ellipse(24 + dx, 21 + dy, 10.5, 5), "b");
  shade(g);
  put(g, ellipse(24 + dx, 22.5 + dy, 4, 3), "a", true);
  put(g, [[15 + dx, 21 + dy], [16 + dx, 21 + dy], [31 + dx, 21 + dy], [32 + dx, 21 + dy]], "p", true);
  put(g, [[23 + dx, 20 + dy], [24 + dx, 20 + dy]], "p");
  stamp(g, FMOUTH[mouth], 24 + dx - FMOUTH[mouth][0].length / 2, 21 + dy);
  stamp(g, FEYE[eyes], 17 + dx, 14 + dy);
  stamp(g, FEYE[eyes], 27 + dx, 14 + dy);
  return [frontEar(20 + dx, 13 + dy, l), frontEar(28 + dx, 13 + dy, r), whole(g)];
}

/** Chân trước chống thẳng từ ngực xuống đất; `hand` = điểm cuối khi giơ lên. */
function frontPaw(x: number, hand?: Point): Part {
  const [fx, fy] = hand ?? [x, 37];
  const g = layer();
  put(g, stroke([[hand ? x + 2 : x, 29], [fx, fy]], 3), "b");
  put(g, hand ? ellipse(fx + 0.5, fy + 0.5, 2.4, 2) : ellipse(fx + 0.5, fy + 0.6, 2.1, 1.4), "b");
  shade(g);
  return whole(g);
}

interface Seat {
  /** Thở: ngực nở 1px. */
  br?: number;
  /** Lệch đầu (ngang, dọc). */
  hdx?: number;
  hdy?: number;
  /** Chân trước phải giơ lên tới điểm này. */
  hand?: Point;
}
/** Ngồi chính diện: đùi sau tròn hai bên, bàn chân sau ló ở đáy, hai chân trước song song, đầu to trên ngực. */
function upright(face: Face, { br = 0, hdx = 0, hdy = 0, hand }: Seat = {}, extra: Part[] = []): Frame {
  const hind = layer();
  put(hind, ellipse(15, 33.5, 5.5, 5), "b");
  put(hind, ellipse(33, 33.5, 5.5, 5), "b");
  shade(hind);
  const feet = layer();
  put(feet, ellipse(12.5, 37.6, 3.4, 1.4), "b");
  put(feet, ellipse(35.5, 37.6, 3.4, 1.4), "b");
  shade(feet);
  put(feet, [[10, 38], [12, 38], [35, 38], [37, 38]], "a", true);
  const g = layer();
  put(g, ellipse(24, 31.5 - br * 0.5, 8.5 + br * 0.5, 7 + br * 0.5), "b");
  shade(g);
  put(g, ellipse(24, 30.5 - br * 0.5, 4.5 + br * 0.5, 5.5), "a", true);
  return compose(W, H, [whole(hind), whole(g), whole(feet), frontPaw(20), ...(hand ? [] : [frontPaw(27)]), ...frontHead(face, hdx, hdy), ...(hand ? [frontPaw(27, hand)] : []), ...extra]);
}
// Ngồi: đầu/thân đứng yên; thở bằng ngực, chớp mắt và giật tai thưa.
const SIT: [Face, number][] = [
  [{}, 0], [{}, 0], [{}, 1], [{}, 1], [{}, 1], [{}, 0], [{}, 0], [{ eyes: "blink" }, 0], [{}, 1], [{}, 1], [{}, 1], [{}, 0],
  [{}, 0], [{}, 0], [{}, 1], [{ ears: "twitch" }, 1], [{}, 1], [{}, 0], [{}, 0], [{}, 0], [{}, 1], [{}, 1], [{ eyes: "blink" }, 1], [{}, 0],
];
const sit = SIT.map(([f, br]) => upright(f, { br }));

// Ngáp: hé miệng → ngửa đầu há to, nhắm mắt, tai ngả → khép miệng.
const YAWN: [Face, number][] = [
  [{}, 0], [{ eyes: "blink", mouth: "open" }, 0], [{ eyes: "sleep", mouth: "yawn", ears: "back" }, -1],
  [{ eyes: "sleep", mouth: "yawn", ears: "back" }, -1], [{ eyes: "blink", mouth: "chew" }, 0], [{}, 0],
];
const yawn = YAWN.map(([f, hdy], i) => upright(f, { hdy, br: i === 2 || i === 3 ? 1 : 0 }));

/** Lưỡi hồng thè ra liếm bàn chân giơ sát miệng. */
const tongue = (pts: Point[]): Part => whole(put(layer(), pts, "p"));
const groom = [0, 1, 2, 1].map((k) =>
  upright(
    { eyes: k === 2 ? "blink" : "happy", mouth: k ? "open" : "w" },
    { hdy: 1, hand: [27, 25 - (k === 2 ? 1 : 0)] },
    k ? [tongue(([[25, 23], [25, 24], [26, 24], [26, 23]] as Point[]).slice(0, k + 1))] : [],
  ),
);

const dizzy = [0, 1, 0, -1].map((s, i) => upright({ eyes: "dizzy", ears: i % 2 ? "flop" : "back", mouth: "open" }, { hdx: s }));

/** Xoay các part theo chiều kim đồng hồ `deg` độ quanh (cx, cy), lấy mẫu ngược để không bị lỗ. */
function tiltParts(parts: Part[], deg: number, cx: number, cy: number, after?: (g: Grid) => void): Part[] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return parts.map((p) => {
    const src = layer();
    p.px.forEach((row, ry) => [...row].forEach((ch, rx) => ch !== "." && put(src, [[p.x + rx, p.y + ry]], ch)));
    const g = layer();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const sx = Math.floor(cx + dx * c + dy * s);
        const sy = Math.floor(cy - dx * s + dy * c);
        if (src[sy]?.[sx] && src[sy][sx] !== ".") g[y][x] = src[sy][sx];
      }
    after?.(g);
    return whole(g);
  });
}

/** Đào: đứng, mông nhô cao, đầu cúi sát đất, hai chân trước cào xen kẽ. */
const SCRAPE: [Point, Point][] = [[[42, 37], [34, 36]], [[39, 34], [37, 37]], [[34, 36], [42, 37]], [[37, 37], [39, 34]]];
const dig = SCRAPE.map(([near, far], k) => {
  const g = layer();
  put(g, ellipse(15, 19, 9.5, 7.5), "b");
  put(g, tilted(25, 25, 6.5, 10, -58), "b");
  shade(g);
  put(g, ellipse(27, 31.5, 5, 2.5), "a", true);
  const shin = (x: number, far: boolean) => whole((far ? darken : (v: Grid) => v)(shade(put(layer(), stroke([[x, 22], [x - 1, 36]], 4), "b"))));
  return compose(W, H, [
    shin(20, true),
    foot(18, 37, 25, 37, true),
    whole(g),
    shin(17, false),
    foot(15, 37, 22, 37),
    puff(6, 13.5 + (k % 2)),
    ear(34, 19, -85, true),
    ...tiltParts([head({ eyes: "happy", ears: "back", mouth: k % 2 ? "chew" : "w" }, 20, 15)[1]], 40, 33, 25, (t) => put(t, [[33, 22], [34, 23], [35, 23], [36, 24]], "o")),
    ear(32, 19, -80, false),
    paw(33, 29, far[0] + 1, far[1], true),
    paw(31, 30, near[0], near[1]),
  ]);
});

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

// Ngồi xổm: lưng gù, mông ép sát đất, đuôi bông vểnh; bàn chân giữ chỗ như idle.
const squat = [
  hop({ squash: 1, tail: 4, ears: "back" }),
  hop({ squash: 2, t: 1, tail: 4, ears: "back", eyes: "lid" }),
];

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  upright({ eyes: "blink" }, { hdy: -1, br: 1 }),
  upright({ eyes: "blink", mouth: "open", ears: "back" }, { hdy: 2 }),
  upright({ eyes: "blink" }, { hdy: 1 }),
];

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
    yawn: { frames: yawn, fps: 5, loop: false },
    groom: { frames: groom, fps: 4, loop: true },
    dig: { frames: dig, fps: 8, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
    sneeze: { frames: sneeze, fps: 4, loop: false },
  },
};
export default rabbit;
