import type { Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import { Animator } from "../sprites/animator";
import { SPRITE_SETS } from "../sprites/registry";
import { spriteCache } from "../sprites/spriteCache";
import type { PetColors, PetKind, PetSpriteSet } from "../sprites/types";

export interface PetOptions {
  kind: PetKind;
  colors?: PetColors;
  /** Screen pixels per sprite pixel. */
  scale?: number;
  x?: number;
}

/** A sprite-rendered pet. Movement here is a simple pacing loop; phase 3 replaces it with a behavior state machine. */
export class Pet {
  readonly sprites: PetSpriteSet;
  readonly animator: Animator;
  colors: PetColors;
  scale: number;
  x: number;
  y = 0;
  /** 1 = facing right, -1 = facing left. */
  facing: 1 | -1 = 1;
  private readonly speed = 50;

  constructor(opts: PetOptions) {
    this.sprites = SPRITE_SETS[opts.kind];
    this.animator = new Animator(this.sprites);
    this.colors = opts.colors ?? { ...this.sprites.defaultColors };
    this.scale = opts.scale ?? 3;
    this.x = opts.x ?? 0;
    this.animator.play("walk");
  }

  get width(): number {
    return this.sprites.width * this.scale;
  }

  get height(): number {
    return this.sprites.height * this.scale;
  }

  update(dt: number, stage: Stage): void {
    this.animator.update(dt);
    this.x += this.facing * this.speed * dt;
    if (this.x <= 0) {
      this.x = 0;
      this.facing = 1;
    } else if (this.x + this.width >= stage.width) {
      this.x = stage.width - this.width;
      this.facing = -1;
    }
    this.y = stage.height - this.height;
  }

  draw(stage: Stage): void {
    const { ctx } = stage;
    const img = spriteCache.get(this.animator.frame, this.colors);
    const x = Math.round(this.x);
    const y = Math.round(this.y);
    if (this.facing === 1) {
      ctx.drawImage(img, x, y, this.width, this.height);
    } else {
      ctx.save();
      ctx.translate(x + this.width, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, this.width, this.height);
      ctx.restore();
    }
  }

  get hitbox(): Rect {
    return { x: this.x, y: this.y, width: this.width, height: this.height };
  }
}
