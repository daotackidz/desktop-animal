import type { PetConfig } from "../config";
import type { Point, Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import { Animator } from "../sprites/animator";
import { SPRITE_SETS } from "../sprites/registry";
import { frameBounds, spriteCache } from "../sprites/spriteCache";
import type { AnimationName, PetSpriteSet } from "../sprites/types";

export type PetState = "idle" | "walk" | "run" | "sit" | "sleep" | "fall" | "drag" | "happy" | "chase";
/** States the random behavior loop can pick from. */
type AutoState = "idle" | "walk" | "run" | "sit" | "sleep";

const GRAVITY = 2200; // px/s^2
const BOUNCE_MIN_SPEED = 450; // landing faster than this bounces
const BOUNCE_DAMPING = 0.32;
const WALK_SPEED = 40; // px/s at scale 3, speed 1
const RUN_SPEED = 135;
const MAX_THROW_SPEED = 2600;
const HAPPY_DURATION = 2.2;
const CHASE_DURATION = 15;
const CHASE_RUN_DISTANCE = 140; // farther than this from the cursor: run
const CHASE_STOP_DISTANCE = 14; // closer than this: sit and wait

const ANIMATION: Record<PetState, AnimationName> = {
  idle: "idle",
  walk: "walk",
  run: "run",
  sit: "sit",
  sleep: "sleep",
  fall: "fall",
  drag: "drag",
  happy: "sit",
  chase: "walk",
};

/** [min, max] seconds a state lasts before choosing the next one. */
const DURATION: Record<AutoState, [number, number]> = {
  idle: [1.5, 4],
  walk: [3, 8],
  run: [1, 2.5],
  sit: [3, 8],
  sleep: [8, 20],
};

/** Weighted next-state table; the behavior "personality" of every pet. */
const NEXT: Record<AutoState | "happy" | "chase", [AutoState, number][]> = {
  idle: [["walk", 45], ["run", 12], ["sit", 25], ["idle", 18]],
  walk: [["idle", 45], ["sit", 20], ["run", 15], ["walk", 20]],
  run: [["idle", 55], ["walk", 45]],
  sit: [["sleep", 35], ["idle", 45], ["walk", 20]],
  sleep: [["sit", 50], ["idle", 50]],
  happy: [["idle", 50], ["walk", 35], ["run", 15]],
  chase: [["sit", 60], ["idle", 40]],
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function pickWeighted<T>(options: [T, number][]): T {
  let r = Math.random() * options.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, w] of options) if ((r -= w) <= 0) return value;
  return options[options.length - 1][0];
}

/** A pet with physics (gravity, bouncing, throwing) and a behavior state machine. */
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
  private grab: Point = { x: 0, y: 0 };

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
      this.animator = new Animator(this.sprites);
      this.animator.play(ANIMATION[this.state]);
    }
    this.config = config;
    // keep the feet where they were when the size changes
    this.y += oldHeight - this.height;
  }

  private enter(state: PetState): void {
    if ((state === "walk" || state === "run") && Math.random() < 0.35) {
      // occasionally change direction (walls also turn pets around in update)
      this.facing = this.facing === 1 ? -1 : 1;
    }
    this.state = state;
    this.stateTime = 0;
    this.effectTimer = 0;
    this.stateDuration =
      state === "happy" ? HAPPY_DURATION
      : state === "chase" ? CHASE_DURATION
      : state === "fall" || state === "drag" ? Infinity
      : rand(...DURATION[state]);
    this.animator.play(ANIMATION[state]);
  }

  // ---- interaction -------------------------------------------------------

  get busy(): boolean {
    return this.state === "drag" || this.state === "fall";
  }

  /** Pick the pet up by the scruff: the top of its drag pose snaps under the cursor. */
  startDrag(p: Point): void {
    this.enter("drag");
    this.vx = this.vy = 0;
    const top = frameBounds(this.sprites.animations.drag.frames[0]).y;
    this.grab = { x: this.width / 2, y: (top + 1) * this.scale };
    this.dragTo(p);
  }

  dragTo(p: Point): void {
    this.x = p.x - this.grab.x;
    this.y = p.y - this.grab.y;
  }

  /** Let go; the pet keeps the throw velocity and falls. */
  endDrag(velocity: Point): void {
    this.vx = clamp(velocity.x, -MAX_THROW_SPEED, MAX_THROW_SPEED);
    this.vy = clamp(velocity.y, -MAX_THROW_SPEED, MAX_THROW_SPEED);
    if (Math.abs(this.vx) > 30) this.facing = this.vx > 0 ? 1 : -1;
    this.enter("fall");
  }

  /** Click: the pet sits happily with hearts (also wakes it up). While chasing it only shows a heart, so a double-click can stop the chase. */
  pat(effects: Effects): void {
    if (this.busy) return;
    if (this.state !== "chase") this.enter("happy");
    this.emitHeart(effects);
  }

  /** Double-click: follow the cursor along the ground for a while; again to stop. */
  toggleChase(): void {
    if (this.busy) return;
    this.enter(this.state === "chase" ? "idle" : "chase");
  }

  /** Free to react to another pet (awake, on the ground, not busy with the user). */
  get sociable(): boolean {
    return this.state === "idle" || this.state === "walk" || this.state === "run" || this.state === "sit";
  }

  /** Meet another pet: turn toward it and sit happily. */
  greet(otherX: number, effects: Effects): void {
    this.facing = otherX >= this.x + this.width / 2 ? 1 : -1;
    this.enter("happy");
    this.emitHeart(effects);
  }

  get centerX(): number {
    return this.x + this.width / 2;
  }

  private emitHeart(effects: Effects): void {
    const b = this.visibleBounds;
    effects.heart(b.x + b.width / 2, b.y, this.scale);
  }

  // ---- simulation --------------------------------------------------------

  private moveSpeed(running: boolean): number {
    return (running ? RUN_SPEED : WALK_SPEED) * this.config.speed * (this.scale / 3);
  }

  update(dt: number, stage: Stage, effects: Effects, cursor: Point | null): void {
    this.animator.update(dt);
    this.stateTime += dt;
    if (this.state === "drag") return;

    const ground = stage.height - this.height;
    const maxX = Math.max(0, stage.width - this.width);
    const feetX = this.x + this.width / 2;

    if (this.state === "fall") {
      this.vy += GRAVITY * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.x < 0 || this.x > maxX) {
        this.x = clamp(this.x, 0, maxX);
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
      this.x += this.facing * this.moveSpeed(this.state === "run") * dt;
      if (this.x <= 0 || this.x >= maxX) {
        this.x = clamp(this.x, 0, maxX);
        this.facing = this.x <= 0 ? 1 : -1;
      }
      if (this.state === "run") this.runDust(dt, effects, feetX, stage);
    } else if (this.state === "chase") {
      this.updateChase(dt, effects, cursor, feetX, stage, maxX);
    } else if (this.state === "happy") {
      if (this.stateTime < 1 && (this.effectTimer -= dt) <= 0) {
        this.effectTimer = 0.3;
        this.emitHeart(effects);
      }
    } else if (this.state === "sleep" && (this.effectTimer -= dt) <= 0) {
      this.effectTimer = 1.6;
      const b = this.visibleBounds;
      effects.zzz(this.facing === 1 ? b.x + b.width * 0.8 : b.x + b.width * 0.2, b.y, this.scale);
    }

    if (this.stateTime >= this.stateDuration) {
      this.enter(pickWeighted(NEXT[this.state as keyof typeof NEXT]));
    }
  }

  private runDust(dt: number, effects: Effects, feetX: number, stage: Stage): void {
    if ((this.effectTimer -= dt) > 0) return;
    this.effectTimer = 0.12;
    effects.dust(feetX - this.facing * this.width * 0.3, stage.height, 1, this.facing);
  }

  private updateChase(dt: number, effects: Effects, cursor: Point | null, feetX: number, stage: Stage, maxX: number): void {
    const dx = cursor ? cursor.x - feetX : 0;
    const dist = Math.abs(dx);
    if (dist < CHASE_STOP_DISTANCE) {
      this.animator.play("sit");
      return;
    }
    const running = dist > CHASE_RUN_DISTANCE;
    this.facing = dx > 0 ? 1 : -1;
    this.animator.play(running ? "run" : "walk");
    const step = Math.min(dist, this.moveSpeed(running) * dt);
    this.x = clamp(this.x + this.facing * step, 0, maxX);
    if (running) this.runDust(dt, effects, feetX, stage);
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

  /** Changes whenever the pet would look different on screen. */
  get renderKey(): string {
    const { body, accent } = this.config.colors;
    return `${this.config.kind}|${this.animator.name}|${this.animator.frameIndex}|${Math.round(this.x)}|${Math.round(this.y)}|${this.facing}|${this.scale}|${body}|${accent}`;
  }

  /** Screen area the sprite image is drawn into. */
  get drawRect(): Rect {
    return { x: Math.round(this.x), y: Math.round(this.y), width: this.width, height: this.height };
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
