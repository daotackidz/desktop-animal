import type { Point, Rect } from "../../core/clickThrough";
import { loadConfig, type PetConfig } from "../../config";
import { Pet } from "../../pets/pet";
import { EVENT_LINES } from "../../pets/phrases";
import { rgbToHex } from "../../sprites/palette";
import { PET_KINDS, SPRITE_SETS } from "../../sprites/registry";
import { spriteCache } from "../../sprites/spriteCache";
import type { PetKind } from "../../sprites/types";
import { Actors } from "../actors";
import { available, clamp, contains, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const SPEED = 150; // px/s lúc vào và ra
const SIT_TIME = 10;
const MEET_TIME = 3;
const WAVE_TIME = 2.2;

type Phase = "in" | "meet" | "sit" | "out";

/** Màu ngẫu nhiên cho khách: thân theo một sắc độ, phụ kiện là sắc độ tương phản. */
function randomColors(): PetConfig["colors"] {
  const hsl = (h: number, s: number, l: number): string => {
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min((n + h / 30) % 12 - 3, 9 - ((n + h / 30) % 12), 1));
    return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
  };
  const h = rand(0, 360);
  return { body: hsl(h, rand(0.4, 0.7), rand(0.5, 0.7)), accent: hsl((h + 150) % 360, 0.5, 0.75) };
}

class GuestArea implements SceneArea {
  readonly under = false;
  constructor(readonly rect: Rect, readonly key: string, private readonly pet: Pet, private readonly host: SceneHost) {}
  draw(): void {
    this.pet.draw(this.host.stage);
  }
}

/** Loài người dùng chưa nuôi (kể cả pet đang ẩn); null nếu đã nuôi đủ mọi loài. */
function strangerKind(host: SceneHost): PetKind | null {
  const owned = new Set<PetKind>([...loadConfig().pets.map((p) => p.kind), ...host.pets().map((p) => p.config.kind)]);
  const rest = PET_KINDS.filter((k) => !owned.has(k));
  return rest.length === 0 ? null : pick(rest);
}

export function createGuest(host: SceneHost): GuestScene | null {
  const kind = strangerKind(host);
  return kind ? new GuestScene(host, kind) : null;
}

/**
 * V7: một con thuộc loài chưa nuôi, màu ngẫu nhiên, đi vào từ mép, chào 1–2 pet gần nhất, ngồi 10 s rồi đi ra mép kia.
 * Là một Pet riêng nằm ngoài danh sách của PetManager và không lưu vào config.
 */
export class GuestScene implements EventScene {
  readonly id = "guest";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly guest: Pet;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly actors = new Actors();
  private readonly stopX: number;
  private phase: Phase = "in";
  private gx: number;
  private t = 0;
  private hold = 0;
  private speed = SPEED;

  constructor(private readonly host: SceneHost, kind: PetKind) {
    const { stage } = host;
    const pets = host.pets();
    const scale = clamp(Math.round(pets.reduce((sum, p) => sum + p.scale, 0) / Math.max(1, pets.length)), 1, 4);
    const set = SPRITE_SETS[kind];
    const cfg: PetConfig = { id: crypto.randomUUID(), kind, name: set.name, colors: randomColors(), scale, speed: 1, hidden: false };
    this.guest = new Pet(cfg, stage);
    const g = this.guest;
    g.y = stage.height - g.height;
    this.gx = this.dir > 0 ? -g.width : stage.width;
    g.x = this.gx;
    g.perform("run");
    g.facing = this.dir;
    // dừng cạnh một pet rảnh, phía mà khách đi tới
    const anchor = pets.filter((p) => available(p, stage));
    const near = anchor.length > 0 ? pick(anchor).centerX - this.dir * (g.width + 40) : stage.width / 2;
    this.stopX = clamp(near, 0, stage.width - g.width);
  }

  update(dt: number): void {
    const { stage, effects } = this.host;
    const g = this.guest;
    this.t += dt;
    this.actors.step(dt, this.host.pets());
    g.update(dt, stage, effects, null);
    if (this.hold > 0) this.hold -= dt;
    else {
      if ((this.phase === "in" || this.phase === "out") && g.state !== "run") g.perform("run");
      this.step(dt);
    }
    if (this.phase === "in" || this.phase === "out") {
      g.x = this.gx;
      g.facing = this.dir;
    }
    const r = g.drawRect;
    this.areas = [new GuestArea(r, `gs|${g.renderKey}`, g, this.host)];
    this.hitRects = this.gx + g.width < 0 || this.gx > stage.width ? NO_RECTS : [g.hitbox];
    if (this.phase === "out" && (this.dir > 0 ? this.gx > stage.width : this.gx + g.width < 0)) this.done = true;
  }

  private step(dt: number): void {
    const g = this.guest;
    if (this.phase === "in" || this.phase === "out") {
      this.gx += this.dir * this.speed * dt;
      if (this.phase === "in" && (this.dir > 0 ? this.gx >= this.stopX : this.gx <= this.stopX)) this.meet();
    } else if (this.phase === "meet" && this.t >= MEET_TIME) {
      this.phase = "sit";
      this.t = 0;
      g.perform(g.has("sit") ? "sit" : "idle");
    } else if (this.phase === "sit" && this.t >= SIT_TIME) {
      this.phase = "out";
      g.perform("run");
    }
  }

  /** Tới nơi: chào, 1–2 pet gần nhất chạy lại chào. */
  private meet(): void {
    const { stage, effects, speech } = this.host;
    const g = this.guest;
    this.phase = "meet";
    this.t = 0;
    g.perform("idle");
    speech.voice(g, EVENT_LINES.guestHi, 3);
    const gx = this.gx + g.width / 2;
    const near = this.host.pets().filter((p) => available(p, stage)).sort((a, b) => Math.abs(a.centerX - gx) - Math.abs(b.centerX - gx)).slice(0, 2);
    near.forEach((p, i) => {
      const side = p.centerX < gx ? -1 : 1;
      this.actors.go(p, gx + side * (p.width + g.width) * (0.5 + i * 0.3), false, MEET_TIME, (q) => {
        q.faceTo(gx);
        q.perform("happy");
        const b = q.visibleBounds;
        effects.heart(b.x + b.width / 2, b.y, q.fxSize);
      });
    });
    g.faceTo(near[0]?.centerX ?? gx);
    const talker = near.find((p) => p.canTalk);
    if (talker) speech.react(talker, "social", "guestSeen", true);
  }

  click(p: Point): boolean {
    if (this.hitRects.length === 0 || !contains(this.hitRects[0], p)) return false;
    const g = this.guest;
    g.perform("happy", WAVE_TIME);
    this.hold = WAVE_TIME;
    g.say(this.host.effects, SPRITE_SETS[g.config.kind].name, WAVE_TIME);
    return true;
  }

  stop(): void {
    if (this.phase === "out") {
      this.speed = SPEED * 4;
      return;
    }
    this.phase = "out";
    this.speed = SPEED * 4;
    this.guest.perform("run");
  }

  dispose(): void {
    this.actors.release();
    this.host.effects.clearBubble(this.guest.id);
    this.areas = [];
    this.hitRects = NO_RECTS;
    spriteCache.prune(this.host.pets().map((p) => p.config));
    this.done = true;
  }
}
