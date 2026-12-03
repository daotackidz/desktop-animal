import type { AppConfig } from "../config";
import type { Point, Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import { Effects } from "../effects/effects";
import { spriteCache } from "../sprites/spriteCache";
import { Pet } from "./pet";

const GREET_COOLDOWN_MS = 30_000;
/** Not every encounter turns into a greeting; failed rolls still start the cooldown. */
const GREET_CHANCE = 0.6;

/** Owns all on-screen pets and keeps them in sync with the saved configuration. */
export class PetManager {
  private pets: Pet[] = [];
  private readonly lastGreet = new Map<string, number>();
  readonly effects = new Effects();

  constructor(private readonly stage: Stage) {}

  /** Add new pets, update edited ones in place, remove deleted ones. */
  sync(config: AppConfig): void {
    const existing = new Map(this.pets.map((p) => [p.id, p]));
    this.pets = config.pets.map((cfg) => {
      const pet = existing.get(cfg.id);
      if (pet) {
        pet.applyConfig(cfg);
        return pet;
      }
      return new Pet(cfg, this.stage);
    });
    spriteCache.prune(config.pets.map((p) => p.colors));
    this.lastGreet.clear();
  }

  update(dt: number, cursor: Point | null): void {
    for (const pet of this.pets) pet.update(dt, this.stage, this.effects, cursor);
    this.socialize();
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
        a.greet(b.centerX, this.effects);
        b.greet(a.centerX, this.effects);
      }
    }
  }

  draw(): void {
    for (const pet of this.pets) pet.draw(this.stage);
    this.effects.draw(this.stage);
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
