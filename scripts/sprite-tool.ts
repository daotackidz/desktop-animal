// Validates sprite sets and renders preview sheets (PNG) without any dependencies.
// Usage: node scripts/sprite-tool.ts [kind...]   -> writes previews/<kind>.png
//        node scripts/sprite-tool.ts --icon [kind] -> writes previews/icon.png (1024², for `tauri icon`)
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { buildPalette, hexToRgb } from "../src/sprites/palette.ts";
import { ANIMATION_NAMES, OPTIONAL_ANIMATION_NAMES, ROLES, type AnyAnimationName, type PetSpriteSet } from "../src/sprites/types.ts";

const KINDS = readdirSync("src/sprites/pets").filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3));
const GAP = 2; // sprite pixels between frames
const LABEL_W = 96; // screen pixels reserved for row labels

/** Required animations plus the optional ones this set provides, in display order. */
function animNames(set: PetSpriteSet): AnyAnimationName[] {
  return [...ANIMATION_NAMES, ...OPTIONAL_ANIMATION_NAMES.filter((n) => set.animations[n])];
}

// 3x5 pixel font (a-z) for row labels.
const FONT: Record<string, string> = Object.fromEntries(
  "a.#.#.#####.##.#|b##.#.###.#.###.|c.###..#..#...##|d##.#.##.##.###.|e####..##.#..###|f####..##.#..#..|g.###..#.##.#.##|h#.##.#####.##.#|i###.#..#..#.###|j..#..#..##.#.#.|k#.##.###.#.##.#|l#..#..#..#..###|m#.########.##.#|n##.#.##.##.##.#|o.#.#.##.##.#.#.|p##.#.###.#..#..|q.#.#.##.###..##|r##.#.###.#.##.#|s.###...#...###.|t###.#..#..#..#.|u#.##.##.##.####|v#.##.##.##.#.#.|w#.##.########.#|x#.##.#.#.#.##.#|y#.##.#.#..#..#.|z###..#.#.#..###"
    .split("|")
    .map((g) => [g[0], g.slice(1)]),
);

function drawLabel(px: Uint8Array, W: number, text: string, x0: number, y0: number, k = 3): void {
  [...text].forEach((ch, i) => {
    const g = FONT[ch];
    if (!g) return;
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 3; c++) {
        if (g[r * 3 + c] !== "#") continue;
        for (let dy = 0; dy < k; dy++)
          for (let dx = 0; dx < k; dx++) px.set([40, 40, 60, 255], ((y0 + r * k + dy) * W + x0 + (i * 4 + c) * k + dx) * 4);
      }
  });
}

function crc32(buf: Uint8Array): number {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ]);
}

function validate(set: PetSpriteSet): string[] {
  const errors: string[] = [];
  for (const name of animNames(set)) {
    const anim = set.animations[name];
    if (!anim) {
      errors.push(`missing animation "${name}"`);
      continue;
    }
    if (anim.frames.length === 0) errors.push(`${name}: no frames`);
    anim.frames.forEach((frame, fi) => {
      if (frame.length !== set.height) errors.push(`${name}[${fi}]: ${frame.length} rows, expected ${set.height}`);
      frame.forEach((row, ri) => {
        if (row.length !== set.width) errors.push(`${name}[${fi}] row ${ri}: length ${row.length}, expected ${set.width}`);
        for (const ch of row) {
          if (ch !== "." && !ROLES.includes(ch as never)) errors.push(`${name}[${fi}] row ${ri}: invalid char "${ch}"`);
        }
      });
    });
  }
  return errors;
}

/** One row per animation, frames left to right; right half uses alternate colors to verify recoloring. */
function renderSheet(set: PetSpriteSet): Buffer {
  const variants = [set.defaultColors, { body: "#5b8def", accent: "#ffd166" }];
  const names = animNames(set);
  const SCALE = Math.max(2, Math.round(144 / set.height));
  const maxFrames = Math.max(...names.map((n) => set.animations[n]!.frames.length));
  const cellW = set.width + GAP;
  const cellH = set.height + GAP;
  const sheetCols = maxFrames * variants.length + 1;
  const W = (sheetCols * cellW + GAP) * SCALE + LABEL_W;
  const H = (names.length * cellH + GAP) * SCALE;
  const px = new Uint8Array(W * H * 4);
  // checkerboard background to make transparency visible
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = ((x >> 3) + (y >> 3)) % 2 ? 225 : 245;
      px.set([v, v, v, 255], (y * W + x) * 4);
    }
  variants.forEach((colors, vi) => {
    const pal = buildPalette(colors);
    const rgb: Record<string, number[]> = Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, hexToRgb(v)]));
    names.forEach((name, ai) => {
      if (vi === 0) drawLabel(px, W, name, 6, (GAP + ai * cellH) * SCALE + 6);
      set.animations[name]!.frames.forEach((frame, fi) => {
        const ox = GAP + (vi * (maxFrames + 1) + fi) * cellW;
        const oy = GAP + ai * cellH;
        frame.forEach((row, ry) =>
          [...row].forEach((ch, rx) => {
            if (ch === "." || !rgb[ch]) return;
            for (let dy = 0; dy < SCALE; dy++)
              for (let dx = 0; dx < SCALE; dx++) {
                const X = (ox + rx) * SCALE + dx + LABEL_W;
                const Y = (oy + ry) * SCALE + dy;
                px.set([...rgb[ch], 255], (Y * W + X) * 4);
              }
          }),
        );
      });
    });
  });
  return encodePng(W, H, px);
}

const ICON_BG = [255, 240, 214];
const ICON_RING = [242, 176, 122];

/** Nền tròn màu kem có viền cam, mép khử răng cưa theo khoảng cách tới tâm. */
function drawIconCircle(px: Uint8Array, size: number): void {
  const c = size / 2;
  const r = size * 0.48;
  const ring = size * 0.035;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      const alpha = Math.max(0, Math.min(1, r - d + 0.5));
      if (alpha === 0) continue;
      const rgb = d > r - ring ? ICON_RING : ICON_BG;
      px.set([...rgb, Math.round(alpha * 255)], (y * size + x) * 4);
    }
}

/** App icon: first idle frame of `kind`, cropped to its visible pixels and centered on a round background. */
function renderIcon(set: PetSpriteSet): Buffer {
  const SIZE = 1024;
  const frame = set.animations.idle.frames[0];
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  frame.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }));
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const scale = Math.floor((SIZE * 0.7) / Math.max(w, h));
  const ox = Math.floor((SIZE - w * scale) / 2);
  const oy = Math.floor((SIZE - h * scale) / 2);
  const pal = buildPalette(set.defaultColors);
  const px = new Uint8Array(SIZE * SIZE * 4);
  drawIconCircle(px, SIZE);
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const ch = frame[y][x];
      if (ch === ".") continue;
      const rgb = hexToRgb(pal[ch as keyof typeof pal]);
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++)
          px.set([...rgb, 255], ((oy + (y - minY) * scale + dy) * SIZE + ox + (x - minX) * scale + dx) * 4);
    }
  return encodePng(SIZE, SIZE, px);
}

const args = process.argv.slice(2);
if (args[0] === "--icon") {
  const kind = args[1] ?? "cat";
  const set: PetSpriteSet = (await import(`../src/sprites/pets/${kind}.ts`)).default;
  mkdirSync("previews", { recursive: true });
  writeFileSync("previews/icon.png", renderIcon(set));
  console.log(`✓ icon from ${kind} -> previews/icon.png (run: npx tauri icon previews/icon.png)`);
  process.exit(0);
}

const requested = args;
const kinds = requested.length ? requested : KINDS;
let failed = false;
mkdirSync("previews", { recursive: true });
for (const kind of kinds) {
  let set: PetSpriteSet;
  try {
    set = (await import(`../src/sprites/pets/${kind}.ts`)).default;
  } catch (err) {
    console.log(`✗ ${kind}: cannot load (${(err as Error).message})`);
    failed = true;
    continue;
  }
  const errors = validate(set);
  if (errors.length) {
    failed = true;
    console.log(`✗ ${kind}:\n  ` + errors.slice(0, 20).join("\n  "));
    continue;
  }
  writeFileSync(`previews/${kind}.png`, renderSheet(set));
  console.log(`✓ ${kind}: ok -> previews/${kind}.png (rows: ${animNames(set).join(", ")})`);
}
process.exit(failed ? 1 : 0);
