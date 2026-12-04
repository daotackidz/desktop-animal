import type { Frame, PetSpriteSet } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của bàn chân (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "up" | "twitch" | "back";
type Mouth = "w" | "chew" | "open" | "yawn" | "nib";

// Mắt hạt cườm 5x5, 2 điểm sáng.
const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", "....."],
  sleep: [".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo."],
  lid: [".....", "ooooo", "eeeee", "ewwee", ".eee."],
  dizzy: ["o...o", ".o.o.", "..o..", ".o.o.", "o...o"],
};
// Miệng đặt dưới mũi (gốc = chóp mõm).
const MOUTH: Record<Mouth, [number, number, string[]]> = {
  w: [-1, 1, [".o", "o."]],
  chew: [-2, 1, ["..o", "oo."]],
  nib: [-1, 1, [".o", "oo"]],
  open: [-3, 2, [".oo.", "oppo", ".oo."]],
  yawn: [-4, 1, [".ooo.", "opppo", "opppo", ".ooo."]],
};

interface Face {
  eyes?: Eyes;
  ears?: Ears;
  mouth?: Mouth;
  /** Má phồng 0..3. */
  cheek?: number;
}

interface Blob extends Face {
  /** Thân: tâm và bán trục. */
  b: [number, number, number, number];
  /** Tâm đầu. */
  h: Point;
  /** Đầu cúi/ngửa: lệch mõm theo y. */
  tilt?: number;
  /** Vùng bụng accent (mặc định: nửa dưới thân). */
  belly?: [number, number, number, number];
}

const layer = () => grid(W, H);
const whole = (g: string[][]): Part => part(g, 0, 0);

/** Tai tròn nhỏ có lòng hồng; tai xa tối hơn. */
function ear([hx, hy]: Point, ears: Ears, far: boolean): Part {
  const g = layer();
  const [dx, dy] = ears === "back" ? [-6.5, -5] : ears === "twitch" ? [-3, -8.5] : [-3, -7.5];
  const [cx, cy] = far ? [hx + dx + 5, hy + dy - 0.8] : [hx + dx, hy + dy];
  const [rx, ry] = ears === "back" ? [3.4, 2.3] : [3, 3];
  put(g, ellipse(cx, cy, rx, ry), "b");
  shade(g);
  if (far) for (const row of g) row.forEach((c, x) => c !== "." && (row[x] = "s"));
  put(g, ellipse(cx + 0.3, cy + 0.4, rx - 1.2, ry - 1.2), "p", true);
  return whole(g);
}

/** Thân + đầu liền khối (hamster không có cổ), mặt nhìn nghiêng sang phải. */
function blob({ b: [bx, by, brx, bry], h: [hx, hy], tilt = 0, belly, eyes = "open", ears = "up", mouth = "w", cheek = 0 }: Blob): Part[] {
  const g = layer();
  put(g, ellipse(bx, by, brx, bry, 2.1), "b");
  put(g, ellipse(hx, hy, 9.5, 8.4, 2.2), "b");
  put(g, ellipse(hx + 6.6, hy + 2 + tilt, 3.6, 3.4), "b");
  if (cheek) put(g, ellipse(hx + 2.5, hy + 3.5, 4 + cheek * 1.1, 3.4 + cheek * 0.8), "b");
  // Đuôi cụt.
  put(g, ellipse(bx - brx + 0.6, by - bry * 0.2, 1.5, 1.4), "b");
  shade(g);
  // Lưng sẫm kiểu hamster vàng: vài vệt 's' chạy dọc sống lưng.
  if (hx - bx > 6) for (const k of [-0.5, -0.15, 0.2]) put(g, [[Math.round(bx + brx * k), Math.round(by - bry + 2)]], "s", true);
  // Bụng + mõm/má sáng màu accent.
  const [ex, ey, erx, ery] = belly ?? [bx + brx * 0.25, by + bry * 0.75, brx * 0.72, bry * 0.55];
  put(g, ellipse(ex, ey, erx, ery), "a", true);
  put(g, ellipse(hx + 5, hy + 4.6 + tilt * 0.5, 4.6 + cheek, 3 + cheek * 0.7), "a", true);
  put(g, ellipse(hx + 8.4, hy + 2.6 + tilt, 2.4, 1.8), "a", true);
  // Má hồng.
  const ck: Point = [hx + 1 + (cheek > 1 ? 1 : 0), hy + 3 + Math.min(cheek, 2) * 0.5];
  put(g, [[Math.round(ck[0]), Math.round(ck[1])], [Math.round(ck[0]) + 1, Math.round(ck[1])]], "p", true);
  // Mũi hồng ở chóp mõm.
  const nx = Math.round(hx + 9.6);
  const ny = Math.round(hy + 1 + tilt);
  put(g, [[nx, ny], [nx - 1, ny]], "p", true);
  const [mx, my, m] = MOUTH[mouth];
  stamp(g, m, nx + mx, ny + my);
  stamp(g, EYE[eyes], Math.round(hx + 1.5), Math.round(hy - 3.5));
  return [ear([hx, hy], ears, true), whole(g), ear([hx, hy], ears, false)];
}

/** Chân ngắn: khúc đùi 'b' 3px + bàn chân hồng; chân xa tối hơn. */
function foot(far: boolean, hip: Point, f: Point, sole = false): Part {
  const g = layer();
  put(g, stroke([hip, [f[0], f[1] - 1]], 3), "b");
  shade(g);
  put(g, sole ? ellipse(f[0] + 0.5, f[1] + 0.2, 1.4, 2.2) : ellipse(f[0] + 1, f[1] + 0.5, 2, 1), "p");
  if (far) for (const row of g) row.forEach((c, x) => c !== "." && c !== "p" && (row[x] = "s"));
  return whole(g);
}

interface Pose extends Face {
  /** Tâm thân. */
  bx?: number;
  by?: number;
  brx?: number;
  bry?: number;
  hx?: number;
  hy?: number;
  tilt?: number;
  /** (dx, nhấc) của bàn chân so với vị trí đứng: sau-xa, trước-xa, sau-gần, trước-gần. */
  feet?: [number, number][];
  /** Mặt đất của bàn chân (để nhảy). */
  ground?: number;
}

/** Dáng 4 chân nhìn nghiêng. */
function pose({ bx = 21, by = 28.5, brx = 11, bry = 8, hx, hy, feet = [[0, 0], [0, 0], [0, 0], [0, 0]], ground = FLOOR, ...face }: Pose): Frame {
  const hips: Point[] = [
    [bx - 4, by + 5],
    [bx + 6, by + 5],
    [bx - 6, by + 6],
    [bx + 4, by + 6],
  ];
  const base = [bx - 5, bx + 6, bx - 7, bx + 4];
  const legs = hips.map((hp, i) => foot(i < 2, hp, [base[i] + feet[i][0], ground - feet[i][1]]));
  const [farEar, body, nearEar] = blob({ b: [bx, by, brx, bry], h: [hx ?? bx + 9, hy ?? by - 5.5], ...face });
  return compose(W, H, [farEar, legs[0], legs[1], legs[2], legs[3], body, nearEar]);
}

// Idle: thở, chớp mắt, giật tai, hít hít mũi (chúi mõm).
const IDLE: Pose[] = [
  {}, {}, { bry: 8.4, by: 28.1 }, { bry: 8.4, by: 28.1 }, {}, { tilt: -1 }, {}, { tilt: -1 }, {}, { eyes: "blink" },
  {}, { bry: 8.4, by: 28.1 }, { bry: 8.4, by: 28.1, ears: "twitch" }, {}, {}, { hy: 22, eyes: "happy" }, { hy: 22, eyes: "happy" }, {},
];
const idle = IDLE.map((p) => pose(p));

// Lũn cũn: 6 nhịp, chân đối chéo, thân lắc ±1.
const STEP: [number, number][] = [[2, 0], [0, 0], [-2, 0], [-1, 1], [1, 2], [2, 1]];
const walk = Array.from({ length: 6 }, (_, f) => {
  const bob = [0, -1, 0, 0, -1, 0][f];
  return pose({
    by: 28.5 + bob,
    hy: 23 + bob,
    tilt: f % 3 === 2 ? -1 : 0,
    feet: [3, 0, 0, 3].map((ph) => STEP[(f + ph) % 6]),
    ears: f === 2 ? "twitch" : "up",
  });
});

// Chạy tít: thân dẹt dài, nảy; chân gom/duỗi.
const RUN: [number, number, number, [number, number][]][] = [
  [28, 12.5, 7, [[-4, 2], [5, 2], [-5, 1], [6, 1]]],
  [26, 11.5, 7.8, [[1, 3], [0, 3], [0, 3], [-1, 3]]],
  [27, 12, 7.4, [[3, 0], [-3, 0], [2, 0], [-4, 0]]],
  [28, 13, 7, [[-3, 1], [4, 3], [-4, 0], [5, 2]]],
];
const run = RUN.map(([by, brx, bry, feet], f) =>
  pose({ by, brx, bry, hx: 31, hy: by - 4.5, feet, ears: "back", eyes: f === 1 ? "lid" : "open", mouth: "open" }),
);

// Mặt nhìn thẳng: mắt hạt cườm 4x4, miệng canh giữa trục x = 24.
const FEYE: Record<Eyes, string[]> = {
  open: [".ee.", "ewwe", "ewee", ".ee."],
  blink: ["....", "....", "oooo", "...."],
  happy: ["....", ".oo.", "o..o", "...."],
  sleep: ["....", "o..o", ".oo.", "...."],
  wide: [".oo.", "owwo", "oweo", ".oo."],
  lid: ["oooo", "eeee", "ewee", ".ee."],
  dizzy: ["o..o", ".oo.", ".oo.", "o..o"],
};
const FMOUTH: Record<Mouth, string[]> = {
  w: ["o..o", ".oo."],
  chew: [".oo.", "o..o"],
  nib: [".oo.", ".oo."],
  open: [".oo.", "oppo", ".oo."],
  yawn: [".oooo.", "owppwo", "oppppo", "oppppo", ".oooo."],
};

/** Đầu hamster nhìn thẳng, tâm (24 + dx, 17.5 + dy): tai tròn, má phúng phính, mõm sáng. */
function frontHead({ eyes = "open", ears = "up", mouth = "w", cheek = 0 }: Face, dx = 0, dy = 0): Part[] {
  const cx = 24 + dx;
  const earAt = (x: number, y: number, rx: number, ry: number): Part => {
    const g = layer();
    put(g, ellipse(x, y, rx, ry), "b");
    shade(g);
    put(g, ellipse(x, y + 0.4, rx - 1.3, ry - 1.3), "p", true);
    return whole(g);
  };
  const back = ears === "back";
  const tw = ears === "twitch" ? 1 : 0;
  const g = layer();
  put(g, ellipse(cx, 17.5 + dy, 10.5, 8.5, 2.1), "b");
  put(g, ellipse(cx, 21 + dy, 11.5 + cheek, 5 + cheek * 0.6), "b");
  shade(g);
  put(g, ellipse(cx, 22.2 + dy, 6.5 + cheek, 3.6 + cheek * 0.5), "a", true);
  put(g, [[cx - 9 - cheek, 20 + dy], [cx - 8 - cheek, 20 + dy], [cx + 7 + cheek, 20 + dy], [cx + 8 + cheek, 20 + dy]], "p", true);
  put(g, [[cx - 1, 20 + dy], [cx, 20 + dy]], "p");
  stamp(g, FMOUTH[mouth], cx - FMOUTH[mouth][0].length / 2, 21 + dy);
  stamp(g, FEYE[eyes], cx - 7, 15 + dy);
  stamp(g, FEYE[eyes], cx + 3, 15 + dy);
  return [
    earAt(cx - 8.5 - (back ? 1.5 : 0), 10.5 + dy + (back ? 2 : 0), 3.4, back ? 2.6 : 3.2),
    earAt(cx + 8.5 + (back ? 1.5 : 0) + tw, 10.5 + dy + (back ? 2 : 0) - tw, 3.4, back ? 2.6 : 3.2),
    whole(g),
  ];
}

interface Sit extends Face {
  /** Thở: ngực nở 1px. */
  br?: number;
  hdx?: number;
  hdy?: number;
  /** Hai tay nâng lên (px). */
  lift?: number;
  /** Đặt tay ở điểm khác (trái, phải). */
  hands?: [Point, Point];
}
/** Ngồi chính diện: đùi sau tròn hai bên, bàn chân hồng ló ở đáy, hai tay ôm trước ngực, đầu to trên ngực. */
function sitFrame({ br = 0, hdx = 0, hdy = 0, lift = 0, hands, ...face }: Sit, extra: Part[] = [], over: Part[] = []): Frame {
  const hind = layer();
  put(hind, ellipse(14.5, 34, 5, 4.5), "b");
  put(hind, ellipse(33.5, 34, 5, 4.5), "b");
  shade(hind);
  const feet = layer();
  put(feet, ellipse(13.5, 37.8, 2.8, 1.2), "p");
  put(feet, ellipse(34.5, 37.8, 2.8, 1.2), "p");
  const g = layer();
  put(g, ellipse(24, 31 - br * 0.5, 10 + br * 0.5, 7.5 + br * 0.5, 2.1), "b");
  shade(g);
  put(g, ellipse(24, 32, 6.5, 5.8), "a", true);
  const [hl, hr] = hands ?? [[22, 28 - lift], [26, 28 - lift]];
  const arm = layer();
  put(arm, stroke([[18, 27], hl], 2), "b");
  put(arm, stroke([[29, 27], hr], 2), "b");
  shade(arm);
  put(arm, ellipse(hl[0] + 0.5, hl[1] + 0.5, 1.5, 1.4), "p");
  put(arm, ellipse(hr[0] + 0.5, hr[1] + 0.5, 1.5, 1.4), "p");
  return compose(W, H, [whole(hind), whole(g), whole(feet), ...frontHead(face, hdx, hdy), ...extra, whole(arm), ...over]);
}

// Ngồi: đầu/thân đứng yên; thở bằng ngực, chớp mắt, giật tai, xoa tay thưa.
const SIT: Sit[] = [
  {}, {}, { br: 1 }, { br: 1 }, { br: 1 }, {}, {}, {}, { br: 1 }, { br: 1, eyes: "blink" }, { br: 1 }, {},
  {}, {}, { br: 1 }, { br: 1 }, { br: 1, ears: "twitch" }, {}, {}, { lift: 1 }, { br: 1, lift: 1 }, { br: 1 }, { br: 1 }, {},
];
const sit = SIT.map((s) => sitFrame(s));

// Ngáp: hé miệng → ngửa đầu há to, nhắm mắt, tai cụp → khép miệng.
const YAWN: Sit[] = [
  {}, { eyes: "blink", mouth: "open" }, { eyes: "sleep", mouth: "yawn", ears: "back", hdy: -1, br: 1 },
  { eyes: "sleep", mouth: "yawn", ears: "back", hdy: -1, br: 1 }, { eyes: "blink", mouth: "chew" }, {},
];
const yawn = YAWN.map((s) => sitFrame(s));

// Rửa mặt: hai tay xoa má lên xuống so le, mắt nhắm tít.
const groom = [0, 1, 2, 1].map((k) =>
  sitFrame({
    eyes: k === 2 ? "blink" : "happy",
    mouth: k === 1 ? "chew" : "w",
    hdy: 1,
    hands: [[16 + (k === 1 ? 1 : 0), 21 - (k === 0 ? 2 : 0)], [31 - (k === 1 ? 1 : 0), 21 - (k === 2 ? 2 : 0)]],
  }),
);

/** Hạt hướng dương: vỏ đen sọc trắng, nghiêng. */
function seed(x: number, y: number, len = 6): Part {
  const g = layer();
  put(g, polygon([[x, y + len], [x + 1.6, y - 0.2], [x + 3.6, y + len - 0.5], [x + 1.8, y + len + 1.4]]), "e");
  const stripe: Point[] = [[x + 1, y + 1], [x + 1, y + 2], [x + 2, y + 3], [x + 2, y + 4], [x + 2, y + 5]];
  put(g, stripe.slice(0, len - 1), "w", true);
  return whole(g);
}
// Gặm hạt: má phồng to dần, rồi nuốt (má xẹp dần, mặt mãn nguyện) để vòng lặp liền.
const EAT: [number, Mouth, number, boolean][] = [
  [0, "w", 0, true], [0, "nib", 1, true], [0, "chew", 0, true], [1, "nib", 1, true], [1, "chew", 0, true], [2, "nib", 1, true], [2, "chew", 0, true],
  [3, "nib", 1, true], [3, "chew", 0, true], [3, "w", 0, true], [2, "chew", -2, false], [1, "w", -2, false], [0, "w", -2, false],
];
const eat = EAT.map(([cheek, mouth, l, held], i) =>
  sitFrame(
    { cheek, mouth, lift: 4 + l, eyes: !held || cheek > 2 ? "happy" : "open" },
    held ? [seed(22, 19 - l, 6 - (i % 2))] : [],
  ),
);

// Popcorn: hamster sướng quá nhảy tưng lên.
const play = (
  [
    [0, 30, 6.8, "open", [0, 0]],
    [-5, 26, 8.4, "happy", [3, 1]],
    [-9, 22, 8, "happy", [4, 2]],
    [-7, 23, 8, "happy", [3, 1]],
    [-2, 28, 8.2, "open", [1, 0]],
    [0, 31, 6.6, "happy", [0, 0]],
  ] as [number, number, number, Eyes, [number, number]][]
).map(([j, by, bry, eyes, [sp, up]]) =>
  pose({
    by,
    bry,
    hy: by - 6 - (j ? 1 : 0),
    eyes,
    mouth: j ? "open" : "w",
    ears: j < -3 ? "twitch" : "up",
    ground: FLOOR + j,
    feet: [[-sp, up], [sp, up], [-sp - 1, up], [sp + 1, up]],
  }),
);

/** Nằm sấp duỗi dài: cằm gác lên hai tay duỗi ra trước, chân sau duỗi ra sau lộ gan bàn chân hồng. */
const lie = [0, 1, 2, 1].map((b) => {
  const [farEar, body, nearEar] = blob({ b: [19.5, 31.6 - b * 0.3, 13.5, 6.8 + b * 0.3], h: [31.5, 30.5], tilt: 1, eyes: "sleep", mouth: "chew", ears: b === 2 ? "twitch" : "up" });
  return compose(W, H, [
    foot(true, [11, 35], [4, 36], true),
    foot(true, [34, 36], [42, FLOOR - 1]),
    farEar,
    body,
    foot(false, [10, 37], [2, FLOOR], true),
    foot(false, [32, 37], [40, FLOOR]),
    nearEar,
  ]);
});

/** Ngủ: cuộn tròn bánh bao, đầu rúc xuống bụng, tai cụp; ngực phập phồng. */
const sleep = [0, 1, 2, 1].map((b) => {
  const [farEar, body, nearEar] = blob({ b: [22, 30.6 - b * 0.4, 12, 7.8 + b * 0.4], h: [29, 30.5], tilt: 2, eyes: "sleep", mouth: "w", ears: "back" });
  return compose(W, H, [farEar, body, whole(put(layer(), ellipse(37.5, 36.6, 1.8, 1.3), "p")), nearEar]);
});

const fall = [0, 1].map((k) => {
  const [farEar, body, nearEar] = blob({ b: [21, 26, 10.5, 8], h: [28, 18], eyes: "wide", mouth: "open", ears: "back" });
  return compose(W, H, [
    farEar,
    foot(true, [15, 29], [10 - k, 31 + k]),
    foot(true, [29, 26], [35 + k, 24 - k]),
    body,
    foot(false, [16, 31], [12 + k, 36 - k]),
    foot(false, [29, 28], [34 - k, 31 + k]),
    nearEar,
  ]);
});

// Bị túm gáy: đầu trên cùng ở giữa, thân thõng, chân lủng lẳng đung đưa.
const drag = ([[0, "lid"], [1, "lid"], [0, "lid"], [-1, "lid"], [0, "blink"], [1, "lid"], [0, "lid"], [-1, "lid"]] as [number, Eyes][]).map(([d, eyes]) => {
  const [farEar, body, nearEar] = blob({ b: [24.5, 23, 7.5, 9.5], h: [24, 9.5], eyes, mouth: "w", ears: "back" });
  return compose(W, H, [
    farEar,
    foot(true, [26, 30], [26 + d, 35]),
    foot(true, [29, 18], [31 + d, 22]),
    body,
    foot(false, [23, 31], [22 + d, 36]),
    foot(false, [28, 19], [30 + d, 23]),
    nearEar,
  ]);
});

/** Vươn vai: duỗi dài người, ngửa đầu ngáp. */
const stretch = [
  pose({}),
  pose({ brx: 13, bx: 21, feet: [[-1, 0], [1, 0], [-1, 0], [1, 0]] }),
  pose({ brx: 14.5, bx: 21, bry: 7, by: 31, hx: 34, hy: 24, feet: [[-3, 0], [3, 0], [-3, 0], [4, 0]], eyes: "blink" }),
  pose({ brx: 14.5, bx: 21, bry: 7, by: 31, hx: 34, hy: 22, tilt: -2, feet: [[-3, 0], [3, 0], [-3, 0], [4, 0]], eyes: "blink", mouth: "yawn", ears: "back" }),
  pose({ brx: 14.5, bx: 21, bry: 7, by: 31, hx: 34, hy: 22, tilt: -2, feet: [[-3, 0], [3, 0], [-3, 0], [4, 0]], eyes: "blink", mouth: "yawn", ears: "back" }),
  pose({ brx: 14.5, bx: 21, bry: 7, by: 31, hx: 34, hy: 23, tilt: -1, feet: [[-3, 0], [3, 0], [-3, 0], [4, 0]], eyes: "blink", mouth: "chew" }),
  pose({ brx: 13, bx: 21, feet: [[-1, 0], [1, 0], [-1, 0], [1, 0]], eyes: "happy" }),
  pose({ eyes: "blink" }),
  pose({}),
];

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ hdx: s, eyes: "dizzy", mouth: i % 2 ? "chew" : "w", ears: i % 2 ? "twitch" : "up" }));

/** Đào: đứng, mông nhô cao, đầu cúi sát đất, hai tay trước cào xen kẽ. */
const SCRAPE: [Point, Point][] = [[[40, FLOOR], [33, 36]], [[37, 35], [36, FLOOR]], [[33, 36], [40, FLOOR]], [[36, FLOOR], [37, 35]]];
const dig = SCRAPE.map(([near, far], k) => {
  const [farEar, body, nearEar] = blob({ b: [17, 22.5 + (k % 2) * 0.5, 10, 8], h: [31, 28.5], tilt: 1, eyes: "happy", ears: "back", mouth: k % 2 ? "chew" : "w" });
  return compose(W, H, [
    farEar,
    foot(true, [14, 27], [13, FLOOR]),
    foot(false, [11, 28], [10, FLOOR]),
    body,
    foot(true, [32, 32], far),
    foot(false, [30, 33], near),
    nearEar,
  ]);
});

/** Cục bông cuộn tròn 20x20 (tai, chân hồng gom lại), xoay 90° mỗi frame. */
const BALL = (() => {
  const g = grid(20, 20);
  put(g, ellipse(10, 10.5, 9, 9), "b");
  put(g, ellipse(14, 3, 2.2, 2.2), "b");
  put(g, ellipse(14.2, 3.3, 1, 1), "p");
  put(g, ellipse(12.5, 13, 5, 4), "a");
  stamp(g, [".....", "o...o", ".ooo."], 11, 6);
  put(g, [[16, 10], [17, 10]], "p");
  put(g, ellipse(9.5, 14.5, 1.8, 1.3), "p");
  put(g, ellipse(14, 16, 1.8, 1.3), "p");
  put(g, [[3, 7], [4, 5], [6, 3]], "s");
  return g.map((r) => r.join(""));
})();
const tumble = [0, 1, 2, 3].map((t) => {
  const g = grid(20, 20);
  stamp(g, rotate(BALL, t), 0, 0);
  shade(g);
  return compose(W, H, [part(g, 14, 18)]);
});

/** Leo tường phải: thân dựng, bụng áp tường, gan bàn chân hồng bám mép phải; cặp chân chéo thay nhau vươn, mông lắc nhẹ. */
const REACH = [-4, -3, -1, 0, 0, -2];
const climb = [0, 1, 2, 3, 4, 5].map((f) => {
  const a = REACH[f];
  const c = REACH[(f + 3) % 6];
  const by = f % 3 === 1 ? -1 : 0;
  const sway = [0, 0.5, 1, 0.5, 0, -0.5][f];
  const [farEar, body, nearEar] = blob({
    b: [37 - sway, 28 + by, 7.5, 9.5],
    h: [32.5, 15 + by],
    belly: [41, 29 + by, 3, 7],
    eyes: f === 4 ? "blink" : "open",
    ears: f === 2 ? "twitch" : "up",
    tilt: f % 2 ? -1 : 0,
  });
  return compose(W, H, [
    farEar,
    foot(true, [42, 23 + by], [45, 18 + c], true),
    foot(true, [40, 33 + by], [45, 34 + a], true),
    body,
    foot(false, [43, 25 + by], [45, 20 + a], true),
    foot(false, [41, 34 + by], [45, 36 + c], true),
    nearEar,
  ]);
});

/** Ngồi xổm: mông tròn hạ sát đất, đùi sau gập, đuôi cụt vểnh, ngực/đầu giữ cao; bàn chân giữ cột như idle. */
function squatFrame(d: number, eyes: Eyes): Frame {
  const [farEar, body, nearEar] = blob({ b: [20, 30.5 + d, 11, 7.2], h: [30, 23.5 + d], eyes });
  const tail = layer();
  put(tail, ellipse(9.5, 26.5 + d, 1.6, 2.2), "b");
  shade(tail);
  const thigh = layer();
  put(thigh, ellipse(15.5, 32.5 + d, 4.4, 3.2), "b");
  shade(thigh);
  return compose(W, H, [
    farEar,
    whole(tail),
    foot(true, [17, 34 + d], [16, FLOOR]),
    foot(true, [27, 33 + d], [27, FLOOR]),
    foot(false, [25, 34 + d], [25, FLOOR]),
    body,
    whole(thigh),
    foot(false, [15, 35], [14, FLOOR]),
    nearEar,
  ]);
}
const squat = [squatFrame(0, "open"), squatFrame(1, "lid")];

// Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
const sneeze = [
  sitFrame({ eyes: "blink", hdy: -1, br: 1 }),
  sitFrame({ eyes: "blink", mouth: "open", ears: "back", hdy: 2 }),
  sitFrame({ eyes: "blink", hdy: 1 }),
];

/** Rình mồi: thân hạ thấp, mông nhổm lắc, mắt mở to; bàn chân trước giữ sát đất. */
const pounce = [0, 1].map((k) => {
  const [farEar, body, nearEar] = blob({ b: [18 + k * 0.5, 25.5 - k * 0.5, 10, 7.5], h: [30, 28.5], tilt: 1, eyes: "wide", ears: "up" });
  return compose(W, H, [
    farEar,
    foot(true, [15, 29], [14, FLOOR]),
    foot(false, [12, 30], [11, FLOOR]),
    body,
    foot(true, [32, 33], [35, FLOOR]),
    foot(false, [30, 34], [32, FLOOR]),
    nearEar,
  ]);
});

const hamster: PetSpriteSet = {
  kind: "hamster",
  name: "Hamster",
  width: W,
  height: H,
  defaultColors: { body: "#e8a855", accent: "#fff3d6" },
  animations: {
    idle: { frames: idle, fps: 5, loop: true },
    walk: { frames: walk, fps: 12, loop: true },
    run: { frames: run, fps: 16, loop: true },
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
    sneeze: { frames: sneeze, fps: 4, loop: false },
    pounce: { frames: pounce, fps: 6, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
  },
};
export default hamster;
