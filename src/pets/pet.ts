import type { PetConfig } from "../config";
import type { Point, Rect } from "../core/clickThrough";
import { floorBelow, wallAhead, wallStillThere, type Wall } from "../core/platforms";
import type { Stage } from "../core/stage";
import type { Effects } from "../effects/effects";
import { Animator } from "../sprites/animator";
import { SPRITE_SETS } from "../sprites/registry";
import { frameBounds, spriteCache } from "../sprites/spriteCache";
import type { AnyAnimationName, PetSpriteSet } from "../sprites/types";

export type PetState =
  | "idle" | "walk" | "run" | "sit" | "sleep" | "fall" | "drag" | "happy" | "chase"
  | "lie" | "eat" | "play" | "stretch" | "dizzy" | "fly" | "seek" | "climb";
/** States the random behavior loop can pick from. */
type AutoState = "idle" | "walk" | "run" | "sit" | "sleep" | "lie" | "eat" | "play" | "fly";

const GRAVITY = 2200; // px/s^2
const BOUNCE_MIN_SPEED = 450; // landing faster than this bounces
const BOUNCE_DAMPING = 0.32;
const WALK_SPEED = 40; // px/s for a 72px-tall pet at speed 1
const RUN_SPEED = 135;
const FLY_SPEED = 110;
const FLY_DESCEND = 90;
const FLY_WAVE_FREQ = 4; // rad/s
const MAX_THROW_SPEED = 2600;
const HAPPY_DURATION = 2.2;
const CHASE_DURATION = 15;
const CHASE_RUN_DISTANCE = 140; // farther than this from the cursor: run
const CHASE_STOP_DISTANCE = 14; // closer than this: sit and wait
const SQUASH_MAX = 0.18;
const SQUASH_FULL_SPEED = 2000; // tốc độ chạm đất cho biên độ bẹp tối đa
const SQUASH_TIME = 0.15;
const STRETCH_MAX = 0.06;
const SQUASH_STEP = 0.02; // lượng tử hóa để renderKey không đổi vô ích
const DIZZY_SPEED = 1900; // chạm đất nhanh hơn thế (rơi từ ~800px hoặc bị ném mạnh) thì choáng
const DIZZY_DURATION = 2.5;
const STAR_PERIOD = 0.5;
const TUMBLE_SPEED = 900; // ném nhanh hơn thế thì cuộn tròn lộn vòng
const STEP_UP = 16; // mặt đỡ nhích lên trong khoảng này thì pet được nâng theo
const EDGE_TURN_CHANCE = 0.4; // tới mép cửa sổ: quay đầu thay vì bước xuống
const DROP_THROUGH = 6; // > TOLERANCE_PX của platforms.ts
const CLIMB_CHANCE = 0.5; // chạm tường màn hình: leo lên thay vì quay đầu
const CLIMB_SPEED = 30;
const CLIMB_HOLD: [number, number] = [1.5, 4]; // bám tường nghỉ trước khi nhảy xuống
const CLIMB_JUMP = { vx: 220, vy: -260 };
const WINDOW_CLIMB_CHANCE = 0.5; // gặp cạnh cửa sổ: leo lên thay vì đi qua
const CLIMB_OVER_REACH = 0.6; // leo tới khi đầu nhô qua mép trên chừng này chiều cao thì trèo lên

const ANIMATION: Record<PetState, AnyAnimationName> = {
  idle: "idle",
  walk: "walk",
  run: "run",
  sit: "sit",
  sleep: "sleep",
  fall: "fall",
  drag: "drag",
  happy: "sit",
  chase: "walk",
  lie: "lie",
  eat: "eat",
  play: "play",
  stretch: "stretch",
  dizzy: "dizzy",
  fly: "fly",
  seek: "run",
  climb: "climb",
};

/** [min, max] seconds a state lasts before choosing the next one (fly: the airborne path). */
const DURATION: Record<AutoState, [number, number]> = {
  idle: [1.5, 4],
  walk: [3, 8],
  run: [1, 2.5],
  sit: [3, 8],
  sleep: [8, 20],
  lie: [8, 20],
  eat: [3, 6],
  play: [3, 6],
  fly: [3, 6],
};

/** Weighted next-state table; the behavior "personality" of every pet. States without an animation are skipped. */
const NEXT: Record<Exclude<PetState, "fall" | "drag">, [AutoState, number][]> = {
  idle: [["walk", 45], ["run", 12], ["sit", 25], ["idle", 18], ["eat", 6], ["play", 6], ["fly", 10]],
  walk: [["idle", 45], ["sit", 20], ["run", 15], ["walk", 20], ["fly", 8]],
  run: [["idle", 55], ["walk", 45]],
  sit: [["sleep", 35], ["idle", 45], ["walk", 20], ["eat", 8]],
  sleep: [["sit", 50], ["idle", 50]],
  lie: [["sit", 50], ["idle", 50]],
  eat: [["idle", 50], ["sit", 30], ["walk", 20]],
  play: [["idle", 40], ["run", 30], ["walk", 30]],
  fly: [["idle", 60], ["sit", 25], ["walk", 15]],
  stretch: [["idle", 40], ["walk", 45], ["sit", 15]],
  dizzy: [["sit", 60], ["idle", 40]],
  happy: [["idle", 50], ["walk", 35], ["run", 15]],
  chase: [["sit", 60], ["idle", 40]],
  seek: [["idle", 100]],
  climb: [["idle", 100]],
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
  private squashAmp = 0;
  private squashTime = Infinity;
  /** >0: bẹp ngang, <0: giãn dọc; scaleY = 1 - squash, scaleX = 1 / scaleY. */
  private squash = 0;
  /** Cú rơi lúc mới xuất hiện (từ mép trên màn hình) không làm choáng. */
  private spawning = true;
  private dizzyPending = false;
  private flyBaseY = 0;
  private flyHeight = 0;
  private flyWave = 0;
  /** Món ăn đang chạy tới (chân pet phải ở cùng mặt đất y với nó mới ăn được). */
  private food: Point | null = null;
  /** Climb: y (top-left) where the pet stops and clings to the wall. */
  private climbTop = 0;
  /** Window side being climbed; null on a screen edge. */
  private climbWall: Wall | null = null;

  /** Spawns at `x` (or random), dropping in from above the screen. */
  constructor(config: PetConfig, stage: Stage, x?: number) {
    this.config = config;
    this.sprites = SPRITE_SETS[config.kind];
    this.animator = new Animator(this.sprites);
    this.x = x ?? rand(0, Math.max(0, stage.width - this.width));
    this.y = -this.height;
    this.enter("fall");
  }

  /** Summon: drop in from the top of the screen with its center at `centerX`. */
  dropAt(centerX: number, stage: Stage): void {
    this.x = clamp(centerX - this.width / 2, 0, Math.max(0, stage.width - this.width));
    this.y = -this.height;
    this.vx = this.vy = 0;
    this.food = null;
    this.spawning = true;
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

  /** Cỡ ô pixel của tim/sao/Zzz, theo chiều cao pet trên màn hình. */
  get fxSize(): number {
    return Math.max(1, Math.round(this.height / 30));
  }

  /** Apply edited settings without resetting position or behavior. */
  applyConfig(config: PetConfig): void {
    const oldHeight = this.height;
    const kindChanged = config.kind !== this.config.kind;
    this.config = config;
    if (kindChanged) {
      this.sprites = SPRITE_SETS[config.kind];
      this.animator = new Animator(this.sprites);
      if (this.has(this.state)) this.animator.play(ANIMATION[this.state]);
      else this.enter("fall");
    }
    // keep the feet where they were when the size changes
    this.y += oldHeight - this.height;
    this.flyBaseY += oldHeight - this.height;
  }

  /** Core states always; optional ones only when the sprite set has the animation. */
  private has(state: PetState): boolean {
    return this.sprites.animations[ANIMATION[state]] !== undefined;
  }

  private enter(state: PetState): void {
    if ((state === "walk" || state === "run" || state === "fly") && Math.random() < 0.35) {
      // occasionally change direction (walls also turn pets around in update)
      this.facing = this.facing === 1 ? -1 : 1;
    }
    if (state !== "climb") this.climbWall = null;
    this.state = state;
    this.stateTime = 0;
    this.effectTimer = 0;
    this.stateDuration =
      state === "happy" ? HAPPY_DURATION
      : state === "chase" ? CHASE_DURATION
      : state === "dizzy" ? DIZZY_DURATION
      : state === "stretch" ? this.animLength("stretch")
      : state === "fall" || state === "drag" || state === "seek" || state === "climb" ? Infinity
      : rand(...DURATION[state]);
    if (state === "fly") {
      this.flyBaseY = this.y;
      this.flyHeight = rand(1, 2.5) * this.height;
      this.flyWave = Math.random() < 0.5 ? 0 : rand(0.15, 0.35) * this.height;
    }
    this.animator.play(ANIMATION[state]);
  }

  private animLength(name: AnyAnimationName): number {
    const a = this.sprites.animations[name];
    return a ? a.frames.length / a.fps : 0;
  }

  private nextState(): PetState {
    if ((this.state === "sleep" || this.state === "lie") && this.has("stretch")) return "stretch";
    const from = this.state as keyof typeof NEXT;
    const next = pickWeighted(NEXT[from].filter(([s]) => this.has(s)));
    return next === "sleep" && this.has("lie") && Math.random() < 0.5 ? "lie" : next;
  }

  // ---- interaction -------------------------------------------------------

  get busy(): boolean {
    return this.state === "drag" || this.state === "fall" || this.state === "fly" || this.state === "climb";
  }

  /** Pick the pet up by the scruff: the top of its drag pose snaps under the cursor. */
  startDrag(p: Point): void {
    this.enter("drag");
    this.vx = this.vy = 0;
    this.squashAmp = 0;
    this.spawning = this.dizzyPending = false;
    const top = frameBounds(this.sprites.animations.drag.frames[0]).y;
    this.grab = { x: this.width / 2, y: (top + 1) * this.scale };
    this.dragTo(p);
  }

  dragTo(p: Point): void {
    this.x = p.x - this.grab.x;
    this.y = p.y - this.grab.y;
  }

  /** Let go; the pet keeps the throw velocity and falls (curled up and tumbling when thrown hard). */
  endDrag(velocity: Point): void {
    this.vx = clamp(velocity.x, -MAX_THROW_SPEED, MAX_THROW_SPEED);
    this.vy = clamp(velocity.y, -MAX_THROW_SPEED, MAX_THROW_SPEED);
    if (Math.abs(this.vx) > 30) this.facing = this.vx > 0 ? 1 : -1;
    this.enter("fall");
    if (Math.hypot(this.vx, this.vy) > TUMBLE_SPEED && this.sprites.animations.tumble) this.animator.play("tumble");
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

  /** Menu chuột phải: ngủ ngay, hoặc thức dậy (vươn vai nếu có). */
  toggleSleep(): void {
    if (this.busy) return;
    if (this.state === "sleep" || this.state === "lie") this.enter(this.has("stretch") ? "stretch" : "idle");
    else this.enter("sleep");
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

  /** Tag: run away from the other pet, or after it when `chaser`. */
  playTag(otherX: number, chaser: boolean, duration: number): void {
    const toward = otherX >= this.centerX ? 1 : -1;
    this.enter("run");
    this.facing = chaser ? toward : toward === 1 ? -1 : 1;
    this.stateDuration = duration;
  }

  /** A treat was dropped: run to it as soon as the pet is on the ground. */
  goEat(food: Point): void {
    this.food = food;
  }

  /** The treat is gone (eaten by another pet or expired). */
  forgetFood(): void {
    if (!this.food) return;
    this.food = null;
    if (this.state === "seek") this.enter("sit");
  }

  get hungry(): boolean {
    return this.food !== null;
  }

  /** Standing at the treat, on the same surface. */
  get atFood(): boolean {
    const f = this.food;
    return this.state === "seek" && f !== null && Math.abs(this.y + this.height - f.y) < 4 && Math.abs(this.centerX - f.x) < this.width * 0.2;
  }

  eat(): void {
    this.food = null;
    this.enter(this.has("eat") ? "eat" : "happy");
  }

  get centerX(): number {
    return this.x + this.width / 2;
  }

  private emitHeart(effects: Effects): void {
    const b = this.visibleBounds;
    effects.heart(b.x + b.width / 2, b.y, this.fxSize);
  }

  // ---- simulation --------------------------------------------------------

  /** Relative to a 24px sprite at scale 3, so bigger sprites move proportionally faster. */
  private get sizeFactor(): number {
    return (this.height / 72) * this.config.speed;
  }

  private moveSpeed(running: boolean): number {
    return (running ? RUN_SPEED : WALK_SPEED) * this.sizeFactor;
  }

  /** Top-left y that puts the feet on the surface under `centerX` (surfaces up to `stepUp` above the feet count). */
  private groundAt(centerX: number, stage: Stage, stepUp: number): number {
    return floorBelow(centerX, this.y + this.height - stepUp, stage.height) - this.height;
  }

  update(dt: number, stage: Stage, effects: Effects, cursor: Point | null): void {
    if (!this.clinging) this.animator.update(dt);
    this.stateTime += dt;
    this.updateSquash(dt);
    if (this.state === "drag") return;

    const maxX = Math.max(0, stage.width - this.width);
    if (this.state === "fall") return this.updateFall(dt, stage, effects, maxX);
    if (this.state === "fly") return this.updateFly(dt, stage, effects, maxX);
    if (this.state === "climb") return this.updateClimb(dt);

    // Grounded. If the surface moved away (window moved/closed, resize), start falling.
    const ground = this.groundAt(this.centerX, stage, STEP_UP);
    if (this.y < ground - 2) {
      this.enter("fall");
      return;
    }
    this.y = ground;
    const floorY = this.y + this.height;
    if (this.food && this.state !== "seek" && this.state !== "dizzy") this.enter("seek");

    if (this.state === "seek" && this.food) {
      this.updateSeek(dt, effects, this.food, floorY, maxX);
    } else if (this.state === "walk" || this.state === "run") {
      let x = this.x + this.facing * this.moveSpeed(this.state === "run") * dt;
      const lead = this.facing === 1 ? this.width : 0;
      const wall = this.has("climb") ? wallAhead(this.x + lead, x + lead, this.facing, floorY, this.height) : null;
      if (wall && Math.random() < WINDOW_CLIMB_CHANCE) {
        this.x = wall.x - lead;
        this.startWindowClimb(wall);
        return;
      }
      if (x <= 0 || x >= maxX) {
        x = clamp(x, 0, maxX);
        if (this.has("climb") && Math.random() < CLIMB_CHANCE) {
          this.x = x;
          this.startClimb(stage);
          return;
        }
        this.facing = x <= 0 ? 1 : -1;
      } else if (this.groundAt(x + this.width / 2, stage, STEP_UP) > this.y + 2 && Math.random() < EDGE_TURN_CHANCE) {
        // tới mép: một lần tung xúc xắc, không quay đầu thì frame sau bước hụt và rơi
        x = this.x;
        this.facing = this.facing === 1 ? -1 : 1;
      }
      this.x = x;
      if (this.state === "run") this.runDust(dt, effects, floorY);
    } else if (this.state === "chase") {
      this.updateChase(dt, effects, cursor, floorY, maxX);
    } else if (this.state === "happy") {
      if (this.stateTime < 1 && (this.effectTimer -= dt) <= 0) {
        this.effectTimer = 0.3;
        this.emitHeart(effects);
      }
    } else if ((this.state === "sleep" || this.state === "lie") && (this.effectTimer -= dt) <= 0) {
      this.effectTimer = 1.6;
      const b = this.visibleBounds;
      effects.zzz(this.facing === 1 ? b.x + b.width * 0.8 : b.x + b.width * 0.2, b.y, this.fxSize);
    } else if (this.state === "dizzy" && (this.effectTimer -= dt) <= 0) {
      this.effectTimer = STAR_PERIOD;
      const b = this.visibleBounds;
      // sống lâu hơn chu kỳ một chút để các đợt sao nối nhau liền mạch
      effects.stars(b.x + b.width / 2, b.y + 2 * this.scale, b.width * 0.35, this.fxSize, STAR_PERIOD + 0.1, this.stateTime);
    }

    if (this.stateTime >= this.stateDuration) this.enter(this.nextState());
  }

  private updateFall(dt: number, stage: Stage, effects: Effects, maxX: number): void {
    const prevFeet = this.y + this.height;
    this.vy += GRAVITY * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.x < 0 || this.x > maxX) {
      this.x = clamp(this.x, 0, maxX);
      this.vx = -this.vx * 0.5;
    }
    if (this.y < 0 && this.vy < 0) {
      this.y = 0;
      this.vy = -this.vy * 0.5;
    }
    // chỉ xét mặt đỡ nằm dưới chân ở frame trước, để rơi nhanh không xuyên qua mép cửa sổ
    const floor = floorBelow(this.centerX, prevFeet, stage.height);
    if (this.vy < 0 || this.y + this.height < floor) return;
    this.y = floor - this.height;
    this.squashAmp = Math.min(SQUASH_MAX, (this.vy / SQUASH_FULL_SPEED) * SQUASH_MAX);
    this.squashTime = 0;
    this.updateSquash(0);
    if (this.vy > DIZZY_SPEED && !this.spawning) this.dizzyPending = true;
    if (this.vy > BOUNCE_MIN_SPEED) {
      effects.dust(this.centerX, floor, 6);
      this.vy = -this.vy * BOUNCE_DAMPING;
      this.vx *= 0.6;
    } else {
      effects.dust(this.centerX, floor, 3);
      this.vx = this.vy = 0;
      const dizzy = this.dizzyPending && this.has("dizzy");
      this.spawning = this.dizzyPending = false;
      this.enter(dizzy ? "dizzy" : "idle");
    }
  }

  /** Arc (optionally wavy) across the screen without gravity, then glide down onto the first surface below. */
  private updateFly(dt: number, stage: Stage, effects: Effects, maxX: number): void {
    const prevFeet = this.y + this.height;
    this.x += this.facing * FLY_SPEED * this.sizeFactor * dt;
    if (this.x <= 0 || this.x >= maxX) {
      this.x = clamp(this.x, 0, maxX);
      this.facing = this.x <= 0 ? 1 : -1;
    }
    const t = this.stateTime;
    if (t < this.stateDuration) {
      const env = Math.sin((Math.PI * t) / this.stateDuration);
      const alt = env * (this.flyHeight + this.flyWave * Math.sin(t * FLY_WAVE_FREQ));
      this.y = Math.max(0, this.flyBaseY - alt);
    } else {
      this.y += FLY_DESCEND * this.sizeFactor * dt;
    }
    // nửa đầu chuyến bay không đáp, kẻo vừa cất cánh đã đậu lại chỗ cũ
    const feet = this.y + this.height;
    if (feet <= prevFeet || t < this.stateDuration / 2) return;
    const floor = floorBelow(this.centerX, prevFeet, stage.height);
    if (feet < floor) return;
    this.y = floor - this.height;
    effects.dust(this.centerX, floor, 2);
    this.enter(this.nextState());
  }

  /** Facing the screen wall it walked into: climb to a random height, cling a while, then jump off. */
  private startClimb(stage: Stage): void {
    this.enter("climb");
    this.climbTop = rand(0.1, 0.6) * (stage.height - this.height);
    this.stateDuration = Infinity;
  }

  /** Climb the side of a window: all the way up to step onto its top edge, or as far as it is visible. */
  private startWindowClimb(wall: Wall): void {
    this.enter("climb");
    this.climbWall = wall;
    this.climbTop = wall.over ? wall.top - this.height * CLIMB_OVER_REACH : Math.max(wall.top, this.y - rand(0.5, 2) * this.height);
    this.stateDuration = Infinity;
  }

  /** Bám tường ở độ cao đích: dừng animation để pet đứng yên trên tường. */
  private get clinging(): boolean {
    return this.state === "climb" && this.y <= this.climbTop;
  }

  private updateClimb(dt: number): void {
    const wall = this.climbWall;
    if (wall && !wallStillThere(wall)) {
      // cửa sổ di chuyển/đóng: tuột tay rơi thẳng xuống
      this.vx = this.vy = 0;
      this.enter("fall");
      return;
    }
    if (!this.clinging) {
      this.y = Math.max(this.climbTop, this.y - CLIMB_SPEED * this.sizeFactor * dt);
      if (this.clinging) this.stateDuration = this.stateTime + rand(...CLIMB_HOLD);
    }
    if (wall?.over && this.clinging && !this.food) {
      // lên tới đỉnh: trèo qua mép, đứng lên trên cửa sổ rồi đi tiếp
      this.y = wall.top - this.height;
      this.x = wall.left ? wall.x : wall.x - this.width;
      this.enter("walk");
      return;
    }
    // có bánh thì nhảy xuống ngay
    if (this.stateTime < this.stateDuration && !this.food) return;
    this.facing = this.facing === 1 ? -1 : 1;
    this.vx = this.facing * CLIMB_JUMP.vx * this.sizeFactor;
    this.vy = CLIMB_JUMP.vy;
    this.enter("fall");
  }

  /** Run to the treat; standing right above it on a window edge, hop down through the edge. */
  private updateSeek(dt: number, effects: Effects, food: Point, floorY: number, maxX: number): void {
    const dx = food.x - this.centerX;
    if (Math.abs(floorY - food.y) >= 4 && Math.abs(dx) < this.width * 0.5) {
      // xuống quá dung sai của floorBelow để cú rơi bỏ qua mép đang đứng
      this.y += DROP_THROUGH;
      this.vx = this.vy = 0;
      this.enter("fall");
      return;
    }
    this.facing = dx >= 0 ? 1 : -1;
    const step = Math.min(Math.abs(dx), this.moveSpeed(true) * dt);
    this.x = clamp(this.x + this.facing * step, 0, maxX);
    if (step > 0.5) this.runDust(dt, effects, floorY);
  }

  private runDust(dt: number, effects: Effects, floorY: number): void {
    if ((this.effectTimer -= dt) > 0) return;
    this.effectTimer = 0.12;
    effects.dust(this.centerX - this.facing * this.width * 0.3, floorY, 1, this.facing);
  }

  private updateChase(dt: number, effects: Effects, cursor: Point | null, floorY: number, maxX: number): void {
    const dx = cursor ? cursor.x - this.centerX : 0;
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
    if (running) this.runDust(dt, effects, floorY);
  }

  private updateSquash(dt: number): void {
    this.squashTime += dt;
    const p = this.squashTime / SQUASH_TIME;
    let s = p < 1 ? this.squashAmp * (1 - p) * (1 - p) : 0;
    if (p >= 1 && this.state === "fall") {
      s = -Math.min(STRETCH_MAX, (Math.abs(this.vy) / SQUASH_FULL_SPEED) * STRETCH_MAX);
    }
    this.squash = Math.round(s / SQUASH_STEP) * SQUASH_STEP;
  }

  draw(stage: Stage): void {
    const { ctx } = stage;
    const img = spriteCache.get(this.animator.frame, this.config.colors);
    const r = this.drawRect;
    if (this.facing === 1) {
      ctx.drawImage(img, r.x, r.y, r.width, r.height);
    } else {
      ctx.save();
      ctx.translate(r.x + r.width, r.y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, r.width, r.height);
      ctx.restore();
    }
  }

  /** Changes whenever the pet would look different on screen. */
  get renderKey(): string {
    const { body, accent } = this.config.colors;
    return `${this.config.kind}|${this.animator.name}|${this.animator.frameIndex}|${this.drawX}|${Math.round(this.y)}|${this.facing}|${this.squash.toFixed(2)}|${this.scale}|${body}|${accent}`;
  }

  /** x khi vẽ, bám lưới pixel của sprite: đi chậm thì chỉ vẽ lại khi nhích đủ một ô. */
  private get drawX(): number {
    return Math.round(this.x / this.scale) * this.scale;
  }

  /** Screen area the sprite image is drawn into. */
  get drawRect(): Rect {
    const x = this.drawX;
    const y = Math.round(this.y);
    if (this.squash === 0) return { x, y, width: this.width, height: this.height };
    // neo ở đáy giữa sprite; làm tròn ra ngoài để dirty-rect phủ hết vùng vẽ
    const sy = 1 - this.squash;
    const width = Math.ceil(this.width / sy);
    const height = Math.round(this.height * sy);
    return { x: Math.floor(x + (this.width - width) / 2), y: y + this.height - height, width, height };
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
