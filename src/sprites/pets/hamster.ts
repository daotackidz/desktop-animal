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

/** Ngồi dựng trên chân sau, 2 tay chụm trước ngực. */
interface Sit extends Face {
  sway?: number;
  /** Tay: nâng lên (px). */
  lift?: number;
  tilt?: number;
  bob?: number;
}
function sitFrame({ sway = 0, lift = 0, tilt = 0, bob = 0, ...face }: Sit, extra: Part[] = [], over: Part[] = []): Frame {
  const sx = 21 + sway;
  const [farEar, body, nearEar] = blob({ b: [sx, 31 + bob * 0.5, 10, 7.8 - bob * 0.5], h: [sx + 1.5, 19 + bob], tilt, belly: [sx + 5, 30.5 + bob * 0.5, 4.5, 6.5], ...face });
  // Đùi sau gập tròn phía sau, ngồi bệt trên mặt đất; bàn chân sau hồng chìa ra trước.
  const thigh = layer();
  put(thigh, ellipse(sx - 3.5, 34.2, 6, 4.4), "b");
  shade(thigh);
  const feet = layer();
  put(feet, ellipse(sx + 3.5, 37.6, 3.4, 1.3), "p");
  put(feet, [[sx + 6, 37], [sx + 7, 38]], "p");
  // Hai tay ôm trước ngực: tay gần 'b', bàn tay xa chỉ ló chóp hồng phía trên.
  const arm = layer();
  put(arm, stroke([[sx + 4, 28 + bob], [sx + 6, 29 + bob - lift]], 2), "b");
  put(arm, [[sx + 4, 27 + bob]], "l", true);
  put(arm, ellipse(sx + 7.6, 29.2 + bob - lift, 1.3, 1.3), "p");
  put(arm, [[sx + 8, 27 + bob - lift]], "p");
  return compose(W, H, [farEar, body, whole(feet), whole(thigh), ...extra, whole(arm), ...over, nearEar]);
}

// Ngồi: thở (ngực nhô 1px), hít mũi, xoa tay, chớp mắt, giật tai.
const SIT: Sit[] = [
  {}, { bob: -1 }, { bob: -1, tilt: -1 }, {}, { tilt: -1 }, { bob: -1 }, { bob: -1, lift: 1 }, { lift: 2, eyes: "happy" }, { lift: 1, eyes: "happy" },
  {}, { bob: -1 }, { bob: -1, eyes: "blink" }, {}, { ears: "twitch" }, { bob: -1, ears: "twitch" }, {},
];
const sit = SIT.map((s) => sitFrame(s));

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
    { cheek, mouth, lift: 2 + l, eyes: !held || cheek > 2 ? "happy" : "open" },
    held ? [seed(30, 20 - l, 6 - (i % 2))] : [],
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

const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ sway: s, eyes: "dizzy", mouth: i % 2 ? "chew" : "w", ears: i % 2 ? "twitch" : "up" }));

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
  },
};
export default hamster;
