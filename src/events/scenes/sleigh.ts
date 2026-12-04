import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import {
  BALL_FRAMES,
  CAKE,
  CANDY_CANE,
  EVENT_PALETTE,
  GIFT_FRAMES,
  GIFT_H,
  GIFT_VARIANTS,
  GIFT_W,
  SLEIGH_FRAMES,
  SLEIGH_H,
  SLEIGH_W,
} from "../art";
import { available, bake, blit, clamp, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";
import { TRAITS } from "../traits";
import { SnowField } from "./snow";

const GRAVITY = 1800;
const OPEN_AT = 0.3; // s sau khi hộp bật nắp thì pet mới nhận quà
const SHAKE_TIME = 0.4;
const FADE = 1;
const UNOPENED_LIFE = 60;
const OPEN_LIFE = 20; // hộp đã mở mà không có con nào tới
const SPARK_LIFE = 0.8;
const SPARKS = 8;
const LIGHT_SNOW = 30;
const SLEIGH_SPEED = 400; // px/s tối đa lúc kết thúc nhanh là 1500
const HIT_PAD = 4;
/** Tỉ lệ đồ trong hộp: bánh, kẹo gậy, bóng, mưa tim/sao. */
const ITEMS = [["cake", 35], ["candy", 25], ["ball", 20], ["love", 20]] as const;

type Item = (typeof ITEMS)[number][0];
type Phase = "fall" | "wait" | "shake" | "open";

interface Gift {
  id: number;
  variant: number;
  x: number;
  /** y của đáy hộp. */
  y: number;
  vy: number;
  phase: Phase;
  t: number;
  bounced: boolean;
  pet: Pet | null;
  item: Item;
  reacted: boolean;
  /** Giây kể từ lúc pet nhận quà, và thời gian pet làm việc đó. */
  since: number;
  hold: number;
  /** -1: chưa mờ; ≥ 0: giây đã mờ. */
  fade: number;
  hit: Rect;
}

interface Spark {
  x: number;
  y: number;
  age: number;
}

/** L1: xe tuần lộc bay ngang, thả quà xuống sàn; mỗi hộp giao cho con gần nhất, click hộp để mở hộ. */
export class SleighScene implements EventScene {
  readonly id = "sleigh";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly sw: number;
  private readonly sh: number;
  private readonly baseY: number;
  private speed: number;
  private x: number;
  private time = 0;
  private flying = true;
  private clickUsed = false;
  private ending = false;
  private gifts: Gift[] = [];
  private drops: number[];
  private nextId = 1;
  private claimTimer = 0.5;
  private sparkTimer = 0;
  private readonly sparks: Spark[] = Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, age: SPARK_LIFE }));
  private readonly snow: SnowField | null;
  private readonly sleighHit: Rect;
  private images: {
    sleigh: HTMLCanvasElement[];
    gift: HTMLCanvasElement[][];
    cake: HTMLCanvasElement;
    candy: HTMLCanvasElement;
    ball: HTMLCanvasElement[];
  } | null;

  constructor(private readonly host: SceneHost, weather: boolean) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.sw = SLEIGH_W * s;
    this.sh = SLEIGH_H * s;
    this.baseY = this.H * rand(0.12, 0.22);
    // 10 s ngang màn hình, kẹp 150–400 px/s; màn hình rất rộng thì nhanh vừa đủ để không quá 14 s
    this.speed = Math.max(clamp(this.W / 10, 150, SLEIGH_SPEED), (this.W + this.sw) / 14);
    this.x = this.dir > 0 ? -this.sw : this.W;
    this.sleighHit = { x: 0, y: 0, width: this.sw, height: this.sh };
    this.images = {
      sleigh: SLEIGH_FRAMES.map((f) => bake(f, s)),
      gift: GIFT_VARIANTS.map((v) => GIFT_FRAMES.map((f) => bake(f, s, { ...EVENT_PALETTE, ...v }))),
      cake: bake(CAKE, s),
      candy: bake(CANDY_CANE, s),
      ball: BALL_FRAMES.map((f) => bake(f, s)),
    };
    this.snow = weather && Math.random() < 0.5 ? new SnowField(host.stage, s, LIGHT_SNOW, "s") : null;
    this.drops = this.planDrops(Math.min(host.pets().length, 4) + 1);
    this.notice();
  }

  /** Vị trí rơi của các hộp: cách nhau ≥ 80 px, tránh 5% mép, xếp theo thứ tự xe bay qua. */
  private planDrops(n: number): number[] {
    const xs: number[] = [];
    for (let tries = 0; xs.length < n && tries < 200; tries++) {
      const x = rand(this.W * 0.05, this.W * 0.95);
      if (xs.every((o) => Math.abs(o - x) >= 80)) xs.push(x);
    }
    while (xs.length < n) xs.push(rand(this.W * 0.05, this.W * 0.95));
    return xs.sort((a, b) => (a - b) * this.dir);
  }

  /** Pet đang thức ngẩng đầu "!" (loài tai thính), một con nói câu cảm thán. */
  private notice(): void {
    const { effects, speech } = this.host;
    const awake = this.host.pets().filter((p) => p.state !== "sleep" && p.state !== "lie");
    for (const p of awake) {
      speech.react(p, "festive");
      if (TRAITS[p.config.kind].ears) p.say(effects, "!", 0.8);
    }
    if (awake.length > 0) speech.react(pick(awake), null, "sleighSeen", true);
  }

  update(dt: number): void {
    this.time += dt;
    const images = this.images;
    if (!images) return;
    const pets = this.host.pets();
    if (this.flying) {
      this.x += this.dir * this.speed * dt;
      const cx = this.x + this.sw / 2;
      while (!this.ending && this.drops.length > 0 && (this.dir > 0 ? cx >= this.drops[0] : cx <= this.drops[0])) this.drop(this.drops.shift()!);
      if (this.dir > 0 ? this.x > this.W : this.x + this.sw < 0) {
        this.flying = false;
        this.drops.length = 0;
      }
    }
    const sy = Math.round(this.baseY + 6 * Math.sin(this.time * 2.5));
    const sx = Math.round(this.x);
    this.sleighHit.x = sx;
    this.sleighHit.y = sy;

    this.stepSparks(dt, sx, sy);
    this.snow?.update(dt, this.flying && !this.ending ? Math.min(1, this.time / 3) : 0);

    this.claimTimer -= dt;
    const claim = this.claimTimer <= 0;
    if (claim) this.claimTimer = 0.5;
    for (const g of this.gifts) {
      this.stepGift(g, dt, pets);
      if (claim && !this.ending && g.fade < 0 && !g.pet && (g.phase === "wait" || (g.phase === "open" && !g.reacted))) this.assign(g);
    }
    const gone = this.gifts.filter((g) => g.fade >= FADE);
    if (gone.length > 0) this.gifts = this.gifts.filter((g) => !gone.includes(g));

    this.build(images, sx, sy);
    if (!this.flying && this.gifts.length === 0 && (this.snow?.count ?? 0) === 0) this.done = true;
  }

  private stepSparks(dt: number, sx: number, sy: number): void {
    for (const sp of this.sparks) sp.age += dt;
    if (!this.flying) return;
    this.sparkTimer -= dt;
    if (this.sparkTimer > 0) return;
    this.sparkTimer = SPARK_LIFE / SPARKS;
    const sp = this.sparks.find((o) => o.age >= SPARK_LIFE);
    if (!sp) return;
    sp.age = 0;
    sp.x = this.dir > 0 ? sx + this.s * 2 : sx + this.sw - this.s * 2;
    sp.y = sy + this.sh * rand(0.3, 0.8);
  }

  private drop(x: number): void {
    const s = this.s;
    const g = this.newGift(x, Math.round(this.baseY) + this.sh * 0.6 + GIFT_H * s);
    this.assign(g);
  }

  private newGift(x: number, y: number): Gift {
    let r = Math.random() * ITEMS.reduce((sum, [, w]) => sum + w, 0);
    let item: Item = "cake";
    for (const [name, w] of ITEMS) {
      item = name;
      if ((r -= w) <= 0) break;
    }
    const g: Gift = {
      id: this.nextId++,
      variant: Math.floor(Math.random() * GIFT_VARIANTS.length),
      x,
      y,
      vy: 0,
      phase: "fall",
      t: 0,
      bounced: false,
      pet: null,
      item,
      reacted: false,
      since: 0,
      hold: 3.1,
      fade: -1,
      hit: { x: 0, y: 0, width: 0, height: 0 },
    };
    this.gifts.push(g);
    return g;
  }

  /** Giao hộp cho con gần nhất chưa có quà (đang thức, đứng trên sàn). */
  private assign(g: Gift): void {
    const { stage } = this.host;
    let best: Pet | null = null;
    for (const p of this.host.pets()) {
      if (!available(p, stage) || this.gifts.some((o) => o.pet === p)) continue;
      if (!best || Math.abs(p.centerX - g.x) < Math.abs(best.centerX - g.x)) best = p;
    }
    if (!best) return;
    g.pet = best;
    best.engaged = true;
    best.walkTo(g.x, true);
  }

  private release(g: Gift): void {
    if (g.pet?.engaged) g.pet.release("idle");
    g.pet = null;
  }

  private startFade(g: Gift): void {
    if (g.fade >= 0) return;
    this.release(g);
    g.fade = 0;
  }

  private stepGift(g: Gift, dt: number, pets: readonly Pet[]): void {
    g.t += dt;
    if (g.pet && (!g.pet.engaged || !pets.includes(g.pet))) g.pet = null;
    if (g.fade >= 0) {
      g.fade += dt;
      return;
    }
    if (g.phase === "fall") {
      g.vy += GRAVITY * dt;
      g.y += g.vy * dt;
      if (g.y >= this.H) {
        g.y = this.H;
        if (!g.bounced && g.vy > 300) {
          g.bounced = true;
          g.vy = -g.vy * 0.35;
        } else {
          g.vy = 0;
          g.phase = "wait";
          g.t = 0;
          const w = GIFT_W * this.s + 2 * HIT_PAD;
          g.hit = { x: Math.round(g.x - w / 2), y: Math.round(g.y - GIFT_H * this.s) - HIT_PAD, width: w, height: GIFT_H * this.s + 2 * HIT_PAD };
        }
      }
    } else if (g.phase === "wait") {
      if (g.pet?.arrived) {
        g.pet.faceTo(g.x);
        g.phase = "shake";
        g.t = 0;
      } else if (g.t > UNOPENED_LIFE) this.startFade(g);
    } else if (g.phase === "shake") {
      if (g.t >= SHAKE_TIME) {
        g.phase = "open";
        g.t = 0;
      }
    } else if (!g.reacted) {
      if (g.pet?.arrived && g.t >= OPEN_AT) this.react(g);
      else if (g.t > OPEN_LIFE) this.startFade(g);
    } else {
      g.since += dt;
      if (g.since >= g.hold) this.startFade(g);
    }
  }

  /** Pet nhận quà: hành động và tâm trạng theo đồ trong hộp. */
  private react(g: Gift): void {
    const p = g.pet!;
    const { speech, effects } = this.host;
    g.reacted = true;
    p.faceTo(g.x);
    if (g.item === "cake" || g.item === "candy") {
      p.perform(p.has("eat") ? "eat" : "happy", 3);
      speech.react(p, "giftFood", "giftOpen", true);
    } else if (g.item === "ball") {
      p.perform(p.has("play") ? "play" : "happy", 3);
      speech.react(p, "gift", "giftOpen", true);
    } else {
      p.perform("happy", 2.2);
      g.hold = 2.4;
      const b = p.visibleBounds;
      effects.stars(b.x + b.width / 2, b.y, b.width * 0.5, this.s, 1.4, 0, 5);
      speech.react(p, "gift", "giftOpen", true);
    }
  }

  /** Người dùng mở hộ: hộp bật nắp ngay, con gần nhất chạy tới nhận. */
  private openNow(g: Gift): void {
    g.phase = "open";
    g.t = 0;
    const b = g.hit;
    this.host.effects.heart(g.x, b.y, this.s);
    if (!g.pet) this.assign(g);
  }

  click(p: Point): boolean {
    if (this.ending) return false;
    for (const g of this.gifts) {
      if (g.fade >= 0 || (g.phase !== "wait" && g.phase !== "shake") || !contains(g.hit, p)) continue;
      this.openNow(g);
      return true;
    }
    if (!this.flying || this.clickUsed || !contains(this.sleighHit, p)) return false;
    this.clickUsed = true;
    const cx = this.sleighHit.x + this.sw / 2;
    this.assign(this.newGift(cx, this.sleighHit.y + this.sh * 0.6 + GIFT_H * this.s));
    this.host.effects.stars(cx, this.sleighHit.y + this.sh, this.sw * 0.3, this.s, 1.2, 0, 6);
    const talkers = this.host.pets().filter((q) => q.canTalk);
    if (talkers.length > 0) this.host.speech.react(pick(talkers), null, "sleighClick", true);
    return true;
  }

  /** Dựng vùng vẽ và danh sách vùng bấm của frame này. */
  private build(images: NonNullable<SleighScene["images"]>, sx: number, sy: number): void {
    const s = this.s;
    const out: SceneArea[] = [];
    for (const g of this.gifts) out.push(this.giftArea(g, images));
    if (this.flying) {
      const frame = Math.floor(this.time * 8) % 4;
      const rect: Rect = { x: sx, y: sy, width: this.sw, height: this.sh };
      out.push(new ImageArea(rect, `sl|${frame}|${sx}|${sy}|${this.dir}`, false, images.sleigh[frame], 4, this.dir < 0));
    }
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      if (sp.age >= SPARK_LIFE) continue;
      const lvl = Math.max(1, Math.ceil((1 - sp.age / SPARK_LIFE) * 4));
      const x = Math.round(sp.x / s) * s;
      const y = Math.round(sp.y / s) * s;
      out.push(new SparkArea({ x, y, width: 3 * s, height: 3 * s }, `sp${i}|${x}|${y}|${lvl}`, lvl, s));
    }
    this.snow?.areas(out);
    this.areas = out;

    const hits: Rect[] = [];
    for (const g of this.gifts) if (g.fade < 0 && (g.phase === "wait" || g.phase === "shake")) hits.push(g.hit);
    if (this.flying && !this.clickUsed && !this.ending) hits.push(this.sleighHit);
    if (hits.length !== this.hitRects.length || hits.some((r, i) => r !== this.hitRects[i])) this.hitRects = hits.length === 0 ? NO_RECTS : hits;
  }

  private giftArea(g: Gift, images: NonNullable<SleighScene["images"]>): SceneArea {
    const s = this.s;
    const frame =
      g.phase === "shake" ? 1 + (Math.floor(g.t * 10) % 2)
      : g.phase === "open" ? (g.t < 0.1 ? 3 : g.t < 0.2 ? 4 : 5)
      : 0;
    const w = GIFT_W * s;
    const body: Rect = { x: Math.round(g.x - w / 2), y: Math.round(g.y - GIFT_H * s), width: w, height: GIFT_H * s };
    const lvl = g.fade < 0 ? 4 : Math.max(1, Math.ceil((1 - g.fade / FADE) * 4));
    let item: { img: HTMLCanvasElement; rect: Rect } | null = null;
    let itemKey = "";
    // bánh và kẹo biến mất khi pet bắt đầu ăn; bóng ở lại bên hộp
    const shown = g.phase === "open" && g.item !== "love" && !(g.reacted && g.item !== "ball");
    if (shown) {
      const img = g.item === "cake" ? images.cake : g.item === "candy" ? images.candy : images.ball[Math.floor(g.t * 8) % 2];
      const rise = Math.round(Math.min(1, g.t / 0.3) * 6 * s);
      const rect: Rect = { x: Math.round(g.x - img.width / 2), y: body.y + 4 * s - img.height - rise, width: img.width, height: img.height };
      item = { img, rect };
      itemKey = `${rect.x},${rect.y},${g.item === "ball" ? Math.floor(g.t * 8) % 2 : 0}`;
    }
    const box = item ? union(body, item.rect) : body;
    return new GiftArea(box, `gf${g.id}|${frame}|${body.x}|${body.y}|${lvl}|${itemKey}`, images.gift[g.variant][frame], body, lvl, item);
  }

  stop(): void {
    if (this.ending) return;
    this.ending = true;
    this.speed = 1500;
    this.snow?.fadeAll();
    for (const g of this.gifts) this.startFade(g);
  }

  dispose(): void {
    for (const g of this.gifts) this.release(g);
    this.gifts = [];
    this.snow?.dispose();
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

class ImageArea implements SceneArea {
  constructor(
    readonly rect: Rect,
    readonly key: string,
    readonly under: boolean,
    private readonly img: HTMLCanvasElement,
    private readonly lvl: number,
    private readonly flip: boolean,
  ) {}
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.globalAlpha = this.lvl / 4;
    blit(ctx, this.img, this.rect, this.flip);
    ctx.globalAlpha = 1;
  }
}

class GiftArea implements SceneArea {
  readonly under = true;
  constructor(
    readonly rect: Rect,
    readonly key: string,
    private readonly img: HTMLCanvasElement,
    private readonly body: Rect,
    private readonly lvl: number,
    private readonly item: { img: HTMLCanvasElement; rect: Rect } | null,
  ) {}
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.globalAlpha = this.lvl / 4;
    ctx.drawImage(this.img, this.body.x, this.body.y, this.body.width, this.body.height);
    if (this.item) ctx.drawImage(this.item.img, this.item.rect.x, this.item.rect.y, this.item.rect.width, this.item.rect.height);
    ctx.globalAlpha = 1;
  }
}

class SparkArea implements SceneArea {
  readonly under = false;
  constructor(readonly rect: Rect, readonly key: string, private readonly lvl: number, private readonly s: number) {}
  draw(ctx: CanvasRenderingContext2D): void {
    const { x, y } = this.rect;
    const s = this.s;
    ctx.globalAlpha = this.lvl / 4;
    ctx.fillStyle = "#fff3b0";
    ctx.fillRect(x + s, y, s, 3 * s);
    ctx.fillRect(x, y + s, 3 * s, s);
    ctx.globalAlpha = 1;
  }
}
