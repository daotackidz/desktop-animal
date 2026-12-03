import type { AppConfig } from "../config";
import type { Point, Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import { Effects } from "../effects/effects";
import { spriteCache } from "../sprites/spriteCache";
import { Pet } from "./pet";

/** Owns all on-screen pets and keeps them in sync with the saved configuration. */
export class PetManager {
  private pets: Pet[] = [];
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
  }

  update(dt: number, cursor: Point | null): void {
    for (const pet of this.pets) pet.update(dt, this.stage, this.effects, cursor);
    this.effects.update(dt);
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
