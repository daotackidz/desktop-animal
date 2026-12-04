import type { AppConfig } from "../config";
import type { Point, Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import { Effects } from "../effects/effects";
import { spriteCache } from "../sprites/spriteCache";
import { Pet } from "./pet";

const GREET_COOLDOWN_MS = 30_000;
/** Not every encounter turns into a greeting; failed rolls still start the cooldown. */
const GREET_CHANCE = 0.6;
/** Share of greetings that turn into a game of tag instead. */
const TAG_CHANCE = 0.4;
const TAG_DURATION: [number, number] = [3, 5];

/** Owns all on-screen pets and keeps them in sync with the saved configuration. */
export class PetManager {
  private pets: Pet[] = [];
  private readonly lastGreet = new Map<string, number>();
  private prevRects: Rect[] = [];
  private prevFrames: string[] = [];
  private prevFx: string | null = "";
  private hiddenIds = new Set<string>();
  readonly effects = new Effects();

  constructor(private readonly stage: Stage) {}

  /**
   * Add new pets, update edited ones in place, remove deleted ones. Hidden pets are not on screen;
   * one that was hidden at the previous sync and is now shown drops in at `revealX()`.
   */
  sync(config: AppConfig, revealX: () => number = () => this.stage.width / 2): void {
    const existing = new Map(this.pets.map((p) => [p.id, p]));
    const visible = config.pets.filter((cfg) => !cfg.hidden);
    this.pets = visible.map((cfg) => {
      const pet = existing.get(cfg.id);
      if (pet) {
        pet.applyConfig(cfg);
        return pet;
      }
      const created = new Pet(cfg, this.stage);
      if (this.hiddenIds.has(cfg.id)) created.dropAt(revealX(), this.stage);
      return created;
    });
    this.hiddenIds = new Set(config.pets.filter((cfg) => cfg.hidden).map((cfg) => cfg.id));
    spriteCache.prune(visible.map((p) => p.colors));
    this.lastGreet.clear();
  }

  /** Drop pets in from the top around `centerX`, side by side; pets being dragged are left alone. */
  summon(id: string | null, centerX: number): void {
    const targets = this.pets.filter((p) => (id === null || p.id === id) && p.state !== "drag");
    const gap = Math.max(0, ...targets.map((p) => p.width)) * 1.2;
    targets.forEach((pet, i) => pet.dropAt(centerX + (i - (targets.length - 1) / 2) * gap, this.stage));
  }

  update(dt: number, cursor: Point | null): void {
    for (const pet of this.pets) pet.update(dt, this.stage, this.effects, cursor);
    this.socialize();
    this.feeding();
    this.effects.update(dt);
  }

  /** When two moving pets bump into each other they may stop and greet. */
  private socialize(): void {
    const now = performance.now();
    for (let i = 0; i < this.pets.length; i++) {
      const a = this.pets[i];
      for (let j = i + 1; j < this.pets.length; j++) {
        const b = this.pets[j];
        if (!a.sociable || !b.sociable) continue;
        if (a.state !== "walk" && a.state !== "run" && b.state !== "walk" && b.state !== "run") continue;
        const reach = (a.width + b.width) * 0.2;
        if (Math.abs(a.centerX - b.centerX) > reach) continue;
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        if (now - (this.lastGreet.get(key) ?? -Infinity) < GREET_COOLDOWN_MS) continue;
        this.lastGreet.set(key, now);
        if (Math.random() > GREET_CHANCE) continue;
        if (Math.random() < TAG_CHANCE) {
          const duration = TAG_DURATION[0] + Math.random() * (TAG_DURATION[1] - TAG_DURATION[0]);
          a.playTag(b.centerX, false, duration);
          b.playTag(a.centerX, true, duration);
          continue;
        }
        a.greet(b.centerX, this.effects);
        b.greet(a.centerX, this.effects);
      }
    }
  }

  /** Drop a treat somewhere on the floor; every pet races to it and the first to arrive eats it. */
  feed(): void {
    const x = this.stage.width * (0.15 + Math.random() * 0.7);
    const y = this.stage.height;
    const size = Math.max(2, ...this.pets.map((p) => p.fxSize));
    this.effects.eatTreat();
    this.effects.dropTreat(x, y, size);
    for (const pet of this.pets) pet.goEat({ x, y });
  }

  /** Bánh chỉ cho một con: rơi ngay trước mặt nó, trên mặt nó đang đứng; các con khác không giành. */
  feedPet(pet: Pet): void {
    if (pet.busy) return;
    const x = Math.min(this.stage.width - pet.width / 2, Math.max(pet.width / 2, pet.centerX + pet.facing * pet.width * 0.7));
    const y = pet.y + pet.height;
    this.effects.eatTreat();
    for (const p of this.pets) p.forgetFood();
    this.effects.dropTreat(x, y, pet.fxSize);
    pet.goEat({ x, y });
  }

  private feeding(): void {
    if (!this.effects.hasTreat) {
      for (const pet of this.pets) pet.forgetFood();
      return;
    }
    if (!this.effects.treatLanded) return;
    const winner = this.pets.find((p) => p.atFood);
    if (!winner) return;
    this.effects.eatTreat();
    winner.eat();
  }

  draw(): void {
    for (const pet of this.pets) pet.draw(this.stage);
    this.effects.draw(this.stage);
  }

  /**
   * Repaint only when something visible changed, clearing just the areas pets/particles
   * occupied last time and occupy now (a full-screen clear keeps the compositor busy).
   */
  render(): void {
    const rects: Rect[] = this.pets.map((p) => p.drawRect);
    const frames = this.pets.map((p) => p.renderKey);
    const fx = this.effects.bounds();
    if (fx) rects.push(fx);

    const fxKey = this.effects.renderKey;
    const changed =
      fxKey !== this.prevFx ||
      frames.length !== this.prevFrames.length ||
      frames.some((f, i) => f !== this.prevFrames[i]);
    if (!changed) return;

    const { ctx } = this.stage;
    for (const r of [...this.prevRects, ...rects]) {
      ctx.clearRect(Math.floor(r.x) - 2, Math.floor(r.y) - 2, Math.ceil(r.width) + 4, Math.ceil(r.height) + 4);
    }
    this.draw();
    this.prevRects = rects;
    this.prevFrames = frames;
    this.prevFx = fxKey;
  }

  /** Forget what was drawn (after the canvas was resized/cleared). */
  invalidate(): void {
    this.prevFrames = [];
    this.prevFx = null;
  }

  /** Topmost pet under the point (pets drawn later are on top). */
  petAt(p: Point): Pet | null {
    for (let i = this.pets.length - 1; i >= 0; i--) {
      const r = this.pets[i].hitbox;
      if (p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height) return this.pets[i];
    }
    return null;
  }

  get hitboxes(): Rect[] {
    return this.pets.map((p) => p.hitbox);
  }
}
