import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Bill = "shut" | "open" | "down";

const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeeee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", ".....", "....."],
  sleep: [".....", ".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo.", "....."],
  lid: [".....", "ooooo", "eeeee", "ewwee", "eeeee", ".eee."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o", "....."],
};

// Mỏ dẹt đầu tròn nhìn nghiêng: [dx, dy so với đầu, hình].
const BILL: Record<Bill, [number, number, string[]]> = {
  shut: [17, 9, ["yyyyy..", "yyyyyyy", "yyyyyyy", ".yyyyy."]],
  open: [17, 8, ["yyyyyy.", "yyyyyyy", "pppp...", "ppp....", "yyyyy..", "yyyy..."]],
  down: [14, 14, ["yyyy", "yyyy", "yyyy", "yyyy", ".yy."]],
};

interface Face {
  eyes?: Eyes;
  bill?: Bill;
  /** Đầu nghiêng hẳn (1 mắt) khi đi/chạy ngang. */
  side?: boolean;
}

const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);
const mirror = (g: Grid): Grid => g.map((r) => [...r].reverse());
const darken = (g: Grid): Grid => {
  for (const row of g) row.forEach((c, x) => c !== "." && (row[x] = c === "l" || c === "a" ? "b" : "s"));
  return g;
};

/** Đổi toạ độ (u dọc trục, v vuông góc) sang lưới, trục xoay `deg` độ quanh `o` (y hướng xuống). */
function along(o: Point, deg: number, uv: readonly Point[]): Point[] {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return uv.map(([u, v]) => [o[0] + u * c - v * s, o[1] + u * s + v * c]);
}
const at = (o: Point, deg: number, p: Point): Point => along(o, deg, [p])[0];

/** Elip xoay `deg` độ (thân lắc lư). */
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

/** Đầu tròn 22x19 có chỏm lông tơ, mắt to, má hồng. */
function headGrid({ eyes = "open" }: Face): Grid {
  const g = grid(22, 19);
  put(g, ellipse(10, 9.8, 9.6, 8.6, 2.2), "b");
  put(g, polygon([[7.5, 2.5], [8.3, -0.4], [10, 1.6], [11.8, -0.6], [12.6, 2.5]]), "b");
  shade(g);
  put(g, [[9, 1], [11, 1]], "s", true);
  put(g, [[2, 13], [3, 13], [16, 13], [17, 13]], "p", true);
  stamp(g, EYE[eyes], 4, 6);
  stamp(g, EYE[eyes], 11, 6);
  return g;
}

/** Đầu nghiêng hẳn sang phải: 1 mắt, chỏm tơ chĩa ra sau. */
function headSideGrid({ eyes = "open" }: Face): Grid {
  const g = grid(22, 19);
  put(g, ellipse(10, 9.8, 9.6, 8.6, 2.2), "b");
  put(g, polygon([[3.5, 3.5], [2.5, 0.2], [5, 1.8], [6.8, -0.4], [8.5, 2.8]]), "b");
  shade(g);
  put(g, [[5, 1], [7, 1]], "s", true);
  put(g, [[15, 13], [16, 13]], "p", true);
  stamp(g, EYE[eyes], 11, 6);
  return g;
}

/** Đầu + mỏ (mỏ là part riêng để có viền); `flip` = quay ra sau, giấu mỏ. */
function head(x0: number, y0: number, face: Face = {}, flip = false, side = false): Part[] {
  const x = Math.round(x0);
  const y = Math.round(y0);
  const h = side ? headSideGrid(face) : headGrid(face);
  if (flip) return [part(mirror(h), x, y)];
  const [bx, by, rows] = BILL[face.bill ?? "shut"];
  return [part(h, x, y), part(stamp(grid(7, 6), rows, 0, 0), x + bx, y + by)];
}

/** Cánh lá màu accent, vạch lông 's'. */
function wing(o: Point, deg: number, len = 11, wid = 4.2, far = false): Part {
  const g = layer();
  const L = len;
  const w = wid;
  put(g, polygon(along(o, deg, [[-2, -w * 0.85], [L * 0.4, -w], [L * 0.85, -w * 0.55], [L + 1, 0], [L * 0.7, w * 0.6], [L * 0.3, w * 0.85], [-2, w * 0.7]])), "a");
  for (const v of [-0.3, 0.25]) put(g, stroke(along(o, deg, [[L * 0.45, v * w], [L * 0.9, v * w * 0.3]]), 1), "s", true);
  if (far) darken(g);
  return whole(g);
}

/** Chân ngắn + bàn chân màng chĩa trước; `foot` là hàng đáy. */
function leg(x: number, top: number, foot: number, far = false): Part {
  const g = layer();
  const fx = Math.round(x);
  if (foot - 1 > top) put(g, stroke([[fx, Math.round(top)], [fx, foot - 1]], 1), "y");
  stamp(g, far ? [".yy..", "yyyy."] : [".yy...", "yyyyy."], fx - 1, foot - 1);
  return whole(g);
}

/** Thân bầu dục + đuôi vểnh + cổ nối tới đầu; xoay `tilt` quanh điểm giữa hai chân. */
function bodyGrid(pivot: Point, tilt: number, rx: number, ry: number, lift: number, neckTo: Point | null, tailA: number): Grid {
  const g = layer();
  const [cx, cy] = at(pivot, tilt, [0, -lift - ry]);
  put(g, tilted(cx, cy, rx, ry, tilt, 2.2), "b");
  const to = at(pivot, tilt, [-rx + 3, -lift - ry - 1.5]);
  const ta = 205 + tilt + tailA;
  put(g, polygon(along(to, ta, [[0, -3], [7, -1.8], [8.2, 0], [6.5, 1.4], [0, 3.6]])), "b");
  if (neckTo) put(g, stroke([at(pivot, tilt, [6.5, -lift - ry * 1.6]), neckTo], 7), "b");
  shade(g);
  put(g, polygon(along(to, ta, [[5, -2.2], [8.2, 0], [6.5, 1.4], [5, 2.2]])), "a", true);
  return g;
}

interface Pose extends Face {
  dx?: number;
  dy?: number;
  /** Độ nghiêng thân (dương = chúi về trước). */
  tilt?: number;
  squash?: number;
  /** Ngực phồng thêm (ô). */
  puff?: number;
  hdx?: number;
  hdy?: number;
  wingA?: number;
  farWingA?: number;
  wingL?: number;
  /** [x chân gần, nhấc chân gần, x chân xa, nhấc chân xa]. */
  feet?: [number, number, number, number];
  tailA?: number;
  extra?: Part[];
}

function draw({ dx = 0, dy = 0, tilt = 0, squash = 0, puff = 0, hdx = 0, hdy = 0, wingA = 172, farWingA, wingL = 11, feet = [0, 0, 0, 0], tailA = 0, extra = [], ...face }: Pose): Frame {
  const pivot: Point = [20 + dx, FLOOR + 0.5 + dy];
  const ry = 8 - squash * 0.5 + puff * 0.5;
  const rx = 11.5 + squash * 0.5 + puff * 0.5;
  const lift = Math.max(0, 2.5 - squash);
  const [hx, hy] = at(pivot, tilt, [8.5, -lift - 16 - 6.5]);
  const hc: Point = [hx + hdx, hy + squash + hdy];
  const body = whole(bodyGrid(pivot, tilt, rx, ry, lift, [hc[0] - 1, hc[1] + 3], tailA));
  // Cánh giơ cao thì dời vai ra sau và vẽ đè lên đầu.
  const over = wingA >= 200;
  const near = wing(at(pivot, tilt, [over ? -2 : 3, -lift - ry - 2]), wingA + tilt, wingL);
  const hd = head(hc[0] - 10, hc[1] - 9.8, face, false, face.side);
  const bottom = at(pivot, tilt, [0, -lift])[1];
  const [nx, nl, fx, fl] = feet;
  return compose(W, H, [
    ...(farWingA !== undefined ? [wing(at(pivot, tilt, [5, -lift - ry - 3]), farWingA + tilt, wingL, 4.2, true)] : []),
    leg(pivot[0] - 3 + fx, bottom - 3, FLOOR - fl, true),
    body,
    leg(pivot[0] + 2 + nx, bottom - 3, FLOOR - nl),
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
  { tailA: 10 }, { tailA: -6 }, { tailA: 10 }, {}, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1 }, { hdx: 1, hdy: 1, eyes: "blink" },
  { hdx: 1, hdy: 1 }, {}, { squash: 1 }, { squash: 1, wingA: 166 }, {},
];
const idle = IDLE.map(pose);

// Lạch bạch: thân nghiêng qua lại ±1 ô quanh chân trụ, bước so le, đuôi ngoáy ngược chiều.
const walk = [0, 1, 2, 3, 4, 5, 6, 7].map((f) => {
  const t = (f / 8) * Math.PI * 2;
  const s = Math.sin(t);
  const c = Math.cos(t);
  return pose({
    side: true,
    tilt: Math.round(5 * s),
    hdy: f % 4 === 2 ? -1 : 0,
    feet: [Math.round(-2.5 * c), Math.round(Math.max(0, s) * 2), Math.round(2.5 * c), Math.round(Math.max(0, -s) * 2)],
    wingA: 172 + Math.round(8 * s),
    tailA: -Math.round(12 * s),
  });
});

// Chạy: chúi trước, cánh dang vỗ, bước ngắn nhanh.
const run = [0, 1, 2, 3, 4, 5].map((f) => {
  const t = (f / 6) * Math.PI * 2;
  const s = Math.sin(t);
  const c = Math.cos(t);
  return pose({
    side: true,
    tilt: 9 + Math.round(4 * s),
    dy: f % 3 === 1 ? -1 : 0,
    hdx: 1,
    feet: [Math.round(-3 * c), Math.round(Math.max(0, s) * 2), Math.round(3 * c), Math.round(Math.max(0, -s) * 2)],
    wingA: f % 2 ? 235 : 205,
    farWingA: f % 2 ? 210 : 240,
    tailA: 8,
  });
});

/** Soi nửa trái lưới sang nửa phải (dáng ngồi chính diện). */
function symmetric(g: Grid): Grid {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}

/** Đầu nhìn thẳng 24x20: chỏm lông giữa đỉnh, mỏ dẹt bè ngang giữa mặt. */
function headFront(x: number, y: number, { eyes = "open", bill = "shut" }: Face): Part[] {
  const g = grid(24, 20);
  put(g, ellipse(12, 10.8, 10.2, 8.9, 2.2), "b");
  put(g, polygon([[9.5, 3.5], [10.5, 0], [12, 2.2], [13.5, 0], [14.5, 3.5]]), "b");
  shade(g);
  for (const row of g) for (let i = 0; i < 12; i++) row[23 - i] = row[i];
  put(g, [[11, 2], [12, 2]], "s", true);
  put(g, [[3, 14], [4, 14], [19, 14], [20, 14]], "p", true);
  stamp(g, EYE[eyes], 5, 7);
  stamp(g, EYE[eyes], 14, 7);
  const b = stamp(grid(8, 5), bill === "open" ? [".yyyyyy.", "yyyyyyyy", ".pppppp.", ".pppppp.", "..yyyy.."] : [".yyyyyy.", "yyyyyyyy", "yyyyyyyy", ".yyyyyy."], 0, 0);
  return [part(g, x, y), part(b, x + 8, y + 12)];
}

interface Rest extends Face {
  breath?: number;
  sway?: number;
  /** Thay đầu nhìn thẳng bằng các part khác (rỉa cánh). */
  headParts?: Part[];
  /** Cánh phải (người xem) xoè ra. */
  lift?: number;
  tailA?: number;
}
/** Ngồi chính diện: thân tròn, hai cánh ôm hai bên, đuôi vểnh một bên; chân gọn dưới thân (đặt vào ao thì nước chỉ che chân). */
function perch({ breath = 0, sway = 0, headParts, lift = 0, tailA = 0, ...face }: Rest): Frame {
  const cy = 27;
  const g = layer();
  put(g, ellipse(24, cy, 12.5 + breath * 0.6, 9.5, 2.1), "b");
  shade(g);
  const feet = stamp(layer(), [".yyy.", "yyyyy"], 17, FLOOR - 1);
  const tl = layer();
  put(tl, polygon(along([16, cy + 3], 205 + tailA, [[0, -3], [7, -1.8], [8.2, 0], [6.5, 1.4], [0, 3.6]])), "b");
  shade(tl);
  put(tl, polygon(along([16, cy + 3], 205 + tailA, [[5, -2.2], [8.2, 0], [6.5, 1.4], [5, 2.2]])), "a", true);
  return compose(W, H, [
    whole(tl),
    whole(symmetric(g)),
    whole(symmetric(feet)),
    wing([15, cy - 4], 100, 11, 4),
    wing([33, cy - 4], 80 - lift * 40, 11, 4 + lift * 0.5),
    ...(headParts ?? headFront(12 + sway, 1, face)),
  ]);
}

const restMemo = new Map<string, Frame>();
function rest(p: Rest): Frame {
  const k = JSON.stringify(p);
  let f = restMemo.get(k);
  if (!f) restMemo.set(k, (f = perch(p)));
  return f;
}
const SIT: Rest[] = [
  {}, {}, { breath: 1 }, { breath: 1 }, {}, {}, { tailA: 8 }, { tailA: -6 },
  {}, { breath: 1 }, { breath: 1 }, { eyes: "blink" }, {}, {}, { eyes: "happy" }, { eyes: "happy", breath: 1 },
];
const sit = SIT.map(rest);

const dizzy = [0, 1, 0, -1].map((s, i) => perch({ sway: s, eyes: "dizzy", bill: i % 2 ? "open" : "shut" }));

/** Thân bệt đất (ngủ, nằm): bầu dục + đuôi vểnh. */
function restBody(cx: number, cy: number, rx: number, ry: number, tailA = 0): Part {
  return whole(bodyGrid([cx, cy + ry], 0, rx, ry, 0, null, tailA));
}

// Ngủ: quay đầu ra sau gối lên lưng, mỏ giấu vào lông; thở phập phồng.
const sleep = [0, 1, 2, 1].map((b) => {
  const ry = 8.6 + b * 0.4;
  const cy = FLOOR + 0.5 - ry;
  return compose(W, H, [
    restBody(23, cy, 13 + b * 0.3, ry, -10),
    ...head(9, 11 - (b > 1 ? 1 : 0), { eyes: "sleep" }, true),
    wing([27, cy - 1], 176, 13, 4.6),
  ]);
});

// Nằm phục kiểu bánh mì: thân dài sát đất, cổ rụt, đầu tựa trước; thở, đuôi khẽ ngoáy.
const LIE: [number, number, Eyes][] = [[0, 0, "sleep"], [1, 0, "sleep"], [2, 8, "sleep"], [1, 8, "sleep"], [0, 0, "sleep"], [1, 0, "lid"], [2, 8, "sleep"], [1, 8, "sleep"]];
const lie = LIE.map(([b, ta, eyes]) => {
  const ry = 7 + b * 0.3;
  const cy = FLOOR + 0.5 - ry;
  return compose(W, H, [
    restBody(21, cy, 14.5, ry, ta - 15),
    wing([25, cy - 2], 176, 14, 4.4),
    ...head(22, 13 - (b > 1 ? 1 : 0), { eyes }),
  ]);
});

const fall = [0, 1].map((k) =>
  pose({ dy: -2, eyes: "wide", bill: "open", wingA: 215 + k * 30, farWingA: 245 + k * 20, wingL: 13, feet: [1, 1 + k, -1, 2 - k], tailA: 10 + k * 8 }),
);

// Bị xách: thân thõng, cánh dang, chân đung đưa.
const drag = [0, 1, 0, -1, 0, 1, 0, -1].map((d, i) => {
  const cx = 24;
  const cy = 27;
  const g = layer();
  put(g, ellipse(cx, cy, 8.5, 9, 2.1), "b");
  shade(g);
  return compose(W, H, [
    wing([cx + 4, cy - 4], 72 - d * 6, 11, 4, true),
    leg(cx - 3 + d, cy + 6, FLOOR, true),
    whole(g),
    leg(cx + 2 + d, cy + 6, FLOOR),
    wing([cx - 3, cy - 4], 115 - d * 6, 11, 4),
    ...head(14, 1, { eyes: i === 4 ? "blink" : "lid" }),
  ]);
});

/** Bèo vụn trên đất, mổ dần (n = số cụm còn lại). */
function weed(n: number): Part {
  const g = layer();
  const spots: Point[] = [[37, 37], [33, 37], [41, 37], [35, 36]];
  for (const [x, y] of spots.slice(0, n)) put(g, [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1], [x + 2, y + 1]], "g");
  return whole(g);
}
const PECK: [number, number][] = [[0, 4], [1, 4], [0, 3], [1, 3], [0, 3], [1, 2], [0, 2], [0, 2]];
const eat = PECK.map(([down, n], i) =>
  pose(
    down
      ? { tilt: 12, hdx: -3, hdy: 10, bill: "down", eyes: "happy", tailA: 18, extra: [weed(n)] }
      : { hdx: 1, hdy: i % 4 === 0 ? 1 : 2, eyes: i === 6 ? "blink" : "open", tailA: 8, extra: [weed(n)] },
  ),
);

// Bới đất: mỏ chúi sát đất, hất lên rồi xúc xuống, chân bước tại chỗ.
const dig = [
  pose({ tilt: 14, hdx: 0, hdy: 9, bill: "down", eyes: "happy", tailA: 20, feet: [0, 1, 0, 0] }),
  pose({ tilt: 8, hdx: 1, hdy: 5, bill: "down", eyes: "happy", tailA: 14, feet: [0, 0, 0, 1] }),
  pose({ tilt: 14, hdx: 0, hdy: 9, bill: "open", eyes: "happy", tailA: 22, feet: [0, 0, 0, 1] }),
  pose({ tilt: 10, hdx: 0, hdy: 7, bill: "down", eyes: "blink", tailA: 16, feet: [0, 1, 0, 0] }),
];

// Nhún nhảy quạc quạc, vỗ cánh.
const PLAY: Pose[] = [
  { squash: 1, eyes: "happy", tailA: 10 },
  { dy: -2, feet: [0, 1, 0, 1], eyes: "happy", bill: "open", wingA: 215, farWingA: 235, tailA: 18 },
  { dy: -3, feet: [0, 2, 0, 2], eyes: "happy", bill: "open", wingA: 240, farWingA: 215, tailA: 22 },
  { dy: -2, feet: [0, 1, 0, 1], eyes: "happy", wingA: 210, farWingA: 240, tailA: 12 },
  { squash: 1, eyes: "happy", tailA: -8 },
  { tilt: -4, eyes: "happy", bill: "open", tailA: 15 },
  { tilt: 4, eyes: "happy", tailA: -10 },
  { eyes: "happy" },
];
const play = PLAY.map(pose);

// Duỗi một cánh ra sau-xuống, kèm ngáp.
const STRETCH: Pose[] = [
  {},
  { wingA: 160, wingL: 12, tailA: 8 },
  { wingA: 148, wingL: 14, tailA: 14, eyes: "blink" },
  { wingA: 142, wingL: 15, tailA: 18, eyes: "sleep", bill: "open", hdy: -1 },
  { wingA: 142, wingL: 15, tailA: 18, eyes: "sleep", bill: "open", hdy: -1 },
  { wingA: 142, wingL: 15, tailA: 18, eyes: "sleep", bill: "open", hdy: -1 },
  { wingA: 152, wingL: 13, tailA: 12, eyes: "blink" },
  { squash: 1, eyes: "blink" },
  { eyes: "happy" },
  {},
];
const stretch = STRETCH.map(pose);

const BALL = (() => {
  const g = grid(22, 22);
  put(g, ellipse(11, 11, 10, 10), "b");
  put(g, polygon([[8, 3], [9, 0], [11, 2], [13, 0], [14, 3]]), "b");
  put(g, ellipse(8, 13, 5, 4), "a");
  stamp(g, ["yyy.", "yyyy", "yyyy", "yyy."], 18, 9);
  stamp(g, ["o...o", ".o.o.", "o...o"], 11, 6);
  put(g, [[10, 12], [17, 13]], "p");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(22, 22);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 13, 17)]);
});

// Bay thấp: thân nằm ngang, chân co, cánh gần + cánh xa lệch pha.
const FLAP = [250, 228, 200, 172, 145, 125, 160, 215];
const fly = FLAP.map((a, i) => {
  const bob = [0, 0, 1, 1, 1, 0, -1, -1][i];
  return compose(W, H, [
    wing([27, 19 + bob], a + 12, 14, 5, true),
    whole(put(layer(), [[17, 31 + bob], [18, 31 + bob], [19, 31 + bob], [21, 31 + bob], [22, 31 + bob]], "y")),
    restBody(21, 24 + bob, 12, 7, -15),
    ...head(21, 6 + bob, { eyes: "open" }),
    wing([24, 20 + bob], a, 14, 5),
  ]);
});

/** Chân bám tường phải: cẳng ngang, màng chân dựng dọc tường. */
function grip(y: number, far = false): Part {
  const g = layer();
  put(g, stroke([[40, y], [44, y]], 1), "y");
  stamp(g, far ? ["y.", "yy", "y."] : ["y.", "yy", "yy", "y."], 45, y - 1);
  return whole(g);
}
// Leo tường phải: thân dựng, cánh vỗ đỡ, hai chân thay nhau đạp lên.
const REACH = [-3, -2, -1, 0, 0, -2];
const CLIMB_WING = [110, 125, 145, 130, 115, 105];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const by = f % 3 === 1 ? -1 : 0;
  const g = layer();
  put(g, ellipse(37, 24 + by, 7.5, 10, 2.1), "b");
  put(g, polygon(along([36, 31 + by], 105, [[0, -3], [7, -1.8], [8.2, 0], [6.5, 1.4], [0, 3.6]])), "b");
  shade(g);
  return compose(W, H, [
    wing([36, 20 + by], CLIMB_WING[(f + 1) % 6] + 10, 11, 4, true),
    grip(31 + REACH[(f + 3) % 6], true),
    whole(g),
    grip(28 + REACH[f]),
    ...head(21, 2 + by, { eyes: f === 4 ? "blink" : "open" }),
    wing([30, 23 + by], CLIMB_WING[f], 11, 4),
  ]);
});

const yawn = ([
  {},
  { eyes: "blink" },
  { eyes: "sleep", bill: "open", breath: 1 },
  { eyes: "sleep", bill: "open", breath: 1 },
  { eyes: "blink" },
  {},
] as Rest[]).map(rest);

// Rỉa cánh: đầu quay sang cánh phải, mỏ chúc xuống chải lông.
const groom = ([[6, 1, "happy"], [7, 0.9, "sleep"], [8, 0.8, "happy"], [7, 0.9, "sleep"]] as [number, number, Eyes][]).map(([y, lift, eyes]) =>
  perch({ lift, headParts: head(17, y, { eyes, bill: "down" }) }),
);

// Ngồi xổm: thân chúi trước, đuôi chổng; khung 2 nhắm chặt, thấp thêm 1 ô.
const squat = [
  pose({ tilt: 10, squash: 1.5, hdx: 1, tailA: 25 }),
  pose({ tilt: 10, squash: 2.5, hdx: 1, eyes: "lid", tailA: 30 }),
];

// Kêu quạc: ngửa đầu → vươn cổ há mỏ → ưỡn ngực.
const call = [
  pose({ tilt: -3, hdy: -2 }),
  pose({ tilt: -5, hdx: 2, hdy: -3, bill: "open", eyes: "happy", tailA: 10 }),
  pose({ tilt: -5, hdx: 2, hdy: -3, bill: "open", eyes: "happy", tailA: 14, puff: 1 }),
];

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  perch({ breath: 1, headParts: headFront(12, 0, { eyes: "blink" }) }),
  perch({ headParts: headFront(12, 4, { eyes: "blink", bill: "open" }) }),
  perch({ headParts: headFront(12, 2, { eyes: "blink" }) }),
];

const duck: PetSpriteSet = {
  kind: "duck",
  name: "Vịt",
  width: W,
  height: H,
  defaultColors: { body: "#f6d84a", accent: "#f9e9a0" },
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
    dig: { frames: dig, fps: 6, loop: true },
    play: { frames: play, fps: 8, loop: true },
    stretch: { frames: stretch, fps: 5, loop: false },
    dizzy: { frames: dizzy, fps: 4, loop: true },
    tumble: { frames: tumble, fps: 12, loop: true },
    fly: { frames: fly, fps: 12, loop: true },
    climb: { frames: climb, fps: 8, loop: true },
    yawn: { frames: yawn, fps: 5, loop: false },
    groom: { frames: groom, fps: 4, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
    sneeze: { frames: sneeze, fps: 4, loop: false },
    call: { frames: call, fps: 5, loop: false },
  },
};
export default duck;
