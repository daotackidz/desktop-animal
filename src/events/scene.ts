import type { Point, Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import type { Pet } from "../pets/pet";
import type { SpeechDirector } from "../pets/speech";
import { EVENT_PALETTE, type EventFrame } from "./art";

export type EventId =
  | "sleigh" | "snow" | "ufo" | "fireworks" | "lion" | "blossom" | "balloons"
  | "rain" | "rainbow" | "leaves" | "meteor" | "firefly" | "flock" | "bubbles" | "guest"
  | "midautumn" | "halloween" | "bouquet" | "birthday" | "hotair" | "plane" | "icecart" | "wind";

/** Một vùng vẽ của scene, cùng dạng với cluster hiệu ứng: `rect` phải là đối tượng mới mỗi khi `key` đổi. */
export interface SceneArea {
  rect: Rect;
  key: string;
  /** Vẽ dưới pet (quà trên sàn) hay trên pet. */
  under: boolean;
  draw(ctx: CanvasRenderingContext2D): void;
}

/** Thứ scene cần từ PetManager; chỉ được tạo khi sự kiện bắt đầu. */
export interface SceneHost {
  readonly stage: Stage;
  readonly effects: Effects;
  readonly speech: SpeechDirector;
  readonly pets: () => readonly Pet[];
  readonly cursor: () => Point | null;
  readonly share: (winner: Pet) => boolean;
  /** Cỡ ô pixel của vật thể sự kiện: max(2, scale lớn nhất của các pet đang hiện). */
  readonly scale: number;
}

export interface SceneOptions {
  /** Gọi từ menu chuột phải của một pet (UFO bắt chính con đó). */
  pet?: Pet;
}

export interface EventScene {
  readonly id: EventId;
  done: boolean;
  /** Vùng vẽ hiện tại; mảng được tạo lại mỗi lần `update`. */
  areas: readonly SceneArea[];
  /** Vùng bấm được; chỉ đổi mảng khi tập vật thể có click đổi. */
  hitRects: readonly Rect[];
  update(dt: number): void;
  /** Bấm vào vật thể sự kiện; true nếu đã xử lý. */
  click(p: Point): boolean;
  /** Kết thúc nhanh (≤ 1 s): vật thể bay đi / mờ đi, pet được thả. */
  stop(): void;
  /** Thả pet và bỏ mọi cache ngay. */
  dispose(): void;
}

export const NO_AREAS: readonly SceneArea[] = [];
export const NO_RECTS: readonly Rect[] = [];

export const contains = (r: Rect, p: Point) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Vẽ một khung ra canvas phụ ở cỡ `scale`, để mỗi lần vẽ chỉ còn một `drawImage`. */
export function bake(frame: EventFrame, scale: number, palette: Readonly<Record<string, string>> = EVENT_PALETTE): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = frame[0].length * scale;
  canvas.height = frame.length * scale;
  const ctx = canvas.getContext("2d")!;
  frame.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = palette[ch] ?? "#ff00ff";
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }),
  );
  return canvas;
}

/** Vẽ ảnh vào `r`, lật ngang nếu `flip`. */
export function blit(ctx: CanvasRenderingContext2D, img: CanvasImageSource, r: Rect, flip: boolean): void {
  if (!flip) {
    ctx.drawImage(img, r.x, r.y, r.width, r.height);
    return;
  }
  ctx.save();
  ctx.translate(r.x + r.width, r.y);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0, r.width, r.height);
  ctx.restore();
}

/** Vùng vẽ một ảnh đã bake; `lvl` 1–4 là độ đậm (4 = rõ hẳn). */
export class ImageArea implements SceneArea {
  constructor(
    readonly rect: Rect,
    readonly key: string,
    readonly under: boolean,
    private readonly img: CanvasImageSource,
    private readonly lvl = 4,
    private readonly flip = false,
  ) {}
  draw(ctx: CanvasRenderingContext2D): void {
    if (this.lvl < 4) ctx.globalAlpha = this.lvl / 4;
    blit(ctx, this.img, this.rect, this.flip);
    ctx.globalAlpha = 1;
  }
}

/** Pet đang thức (không ngủ, không nằm). */
export const awake = (pets: readonly Pet[]): Pet[] => pets.filter((p) => p.state !== "sleep" && p.state !== "lie");

/** Hai danh sách vùng bấm có cùng các đối tượng theo thứ tự. */
export const sameRects = (a: readonly Rect[], b: readonly Rect[]): boolean => a.length === b.length && a.every((r, i) => r === b[i]);

/** Pet thức, đứng trên mặt đất chính, không trong tương tác: dùng được làm vai trong sự kiện. */
export function available(pet: Pet, stage: Stage): boolean {
  return pet.sociable && pet.feetY >= stage.height - 4;
}
