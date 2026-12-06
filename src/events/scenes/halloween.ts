import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { BAT_FRAMES, BAT_H, BAT_W, CANDY_CANE, GHOST_FRAMES, GHOST_H, GHOST_W, PUMPKIN_FRAMES, PUMPKIN_H, PUMPKIN_W } from "../art";
import { Actors } from "../actors";
import { Drops } from "../drops";
import { available, bake, clamp, contains, ImageArea, NO_RECTS, pick, rand, sameRects, type EventScene, type SceneArea, type SceneHost } from "../scene";
import { TRAITS } from "../traits";

const ROLL_SPEED = 150; // px/s
const HAUNT = 12; // s ma bay chập chờn
const RISE = 1; // s ma bay lên khỏi bí ngô
const FADE = 1.2;
const BATS = 3;

type Phase = "roll" | "haunt" | "after";
type Role = "chase" | "flee";

interface Bat {
  delay: number;
  x: number;
  y0: number;
  ph: number;
  speed: number;
  alive: boolean;
}

/** L4: bí ngô lăn vào, ma vải và 2–3 dơi bay chập chờn 12 s; pet nhát chạy trốn, dog/dragon đuổi theo; hết giờ ma "bụp" thành khói và rơi kẹo. */
export class HalloweenScene implements EventScene {
  readonly id = "halloween";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly H: number;
  private readonly pw: number;
  private readonly ph: number;
  private readonly gw: number;
  private readonly gh: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly stopX: number;
  private readonly ghostHit: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private readonly baseY: number;
  private readonly actors = new Actors();
  private readonly drops: Drops;
  private readonly roles = new Map<Pet, Role>();
  private bats: Bat[] = [];
  private px: number;
  private phase: Phase = "roll";
  private time = 0;
  private phaseT = 0;
  private ghostOn = false;
  private gx = 0;
  private gy = 0;
  private fade = -1;
  private ending = false;
  private roleAt = 0;
  private images: { pumpkin: HTMLCanvasElement[]; ghost: HTMLCanvasElement[]; bat: HTMLCanvasElement[]; candy: HTMLCanvasElement } | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.H = host.stage.height;
    this.pw = PUMPKIN_W * s;
    this.ph = PUMPKIN_H * s;
    this.gw = GHOST_W * s;
    this.gh = GHOST_H * s;
    this.px = this.dir > 0 ? -this.pw : this.W;
    this.stopX = this.W * rand(0.35, 0.65) - this.pw / 2;
    this.baseY = this.H * rand(0.3, 0.5);
    this.images = {
      pumpkin: PUMPKIN_FRAMES.map((f) => bake(f, s)),
      ghost: GHOST_FRAMES.map((f) => bake(f, s)),
      bat: BAT_FRAMES.map((f) => bake(f, s)),
      candy: bake(CANDY_CANE, s),
    };
    this.drops = new Drops(host, this.actors, (_d, pet) => this.eat(pet), { hold: 2.5, tidy: 10 });
  }

  private eat(p: Pet): void {
    p.perform(p.has("eat") ? "eat" : "happy", 2.5);
    this.host.speech.react(p, "giftFood", "candy", true);
  }

  update(dt: number): void {
    this.time += dt;
    this.phaseT += dt;
    const images = this.images;
    if (!images) return;
    if (this.phase === "roll") this.stepRoll(dt);
    else if (this.phase === "haunt") this.stepHaunt();
    if (this.fade >= 0) this.fade += dt;
    else if (this.phase === "after" && this.phaseT > 3) this.fade = 0;
    this.stepBats(dt);
    if (this.time >= this.roleAt && this.roles.size > 0) {
      this.roleAt = this.time + 0.4;
      this.stepRoles();
    }
    this.actors.step(dt, this.host.pets());
    this.drops.update(dt);
    this.build(images);
    if (this.fade >= FADE && this.bats.length === 0 && this.drops.empty) this.done = true;
  }

  private stepRoll(dt: number): void {
    this.px += this.dir * ROLL_SPEED * dt;
    if ((this.px - this.stopX) * this.dir < 0) return;
    this.px = this.stopX;
    this.phase = "haunt";
    this.phaseT = 0;
    this.ghostOn = true;
    this.startHaunt();
  }

  private startHaunt(): void {
    const { speech, stage } = this.host;
    for (const p of this.host.pets()) {
      if (!available(p, stage)) continue;
      const brave = TRAITS[p.config.kind].brave;
      if (brave === 1) {
        speech.react(p, "festive");
        continue;
      }
      p.engaged = true;
      if (brave === 0) {
        this.roles.set(p, "flee");
        speech.react(p, "scared", "ghostSeen", true);
      } else {
        this.roles.set(p, "chase");
        speech.react(p, "festive", "ghostChase", true);
      }
    }
    for (let i = 0; i < BATS; i++) {
      this.bats.push({ delay: i * 1.2, x: this.dir > 0 ? -BAT_W * this.s : this.W, y0: this.H * rand(0.12, 0.4), ph: rand(0, 6.28), speed: (this.W + 2 * BAT_W * this.s) / rand(8, 10), alive: true });
    }
  }

  private stepHaunt(): void {
    const t = this.phaseT;
    const cx = this.px + this.pw / 2;
    const swing = Math.max(100, Math.min(cx, this.W - cx, this.W * 0.35));
    this.gx = cx + swing * Math.sin((Math.PI * 2 * t) / 6) - this.gw / 2;
    const up = Math.min(1, t / RISE);
    const flutter = this.s * 6 * Math.sin(t * 2.2);
    this.gy = this.H - this.ph - this.gh * 0.5 - (this.H - this.ph - this.gh * 0.5 - this.baseY) * up + flutter * up;
    if (t >= HAUNT) this.pop(false);
  }

  private stepBats(dt: number): void {
    const s = this.s;
    for (const b of this.bats) {
      if (b.delay > 0) {
        b.delay -= dt;
        continue;
      }
      b.x += this.dir * b.speed * dt * (this.ending ? 4 : 1);
      b.ph += 3 * dt;
      if (this.dir > 0 ? b.x > this.W : b.x < -BAT_W * s) b.alive = false;
    }
    if (this.bats.some((b) => !b.alive)) this.bats = this.bats.filter((b) => b.alive);
  }

  /** Mỗi 0,4 s: con gan bám theo ma, con nhát chạy ra xa. */
  private stepRoles(): void {
    const gcx = this.gx + this.gw / 2;
    for (const [p, role] of this.roles) {
      if (!p.engaged || !this.host.pets().includes(p)) {
        this.roles.delete(p);
        continue;
      }
      const to = role === "chase" ? gcx : gcx + (p.centerX < gcx ? -1 : 1) * 400;
      p.walkTo(clamp(to, p.width / 2, this.W - p.width / 2), true);
    }
  }

  /** Ma "bụp" thành khói; `quiet`: kết thúc nhanh, không rơi kẹo. */
  private pop(quiet: boolean, boo = false): void {
    if (!this.ghostOn) return;
    const { effects, speech } = this.host;
    this.ghostOn = false;
    this.phase = "after";
    this.phaseT = 0;
    const cx = this.gx + this.gw / 2;
    effects.dust(cx, this.gy + this.gh / 2, 8, 0, "#ffffff");
    for (const [p, role] of [...this.roles]) {
      this.roles.delete(p);
      if (!p.engaged) continue;
      if (role === "flee" && boo) {
        p.perform("happy", 2);
        speech.react(p, "festive", "ghostPop", true);
        p.engaged = false;
      } else p.release("idle");
    }
    if (quiet) return;
    if (!boo) {
      const talkers = this.host.pets().filter((p) => p.canTalk);
      if (talkers.length > 0) speech.react(pick(talkers), "festive", "ghostPop", true);
    }
    const n = Math.round(rand(2, 3));
    for (let i = 0; i < n; i++) this.drops.add(this.images!.candy, cx + (i - (n - 1) / 2) * 20, this.gy + this.gh, 0, (i - (n - 1) / 2) * 90, -200);
  }

  click(p: Point): boolean {
    if (this.ending || !this.ghostOn || !contains(this.ghostHit, p)) return false;
    const text = this.host.speech.text({ vi: ["Bù!"], en: ["Boo!"] });
    this.host.effects.bubble("event:boo", { x: this.gx + this.gw / 2, top: this.gy - 4, bottom: this.gy }, text, this.s, 1.2);
    this.pop(false, true);
    return true;
  }

  private build(images: NonNullable<HalloweenScene["images"]>): void {
    const s = this.s;
    const q = (v: number) => Math.round(v / s) * s;
    const out: SceneArea[] = [];
    this.drops.build(out);
    if (this.fade < FADE) {
      const lvl = this.fade < 0 ? 4 : Math.max(1, Math.ceil((1 - this.fade / FADE) * 4));
      const x = Math.round(this.px);
      const frame = this.phase === "roll" ? Math.floor(this.time * 6) % 2 : 0;
      out.push(new ImageArea({ x, y: this.H - this.ph, width: this.pw, height: this.ph }, `pk|${frame}|${x}|${lvl}`, true, images.pumpkin[frame], lvl));
    }
    if (this.ghostOn) {
      const x = q(this.gx);
      const y = q(this.gy);
      const frame = Math.floor(this.time * 3) % 2;
      this.ghostHit.x = x;
      this.ghostHit.y = y;
      this.ghostHit.width = this.gw;
      this.ghostHit.height = this.gh;
      out.push(new ImageArea({ x, y, width: this.gw, height: this.gh }, `gh|${frame}|${x}|${y}`, false, images.ghost[frame]));
    }
    for (const b of this.bats) {
      if (b.delay > 0) continue;
      const x = q(b.x);
      const y = q(b.y0 + 24 * s * Math.sin(b.ph * 0.6));
      const frame = Math.floor(b.ph * 2) % 2;
      out.push(new ImageArea({ x, y, width: BAT_W * s, height: BAT_H * s }, `bt|${frame}|${x}|${y}`, false, images.bat[frame]));
    }
    this.areas = out;
    const hits = this.ghostOn && !this.ending ? [this.ghostHit] : NO_RECTS;
    if (!sameRects(hits, this.hitRects)) this.hitRects = hits;
  }

  stop(): void {
    if (this.ending) return;
    this.ending = true;
    this.pop(true);
    this.phase = "after";
    if (this.fade < 0) this.fade = 0;
    this.fade = Math.max(this.fade, FADE - 0.6);
    this.drops.stop();
    this.actors.release();
  }

  dispose(): void {
    this.actors.release();
    for (const p of this.roles.keys()) if (p.engaged) p.release("idle");
    this.roles.clear();
    this.drops.dispose();
    this.bats = [];
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
