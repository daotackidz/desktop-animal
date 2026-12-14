import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Beak = "shut" | "open" | "down";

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
const at = (o: Point, deg: number, p: Point): Point => along(o, deg, [p])[0];

/** Elip xoay `deg` độ (dùng cho thân lắc lư). */
function tilted(cx: number, cy: number, rx: number, ry: number, deg: number, p = 2): Point[] {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  const R = Math.max(rx, ry) + 1;
  const out: Point[] = [];
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++)
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const X = x + 0.5 - cx;
      const Y = y + 0.5 - cy;
      if (Math.abs((X * c + Y * s) / rx) ** p + Math.abs((-X * s + Y * c) / ry) ** p <= 1) out.push([x, y]);
    }
  return out;
}

/** Đầu tròn 24x20: mũ tối, mặt nạ trắng quanh mắt có chóp nhọn giữa trán. */
function headGrid({ eyes = "open" }: Face): Grid {
  const g = grid(24, 20);
  put(g, ellipse(10.5, 10.8, 10.2, 8.9, 2.2), "b");
  shade(g);
  put(g, ellipse(11.5, 12.6, 9.2, 6.6, 2.2), "a", true);
  put(g, polygon([[8.2, 4], [10.5, 8.6], [12.8, 4]]), "b", true);
  put(g, [[2, 15], [3, 15], [17, 15], [18, 15]], "p", true);
  stamp(g, EYE[eyes], 4, 7);
  stamp(g, EYE[eyes], 12, 7);
  return g;
}

/** Đầu nghiêng hẳn sang phải: mặt nạ trắng dồn về phía mỏ, 1 mắt. */
function headSideGrid({ eyes = "open" }: Face): Grid {
  const g = grid(24, 20);
  put(g, ellipse(10.5, 10.8, 10.2, 8.9, 2.2), "b");
  shade(g);
  put(g, ellipse(14, 12.6, 7.4, 6.6, 2.2), "a", true);
  put(g, polygon([[11, 4.5], [13.2, 8.6], [15.4, 4.5]]), "b", true);
  put(g, [[16, 15], [17, 15]], "p", true);
  stamp(g, EYE[eyes], 12, 7);
  return g;
}

function beakGrid(b: Beak): Grid {
  const g = grid(6, 7);
  if (b === "shut") put(g, polygon([[0, 0.4], [4.5, 1.8], [0, 3.2]]), "y");
  if (b === "open") {
    put(g, polygon([[0, 0], [4.5, 1.2], [0, 2.4]]), "y");
    put(g, polygon([[0, 2.4], [2.5, 2.8], [0, 3.8]]), "p");
    put(g, polygon([[0, 3.8], [3.5, 4.4], [0, 5.4]]), "y");
  }
  if (b === "down") put(g, polygon([[0, 0], [3.5, 0], [1.5, 4.5]]), "y");
  return g;
}

/** Đầu nghiêng 3/4 + mỏ (part riêng để có viền). */
function head(x0: number, y0: number, face: Face = {}): Part[] {
  const x = Math.round(x0);
  const y = Math.round(y0);
  const beak = face.beak ?? "shut";
  return [part(face.side ? headSideGrid(face) : headGrid(face), x, y), part(beakGrid(beak), x + (beak === "down" ? 16 : 19), y + (beak === "down" ? 15 : 11))];
}

/** Cánh vây cứng, hẹp, chóp tròn; xoay quanh vai. */
function flipper(o: Point, deg: number, len = 10, wid = 2.6, far = false): Part {
  const g = layer();
  const L = len;
  const w = wid;
  put(g, polygon(along(o, deg, [[-1.5, -w], [L * 0.5, -w * 1.05], [L, -w * 0.5], [L + 0.6, w * 0.2], [L * 0.6, w * 0.95], [-1.5, w * 0.9]])), "b");
  shade(g);
  if (far) darken(g);
  return whole(g);
}

/** Đuôi cụt nhỏ hình nêm. */
function tail(o: Point, deg: number, len = 5): Part {
  const g = layer();
  put(g, polygon(along(o, deg, [[-2, -2.2], [len, -0.8], [len, 0.8], [-2, 2.2]])), "b");
  shade(g);
  return whole(g);
}

/** Bàn chân màng dẹt chĩa về trước; `y` là hàng đáy. */
function foot(x: number, y: number, far = false): Part {
  const g = layer();
  stamp(g, far ? [".yy..", "yyyy."] : [".yy...", "yyyyy."], Math.round(x), Math.round(y) - 1);
  return whole(g);
}

/** Thân trứng, bụng trắng phía trước; xoay `tilt` quanh điểm chạm đất. */
function bodyPart(pivot: Point, tilt: number, rx: number, ry: number): Part {
  const g = layer();
  const [cx, cy] = at(pivot, tilt, [0, -ry]);
  put(g, tilted(cx, cy, rx, ry, tilt, 2.1), "b");
  shade(g);
  const [bx, by] = at(pivot, tilt, [3.2, -ry * 0.9]);
  put(g, tilted(bx, by, rx * 0.62, ry * 0.86, tilt), "a", true);
  return whole(g);
}

interface Pose extends Face {
  dx?: number;
  dy?: number;
  /** Độ nghiêng thân (dương = chúi về trước). */
  tilt?: number;
  /** Ngồi thụp: thân thấp và bè hơn. */
  squash?: number;
  hdx?: number;
  hdy?: number;
  flipA?: number;
  farFlipA?: number;
  /** [x chân gần, nhấc chân gần, x chân xa, nhấc chân xa] (lệch so với chỗ đứng). */
  feet?: [number, number, number, number];
  tailA?: number;
  extra?: Part[];
}

function draw({ dx = 0, dy = 0, tilt = 0, squash = 0, hdx = 0, hdy = 0, flipA = 102, farFlipA, feet = [0, 0, 0, 0], tailA = 165, extra = [], ...face }: Pose): Frame {
  const pivot: Point = [21 + dx, FLOOR + 0.5 + dy];
  const ry = 10.5 - squash * 0.6;
  const rx = 9.6 + squash * 0.6;
  const [hx, hy] = at(pivot, tilt, [3, -ry * 2 - 3]);
  // Vây giơ cao thì dời vai ra sau và vẽ đè lên đầu để không bị che.
  const over = flipA >= 180;
  const shoulder = at(pivot, tilt, [over ? -2.5 : 0.5, -ry * 1.5]);
  const near = flipper(shoulder, flipA + tilt);
  const hd = head(hx - 10.5 + hdx, hy - 10.8 + squash + hdy, face);
  const [nx, nl, fx, fl] = feet;
  return compose(W, H, [
    ...(farFlipA !== undefined ? [flipper(at(pivot, tilt, [3.5, -ry * 1.55]), farFlipA + tilt, 10, 2.6, true)] : []),
    tail(at(pivot, tilt, [-8, -3]), tailA + tilt),
    foot(pivot[0] - 4 + fx, FLOOR - fl, true),
    bodyPart(pivot, tilt, rx, ry),
    foot(pivot[0] + 1 + nx, FLOOR - nl),
    ...(over ? [...hd, near] : [near, ...hd]),
    ...extra,
  ]);
}

// Tư thế giống hệt nhau dùng chung một object frame (cache dùng chung, đỡ RAM).
const memo = new Map<string, Frame>();
function pose(p: Pose): Frame {
  const k = JSON.stringify(p);
  let f = memo.get(k);
  if (!f) memo.set(k, (f = draw(p)));
  return f;
}

const IDLE: Pose[] = [
  {}, {}, { squash: 1 }, { squash: 1 }, {}, {}, { eyes: "blink" }, {}, { squash: 1 }, { squash: 1 },
  { flipA: 110 }, { flipA: 120 }, { flipA: 110 }, {}, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1, eyes: "blink" },
  { hdx: 1, hdy: 1 }, {}, { squash: 1 }, { squash: 1, tailA: 175 }, {},
];
const idle = IDLE.map(pose);

// Lạch bạch: thân lắc qua lắc lại quanh chân trụ, hai chân lê bước so le, vây xoè giữ thăng bằng.
const walk = [0, 1, 2, 3, 4, 5, 6, 7].map((f) => {
  const t = (f / 8) * Math.PI * 2;
  const s = Math.sin(t);
  const c = Math.cos(t);
  return pose({
    side: true,
    tilt: Math.round(5 * s),
    feet: [Math.round(-2 * c), Math.round(Math.max(0, s) * 2), Math.round(2 * c), Math.round(Math.max(0, -s) * 2)],
    flipA: 118 + Math.round(18 * Math.abs(s)),
    farFlipA: 128 + Math.round(18 * Math.abs(c)),
    tailA: 165 - Math.round(15 * s),
  });
});

// Chạy: chúi về trước, bước ngắn nhanh, vây dang ra sau.
const run = [0, 1, 2, 3, 4, 5].map((f) => {
  const t = (f / 6) * Math.PI * 2;
  const s = Math.sin(t);
  const c = Math.cos(t);
  return pose({
    side: true,
    tilt: 12 + Math.round(6 * s),
    dy: f % 3 === 1 ? -1 : 0,
    hdx: 1,
    feet: [Math.round(-3 * c), Math.round(Math.max(0, s) * 2), Math.round(3 * c), Math.round(Math.max(0, -s) * 2)],
    flipA: 150 + Math.round(20 * s),
    farFlipA: 160 - Math.round(20 * s),
    tailA: 175,
  });
});

/** Soi nửa trái lưới sang nửa phải (dáng ngồi chính diện). */
function symmetric(g: Grid): Grid {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}

/** Đầu nhìn thẳng 24x20: mặt nạ trắng hình tim, mỏ nhỏ giữa mặt. */
function headFront(x: number, y: number, { eyes = "open", beak = "shut" }: Face): Part[] {
  const g = grid(24, 20);
  put(g, ellipse(12, 10.8, 10.2, 8.9, 2.2), "b");
  shade(g);
  for (const row of g) for (let i = 0; i < 12; i++) row[23 - i] = row[i];
  put(g, ellipse(8, 11.4, 5.6, 5.6), "a", true);
  put(g, ellipse(16, 11.4, 5.6, 5.6), "a", true);
  put(g, ellipse(12, 15.4, 8.6, 4.4), "a", true);
  put(g, [[3, 15], [4, 15], [19, 15], [20, 15]], "p", true);
  stamp(g, EYE[eyes], 5, 7);
  stamp(g, EYE[eyes], 14, 7);
  const b = grid(6, 4);
  if (beak === "open") stamp(b, ["yyyyyy", "pppppp", "pppppp", ".yyyy."], 0, 0);
  else stamp(b, [".yyyy.", "..yy.."], 0, 0);
  return [part(g, x, y), part(b, x + 9, y + 12)];
}

interface Rest extends Face {
  /** Nhịp thở: thân bè thêm hai bên. */
  breath?: number;
  sway?: number;
  /** Thay đầu nhìn thẳng bằng các part khác (rỉa vây). */
  headParts?: Part[];
  /** Vây phải (người xem) giơ lên. */
  lift?: number;
  /** Hai vây vỗ nhẹ (độ). */
  flap?: number;
}
/** Ngồi chính diện: thân trứng bệt đất, bụng trắng, hai vây hai bên, hai bàn chân chĩa ra trước. */
function perch({ breath = 0, sway = 0, headParts, lift = 0, flap = 0, ...face }: Rest): Frame {
  // Đáy thân cao hơn sàn 2 ô để bàn chân gọn bên dưới (đặt vào ao thì nước chỉ che chân).
  const cy = 27;
  const g = layer();
  put(g, ellipse(24, cy, 11.5 + breath * 0.6, 9.5, 2.1), "b");
  shade(g);
  put(g, ellipse(24, cy + 1.5, 7.6, 8), "a", true);
  const feet = stamp(layer(), [".yyy.", "yyyyy"], 17, FLOOR - 1);
  return compose(W, H, [
    whole(symmetric(g)),
    whole(symmetric(feet)),
    flipper([15, cy - 4], 112 + flap, 10, 2.6),
    flipper([32, cy - 4], 68 - flap - lift * 70, 10, 2.6),
    ...(headParts ?? headFront(12 + sway, 2, face)),
  ]);
}

const SIT_KEYS: Rest[] = [
  {}, {}, { breath: 1 }, { breath: 1 }, {}, {}, { flap: 8 }, { flap: 8 },
  {}, { breath: 1 }, { breath: 1 }, { eyes: "blink" }, {}, {}, { eyes: "happy" }, { eyes: "happy", breath: 1 },
];
const restMemo = new Map<string, Frame>();
function rest(p: Rest): Frame {
  const k = JSON.stringify(p);
  let f = restMemo.get(k);
  if (!f) restMemo.set(k, (f = perch(p)));
  return f;
}
const sit = SIT_KEYS.map(rest);

const dizzy = [0, 1, 0, -1].map((s, i) => perch({ sway: s, eyes: "dizzy", beak: i % 2 ? "open" : "shut", flap: i % 2 ? 6 : 0 }));

// Ngủ gật đứng: thân thụp xuống, đầu gục trước ngực, vây buông; thở phập phồng.
const sleep = [0, 1, 2, 1].map((b) => pose({ squash: 2 + (b > 1 ? 1 : 0), hdx: 1, hdy: 2 + (b > 0 ? 1 : 0), eyes: "sleep", flipA: 98, tilt: 3 }));

// Nằm sấp trên bụng (kiểu trượt băng): thân dài sát đất, vây xuôi ra sau, chân duỗi phía đuôi.
const LIE: [number, Eyes][] = [[0, "sleep"], [1, "sleep"], [2, "sleep"], [1, "sleep"], [0, "sleep"], [1, "lid"], [2, "sleep"], [1, "sleep"]];
const lie = LIE.map(([b, eyes]) => {
  const ry = 6.6 + b * 0.3;
  const cy = FLOOR + 0.5 - ry;
  const g = layer();
  put(g, ellipse(21, cy, 15, ry, 2.1), "b");
  shade(g);
  put(g, ellipse(24, cy + ry * 0.75, 12, ry * 0.45), "a", true);
  const toes = stamp(layer(), ["yy..", "yyyy"], 3, FLOOR - 3);
  return compose(W, H, [
    whole(toes),
    whole(g),
    flipper([25, cy - 1], 176 - b * 2, 11, 2.6),
    ...head(25, 12 - (b > 1 ? 1 : 0), { eyes }),
  ]);
});

const fall = [0, 1].map((k) =>
  pose({ dy: -2, eyes: "wide", beak: "open", flipA: 215 + k * 30, farFlipA: 240 + k * 25, feet: [1, 1 + k, -1, 2 - k], tailA: 180 + k * 10 }),
);

// Bị xách: thân thõng, vây dang hai bên, chân đung đưa.
const drag = [0, 1, 0, -1, 0, 1, 0, -1].map((d, i) => {
  const cx = 24;
  const cy = 26;
  const g = layer();
  put(g, ellipse(cx, cy, 8.5, 9.5, 2.1), "b");
  shade(g);
  put(g, ellipse(cx + 2.5, cy + 1, 5.2, 8), "a", true);
  return compose(W, H, [
    flipper([cx + 3, cy - 5], 70 - d * 8, 9, 2.4, true),
    foot(cx - 4 + d, 37, true),
    whole(g),
    foot(cx + d, 37),
    flipper([cx - 3, cy - 5], 118 - d * 8, 9, 2.4),
    ...head(13, 0, { eyes: i === 4 ? "blink" : "lid" }),
  ]);
});

/** Cá nằm trên đất, bị cắn dần từ đầu (n = số khúc còn lại, 0..4). */
function fish(n: number): Part {
  const g = layer();
  put(g, polygon([[31, 33], [35.5, 35.8], [31, 38.6]]), "w");
  const keep = 36 + n * 2.6;
  put(g, ellipse(40.5, 35.8, 6, 2.6).filter(([x]) => x < keep), "w");
  put(g, ([[36, 34], [37, 34], [38, 34], [39, 34], [40, 34], [41, 34], [42, 34]] as Point[]).filter(([x]) => x < keep), "l", true);
  if (n >= 4) put(g, [[44, 35]], "e");
  return whole(g);
}
const BITE: [number, number][] = [[0, 4], [1, 4], [0, 3], [1, 3], [0, 2], [1, 2], [0, 1], [0, 1]];
const eat = BITE.map(([down, n], i) =>
  pose(
    down
      ? { tilt: 14, hdx: 4, hdy: 7, beak: "down", eyes: "happy", flipA: 130, extra: [fish(n)] }
      : { hdx: 1, hdy: i % 4 === 0 ? 1 : 2, beak: i === 6 ? "open" : "shut", eyes: i === 7 ? "happy" : "open", flipA: 115, extra: [fish(n)] },
  ),
);

// Nhảy cẫng vỗ vây, kêu vui.
const PLAY: Pose[] = [
  { squash: 2, eyes: "happy", flipA: 120, farFlipA: 130 },
  { dy: -3, feet: [0, 1, 0, 1], eyes: "happy", beak: "open", flipA: 200, farFlipA: 215 },
  { dy: -5, feet: [1, 2, -1, 2], eyes: "happy", beak: "open", flipA: 230, farFlipA: 245 },
  { dy: -3, feet: [0, 1, 0, 1], eyes: "happy", beak: "open", flipA: 190, farFlipA: 200 },
  { squash: 1, eyes: "happy", flipA: 130, farFlipA: 140 },
  { tilt: -4, eyes: "happy", flipA: 150, farFlipA: 120 },
  { tilt: 4, eyes: "happy", flipA: 120, farFlipA: 150 },
  { eyes: "happy", flipA: 110 },
];
const play = PLAY.map(pose);

// Vươn vai: rướn cổ, vây giơ ra sau, há mỏ ngáp.
const STRETCH: Pose[] = [
  {},
  { flipA: 130, farFlipA: 140, tilt: -2 },
  { flipA: 165, farFlipA: 175, tilt: -4, hdy: -1, eyes: "blink" },
  { flipA: 190, farFlipA: 200, tilt: -5, hdy: -2, eyes: "sleep", beak: "open" },
  { flipA: 190, farFlipA: 200, tilt: -5, hdy: -2, eyes: "sleep", beak: "open" },
  { flipA: 190, farFlipA: 200, tilt: -5, hdy: -2, eyes: "sleep", beak: "open" },
  { flipA: 160, farFlipA: 170, tilt: -3, hdy: -1, eyes: "blink" },
  { squash: 1, eyes: "blink" },
  { eyes: "happy" },
  {},
];
const stretch = STRETCH.map(pose);

const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11, 10, 10), "b");
  put(g, ellipse(13, 13, 7, 6.5), "a");
  put(g, stroke([[3, 9], [5, 14], [9, 18]], 2), "s");
  put(g, polygon([[19, 9], [22, 10.5], [19, 12]]), "y");
  stamp(g, ["o...o", ".o.o.", "o...o"], 12, 8);
  put(g, [[10, 13], [18, 13]], "p");
  put(g, [[4, 19], [5, 19], [6, 20]], "y");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

/** Bàn chân áp tường phải: dẹt dọc theo tường. */
function wallFoot(y: number, far = false): Part {
  const g = layer();
  stamp(g, far ? ["y.", "yy", "yy"] : ["y.", "yy", "yy", "y."], 45, y);
  return whole(g);
}
// Leo tường phải: thân dựng, bụng áp tường, hai vây thay nhau bám rướn lên, chân đạp so le.
const REACH = [-3, -2, -1, 0, 0, -2];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const by = f % 3 === 1 ? -1 : 0;
  const g = layer();
  put(g, ellipse(37, 25 + by, 8, 11, 2.1), "b");
  shade(g);
  put(g, ellipse(40.5, 26 + by, 4.6, 9), "a", true);
  return compose(W, H, [
    flipper([38, 21 + by], -35 + REACH[(f + 3) % 6] * 6, 9, 2.4, true),
    wallFoot(33 + REACH[(f + 3) % 6], true),
    tail([31, 34 + by], 120, 4),
    whole(g),
    wallFoot(32 + REACH[f]),
    ...head(21, 0 + by, { eyes: f === 4 ? "blink" : "open" }),
    flipper([36, 28 + by], -15 + REACH[f] * 6, 10, 2.4),
  ]);
});

const yawn = ([
  {},
  { eyes: "blink" },
  { eyes: "sleep", beak: "open", breath: 1, flap: 6 },
  { eyes: "sleep", beak: "open", breath: 1, flap: 10 },
  { eyes: "blink" },
  {},
] as Rest[]).map(rest);

// Rỉa vây: đầu quay sang vây phải đang giơ, mỏ chúc xuống chải lông.
const groom = ([[6, 1, "happy"], [7, 0.85, "sleep"], [8, 0.75, "happy"], [7, 0.85, "sleep"]] as [number, number, Eyes][]).map(([y, lift, eyes]) =>
  perch({ lift, headParts: head(17, y, { eyes, beak: "down" }) }),
);

// Ngồi xổm: thân chúi trước, đuôi chổng lên; khung 2 nhắm chặt mắt, thân thấp thêm 1 ô.
const squat = [
  pose({ tilt: 12, squash: 1.5, hdx: 1, flipA: 120, extra: [tail([12, 32], 222, 7)] }),
  pose({ tilt: 12, squash: 2.5, hdx: 1, eyes: "lid", flipA: 120, extra: [tail([12, 33], 226, 7)] }),
];

// Trượt bụng: thân ngang sát đất (cao ≤ 14 ô), đầu nhô trước, vây ép thân duỗi ra sau, chân duỗi sau; khung 2 vây lệch 1 ô như chèo.
const slide = [0, 1].map((k) => {
  const g = layer();
  put(g, ellipse(20, 33, 15, 5.5, 2.1), "b");
  shade(g);
  put(g, ellipse(22, 37, 13, 2.2), "a", true);
  const h = layer();
  put(h, ellipse(37, 32.3, 7.2, 6.2, 2.2), "b");
  shade(h);
  put(h, ellipse(39.5, 34, 5.6, 4.4), "a", true);
  stamp(h, [".ee.", "ewwe", "eeee", ".ee."], 39, 29);
  put(h, [[36, 35], [37, 35]], "p", true);
  const beak = put(layer(), polygon([[43.5, 31.5], [47, 33], [43.5, 34.5]]), "y");
  const toes = stamp(layer(), ["yy..", "yyyy", "yy.."], 2 - k, FLOOR - 3);
  return compose(W, H, [
    whole(toes),
    whole(g),
    flipper([27 - k, 31], 180 - k * 4, 11, 2.2),
    whole(h),
    whole(beak),
  ]);
});

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  perch({ breath: 1, headParts: headFront(12, 1, { eyes: "blink" }) }),
  perch({ headParts: headFront(12, 5, { eyes: "blink", beak: "open" }) }),
  perch({ headParts: headFront(12, 3, { eyes: "blink" }) }),
];

const penguin: PetSpriteSet = {
  kind: "penguin",
  name: "Cánh cụt",
  width: W,
  height: H,
  defaultColors: { body: "#2b3445", accent: "#f4f6fb" },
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
    play: { frames: play, fps: 8, loop: true },
    stretch: { frames: stretch, fps: 5, loop: false },
    dizzy: { frames: dizzy, fps: 4, loop: true },
    tumble: { frames: tumble, fps: 12, loop: true },
    climb: { frames: climb, fps: 8, loop: true },
    yawn: { frames: yawn, fps: 5, loop: false },
    groom: { frames: groom, fps: 4, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
    sneeze: { frames: sneeze, fps: 4, loop: false },
    slide: { frames: slide, fps: 6, loop: true },
  },
};
export default penguin;
