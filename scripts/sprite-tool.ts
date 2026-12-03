// Validates sprite sets and renders preview sheets (PNG) without any dependencies.
// Usage: node scripts/sprite-tool.ts [kind...]   -> writes previews/<kind>.png
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { buildPalette, hexToRgb } from "../src/sprites/palette.ts";
import { ANIMATION_NAMES, ROLES, type PetSpriteSet } from "../src/sprites/types.ts";

const KINDS = ["cat", "dog", "bird", "rabbit", "hamster", "dragon"];
const SCALE = 6;
const GAP = 2; // sprite pixels between frames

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
  for (const name of ANIMATION_NAMES) {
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
  const maxFrames = Math.max(...ANIMATION_NAMES.map((n) => set.animations[n].frames.length));
  const cellW = set.width + GAP;
  const cellH = set.height + GAP;
  const sheetCols = maxFrames * variants.length + 1;
  const W = (sheetCols * cellW + GAP) * SCALE;
  const H = (ANIMATION_NAMES.length * cellH + GAP) * SCALE;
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
    ANIMATION_NAMES.forEach((name, ai) => {
      set.animations[name].frames.forEach((frame, fi) => {
        const ox = GAP + (vi * (maxFrames + 1) + fi) * cellW;
        const oy = GAP + ai * cellH;
        frame.forEach((row, ry) =>
          [...row].forEach((ch, rx) => {
            if (ch === "." || !rgb[ch]) return;
            for (let dy = 0; dy < SCALE; dy++)
              for (let dx = 0; dx < SCALE; dx++) {
                const X = (ox + rx) * SCALE + dx;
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

const requested = process.argv.slice(2);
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
  console.log(`✓ ${kind}: ok -> previews/${kind}.png (rows: ${ANIMATION_NAMES.join(", ")})`);
}
process.exit(failed ? 1 : 0);
