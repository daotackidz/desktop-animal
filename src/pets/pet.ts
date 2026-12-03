import type { PetConfig } from "../config";
import type { Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import { Animator } from "../sprites/animator";
import { SPRITE_SETS } from "../sprites/registry";
import { frameBounds, spriteCache } from "../sprites/spriteCache";
import type { PetSpriteSet } from "../sprites/types";

export type PetState = "idle" | "walk" | "run" | "sit" | "sleep" | "fall";

const GRAVITY = 2200; // px/s^2
const BOUNCE_MIN_SPEED = 450; // landing faster than this bounces
const BOUNCE_DAMPING = 0.32;
const WALK_SPEED = 40; // px/s at scale 3, speed 1
const RUN_SPEED = 135;

/** [min, max] seconds a state lasts before choosing the next one. */
const DURATION: Record<Exclude<PetState, "fall">, [number, number]> = {
  idle: [1.5, 4],
  walk: [3, 8],
  run: [1, 2.5],
  sit: [3, 8],
  sleep: [8, 20],
};

/** Weighted next-state table; the behavior "personality" of every pet. */
const NEXT: Record<Exclude<PetState, "fall">, [PetState, number][]> = {
  idle: [["walk", 45], ["run", 12], ["sit", 25], ["idle", 18]],
  walk: [["idle", 45], ["sit", 20], ["run", 15], ["walk", 20]],
  run: [["idle", 55], ["walk", 45]],
  sit: [["sleep", 35], ["idle", 45], ["walk", 20]],
  sleep: [["sit", 50], ["idle", 50]],
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function pickWeighted<T>(options: [T, number][]): T {
  let r = Math.random() * options.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, w] of options) if ((r -= w) <= 0) return value;
  return options[options.length - 1][0];
}

/** A pet with physics (gravity, bouncing) and a random-walk behavior state machine. */
export class Pet {
  config: PetConfig;
  sprites: PetSpriteSet;
  animator: Animator;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  state: PetState = "fall";
  private stateTime = 0;
  private stateDuration = 0;
  private effectTimer = 0;

  /** Spawns at `x` (or random), dropping in from above the screen. */
  constructor(config: PetConfig, stage: Stage, x?: number) {
    this.config = config;
    this.sprites = SPRITE_SETS[config.kind];
    this.animator = new Animator(this.sprites);
    this.x = x ?? rand(0, Math.max(0, stage.width - this.width));
    this.y = -this.height;
    this.enter("fall");
  }

  get id(): string {
    return this.config.id;
  }

  get scale(): number {
    return this.config.scale;
  }

  get width(): number {
    return this.sprites.width * this.scale;
  }

  get height(): number {
    return this.sprites.height * this.scale;
  }

  /** Apply edited settings without resetting position or behavior. */
  applyConfig(config: PetConfig): void {
    const oldHeight = this.height;
    if (config.kind !== this.config.kind) {
      this.sprites = SPRITE_SETS[config.kind];
      const anim = this.animator.name;
      this.animator = new Animator(this.sprites);
      this.animator.play(anim);
    }
    this.config = config;
    // keep the feet where they were when the size changes
    this.y += oldHeight - this.height;
  }

  private enter(state: PetState): void {
    if (state === "walk" || state === "run") {
      // occasionally change direction (walls also turn pets around in update)
      if (Math.random() < 0.35) this.facing = this.facing === 1 ? -1 : 1;
    }
    this.state = state;
    this.stateTime = 0;
    this.effectTimer = 0;
    this.stateDuration = state === "fall" ? Infinity : rand(...DURATION[state]);
    this.animator.play(state);
  }

  private get moveSpeed(): number {
    const base = this.state === "run" ? RUN_SPEED : WALK_SPEED;
    return base * this.config.speed * (this.scale / 3);
  }

  update(dt: number, stage: Stage, effects: Effects): void {
    this.animator.update(dt);
    this.stateTime += dt;
    const ground = stage.height - this.height;
    const maxX = Math.max(0, stage.width - this.width);
    const feetX = this.x + this.width / 2;

    if (this.state === "fall") {
      this.vy += GRAVITY * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.x < 0 || this.x > maxX) {
        this.x = Math.min(maxX, Math.max(0, this.x));
        this.vx = -this.vx * 0.5;
      }
      if (this.y >= ground) {
        this.y = ground;
        if (this.vy > BOUNCE_MIN_SPEED) {
          effects.dust(feetX, stage.height, 6);
          this.vy = -this.vy * BOUNCE_DAMPING;
          this.vx *= 0.6;
        } else {
          effects.dust(feetX, stage.height, 3);
          this.vx = this.vy = 0;
          this.enter("idle");
        }
      }
      return;
    }

    // Grounded. If the floor moved away (resize, taskbar change), start falling.
    if (this.y < ground - 2) {
      this.enter("fall");
      return;
    }
    this.y = ground;

    if (this.state === "walk" || this.state === "run") {
      this.x += this.facing * this.moveSpeed * dt;
      if (this.x <= 0 || this.x >= maxX) {
        this.x = Math.min(maxX, Math.max(0, this.x));
        this.facing = this.x <= 0 ? 1 : -1;
      }
      if (this.state === "run" && (this.effectTimer -= dt) <= 0) {
        this.effectTimer = 0.12;
        effects.dust(feetX - this.facing * this.width * 0.3, stage.height, 1, this.facing);
      }
    } else if (this.state === "sleep" && (this.effectTimer -= dt) <= 0) {
      this.effectTimer = 1.6;
      const b = this.visibleBounds;
      effects.zzz(this.facing === 1 ? b.x + b.width * 0.8 : b.x + b.width * 0.2, b.y, this.scale);
    }

    if (this.stateTime >= this.stateDuration) {
      this.enter(pickWeighted(NEXT[this.state]));
    }
  }

  draw(stage: Stage): void {
    const { ctx } = stage;
    const img = spriteCache.get(this.animator.frame, this.config.colors);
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

  /** Screen-space box around the visible pixels of the current frame (mirrored when facing left). */
  get visibleBounds(): Rect {
    const b = frameBounds(this.animator.frame);
    const s = this.scale;
    const left = this.facing === 1 ? b.x : this.sprites.width - b.x - b.width;
    return { x: this.x + left * s, y: this.y + b.y * s, width: b.width * s, height: b.height * s };
  }

  get hitbox(): Rect {
    return this.visibleBounds;
  }
}
