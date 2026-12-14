import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Mouth = "smile" | "chew" | "open" | "puff" | "fire" | "yawn";

const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeeee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", ".....", "....."],
  sleep: [".....", ".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo.", "....."],
  lid: [".....", "ooooo", "eeeee", "ewwee", "eeeee", ".eee."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o", "....."],
};
// Miệng trên mõm; 'w' là răng nanh nhỏ, 'y' là đốm lửa trong miệng.
const MOUTH: Record<Mouth, [number, number, string[]]> = {
  smile: [22, 16, ["o....o", ".oooo."]],
  chew: [23, 16, ["o..o", ".oo."]],
  open: [22, 15, [".oooo.", "owpppo", ".oooo."]],
  puff: [24, 15, ["oo", "oo"]],
  fire: [23, 14, [".ooooo", "owyyyy", "oyyyyy", ".ooooo"]],
  yawn: [21, 14, [".oooo.", "owppwo", "opyypo", "oppppo", ".oooo."]],
};

interface Face {
  eyes?: Eyes;
  mouth?: Mouth;
  /** Nhìn nghiêng hẳn: chỉ 1 mắt (đi/chạy ngang). */
  side?: boolean;
}

const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);
const darken = (g: Grid): Grid => {
  for (const row of g) row.forEach((c, x) => c !== "." && c !== "a" && (row[x] = c === "l" ? "b" : "s"));
  return g;
};

/** Đổi toạ độ (u dọc trục, v vuông góc) sang lưới, trục xoay `deg` độ quanh `o` (y hướng xuống). */
function along(o: Point, deg: number, uv: readonly Point[]): Point[] {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return uv.map(([u, v]) => [o[0] + u * c - v * s, o[1] + u * s + v * c]);
}

/** Đầu chibi 32x23: sọ tròn, mõm nhô phải, sừng nhỏ, vây tai. */
function headGrid({ eyes = "open", mouth = "smile", side = false }: Face): Grid {
  const g = grid(32, 23);
  put(g, ellipse(13, 12.5, 11.6, 8.8, 2.3), "b");
  put(g, ellipse(24, 14, 6.6, 4.8, 2.2), "b");
  put(g, polygon([[0.5, 11], [-0.5, 6], [4, 9]]), "b");
  shade(g);
  put(g, [[28, 11]], "o", true);
  put(g, [[5, 16], [6, 16], [7, 16], [18, 16], [19, 16]], "p", true);
  put(g, [[11, 5], [13, 5], [12, 6]], "s", true);
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, mx, my);
  if (!side) stamp(g, EYE[eyes], 6, 9);
  stamp(g, EYE[eyes], side ? 15 : 14, 9);
  return g;
}

/** Hai sừng nhỏ cong ra sau (part riêng để có viền). */
function horns(x: number, y: number): Part {
  const g = grid(32, 23);
  put(g, polygon([[5, 6], [1.5, 0.5], [9, 4.5]]), "a");
  put(g, polygon([[13, 4.5], [12, -0.5], [17, 4.5]]), "a");
  return part(g, x, y);
}

function head(x0: number, y0: number, face: Face = {}): Part[] {
  const x = Math.round(x0);
  const y = Math.round(y0);
  return [horns(x, y), part(headGrid(face), x, y)];
}

/** Gai lưng/đuôi: tam giác 'a' dọc theo các điểm với hướng pháp tuyến (độ). */
function spikes(at: readonly [number, number, number][]): Part {
  const g = layer();
  for (const [x, y, d] of at) put(g, polygon(along([x, y], d, [[0, -2], [3.2, 0], [0, 2]])), "a");
  return whole(g);
}

/** Thân trứng đứng, bụng accent có vạch ngấn. */
function body(cx: number, cy: number, rx = 8.5, ry = 8): Part {
  const g = layer();
  put(g, ellipse(cx, cy, rx, ry, 2.2), "b");
  shade(g);
  put(g, ellipse(cx + rx * 0.45, cy + ry * 0.1, rx * 0.6, ry * 0.85), "a", true);
  for (const k of [-0.25, 0.15, 0.55]) {
    const y = Math.round(cy + ry * k);
    put(g, [[Math.round(cx + rx * 0.1), y], [Math.round(cx + rx * 0.35), y], [Math.round(cx + rx * 0.6), y]], "l", true);
  }
  return whole(g);
}

/** Đuôi thuôn từ mông, gai lưng 'a' và chóp hình mũi giáo. */
function tail(pts: Point[]): Part[] {
  const g = layer();
  put(g, stroke(pts.slice(0, 2), 5), "b");
  put(g, stroke(pts.slice(1, 3), 4), "b");
  put(g, stroke(pts.slice(2), 3), "b");
  shade(g);
  const [tx, ty] = pts[pts.length - 1];
  const [px, py] = pts[pts.length - 2];
  const deg = (Math.atan2(ty - py, tx - px) * 180) / Math.PI;
  const tip = layer();
  put(tip, polygon(along([tx, ty], deg, [[-1, -2.6], [3.5, 0], [-1, 2.6], [0, 0]])), "a");
  const mid = pts.slice(1, -1).map(([x, y], i) => [x, y - 3 + i * 0, -90] as [number, number, number]);
  return [spikes(mid), whole(g), whole(tip)];
}

/** Chân mập 5px, bàn chân tròn có vuốt 'w'. */
function leg(hip: Point, foot: Point, far = false): Part {
  const g = layer();
  put(g, ellipse(hip[0], hip[1], 3.4, 3.4), "b");
  put(g, stroke([hip, [foot[0], foot[1] - 1]], 4), "b");
  put(g, ellipse(foot[0] + 1, foot[1] + 0.2, 3.3, 1.7), "b");
  shade(g);
  put(g, [[foot[0] + 3, foot[1]], [foot[0] + 4, foot[1]]], "w", true);
  if (far) darken(g);
  return whole(g);
}

/** Tay ngắn 3px. */
function arm(sh: Point, hand: Point, far = false): Part {
  const g = layer();
  put(g, stroke([sh, hand], 2), "b");
  put(g, ellipse(hand[0] + 0.5, hand[1] + 0.5, 1.6, 1.6), "b");
  shade(g);
  if (far) darken(g);
  return whole(g);
}

/** Cánh dơi nhỏ: xương 'b', màng 'l' viền răng cưa; `len` là sải. */
function wing(o: Point, deg: number, len = 10, far = false): Part {
  const g = layer();
  const L = len;
  const P = (uv: Point[]) => along(o, deg, uv.map(([u, v]) => [u, -v] as Point));
  put(g, polygon(P([[0, -1], [L * 0.5, -L * 0.22], [L + 0.5, 0], [L * 0.82, L * 0.3], [L * 0.62, L * 0.24], [L * 0.45, L * 0.45], [L * 0.3, L * 0.3], [L * 0.1, L * 0.42], [-0.5, 1.5]])), "l");
  put(g, stroke(P([[0, -0.5], [L * 0.5, -L * 0.2]]), 2), "b");
  put(g, stroke(P([[L * 0.5, -L * 0.2], [L, 0]]), 1), "b");
  put(g, stroke(P([[L * 0.5, -L * 0.2], [L * 0.62, L * 0.22]]), 1), "s", true);
  put(g, stroke(P([[L * 0.45, -L * 0.15], [L * 0.3, L * 0.28]]), 1), "s", true);
  if (far) darken(g);
  return whole(g);
}

/** Đốm lửa hình giọt nằm ngang hướng phải, lõi trắng. */
function flame(x: number, y: number, r: number): Part {
  const g = layer();
  put(g, polygon([[x - r * 0.6, y], [x + r * 0.6, y - r * 0.85], [x + r * 1.5, y - r * 0.2], [x + r * 1.6, y + r * 0.5], [x + r * 0.6, y + r * 0.85]]), "y");
  if (r > 2.2) put(g, ellipse(x + r * 0.7, y + 0.2, r * 0.55, r * 0.4), "w", true);
  return whole(g);
}

interface Pose extends Face {
  dx?: number;
  dy?: number;
  hdx?: number;
  hdy?: number;
  /** (dx, nhấc) bàn chân: xa, gần. */
  feet?: [number, number][];
  /** Lệch các khúc đuôi (sóng). */
  wave?: number[];
  /** Nâng chóp đuôi lên (px). */
  tailUp?: number;
  wingA?: number;
  wingL?: number;
  farWingA?: number;
  /** Điểm cuối tay gần/xa so với vai. */
  hand?: Point;
  farHand?: Point;
  extra?: Part[];
}

function pose({ dx = 0, dy = 0, hdx = 0, hdy = 0, feet = [[0, 0], [0, 0]], wave = [0, 0, 0], tailUp = 0, wingA = 215, wingL = 12, farWingA, hand = [2, 4], farHand = [2, 4], extra = [], ...face }: Pose): Frame {
  const cx = 20 + dx;
  const cy = 29 + dy;
  const hips: Point[] = [[cx - 3, cy + 4], [cx + 1, cy + 5]];
  const legs = hips.map(([x, y], i) => leg([x, y], [x + feet[i][0], FLOOR - feet[i][1]], i === 0));
  const sh: Point = [cx + 6, cy - 3];
  const wsh: Point = [cx - 3, cy - 6];
  return compose(W, H, [
    wing([wsh[0] + 2, wsh[1] - 1], farWingA ?? wingA + 15, wingL, true),
    arm([sh[0] + 2, sh[1] - 1], [sh[0] + 2 + farHand[0], sh[1] - 1 + farHand[1]], true),
    ...tail([[cx - 5, cy + 4], [cx - 10, cy + 6 - tailUp * 0.3], [cx - 14 + wave[0], cy + 4 - wave[1] - tailUp * 0.7], [cx - 16 + wave[1] + tailUp * 0.3, cy - 1 - wave[2] - tailUp]]),
    legs[0],
    spikes([[cx - 5, cy - 6, 215], [cx - 7.5, cy - 2, 195]]),
    body(cx, cy),
    legs[1],
    wing(wsh, wingA, wingL),
    arm(sh, [sh[0] + hand[0], sh[1] + hand[1]]),
    ...head(12 + dx + hdx, 1 + dy + hdy, face),
    ...extra,
  ]);
}

const WAVE = [0, 1, 1, 1, 0, -1, -1, -1];
const waveAt = (i: number, n = WAVE.length): number[] => [0, 1, 2].map((k) => WAVE[(((i - k) % n) + n) % n]);

const IDLE: Pose[] = [
  {}, {}, { dy: 1 }, { dy: 1 }, {}, {}, { eyes: "blink" }, {}, { dy: 1 }, { dy: 1 },
  { wingA: 225 }, { wingA: 245 }, { wingA: 230 }, {}, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1, eyes: "blink" },
  { hdx: 1, hdy: 1 }, {}, { dy: 1, mouth: "chew" }, { dy: 1 }, {},
];
const idle = IDLE.map((p, i) => pose({ ...p, wave: waveAt(Math.floor(i / 3)) }));

// Bước 2 chân lạch bạch: chân chạm đất trượt về sau, nhấc khi đưa lên trước.
const STEP: [number, number][] = [[3, 0], [1, 0], [-1, 0], [-3, 0], [-2, 2], [0, 3], [2, 2], [3, 1]];
const BOB = [0, 1, 0, -1, 0, 1, 0, -1];
const walk = Array.from({ length: 8 }, (_, f) =>
  pose({
    feet: [STEP[(f + 4) % 8], STEP[f]],
    dy: BOB[f] === 1 ? 1 : 0,
    hdy: BOB[f] === -1 ? -1 : 0,
    wave: waveAt(f),
    hand: [3 + STEP[(f + 4) % 8][0] * 0.5, 4],
    farHand: [3 + STEP[f][0] * 0.5, 4],
    side: true,
  }),
);

const RSTEP: [number, number][] = [[4, 0], [0, 0], [-4, 0], [-3, 3], [1, 4], [4, 2]];
const run = Array.from({ length: 6 }, (_, f) =>
  pose({
    feet: [RSTEP[(f + 3) % 6], RSTEP[f]],
    dy: f % 3 === 1 ? 0 : -1,
    hdx: 2,
    hdy: 1,
    wave: [-1, -1, -1 + (f % 2)],
    wingA: f % 3 === 0 ? 205 : f % 3 === 1 ? 240 : 220,
    hand: [4, 1],
    farHand: [4, 1],
    mouth: "open",
    side: true,
  }),
);

// Mặt nhìn thẳng: miệng canh giữa trục x = 24.
const FMOUTH: Record<Mouth, string[]> = {
  smile: ["o....o", ".oooo."],
  chew: [".oo.", "o..o"],
  open: [".oooo.", "owppwo", ".oooo."],
  puff: [".oo.", ".oo."],
  fire: [".oooo.", "oyyyyo", ".oooo."],
  yawn: [".oooo.", "owppwo", "opyypo", "oppppo", ".oooo."],
};

/** Đầu chibi nhìn thẳng, tâm (24 + dx, 13 + dy): sừng, vây tai hai bên, mõm tròn có 2 lỗ mũi. */
function frontHead({ eyes = "open", mouth = "smile" }: Face, dx = 0, dy = 0): Part[] {
  const cx = 24 + dx;
  const cy = 13 + dy;
  const hn = layer();
  put(hn, polygon([[cx - 8, cy - 5], [cx - 11, cy - 12.5], [cx - 4, cy - 7]]), "a");
  put(hn, polygon([[cx + 8, cy - 5], [cx + 11, cy - 12.5], [cx + 4, cy - 7]]), "a");
  const g = layer();
  put(g, ellipse(cx, cy, 11.5, 9, 2.3), "b");
  put(g, polygon([[cx - 11, cy - 1], [cx - 15, cy - 5], [cx - 11.5, cy + 3]]), "b");
  put(g, polygon([[cx + 11, cy - 1], [cx + 15, cy - 5], [cx + 11.5, cy + 3]]), "b");
  put(g, ellipse(cx, cy + 5.5, 6.5, 4), "b");
  shade(g);
  put(g, [[cx - 2, cy - 7], [cx + 1, cy - 7], [cx - 1, cy - 6], [cx, cy - 6]], "s", true);
  put(g, [[cx - 2, cy + 3], [cx + 1, cy + 3]], "o", true);
  put(g, [[cx - 10, cy + 4], [cx - 9, cy + 4], [cx + 8, cy + 4], [cx + 9, cy + 4]], "p", true);
  stamp(g, FMOUTH[mouth], cx - FMOUTH[mouth][0].length / 2, cy + 5);
  stamp(g, EYE[eyes], cx - 9, cy - 3);
  stamp(g, EYE[eyes], cx + 4, cy - 3);
  return [whole(hn), whole(g)];
}

const flip = (p: Part): Part => ({ ...p, px: p.px.map((r) => [...r].reverse().join("")) });

/** Tay trước: chống thẳng xuống đất, hoặc giơ tới `hand` (vuốt 'w' chĩa lên). */
function frontArm(x: number, hand?: Point): Part {
  const g = layer();
  if (hand) {
    put(g, stroke([[x + (x < 24 ? -2 : 2), 29], hand], 3), "b");
    put(g, ellipse(hand[0] + 0.5, hand[1] + 0.5, 2.2, 1.9), "b");
    shade(g);
    put(g, [[hand[0] - 1, hand[1] - 1], [hand[0] + 1, hand[1] - 1], [hand[0] + 2, hand[1]]], "w");
    return whole(g);
  }
  put(g, stroke([[x, 28], [x, 37]], 3), "b");
  put(g, ellipse(x + 0.5, 37.6, 2.1, 1.4), "b");
  shade(g);
  put(g, [[x - 1, 38], [x + 1, 38]], "w", true);
  return whole(g);
}

interface SitPose extends Face {
  /** Thở: ngực nở 1px. */
  br?: number;
  hdx?: number;
  hdy?: number;
  /** Chóp đuôi vẫy. */
  flick?: number;
  /** Giơ tay phải tới điểm này. */
  hand?: Point;
  /** Giơ cả hai tay (trái, phải). */
  both?: [Point, Point];
}
/** Ngồi chính diện: đùi sau tròn hai bên, bàn chân có vuốt ló ở đáy, hai tay chống giữa thân, cánh nhỏ ló sau vai, đuôi vòng ra bên phải. */
function sitFrame({ br = 0, hdx = 0, hdy = 0, flick = 0, hand, both, ...face }: SitPose, extra: Part[] = []): Frame {
  const wl = wing([17, 24], 222, 10);
  const hind = layer();
  put(hind, ellipse(15, 33.5, 5.5, 5), "b");
  put(hind, ellipse(33, 33.5, 5.5, 5), "b");
  shade(hind);
  const feet = layer();
  put(feet, ellipse(12.5, 37.6, 3.4, 1.4), "b");
  put(feet, ellipse(35.5, 37.6, 3.4, 1.4), "b");
  shade(feet);
  put(feet, [[10, 38], [12, 38], [14, 38], [33, 38], [35, 38], [37, 38]], "w", true);
  const g = layer();
  put(g, ellipse(24, 31 - br * 0.5, 8.5 + br * 0.5, 7.5 + br * 0.5, 2.2), "b");
  shade(g);
  put(g, ellipse(24, 30.5, 4.5, 6.5), "a", true);
  for (const y of [27, 30, 33]) for (let x = 21; x <= 26; x++) if (g[y][x] === "a") g[y][x] = "l";
  const [l, r] = both ?? [undefined, hand];
  return compose(W, H, [
    wl,
    flip(wl),
    ...tail([[30, 35], [37, 37], [42, 35.5], [44, 31 - flick]]),
    whole(hind),
    whole(g),
    whole(feet),
    ...(l ? [] : [frontArm(18)]),
    ...(r ? [] : [frontArm(29)]),
    ...frontHead(face, hdx, hdy),
    ...extra,
    ...(l ? [frontArm(18, l)] : []),
    ...(r ? [frontArm(29, r)] : []),
  ]);
}

// Ngồi: đầu/thân đứng yên; thở bằng ngực, chớp mắt, vẫy chóp đuôi thưa.
const SIT: SitPose[] = [
  {}, {}, { br: 1 }, { br: 1 }, { br: 1 }, {}, {}, {}, { br: 1 }, { br: 1, eyes: "blink" }, { br: 1 }, {},
  {}, { flick: 1 }, { br: 1, flick: 1 }, { br: 1 }, { br: 1 }, {}, {}, { eyes: "happy" }, { br: 1, eyes: "happy" }, { br: 1 }, { br: 1 }, {},
];
const sit = SIT.map((f) => sitFrame(f));

// Ngáp: hé miệng → ngửa đầu há to lộ đốm lửa, nhắm mắt → khép miệng.
const YAWN: SitPose[] = [
  {}, { eyes: "blink", mouth: "open" }, { eyes: "sleep", mouth: "yawn", hdy: -1, br: 1 },
  { eyes: "sleep", mouth: "yawn", hdy: -1, br: 1 }, { eyes: "blink", mouth: "chew" }, {},
];
const yawn = YAWN.map((f) => sitFrame(f));

/** Lưỡi hồng thè ra liếm móng vuốt giơ sát miệng. */
const tongue = (pts: Point[]): Part => whole(put(layer(), pts, "p"));
const groom = [0, 1, 2, 1].map((k) =>
  sitFrame(
    { eyes: k === 2 ? "blink" : "happy", mouth: k ? "open" : "smile", hdy: 1, hand: [27, 24 - (k === 2 ? 1 : 0)] },
    k ? [tongue(([[24, 22], [25, 22], [24, 23], [25, 23], [26, 23]] as Point[]).slice(0, k * 2 + 1))] : [],
  ),
);

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ hdx: s, eyes: "dizzy", mouth: i % 2 ? "chew" : "smile", flick: i % 2 }));

/** Ngủ cuộn tròn: lưng gù, cánh khép như chăn, đuôi quấn vòng ra trước làm gối cho cằm; ngực phập phồng. */
const sleep = [0, 1, 2, 1].map((b) => {
  const br = b * 0.5;
  return compose(W, H, [
    spikes([[7, 27 - br, 225], [12, 24 - br, 250], [18, 23 - br, 270]]),
    whole(shade(put(layer(), ellipse(17, 31 - br, 12, 7.6 + br), "b"))),
    wing([19, 26 - br], 172, 12),
    ...tail([[7, 34], [8, 37], [20, 36.5], [32, 36]]),
    ...head(14, 15 - Math.round(br * 0.6), { eyes: "sleep", mouth: "chew" }),
  ]);
});

/** Nằm sấp duỗi dài: thân dài tròn, cằm gác lên hai tay duỗi ra trước, chân sau duỗi ra sau. */
const lie = [0, 1, 2, 1].map((b) => {
  const g = layer();
  put(g, ellipse(15, 32.6 - b * 0.3, 12.5, 5.6 + b * 0.3, 2.2), "b");
  shade(g);
  put(g, ellipse(17, 37, 9, 1.4), "a", true);
  return compose(W, H, [
    ...tail([[6, 34], [3, 32], [3, 27 - (b % 2)], [5, 23 - b]]),
    arm([28, 35], [39, 36], true),
    spikes([[6, 28.5 - b * 0.3, 240], [11, 27.5 - b * 0.3, 260], [16, 27.3 - b * 0.3, 275]]),
    whole(g),
    leg([8, 35], [1, FLOOR]),
    wing([13, 29 - b * 0.3], 195, 9),
    ...head(15, 15, { eyes: "sleep", mouth: b === 2 ? "chew" : "smile" }),
    arm([27, 36], [37, 37]),
  ]);
});

const fall = [0, 1].map((k) =>
  pose({
    dy: -2,
    feet: [[-3, 3 + k], [4, 2 - k]],
    hand: [4, -5 - k],
    farHand: [3, -6 + k],
    wingA: 215 + k * 30,
    farWingA: 235 + k * 30,
    wingL: 11,
    eyes: "wide",
    mouth: "open",
    wave: [1, 2 * (k ? 1 : -1), 2],
  }),
);

const drag = [0, 1, 0, -1, 0, 1, 0, -1].map((d, i) => {
  const cx = 24;
  const cy = 30;
  return compose(W, H, [
    wing([cx + 3, cy - 6], 300 - d * 6, 10, true),
    ...tail([[cx, cy + 5], [cx - 3, cy + 7], [cx - 6 - d, cy + 8], [cx - 9 - d * 2, cy + 7]]),
    leg([cx - 3, cy + 4], [cx - 4 + d, FLOOR], true),
    body(cx, cy, 7.5, 8),
    leg([cx + 3, cy + 5], [cx + 2 + d, FLOOR]),
    wing([cx - 3, cy - 6], 240 + d * 6, 10),
    ...head(11, 1, { eyes: i === 4 ? "blink" : "lid", mouth: "smile" }),
    arm([cx - 6, cy - 3], [cx - 8 + d, cy + 3]),
    arm([cx + 6, cy - 3], [cx + 8 + d, cy + 3]),
  ]);
});

/** Quả táo 'p' có điểm sáng 'w' và cuống; `bite` 0..2 là số miếng đã cắn. */
function apple(x: number, y: number, bite: number): Part[] {
  const g = layer();
  put(g, ellipse(x, y, 3.6, 3.3), "p");
  put(g, [[x - 2, y - 2], [x - 2, y - 1]], "w", true);
  for (let k = 0; k < bite; k++) put(g, ellipse(x + 3.5, y - 1.5 + k * 2.5, 1.6, 1.4), ".");
  const st = layer();
  put(st, [[x, y - 4], [x + 1, y - 5]], "s");
  return [whole(st), whole(g)];
}
const EAT: [number, Mouth, number][] = [[0, "open", 0], [1, "chew", 1], [0, "chew", 1], [1, "chew", 1], [0, "open", 1], [1, "chew", 2], [0, "chew", 2], [1, "chew", 2]];
const eat = EAT.map(([d, mouth, bite], i) =>
  sitFrame({ mouth, eyes: i === 0 || i === 4 ? "open" : "happy", both: [[19, 26 - d], [27, 26 - d]] }, apple(24, 25 - d, bite)),
);

// Phun một đốm lửa nhỏ: hít vào → phồng má → phụt lửa → tắt dần.
const PLAY: [Pose, number][] = [
  [{}, 0],
  [{ hdx: -1, hdy: 1, eyes: "blink", mouth: "puff", dy: 1 }, 0],
  [{ hdx: -1, hdy: 1, eyes: "blink", mouth: "puff", dy: 1 }, 0],
  [{ hdx: 1, eyes: "happy", mouth: "fire" }, 2.6],
  [{ hdx: 1, eyes: "happy", mouth: "fire" }, 4.2],
  [{ hdx: 1, eyes: "happy", mouth: "fire" }, 3.6],
  [{ hdx: 1, eyes: "happy", mouth: "open" }, 2],
  [{ eyes: "happy" }, 0],
];
const play = PLAY.map(([p, r]) => pose({ ...p, dx: -5, extra: r ? [flame(38 + (p.hdx ?? 0) + r * 0.6, 17 + (p.dy ?? 0), r)] : [] }));

// Vươn vai: giang cánh, giơ tay, ngáp lộ đốm lửa.
const STRETCH: Pose[] = [
  {},
  { wingA: 225, wingL: 11, hand: [3, 0], farHand: [3, 0] },
  { wingA: 210, farWingA: 240, wingL: 12, hand: [2, -5], farHand: [3, -5], eyes: "blink", dy: -1, feet: [[0, 0], [0, 0]] },
  { wingA: 200, farWingA: 235, wingL: 13, hand: [2, -6], farHand: [3, -6], eyes: "blink", mouth: "yawn", dy: -1, hdy: -1 },
  { wingA: 200, farWingA: 235, wingL: 13, hand: [2, -6], farHand: [3, -6], eyes: "blink", mouth: "yawn", dy: -1, hdy: -1 },
  { wingA: 200, farWingA: 235, wingL: 13, hand: [2, -6], farHand: [3, -6], eyes: "blink", mouth: "yawn", dy: -1, hdy: -1 },
  { wingA: 215, wingL: 11, hand: [3, 0], farHand: [3, 0], eyes: "blink" },
  { dy: 1, eyes: "blink", mouth: "chew" },
  { eyes: "happy" },
  {},
];
const stretch = STRETCH.map((p) => pose(p));

const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11.5, 10, 10), "b");
  put(g, ellipse(13, 13, 5.5, 5), "a");
  put(g, polygon([[6, 3], [4, -0.5], [9, 2]]), "a");
  put(g, polygon([[13, 1.5], [14, -1], [16, 2.5]]), "a");
  put(g, polygon([[1, 9], [-1, 11], [1, 13]]), "a");
  put(g, stroke([[3, 15], [6, 19], [12, 20]], 2), "s");
  put(g, polygon([[12, 19], [16, 21], [13, 17]]), "a");
  stamp(g, ["o...o", ".o.o.", "o...o"], 8, 7);
  put(g, [[7, 11], [15, 11]], "p");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

// Bay: thân ngả ngang, chân co, đuôi duỗi sau; cánh vỗ lên-xuống, cánh xa lệch pha.
const FLAP = [270, 248, 222, 196, 170, 155, 190, 235];
const fly = FLAP.map((a, i) => {
  const bob = [0, 0, 1, 1, 1, 0, -1, -1][i];
  const cx = 16;
  const cy = 26 + bob;
  const w = waveAt(i);
  return compose(W, H, [
    wing([cx + 3, cy - 6], a + 12, 16, true),
    ...tail([[cx - 6, cy + 1], [cx - 10, cy + 2], [cx - 13, cy + 1 + w[1]], [cx - 15, cy - 1 + w[2] * 2]]),
    leg([cx - 3, cy + 4], [cx - 8, cy + 8], true),
    spikes([[cx - 4, cy - 5, 250], [cx - 8, cy - 3, 225]]),
    body(cx, cy, 10, 6.5),
    leg([cx + 1, cy + 5], [cx - 4, cy + 9]),
    ...head(17, 5 + bob, {}),
    arm([cx + 8, cy - 1], [cx + 10, cy + 3]),
    wing([cx, cy - 5], a, 16),
  ]);
});

/** Chi bám tường: bàn chân dựng đứng áp cột cuối, vuốt 'w' cắm vào tường. */
function cling(hip: Point, y: number, t: number, far = false): Part {
  const g = layer();
  put(g, stroke([hip, [44, y]], t), "b");
  put(g, ellipse(45, y + 0.5, 1.8, t * 0.6 + 0.4), "b");
  shade(g);
  put(g, [[46, y - 1], [46, y + 1]], "w", true);
  if (far) darken(g);
  return whole(g);
}

/** Leo tường phải: thân dựng, bụng áp tường, cánh khép dọc lưng, đuôi buông đung đưa; cặp chi chéo thay nhau vươn. */
const REACH = [-4, -3, -1, 0, 0, -2];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const a = REACH[f];
  const c = REACH[(f + 3) % 6];
  const by = f % 3 === 1 ? -1 : 0;
  const w = [0, 1, 2, 1, 0, -1][f];
  return compose(W, H, [
    wing([33, 19 + by], 105, 9, true),
    cling([39, 23 + by], 19 + c, 2, true),
    cling([39, 31 + by], 34 + a, 4, true),
    ...tail([[34, 32 + by], [31, 35], [27 + w, 36], [23 + w * 2, 34]]),
    spikes([[31, 21 + by, 180], [30, 26 + by, 180]]),
    body(37, 26 + by, 7, 9.5),
    cling([40, 32 + by], 36 + c, 4),
    wing([31, 19 + by], 105 + w * 2, 11),
    ...head(17, 1 + by, { eyes: f === 4 ? "blink" : "open" }),
    cling([41, 24 + by], 21 + a, 2),
  ]);
});

// Ngồi xổm: thân hạ, đầu chúi nhẹ, đuôi vểnh lên; bàn chân giữ cột như idle.
const squat = ([[1, "open"], [2, "lid"]] as [number, Eyes][]).map(([dy, eyes]) => pose({ dy, hdx: 1, tailUp: 7, wingA: 230, eyes }));

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  sitFrame({ eyes: "blink", hdy: -1, br: 1 }),
  sitFrame({ eyes: "blink", mouth: "open", hdy: 2 }),
  sitFrame({ eyes: "blink", hdy: 1 }),
];

const dragon: PetSpriteSet = {
  kind: "dragon",
  name: "Rồng",
  width: W,
  height: H,
  defaultColors: { body: "#4caf6b", accent: "#f6e05e" },
  animations: {
    idle: { frames: idle, fps: 5, loop: true },
    walk: { frames: walk, fps: 10, loop: true },
    run: { frames: run, fps: 13, loop: true },
    sit: { frames: sit, fps: 5, loop: true },
    sleep: { frames: sleep, fps: 2, loop: true },
    fall: { frames: fall, fps: 8, loop: true },
    drag: { frames: drag, fps: 6, loop: true },
    lie: { frames: lie, fps: 2, loop: true },
    eat: { frames: eat, fps: 4, loop: true },
    play: { frames: play, fps: 7, loop: true },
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
export default dragon;
