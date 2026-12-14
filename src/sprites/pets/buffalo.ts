import type { Frame, PetColors, PetSpriteSet, Role } from "../types";
import { compose, ellipse, grid, part, polygon, put, rotate, shade, stamp, stroke, type Grid, type Part, type Point } from "../compose.ts";

const W = 48;
const H = 40;
/** Hàng tô thấp nhất của móng (viền nằm ở hàng cuối = mặt đất). */
const FLOOR = H - 2;

type Eyes = "open" | "blink" | "happy" | "sleep" | "wide" | "lid" | "dizzy";
type Ears = "out" | "down" | "back" | "flick";
type Mouth = "w" | "chew" | "chew2" | "open" | "tongue" | "lick" | "yawn" | "gape";

// Mắt 5x6: 2 điểm sáng 'w'; '.' giữ nguyên lông.
const EYE: Record<Eyes, string[]> = {
  open: [".eee.", "ewwee", "ewwee", "eeeee", "eeewe", ".eee."],
  blink: [".....", ".....", ".....", ".....", "ooooo", "....."],
  happy: [".....", ".ooo.", "o...o", ".....", ".....", "....."],
  sleep: [".....", ".....", ".....", "o...o", ".ooo.", "....."],
  wide: [".ooo.", "owwwo", "owewo", "owwwo", ".ooo.", "....."],
  lid: [".....", "ooooo", "eeeee", "ewwee", "eeeee", ".eee."],
  // Mắt xoáy trắng-đen: đọc được trên cả lông tối (trâu) lẫn lông trắng (bò).
  dizzy: [".www.", "weeew", "wewew", "weeew", ".www.", "....."],
};
// Miệng dưới mõm (toạ độ nhìn nghiêng; nhìn thẳng thì canh giữa).
const MOUTH: Record<Mouth, [number, number, string[]]> = {
  w: [16, 17, ["o...o", ".ooo."]],
  chew: [16, 17, [".ooo."]],
  chew2: [17, 17, ["ooo.."]],
  open: [17, 16, [".oo.", "oppo", ".oo."]],
  tongue: [16, 16, [".ooo.", "opppo", ".opp.", "..oo."]],
  lick: [16, 16, [".ooo.", "opppo", ".ppp.", ".ppp.", "..p.."]],
  yawn: [15, 16, [".oooo.", "oppppo", "oppppo", ".oooo."]],
  gape: [14, 15, [".oooooo.", "oppppppo", "oppppppo", "oppppppo", ".oppppo.", "..oooo.."]],
};
// Tai ngang hình lá (toạ độ theo đầu): [tai gần chĩa trái, tai xa ló sau đỉnh đầu bên phải].
const EARS: Record<Ears, [Point[], Point[]]> = {
  out: [[[3, 6], [-3, 5], [-7, 7], [-4, 10], [2, 10]], [[18, 3], [24, 1], [27, 2], [25, 5], [20, 6]]],
  down: [[[3, 7], [-2, 8], [-6, 11], [-3, 13], [2, 11]], [[18, 3], [24, 3], [27, 5], [24, 7], [20, 6]]],
  back: [[[3, 5], [-3, 3], [-7, 3], [-4, 7], [2, 9]], [[18, 3], [22, 0], [25, 0], [24, 3], [20, 6]]],
  flick: [[[3, 6], [-2, 3], [-6, 2], [-4, 6], [2, 9]], [[18, 3], [24, 1], [27, 2], [25, 5], [20, 6]]],
};

export interface BovineStyle {
  kind: PetSpriteSet["kind"];
  name: string;
  defaultColors: PetColors;
  /** Sừng lớn lưỡi liềm (trâu) hay sừng nhỏ ngắn (bò). */
  bigHorns: boolean;
  /** Màu sừng: thân sừng và chóp. */
  horn: Role;
  hornTip: Role;
  /** Màu mõm. */
  muzzle: Role;
  /** Màu chùm lông đuôi. */
  tuft: Role;
  /** Bò sữa: đốm accent trên thân và đầu. */
  spots: boolean;
  /** Chuông nhỏ đeo cổ. */
  bell: boolean;
  /** Trâu: vệt sáng hình chữ V dưới cổ. */
  chevron: boolean;
}

/** Ghi nhớ theo tham số để frame giống hệt nhau dùng chung một object (cache sprite chia sẻ). */
function memo<A>(f: (a: A) => Frame): (a: A) => Frame {
  const m = new Map<string, Frame>();
  return (a) => {
    const k = JSON.stringify(a);
    let v = m.get(k);
    if (!v) m.set(k, (v = f(a)));
    return v;
  };
}

/** Tô tông tối cho bộ phận phía xa: b → s, l → b. */
function darken(g: Grid): Grid {
  for (const row of g) row.forEach((c, x) => (row[x] = c === "l" ? "b" : c === "b" ? "s" : c));
  return g;
}
const layer = () => grid(W, H);
const whole = (g: Grid): Part => part(g, 0, 0);
const flipPart = (p: Part): Part => ({ ...p, px: p.px.map((r) => [...r].reverse().join("")) });
/** Soi nửa trái lưới sang nửa phải (dáng chính diện). */
function symmetric(g: Grid): Grid {
  for (const row of g) for (let x = 0; x < W / 2; x++) row[W - 1 - x] = row[x];
  return g;
}

interface Face {
  eyes?: Eyes;
  ears?: Ears;
  mouth?: Mouth;
  /** Mặt nhìn thẳng ra người xem (dáng ngồi). */
  front?: boolean;
  /** Nhìn nghiêng hẳn: chỉ 1 mắt (đi/chạy ngang). */
  side?: boolean;
}

/** Trâu/bò dùng chung khung xương: thân to chắc chiếm gần kín lưới, đầu chibi, sừng/màu theo `st`. */
export function bovine(st: BovineStyle): PetSpriteSet {
  // Khoảng trống phía trên đầu dành cho sừng.
  const HORN_UP = st.bigHorns ? 7 : 3;
  /** Đỉnh đầu khi đứng: đầu thấp ngang vai như trâu bò thật. */
  const HY = HORN_UP + 3;
  // Lưới phụ cho tai/sừng: đầu nằm tại (OX, OY) trong lưới.
  const OX = 9;
  const OY = 9;
  const sub = () => grid(26 + OX * 2, 21 + OY + 2);

  /** Sừng: polyline thon dần (độ dày từng đoạn), đoạn cuối tô màu chóp. */
  function horn(pts: Point[], ts: number[]): Grid {
    const g = sub();
    const at = pts.map(([x, y]) => [x + OX, y + OY] as Point);
    for (let i = 0; i + 1 < at.length; i++) put(g, stroke([at[i], at[i + 1]], ts[i]), i === at.length - 2 ? st.hornTip : st.horn);
    return g;
  }
  // Sừng nghiêng: [gần, xa]. Trâu: lưỡi liềm vươn ra sau rồi cong lên; bò: mấu ngắn.
  const SIDE_HORNS: [Point[], number[]][] = st.bigHorns
    ? [[[[8, 2], [3, 1], [-1, 0], [-4, -2], [-5, -5], [-4, -7]], [3, 3, 3, 2, 2]], [[[16, 1], [19, -1], [21, -3], [21, -5], [19, -7]], [3, 2, 2, 2]]]
    : [[[[8, 1], [6, -1], [6, -3]], [2, 2]], [[[17, 1], [19, -1], [19, -3]], [2, 2]]];
  const FRONT_HORN: [Point[], number[]] = st.bigHorns
    ? [[[7, 2], [3, 0], [-1, -1], [-3, -3], [-4, -5], [-3, -7]], [3, 3, 3, 2, 2]]
    : [[[7, 1], [5, -1], [5, -3]], [2, 2]];

  function earGrid(pts: Point[], front: boolean): Grid {
    const g = sub();
    put(g, polygon(pts.map(([x, y]) => [x + OX, y + OY] as Point)), "b");
    shade(g);
    // Lòng tai hồng: dải giữa lá tai.
    const [a, , c, , e] = pts;
    const mid: Point = [(a[0] + e[0]) / 2 + OX - 1, (a[1] + e[1]) / 2 + OY];
    put(g, stroke([mid, [c[0] + OX + 2, c[1] + OY + (front ? 1 : 0)]], 1), "p", true);
    return g;
  }

  /** Chuông vàng có quai, treo dưới cằm. */
  function bell(x: number, y: number): Part {
    const g = grid(5, 5);
    put(g, [[1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]], "y");
    put(g, [[1, 0]], "w");
    put(g, [[2, 3]], "o");
    return part(g, x, y);
  }

  /** Đầu chibi 26x21 nghiêng 3/4 (hoặc chính diện): mõm to phía dưới, tai ngang, sừng trên đỉnh. */
  function head({ eyes = "open", ears = "out", mouth = "w", front = false, side = false }: Face, hx: number, hy: number): Part[] {
    const g = grid(26, 21);
    put(g, ellipse(13, 10, 11.6, 9.2, 2.3), "b");
    shade(g);
    if (st.spots) put(g, ellipse(20, 2.5, 5.5, 4.5), "a", true);
    if (front) for (const row of g) for (let x = 0; x < 13; x++) row[25 - x] = row[x];
    // Mõm phình rộng, hai lỗ mũi.
    const nostrils: Point[] = front ? [[9, 14], [10, 14], [15, 14], [16, 14]] : [[15, 14], [16, 14], [20, 13], [21, 13]];
    put(g, front ? ellipse(13, 15.6, 7.6, 4.6) : ellipse(17.6, 15.2, 7, 4.6), st.muzzle);
    put(g, nostrils, st.muzzle === "p" ? "o" : "s");
    put(g, front ? [[2, 12], [3, 12], [4, 12], [21, 12], [22, 12], [23, 12]] : [[2, 12], [3, 12], [4, 12]], "p");
    const [mx, my, m0] = MOUTH[mouth];
    // Mõm hồng: lòng miệng tô tối cho khỏi lẫn, chỉ giữ hàng hồng cuối làm lưỡi.
    const lastPink = m0.map((r) => r.includes("p")).lastIndexOf(true);
    const dark = st.muzzle === "p" && (mouth === "open" || mouth === "yawn" || mouth === "gape");
    const m = dark ? m0.map((r, i) => (i === lastPink ? r : r.split("p").join("e"))) : m0;
    stamp(g, m, front ? Math.round(12.5 - m[0].length / 2) + (mouth === "chew2" ? 1 : 0) : mx, my);
    if (!side) stamp(g, EYE[eyes], 5, 4);
    stamp(g, EYE[eyes], front ? 16 : side ? 15 : 14, 4);
    const at = (pg: Grid) => part(pg, hx - OX, hy - OY);
    const [nearPts, farPts] = EARS[ears];
    if (front) {
      const ear = earGrid(nearPts, true);
      const hornL = horn(...FRONT_HORN);
      const mirror = (pg: Grid) => pg.map((r) => [...r].reverse());
      return [at(hornL), at(mirror(hornL)), part(g, hx, hy), ...(st.bell ? [bell(hx + 11, hy + 19)] : []), at(ear), at(mirror(ear))];
    }
    const [nh, fh] = SIDE_HORNS;
    return [
      at(horn(...fh)),
      at(darken(earGrid(farPts, false))),
      part(g, hx, hy),
      ...(st.bell ? [bell(hx + 8, hy + 18)] : []),
      at(earGrid(nearPts, false)),
      at(horn(...nh)),
    ];
  }

  /** Chân chắc dày 5px, móng tối ở đáy; chân xa tối hơn. */
  function leg(far: boolean, hip: Point, foot: Point): Part {
    const g = layer();
    put(g, stroke([hip, [foot[0], foot[1] - 1]], 5), "b");
    shade(g);
    if (st.spots && !far) put(g, ellipse(hip[0], hip[1] + 1, 2.5, 2), "a", true);
    put(g, [-2, -1, 0, 1, 2].flatMap((dx) => [[foot[0] + dx, foot[1] - 1], [foot[0] + dx, foot[1]]] as Point[]), "e");
    if (far) darken(g);
    return whole(g);
  }

  /** Đuôi mảnh 1px có chùm lông cuối. */
  function tail(pts: Point[]): Part {
    const g = layer();
    put(g, stroke(pts, 1), "b");
    shade(g);
    const [tx, ty] = pts[pts.length - 1];
    put(g, ellipse(tx + 0.5, ty + 1, 1.7, 2.4), st.tuft);
    return whole(g);
  }
  /** Đuôi rủ sau mông; w lệch chóp (-1..3), up nhấc đuôi. */
  const swishTail = (bx: number, by: number, w: number, up = 0): Point[] => [[bx + 2, by + 3], [bx, by + 5 - up], [bx + w, by + 12 - up * 3]];

  /** Đốm bò sữa theo khung thân. */
  function spots(g: Grid, bx: number, by: number, bw: number, bh: number) {
    if (!st.spots) return;
    put(g, ellipse(bx + bw * 0.3, by + bh * 0.32, bw * 0.17, bh * 0.3), "a", true);
    put(g, ellipse(bx + bw * 0.62, by + bh * 0.22, bw * 0.11, bh * 0.2), "a", true);
    put(g, ellipse(bx + bw * 0.5, by + bh * 0.78, bw * 0.1, bh * 0.18), "a", true);
  }

  function body(bx: number, by: number, bw: number, bh: number): Part {
    const g = layer();
    put(g, ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 2.4), "b");
    // U vai nhô nhẹ phía trước.
    put(g, ellipse(bx + bw * 0.7, by + bh * 0.42, bw * 0.24, bh * 0.47), "b");
    shade(g);
    spots(g, bx, by, bw, bh);
    if (st.chevron) put(g, stroke([[bx + bw - 7, by + bh - 5], [bx + bw - 3, by + bh - 8]], 1), "a", true);
    return whole(g);
  }

  interface Pose extends Face {
    bx: number;
    by: number;
    bw?: number;
    bh?: number;
    hx: number;
    hy: number;
    /** (dx, nhấc) của móng so với hông: sau-xa, trước-xa, sau-gần, trước-gần. */
    feet?: [number, number][];
    wag: number;
    tailUp?: number;
  }
  function poseParts({ bx, by, bw = 36, bh = 18, hx, hy, feet = [[0, 0], [0, 0], [0, 0], [0, 0]], wag, tailUp = 0, ...face }: Pose): Part[] {
    const hips: Point[] = [
      [bx + Math.round(bw * 0.25), by + bh - 5],
      [bx + Math.round(bw * 0.8), by + bh - 5],
      [bx + Math.round(bw * 0.14), by + bh - 4],
      [bx + Math.round(bw * 0.67), by + bh - 4],
    ];
    const legs = hips.map(([x, y], i) => leg(i < 2, [x, y], [x + feet[i][0], FLOOR - feet[i][1]]));
    return [legs[0], legs[1], body(bx, by, bw, bh), tail(swishTail(bx, by, wag, tailUp)), legs[2], legs[3], ...head(face, hx, hy)];
  }
  const pose = (p: Pose): Frame => compose(W, H, poseParts(p));

  interface Stand extends Face {
    bob?: number;
    hdx?: number;
    hdy?: number;
    wag?: number;
    tailUp?: number;
    lift?: number;
    /** Ngực phồng thêm (rống). */
    puff?: number;
    feet?: [number, number][];
  }
  const stand = memo(({ bob = 0, hdx = 0, hdy = 0, wag = 0, tailUp, lift = 0, puff = 0, feet, ...face }: Stand) =>
    pose({ bx: 2, by: 14 + bob - lift - puff, bh: 18 + puff, hx: 19 + hdx, hy: HY + bob + hdy - lift, feet, wag, tailUp, ...face }),
  );

  const STEP: [number, number][] = [[3, 0], [2, 0], [0, 0], [-1, 0], [-3, 0], [-2, 1], [1, 2], [3, 1]];
  const BOB = [0, -1, -1, 0, 0, -1, -1, 0];
  const walk = Array.from({ length: 8 }, (_, f) =>
    stand({
      feet: [4, 0, 0, 4].map((ph) => STEP[(f - ph + 8) % 8]),
      bob: BOB[f],
      hdy: f % 4 === 1 ? 1 : 0,
      wag: [1, 0, -1, 0][f % 4],
      ears: f % 4 === 2 ? "down" : "out",
      side: true,
    }),
  );

  // Idle: nhai trầu (hàm lệch qua lại), đuôi phẩy ruồi, chớp mắt, vẫy tai, gật đầu.
  const IDLE: Stand[] = [
    { mouth: "chew", wag: 2 }, { mouth: "chew2", wag: 3 }, { mouth: "chew", wag: 2 }, { mouth: "chew2", wag: 0 },
    { wag: -1 }, { wag: -1, eyes: "blink" }, { wag: -1 }, { wag: 0, ears: "flick" }, { wag: 0 },
    { mouth: "chew", wag: 0, hdy: 1 }, { mouth: "chew2", wag: 1, hdy: 1 }, { mouth: "chew", wag: 2, hdy: 1, eyes: "blink" }, { mouth: "chew2", wag: 3, hdy: 1 },
    { wag: 2, eyes: "happy" }, { wag: 0, eyes: "happy", ears: "down" }, { wag: -1 },
  ];
  const idle = IDLE.map((s) => stand(s));

  const RUN: [number, number, number, number, number, [number, number][]][] = [
    [1, 14, 38, 16, 0, [[-7, 3], [7, 3], [-8, 3], [8, 2]]],
    [2, 14, 36, 17, -1, [[-5, 4], [4, 1], [-6, 4], [3, 0]]],
    [4, 13, 32, 19, -1, [[1, 4], [-2, 0], [0, 4], [-3, 0]]],
    [4, 14, 32, 19, 0, [[3, 0], [-4, 3], [4, 0], [-5, 3]]],
    [3, 14, 34, 18, 0, [[-1, 0], [0, 4], [-2, 0], [1, 4]]],
    [1, 13, 38, 16, 0, [[-6, 1], [6, 4], [-7, 2], [7, 3]]],
  ];
  const run = RUN.map(([bx, by, bw, bh, d, feet], f) =>
    pose({ bx, by, bw, bh, hx: 20, hy: HY - 1 + d + (by - 14), feet, ears: "back", mouth: "open", wag: f % 2 ? 2 : 0, tailUp: 2, side: true }),
  );

  /** Ngồi chính diện: hai đùi sau tròn hai bên có móng ló ở đáy, ngực giữa; thở = vai bè ra 1px. */
  function sitBody(breath: number): Part[] {
    const thighs = layer();
    put(thighs, ellipse(13, 31, 9.5, 7.5), "b");
    shade(thighs);
    if (st.spots) put(thighs, ellipse(10, 28, 4, 3), "a", true);
    put(thighs, [7, 8, 9, 10, 11, 12].flatMap((x) => [[x, 37], [x, 38]] as Point[]), "e");
    const g = layer();
    put(g, ellipse(24, 27.5, 11 + breath * 0.6, 11.5, 2.3), "b");
    shade(g);
    if (st.chevron) put(g, [...stroke([[18, 27], [24, 31]], 1), ...stroke([[29, 27], [24, 31]], 1)], "a", true);
    const sym = symmetric(g);
    if (st.spots) put(sym, ellipse(30, 32, 3, 3.5), "a", true);
    return [whole(symmetric(thighs)), whole(sym)];
  }

  interface Sit extends Face {
    wag?: number;
    sway?: number;
    breath?: number;
    /** Móng trước bên phải (người xem) giơ lên: điểm cuối. */
    paw?: Point;
    hdy?: number;
  }
  const sitFrame = memo(({ wag = 0, sway = 0, breath = 0, paw, hdy = 0, ...face }: Sit) => {
    const left = leg(false, [19, 28], [18, FLOOR]);
    const right = paw ? leg(false, [28, 29], paw) : flipPart(left);
    return compose(W, H, [
      tail([[14, 34], [5, 37], [2, 33 - wag]]),
      ...sitBody(breath),
      left,
      ...(paw ? [] : [right]),
      ...head({ front: true, ...face }, 11 + sway, HORN_UP + 1 + hdy),
      ...(paw ? [right] : []),
    ]);
  });

  const SIT: Sit[] = [
    {}, { mouth: "chew" }, { mouth: "chew2", breath: 1 }, { mouth: "chew", breath: 1 }, { mouth: "chew2", wag: 2 }, {},
    { breath: 1 }, { breath: 1, eyes: "blink" }, { ears: "flick" }, { wag: 2 }, { eyes: "happy" }, { eyes: "happy", breath: 1 },
  ];
  const sit = SIT.map((s) => sitFrame(s));

  const dizzy = [0, 1, 0, -1].map((s, i) => sitFrame({ sway: s, eyes: "dizzy", mouth: "open", ears: i % 2 ? "down" : "out" }));

  // Ngáp khi ngồi.
  const yawn = ([
    {},
    { eyes: "blink", mouth: "yawn" },
    { eyes: "sleep", mouth: "gape", ears: "back", breath: 1 },
    { eyes: "sleep", mouth: "gape", ears: "back", breath: 1 },
    { eyes: "blink", mouth: "chew" },
    {},
  ] as Sit[]).map((s) => sitFrame(s));

  // Liếm móng: đầu hơi cúi, móng trước giơ sát mõm, lưỡi dài thè ra liếm.
  const groom = ([
    [0, "w", "happy"],
    [1, "lick", "happy"],
    [0, "lick", "sleep"],
    [1, "tongue", "happy"],
  ] as [number, Mouth, Eyes][]).map(([lift, mouth, eyes]) => sitFrame({ eyes, mouth, hdy: 2, paw: [31, HORN_UP + 21 - lift] }));

  /** Thân nằm phủ phục chân gập dưới bụng; b = nhịp thở. */
  function loaf(b: number): Part[] {
    const g = layer();
    put(g, ellipse(21, 29.5 - b * 0.3, 19, 9 + b * 0.3, 2.4), "b");
    put(g, ellipse(11, 29.2 - b * 0.3, 9.5, 9.5 + b * 0.3), "b");
    shade(g);
    put(g, ellipse(11, 30, 7.5, 7.5).filter(([x, y]) => x > 9 && y < 36 && Math.hypot((x + 0.5 - 11) / 7.5, (y + 0.5 - 30) / 7.5) > 0.82), "s", true);
    spots(g, 3, 21, 36, 17);
    const hoof = layer();
    put(hoof, [14, 15, 16, 17, 18].flatMap((x) => [[x, 37], [x, 38]] as Point[]), "e");
    return [whole(g), whole(hoof)];
  }
  /** Chân trước gập, móng ló ra dưới ngực. */
  function foldedLeg(): Part {
    const g = layer();
    put(g, stroke([[31, 35], [37, 36]], 4), "b");
    shade(g);
    put(g, [38, 39].flatMap((x) => [[x, 34], [x, 35], [x, 36], [x, 37]] as Point[]), "e");
    return whole(g);
  }
  // Hai vị trí đuôi khi nằm: rủ xuống đất / phẩy hất lên.
  const LIE_TAIL: Point[][] = [[[5, 26], [1, 30], [1, 35]], [[5, 26], [1, 24], [3, 19]]];

  // Ngủ: nằm phủ phục, đầu gục cằm chạm đất phía trước; lưng phập phồng.
  const sleep = [0, 1, 2, 1].map((b) =>
    compose(W, H, [
      ...loaf(b),
      tail(LIE_TAIL[0]),
      foldedLeg(),
      ...head({ eyes: "sleep", mouth: "chew", ears: b === 2 ? "flick" : "down" }, 21, 17 - (b > 0 ? 1 : 0)),
    ]),
  );

  // Nằm phủ phục đầu ngẩng, lim dim nhai trầu; đuôi phẩy hai vị trí, tai vẫy.
  const lying = memo(([b, mouth, ears, t]: [number, Mouth, Ears, number]) =>
    compose(W, H, [...loaf(b), tail(LIE_TAIL[t]), foldedLeg(), ...head({ eyes: "sleep", mouth, ears }, 21, HORN_UP + 2 + (b === 2 ? 1 : 0))]),
  );
  const LIE: [number, Mouth, Ears, number][] = [
    [0, "chew", "out", 0], [1, "chew2", "out", 0], [2, "chew", "out", 0], [1, "chew2", "out", 1],
    [0, "chew", "flick", 1], [1, "w", "out", 0], [2, "w", "down", 0], [1, "w", "out", 1],
  ];
  const lie = LIE.map((l) => lying(l));

  /** Búi cỏ 'g' mọc hai bên miệng (chừa chỗ thấy miệng nhai). */
  function grass(h: number): Part {
    const g = layer();
    for (const [x, t] of [[30, 1], [32, 3], [34, 1], [42, 2], [44, 0], [46, 1]] as [number, number][]) {
      put(g, stroke([[x, FLOOR], [x + (x < 38 ? -1 : 1), FLOOR - 3 - t - h]], 1), "g");
    }
    return whole(g);
  }
  // Gặm cỏ: đầu cúi mõm chạm đất, giật nhẹ lên nhai; búi cỏ ngắn dần rồi mọc lại.
  const EAT: [number, Mouth, Eyes, number][] = [
    [0, "w", "open", 2], [0, "chew", "happy", 2], [0, "chew2", "happy", 1], [-1, "chew", "happy", 1], [-1, "chew2", "happy", 0], [0, "chew", "blink", 0],
  ];
  const eat = EAT.map(([d, mouth, eyes, h], i) =>
    compose(W, H, [...poseParts({ bx: 2, by: 14, hx: 20, hy: 18 + d, wag: i % 3 === 2 ? 3 : 0, mouth, eyes, ears: "down" }), grass(h)]),
  );

  /** Vươn vai: hạ ngực, chân trước duỗi ra trước, mông cao; k 0..2 là mức cúi. */
  function bow(k: number, face: Face): Frame {
    const g = layer();
    put(g, ellipse(14, 21 + k * 0.5, 12, 8.5), "b");
    put(g, ellipse(28, 24 + k * 2, 11, 8), "b");
    shade(g);
    spots(g, 3, 13 + k, 36, 18);
    return compose(W, H, [
      leg(true, [12, 26], [12, FLOOR]),
      leg(true, [32, 28 + k], [35 + k * 3, FLOOR]),
      tail([[4, 17 - k], [1, 20], [1, 28 - k]]),
      whole(g),
      leg(false, [8, 27], [8, FLOOR]),
      leg(false, [28, 30 + k], [31 + k * 4, FLOOR]),
      ...head(face, 19 + k, HY + 2 + k * 3),
    ]);
  }
  const stretch = [
    stand({}),
    bow(1, {}),
    bow(2, { eyes: "blink" }),
    bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }),
    bow(2, { eyes: "sleep", mouth: "gape", ears: "back" }),
    bow(2, { eyes: "blink", mouth: "yawn", ears: "back" }),
    bow(1, { eyes: "blink" }),
    stand({ eyes: "blink" }),
    stand({}),
  ];

  // Chơi: tung tăng nhảy cẫng, đuôi dựng, tai phất phơ.
  const TUCK: [number, number][] = [[2, 3], [-2, 3], [3, 3], [-1, 3]];
  const play = [
    stand({ bob: 1, eyes: "happy", mouth: "open", wag: 2, tailUp: 1 }),
    stand({ lift: 2, eyes: "happy", mouth: "open", ears: "back", tailUp: 2, feet: [[-3, 1], [3, 2], [-4, 1], [4, 2]] }),
    stand({ lift: 3, eyes: "happy", mouth: "open", ears: "back", tailUp: 3, wag: -1, feet: TUCK }),
    stand({ lift: 3, eyes: "happy", mouth: "w", ears: "flick", tailUp: 3, wag: 2, feet: TUCK }),
    stand({ lift: 1, eyes: "open", mouth: "w", ears: "down", tailUp: 2, feet: [[2, 1], [-2, 1], [3, 1], [-1, 1]] }),
    stand({ bob: 1, eyes: "happy", mouth: "w", wag: -1, tailUp: 1 }),
  ];

  const fall = [0, 1].map((k) =>
    compose(W, H, [
      leg(true, [11, 26], [4 - k, 31]),
      leg(true, [30, 26], [39 + k, 30]),
      tail([[5, 17], [2, 14], [2 + k, 9]]),
      body(2, 14, 36, 18),
      leg(false, [7, 28], [2 + k, 35]),
      leg(false, [26, 28], [35 - k, 35]),
      ...head({ eyes: "wide", mouth: "open", ears: k ? "flick" : "back" }, 19, HY - 1),
    ]),
  );

  // Bị nhấc: thân thõng dọc, bốn chân lủng lẳng, đầu nghiêng phía trên.
  const drag = ([[0, "lid"], [1, "lid"], [0, "lid"], [-1, "lid"], [0, "blink"], [1, "lid"], [0, "lid"], [-1, "lid"]] as [number, Eyes][]).map(([d, eyes]) => {
    const g = layer();
    put(g, ellipse(24, 28.5, 10.5, 9.5, 2.3), "b");
    shade(g);
    spots(g, 14, 19, 21, 19);
    return compose(W, H, [
      tail([[32, 32], [36, 34], [37 - d, 36]]),
      whole(g),
      leg(false, [19, 33], [18 + d, FLOOR]),
      leg(false, [29, 33], [29 + d, FLOOR]),
      leg(false, [15, 23], [11 + d, 30]),
      leg(false, [33, 23], [37 + d, 30]),
      ...head({ eyes, mouth: "w", ears: d ? "down" : "back" }, 11, HORN_UP),
    ]);
  });

  /** Cuộn tròn 26x26: lưng tròn, sừng, móng chụm, mặt nghiêng; xoay 90° mỗi frame. */
  const BALL = (() => {
    const g = grid(26, 26);
    put(g, ellipse(13, 13.5, 12, 12), "b");
    if (st.spots) put(g, ellipse(7, 8, 5, 4), "a", true);
    put(g, ellipse(18, 16, 5, 3.6), st.muzzle);
    put(g, [[16, 15], [20, 15]], "o");
    stamp(g, ["o...o", ".o.o.", "o...o"], 12, 9);
    put(g, stroke([[15, 5], [20, 1]], 2), st.horn);
    put(g, stroke([[3, 15], [6, 20], [12, 23]], 2), "s");
    put(g, [[6, 20], [7, 20], [8, 20], [6, 21], [7, 21], [8, 21], [13, 21], [14, 21], [15, 21], [13, 22], [14, 22], [15, 22]], "e");
    return g.map((r) => r.join(""));
  })();
  const tumble = [0, 1, 2, 3].map((t) => {
    const g = grid(26, 26);
    stamp(g, rotate(BALL, t), 0, 0);
    shade(g);
    return compose(W, H, [part(g, 11, 13)]);
  });

  /** Chân bám tường: móng dựng áp vào cột cuối của lưới. */
  function wallLeg(far: boolean, hip: Point, y: number): Part {
    const g = layer();
    put(g, stroke([hip, [43, y]], 5), "b");
    shade(g);
    put(g, [[45, y - 2], [46, y - 2], [45, y - 1], [46, y - 1], [45, y], [46, y], [45, y + 1], [46, y + 1], [45, y + 2], [46, y + 2]], "e");
    if (far) darken(g);
    return whole(g);
  }
  // Leo tường phải: thân dựng đứng, bụng áp tường, đầu hướng lên; cặp chân chéo thay nhau vươn lên.
  const REACH = [-4, -3, -1, 0, 0, -2];
  const climb = [0, 1, 2, 3, 4, 5].map((f) => {
    const a = REACH[f];
    const c = REACH[(f + 3) % 6];
    const by = f % 3 === 1 ? -1 : 0;
    const g = layer();
    put(g, ellipse(34, 27 + by, 9.5, 11.5, 2.3), "b");
    shade(g);
    spots(g, 25, 16 + by, 19, 23);
    return compose(W, H, [
      wallLeg(true, [37, 20 + by], 17 + c),
      wallLeg(true, [37, 33 + by], 34 + a),
      tail([[29, 35 + by], [27, 37], [25 + [0, 1, 2, 1, 0, -1][f], 37]]),
      whole(g),
      ...head({ ears: f === 2 ? "flick" : "back", mouth: f % 3 ? "w" : "chew" }, 15, HORN_UP + by),
      wallLeg(false, [39, 21 + by], 19 + a),
      wallLeg(false, [39, 34 + by], 35 + c),
    ]);
  });

  // Cào đất như sắp húc: đầu cúi, tai cụp sau, móng trước gần cào lùi lại liên tục, đuôi quất.
  const DIG: [Point, number, number][] = [
    [[34, FLOOR], 3, 0],
    [[31, FLOOR - 2], 1, 0],
    [[26, FLOOR - 1], -1, 1],
    [[30, FLOOR], 0, 1],
  ];
  const dig = DIG.map(([near, wag, d], f) =>
    compose(W, H, [
      leg(true, [11, 27], [11, FLOOR]),
      leg(true, [31, 27], [31, FLOOR]),
      tail(swishTail(2, 14, wag, 2)),
      body(2, 14, 36, 18),
      leg(false, [7, 28], [7, FLOOR]),
      ...head({ eyes: f % 2 ? "lid" : "open", mouth: "w", ears: "back" }, 21, HY + 5 + d),
      leg(false, [26, 28], near),
    ]),
  );

  /** Ngồi xổm đi vệ sinh (nhìn nghiêng): mông hạ thấp đẩy lùi ra sau, đuôi cong dựng lên; k = thân thấp thêm. */
  function squatFrame(k: number, eyes: Eyes): Frame {
    const g = layer();
    put(g, ellipse(12, 28 + k, 10.5, 9), "b");
    put(g, ellipse(26, 23 + k * 0.5, 13, 9.5, 2.3), "b");
    shade(g);
    spots(g, 2, 14 + k, 36, 20);
    return compose(W, H, [
      leg(true, [16, 33], [16, FLOOR]),
      leg(true, [33, 28], [33, FLOOR]),
      tail([[4, 24 + k], [1, 20], [2, 14], [5, 11]]),
      whole(g),
      leg(false, [9, 34], [9, FLOOR]),
      leg(false, [29, 29], [29, FLOOR]),
      ...head({ eyes, mouth: "w", ears: "down" }, 20, HY + 1 + k),
    ]);
  }

  const squat = [squatFrame(0, "open"), squatFrame(1, "lid")];

  // Hắt hơi: hít vào ngửa đầu nhắm mắt → hắt mạnh đầu chúi, miệng há → về lại.
  const sneeze = [
    stand({ hdy: -1, eyes: "blink" }),
    stand({ hdy: 2, hdx: 1, eyes: "blink", mouth: "open", ears: "back" }),
    stand({ hdy: 1, eyes: "blink" }),
  ];

  // Rống "ụm bò": ngửa đầu lên, vươn cổ há miệng to, rồi phồng ngực.
  const call = [
    stand({ hdy: -2, mouth: "open", ears: "back" }),
    stand({ hdy: -3, hdx: 1, mouth: "gape", eyes: "happy", ears: "back", tailUp: 1 }),
    stand({ hdy: -3, hdx: 1, mouth: "gape", eyes: "happy", ears: "back", tailUp: 1, puff: 1 }),
  ];

  const animations: PetSpriteSet["animations"] = {
    idle: { frames: idle, fps: 7, loop: true },
    walk: { frames: walk, fps: 9, loop: true },
    run: { frames: run, fps: 13, loop: true },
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
    climb: { frames: climb, fps: 7, loop: true },
    yawn: { frames: yawn, fps: 5, loop: false },
    groom: { frames: groom, fps: 4, loop: true },
    dig: { frames: dig, fps: 8, loop: true },
    squat: { frames: squat, fps: 3, loop: true },
    sneeze: { frames: sneeze, fps: 4, loop: false },
    call: { frames: call, fps: 5, loop: false },
  };
  // Frame trùng nội dung (giữa mọi animation) dùng chung một object.
  const pool = new Map<string, Frame>();
  for (const anim of Object.values(animations)) {
    if (!anim) continue;
    anim.frames = anim.frames.map((f) => {
      const k = f.join("\n");
      return pool.get(k) ?? (pool.set(k, f), f);
    });
  }
  return { kind: st.kind, name: st.name, width: W, height: H, defaultColors: st.defaultColors, animations };
}

const buffalo = bovine({
  kind: "buffalo",
  name: "Trâu",
  defaultColors: { body: "#4a4f57", accent: "#8b929c" },
  bigHorns: true,
  horn: "l",
  hornTip: "l",
  muzzle: "a",
  tuft: "s",
  spots: false,
  bell: false,
  chevron: true,
});
export default buffalo;
