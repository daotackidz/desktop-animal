import type { Point, Rect } from "../core/clickThrough";

/** Chất thải người dùng dọn được; stink và sparkle chỉ để trang trí. */
export type WasteKind = "poop" | "puddle";
export type GroundKind = WasteKind | "stink" | "sparkle" | "toy" | "bowl" | "claw" | "wallow" | "wallowFront" | "paw" | "worm";
export type GroundIcon =
  | "swirl" | "pile" | "dot" | "ember" | "ash" | "puddle" | "stink" | "sparkle"
  | "yarn" | "ball" | "carrot" | "seed" | "cone" | "bowl" | "claw"
  | "mud" | "mudFront" | "water" | "waterFront" | "paw" | "worm";
/** Đồ chơi: các icon để pet đẩy lăn. */
export type ToyIcon = "yarn" | "ball" | "carrot" | "seed" | "cone";

export interface GroundItem {
  readonly id: number;
  readonly kind: GroundKind;
  icon: GroundIcon;
  /** Tâm ngang và đáy (mặt đỡ) của hình. */
  x: number;
  y: number;
  /** Cỡ một ô pixel trên màn hình. */
  readonly cell: number;
  /** Id pet để lại; null với hiệu ứng. */
  readonly owner: string | null;
  age: number;
  life: number;
  rect: Rect;
  /** Khung đang hiện của đồ chơi (đổi theo quãng lăn). */
  spin: number;
  /** Đổi khi hình nhìn thấy đổi (khung hoặc bậc mờ), dùng cho dirty-rect như cluster hiệu ứng. */
  key: string;
  frame: number;
  level: number;
}

interface IconDef {
  frames: readonly (readonly string[])[];
  colors: Record<string, string>;
  fps: number;
  loop: boolean;
}

/** Sóng bốc mùi: 3 vạch lượn, vạch giữa cao hơn, đầu vạch nhạt dần (`l`). */
function stinkFrame(phase: number): string[] {
  const w = 8;
  const h = 7;
  const g = Array.from({ length: h }, () => Array<string>(w).fill("."));
  [[0, 2], [3, 0], [6, 1]].forEach(([x0, top], i) => {
    for (let y = top; y < h; y++) g[y][x0 + (((y + phase + i) >> 1) % 2)] = y === top ? "l" : "g";
  });
  return g.map((r) => r.join(""));
}

/** Lật ngang từng hàng: khung lăn thứ hai của đồ chơi. */
const mirror = (frame: readonly string[]): string[] => frame.map((row) => [...row].reverse().join(""));

const POND_W = 40;
const POND_H = 6;
/** Số hàng dưới của vũng thuộc lớp trước (che chân pet). */
const POND_FRONT = 3;

/**
 * Vũng oval 40×6: viền `o`, lòng `b`, vệt sáng `l`, vòng gợn `w` đổi chỗ giữa 2 khung (`ripple`).
 * Lớp trước chỉ lấy các hàng dưới và có dòng mép nước `c` ở hàng trên cùng.
 */
function pondFrame(ripple: 0 | 1, front: boolean): string[] {
  const rows: string[] = [];
  const mid = (POND_H - 1) / 2;
  for (let r = front ? POND_H - POND_FRONT : 0; r < POND_H; r++) {
    const hw = (POND_W / 2) * Math.sqrt(1 - ((r - mid) / (POND_H / 2)) ** 2);
    let row = "";
    for (let x = 0; x < POND_W; x++) {
      const dx = Math.abs(x + 0.5 - POND_W / 2);
      if (dx > hw) row += ".";
      else if (r === 0 || r === POND_H - 1 || dx > hw - 1.2) row += "o";
      else if (front && r === POND_H - POND_FRONT) row += "c";
      else if (r === 1 && x >= 9 && x <= 13) row += "l";
      else if ((r === 2 && x >= (ripple ? 24 : 12) && x <= (ripple ? 26 : 14)) || (r === 3 && x >= (ripple ? 14 : 26) && x <= (ripple ? 16 : 28))) row += "w";
      else row += r >= 3 ? "d" : "b";
    }
    rows.push(row);
  }
  return rows;
}

const pond = (front: boolean): string[][] => [pondFrame(0, front), pondFrame(1, front)];
const MUD_COLORS = { o: "#4e2f17", b: "#8a5a33", d: "#7a4d2a", l: "#b07a4a", w: "#c99a63", c: "#a06b3c" };
const WATER_COLORS = { o: "#2f6aa8", b: "#6fb7ef", d: "#5aa6e3", l: "#a7dcff", w: "#e8f8ff", c: "#a0d6fa" };

const YARN = ["..ooooo..", ".orlllro.", "orllrrrdo", "orlrdrrdo", "orrrrdddo", ".orrdddo.", "..ooooo.."];
const BALL = ["..oooo..", ".obllbo.", "obwlbbbo", "obbbbbbo", "orrrrrro", "obbbbbbo", ".obbbbo.", "..oooo.."];

const POOP_COLORS = { o: "#6b4226", b: "#b5794a", s: "#8e5732", l: "#d9a273", w: "#fff3df" };

const ICONS: Record<GroundIcon, IconDef> = {
  // xoắn 3 tầng nâu sữa, một chấm sáng, không vẽ mặt
  swirl: {
    frames: [[
      "....oo....",
      "...olbo...",
      "..olbbso..",
      "..obbsso..",
      ".olwbbbso.",
      ".obbbssso.",
      "olbbbbbbso",
      "obbbbbbsso",
      ".oooooooo.",
    ]],
    colors: POOP_COLORS,
    fps: 0,
    loop: false,
  },
  // trâu, bò: bãi to gấp rưỡi
  pile: {
    frames: [[
      "......oo......",
      ".....olbo.....",
      "....olbbso....",
      "....obbsso....",
      "..olwbbbbbso..",
      "..obbbbbssso..",
      ".olbbbbbbbbso.",
      "olbbbbbbbbbsso",
      "obbbbbbbbbssso",
      ".oooooooooooo.",
    ]],
    colors: POOP_COLORS,
    fps: 0,
    loop: false,
  },
  // chim: chấm nhỏ trắng xám
  dot: {
    frames: [[".oo.", "owho", "ohho", ".oo."]],
    colors: { o: "#8a8a84", w: "#ffffff", h: "#d6d6cf" },
    fps: 0,
    loop: false,
  },
  // rồng: cục than hồng lập lòe
  ember: {
    frames: [
      [".oooo.", "orryro", "oryyyo", ".oooo."],
      [".oooo.", "oryrro", "oyyyro", ".oooo."],
    ],
    colors: { o: "#4b2b2b", r: "#e4572e", y: "#ffc145" },
    fps: 2,
    loop: true,
  },
  ash: {
    frames: [[".oooo.", "orryro", "oryyyo", ".oooo."]],
    colors: { o: "#5e5e5e", r: "#9e9e9e", y: "#cdcdcd" },
    fps: 0,
    loop: false,
  },
  // vũng oval vàng nhạt, có vệt sáng; vẽ trong suốt 60%
  puddle: {
    frames: [["..qwwppq..", "qppppppppq", "..qppppq.."]],
    colors: { q: "#d9b73a", p: "#f5df73", w: "#fffbe3" },
    fps: 0,
    loop: false,
  },
  // cuộn len hồng: lăn thì lật ngang
  yarn: {
    frames: [YARN, mirror(YARN)],
    colors: { o: "#7a2f4a", r: "#ff7aa8", l: "#ffc2d8", d: "#e0568a" },
    fps: 0,
    loop: false,
  },
  // bóng xanh có vằn đỏ
  ball: {
    frames: [BALL, ["..oooo..", ".obrlbo.", "obbrlbbo", "obbrbbbo", "obbrbbbo", "obbrbbbo", ".obrbbo.", "..oooo.."]],
    colors: { o: "#2f4f8f", b: "#4aa3ff", l: "#bfe3ff", w: "#ffffff", r: "#ff5a5a" },
    fps: 0,
    loop: false,
  },
  carrot: {
    frames: [["gg.ooooo..", "kggorllrdo", "gkgordrrdo", "..oordddo.", "...oooooo."]],
    colors: { o: "#8a3d12", r: "#ff8a2b", d: "#e06a14", l: "#ffc069", g: "#4caf50", k: "#2e7d32" },
    fps: 0,
    loop: false,
  },
  // hạt hướng dương sọc trắng xám
  seed: {
    frames: [["..oooo..", ".owgwgo.", "owgwgwwo", ".owgwgo.", "..oooo.."]],
    colors: { o: "#2b2b2b", w: "#f3f0e6", g: "#9c9c94" },
    fps: 0,
    loop: false,
  },
  cone: {
    frames: [["..oo..", ".olbo.", "olbbso", "obsbbo", "olbsbo", "obbbso", ".obso.", "..oo.."]],
    colors: { o: "#5a3416", b: "#a8693a", l: "#d79a64", s: "#7e4a24" },
    fps: 0,
    loop: false,
  },
  // bát nước xanh, mặt nước sáng
  bowl: {
    frames: [["..oooooooo..", ".owwlwwwwwo.", "obbbbbbbbbbo", "obblbbbbbddo", ".obbbbbbddo.", "..oooooooo.."]],
    colors: { o: "#35537a", b: "#6aa8e8", l: "#a9d3ff", w: "#e6f6ff", d: "#4b83c9" },
    fps: 0,
    loop: false,
  },
  // ba vạch xước trên tường
  claw: {
    frames: [["x..x..x.", "x..x..x.", ".x..x..x", ".x..x..x", ".x..x..x", "..x..x.."]],
    colors: { x: "#fff1d6" },
    fps: 0,
    loop: false,
  },
  mud: { frames: pond(false), colors: MUD_COLORS, fps: 2, loop: true },
  mudFront: { frames: pond(true), colors: MUD_COLORS, fps: 2, loop: true },
  water: { frames: pond(false), colors: WATER_COLORS, fps: 2, loop: true },
  waterFront: { frames: pond(true), colors: WATER_COLORS, fps: 2, loop: true },
  // dấu móng chẻ của lợn
  paw: {
    frames: [["oo.oo", "ommom", ".o.o."]],
    colors: { o: "#6f4524", m: "#8a5a33" },
    fps: 0,
    loop: false,
  },
  // giun hồng ngoe nguẩy
  worm: {
    frames: [["pp..pp", ".pddp.", "......"], ["......", ".pddp.", "pp..pp"]],
    colors: { p: "#ff8fa3", d: "#d9566f" },
    fps: 4,
    loop: true,
  },
  stink: {
    frames: [stinkFrame(0), stinkFrame(1)],
    colors: { g: "#7fcf6a", l: "#c4f0b4" },
    fps: 4,
    loop: true,
  },
  sparkle: {
    frames: [
      [".......", ".......", "...y...", "..ywy..", "...y...", ".......", "......."],
      [".......", "...y...", "...y...", ".yywyy.", "...y...", "...y...", "......."],
      ["...y...", ".w.y.w.", "..ywy..", "yywwwyy", "..ywy..", ".w.y.w.", "...y..."],
      ["w.....w", "...y...", ".......", ".y.w.y.", ".......", "...y...", "w.....w"],
    ],
    colors: { y: "#ffd84a", w: "#ffffff" },
    fps: 10,
    loop: false,
  },
};

const FADE = 2; // s cuối đời mờ dần (4 bậc)
const STINK_FADE = 0.4;
const PUDDLE_ALPHA = 0.6;
const ASH_LIFE = 10;
const STINK_LIFE = 1.5;
const SPARKLE_LIFE = 0.4;
const HIT_PAD = 4;

/**
 * Lớp vật thể nằm trên sàn, vẽ dưới pet. Mỗi hình được vẽ một lần ra canvas phụ rồi chỉ `drawImage`;
 * khóa chỉ đổi khi đổi khung hoặc đổi bậc mờ nên vật thể đứng yên không bị vẽ lại.
 */
export class GroundItems {
  /** Mọi vật thể, theo thứ tự vẽ; rỗng thì PetManager không tốn gì thêm. */
  items: GroundItem[] = [];
  /** Chất thải (poop, puddle) và vùng bấm của chúng (nới 4 px), tính lại khi thêm hoặc bớt. */
  waste: GroundItem[] = [];
  hitRects: Rect[] = [];
  private nextId = 1;
  private readonly bitmaps = new Map<string, HTMLCanvasElement>();

  add(kind: GroundKind, icon: GroundIcon, x: number, y: number, cell: number, owner: string | null, life: number): GroundItem {
    const grid = ICONS[icon].frames[0];
    const width = grid[0].length * cell;
    const height = grid.length * cell;
    const item: GroundItem = {
      id: this.nextId++,
      kind,
      icon,
      x,
      y,
      cell,
      owner,
      age: 0,
      life,
      rect: { x: Math.round(x - width / 2), y: Math.round(y - height), width, height },
      spin: 0,
      key: "",
      frame: -1,
      level: -1,
    };
    refreshKey(item);
    this.items.push(item);
    if (kind === "poop" || kind === "puddle") this.reindex();
    return item;
  }

  /** Vạch bốc mùi ở (x, y) là đáy. */
  stink(x: number, y: number, cell: number): void {
    this.add("stink", "stink", x, y, cell, null, STINK_LIFE);
  }

  /** Lấp lánh tại chỗ vừa dọn. */
  sparkle(item: GroundItem): void {
    const cell = Math.max(2, item.cell);
    const size = ICONS.sparkle.frames[0].length * cell;
    this.add("sparkle", "sparkle", item.x, item.y - item.rect.height / 2 + size / 2, cell, null, SPARKLE_LIFE);
  }

  has(item: GroundItem): boolean {
    return this.items.includes(item);
  }

  /** Dời vật thể (đồ chơi đang lăn); chỉ đổi khóa vẽ khi nhích đủ một ô. */
  move(item: GroundItem, x: number, y: number, spin: number): void {
    const { width, height } = item.rect;
    const rx = Math.round(x - width / 2);
    const ry = Math.round(y - height);
    item.x = x;
    item.y = y;
    if (rx === item.rect.x && ry === item.rect.y && spin === item.spin) return;
    // tạo rect mới: PetManager giữ rect cũ để xóa vùng đã vẽ
    item.rect = { x: rx, y: ry, width, height };
    item.spin = spin;
    item.key = "";
    refreshKey(item);
  }

  /** Mờ dần rồi biến mất sau FADE giây. */
  fade(item: GroundItem): void {
    item.life = Math.min(item.life, item.age + FADE);
  }

  count(kind: WasteKind): number {
    let n = 0;
    for (const it of this.waste) if (it.kind === kind) n++;
    return n;
  }

  ownedBy(owner: string): boolean {
    return this.waste.some((it) => it.owner === owner);
  }

  /** Chất thải dưới điểm `p` (vùng bấm nới 4 px), cái vẽ sau ưu tiên. */
  at(p: Point): GroundItem | null {
    for (let i = this.waste.length - 1; i >= 0; i--) {
      const r = this.hitRects[i];
      if (p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height) return this.waste[i];
    }
    return null;
  }

  remove(item: GroundItem): boolean {
    const i = this.items.indexOf(item);
    if (i < 0) return false;
    this.items.splice(i, 1);
    if (item.kind === "poop" || item.kind === "puddle") this.reindex();
    if (this.items.length === 0) this.bitmaps.clear();
    return true;
  }

  clear(): void {
    if (this.items.length === 0) return;
    this.items = [];
    this.reindex();
    this.bitmaps.clear();
  }

  update(dt: number): void {
    if (this.items.length === 0) return;
    let expired = false;
    for (const it of this.items) {
      it.age += dt;
      if (it.age >= it.life && it.icon === "ember") {
        // than nguội thành tro, tro tan sau đó
        it.icon = "ash";
        it.age = 0;
        it.life = ASH_LIFE;
      }
      if (it.age >= it.life) expired = true;
      else refreshKey(it);
    }
    if (!expired) return;
    const wasteGone = this.items.some((it) => it.age >= it.life && (it.kind === "poop" || it.kind === "puddle"));
    this.items = this.items.filter((it) => it.age < it.life);
    if (wasteGone) this.reindex();
    if (this.items.length === 0) this.bitmaps.clear();
  }

  /** `front`: chỉ vẽ lớp trước của vũng (sau pet); ngược lại vẽ mọi thứ còn lại (trước pet). */
  draw(ctx: CanvasRenderingContext2D, list: readonly GroundItem[], front = false): void {
    for (const it of list) {
      if ((it.kind === "wallowFront") !== front) continue;
      ctx.globalAlpha = (it.level / 4) * (it.kind === "puddle" ? PUDDLE_ALPHA : 1);
      const r = it.rect;
      ctx.drawImage(this.bitmap(it.icon, it.frame), r.x, r.y, r.width, r.height);
    }
    ctx.globalAlpha = 1;
  }

  /** Một bitmap cho mỗi hình × khung, 1 px mỗi ô; phóng to lúc vẽ (tắt làm mịn) nên không phụ thuộc cỡ pet. */
  private bitmap(icon: GroundIcon, frame: number): HTMLCanvasElement {
    const key = `${icon}|${frame}`;
    let canvas = this.bitmaps.get(key);
    if (canvas) return canvas;
    const def = ICONS[icon];
    const grid = def.frames[frame];
    canvas = document.createElement("canvas");
    canvas.width = grid[0].length;
    canvas.height = grid.length;
    const ctx = canvas.getContext("2d")!;
    grid.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === ".") return;
        ctx.fillStyle = def.colors[ch] ?? "#ff00ff";
        ctx.fillRect(x, y, 1, 1);
      }),
    );
    this.bitmaps.set(key, canvas);
    return canvas;
  }

  private reindex(): void {
    this.waste = this.items.filter((it) => it.kind === "poop" || it.kind === "puddle");
    this.hitRects = this.waste.map(({ rect: r }) => ({ x: r.x - HIT_PAD, y: r.y - HIT_PAD, width: r.width + 2 * HIT_PAD, height: r.height + 2 * HIT_PAD }));
  }
}

/** Bậc mờ 1–4: vũng khô dần suốt đời; thứ khác chỉ mờ ở cuối đời. */
function levelOf(it: GroundItem): number {
  if (it.kind === "puddle" || it.kind === "claw" || it.kind === "paw") return 4 - Math.min(3, Math.floor((it.age / it.life) * 4));
  if (it.kind === "sparkle") return 4;
  const fade = it.kind === "stink" ? STINK_FADE : FADE;
  const left = it.life - it.age;
  return left >= fade ? 4 : Math.max(1, Math.ceil((left / fade) * 4));
}

function frameOf(it: GroundItem): number {
  const { frames, fps, loop } = ICONS[it.icon];
  if (it.kind === "toy") return it.spin % frames.length;
  const i = Math.floor(it.age * fps);
  return loop ? i % frames.length : Math.min(i, frames.length - 1);
}

/** Chỉ tạo chuỗi khóa mới khi khung hoặc bậc mờ đổi. */
function refreshKey(it: GroundItem): void {
  const frame = frameOf(it);
  const level = levelOf(it);
  if (frame === it.frame && level === it.level && it.key) return;
  it.frame = frame;
  it.level = level;
  // đồ chơi lăn: vị trí nằm trong khóa để vùng cũ được xóa
  it.key = it.kind === "toy" ? `g${it.id}|${it.icon}|${frame}|${level}|${it.rect.x},${it.rect.y}` : `g${it.id}|${it.icon}|${frame}|${level}`;
}
