import type { PetConfig } from "../config";
import type { Point, Rect } from "../core/clickThrough";
import { floorBelow, wallAhead, wallStillThere, type Wall } from "../core/platforms";
import type { Stage } from "../core/stage";
import type { BubbleAnchor, BubbleStyle, Effects } from "../effects/effects";
import { Animator } from "../sprites/animator";
import { SPRITE_SETS } from "../sprites/registry";
import { frameBounds, frameId, spriteCache } from "../sprites/spriteCache";
import type { AnyAnimationName, Frame, PetSpriteSet } from "../sprites/types";
import { Mood } from "./mood";
import type { MoodName } from "./phrases";
import { MORNING_STRETCH, rhythm } from "./rhythm";

export type PetState =
  | "idle" | "walk" | "run" | "sit" | "sleep" | "fall" | "drag" | "happy" | "chase"
  | "lie" | "eat" | "play" | "stretch" | "dizzy" | "fly" | "seek" | "climb"
  | "yawn" | "groom" | "dig" | "spin" | "approach" | "ride" | "potty" | "zoomies" | "shake"
  | "roll" | "sneeze" | "hiccup" | "dustbath" | "circle" | "scratch" | "pounce" | "slide" | "ruminate" | "call" | "wallow";
/** Việc pet vừa gặp, PetManager đọc mỗi frame để cập nhật tâm trạng và lời thoại. */
export type PetEvent =
  | "pat" | "sulk" | "eat" | "lostFood" | "nibble" | "thrown" | "landed" | "dizzy" | "drag" | "dragSleeping"
  | "woken" | "wakeUp" | "summon" | "climb" | "chase" | "relieved" | "disgust" | "zoomies" | "shake"
  | "toy" | "scratch" | "roll" | "pounce" | "drink" | "sneeze" | "hiccup" | "hic" | "dustbath" | "perch"
  | "slide" | "wallow" | "swim" | "ruminate" | "crow" | "call" | "worm";
/** States the random behavior loop can pick from. */
export type AutoState = "idle" | "walk" | "run" | "sit" | "sleep" | "lie" | "eat" | "play" | "fly" | "groom" | "dig" | "spin" | "roll" | "sneeze" | "dustbath" | "pounce";

export const GRAVITY = 2200; // px/s^2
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
const YAWN_AFTER = 5; // ngồi lâu hơn chừng này giây thì có thể ngáp
const YAWN_CHANCE = 0.2;
const DIG_DUST_PERIOD = 0.15;
const SPIN_FLIP = 0.2; // đuổi đuôi: lật hướng mỗi chừng này giây
const SPIN_DIZZY = 1;
const TAIL_CHASERS = new Set(["dog", "cat", "dragon"]);
const SULK_CHANCE = 0.3; // đang khó chịu mà bị vuốt: quay lưng thay vì vui
const HOP_CHANCE: Partial<Record<MoodName, number>> = { happy: 0.3, excited: 0.5 };
const HOP_SPEED = 300;
const HUNGRY_RUSH = 1.15;
const ZOOMIES_SPEED = 1.6; // × tốc độ chạy
const ZOOMIES_TIME: [number, number] = [3, 5];
const ZOOMIES_TURNS: [number, number] = [2, 4];
const ZOOMIES_LEAP = 0.4;
const WAKE_ZOOMIES = 0.1;
const WAKE_SHAKE = 0.3;
const DROP_SHAKE = 0.2;
const SHAKE_TIME = 0.8;
const SHAKE_HZ = 12;
const POTTY_SHIVER = 0.02; // biên độ squash khi rặn (≈ 1 ô)
/** Danh sách loài cho từng hành động mới: thêm tên loài vào đây để mở rộng. */
export const CIRCLERS: ReadonlySet<string> = new Set(["dog", "cat", "pig", "dragon"]); // S3 xoay vòng trước khi nằm
export const ROLLERS: ReadonlySet<string> = new Set(["dog", "cat", "pig", "buffalo"]); // Z4 lăn ngửa bụng (cơ hội ×2)
export const DUSTERS: ReadonlySet<string> = new Set(["hamster", "rooster", "rabbit", "bird"]); // S6 tắm bụi
export const POUNCERS: ReadonlySet<string> = new Set(["cat", "dog", "hamster"]); // Z5 vồ kẻ thù vô hình
/** L7 trượt bụng, L3 gặm cỏ, L4 nhai lại, L1/L2 đắm bùn: loài mới thêm vào đây. */
export const SLIDERS: ReadonlySet<string> = new Set(["penguin"]);
export const RUMINANTS: ReadonlySet<string> = new Set(["buffalo", "cow"]);
const WALLOW_ANIM: Record<string, AnyAnimationName> = { pig: "tumble", buffalo: "lie" };
const SLIDE_SPEED = 220;
const SLIDE_DIST: [number, number] = [150, 250];
const SLIDE_CHANCE = 0.6; // phần số lần chạy của cánh cụt đổi thành trượt
const SLIDE_THROWN = 300; // ném xuống đất nhanh hơn thế (ngang) thì trượt thay vì lăn
const SLIDE_DUST = 0.1;
const GRAZE_SPEED = 4 / 1.5; // px/s: vừa gặm vừa nhích tới trước
const RUMINATE_TIME: [number, number] = [6, 12];
const RUMINATE_AFTER_EAT = 0.6;
const RUMINATE_SIT = 0.3; // phần số lần ngồi đổi thành nhai lại
const RUMINATE_POSE_SIT = 0.4; // nhai lại: ngồi thay vì nằm
const RUMINATE_BUBBLE = 4;
const BOVINES: ReadonlySet<string> = new Set(["buffalo", "cow"]);
const PECKERS: ReadonlySet<string> = new Set(["bird", "duck"]);
const CIRCLE_CHANCE = 0.4;
const CIRCLE_FLIPS = 3;
const CIRCLE_FLIP_TIME = 0.25;
const ROLL_CHANCE = 0.1;
const ROLL_SPEED = 0.5; // × tốc độ phát hoạt ảnh tumble
const SNEEZE_AFTER_DUST = 0.2;
const SNEEZE_RECOIL: [number, number] = [0.15, 0.4];
const HICCUP_BEAT = 1.2;
const HICCUP_FIRST = 0.3;
const HICCUP_BEATS: [number, number] = [4, 6];
const HICCUP_AFTER_EAT = 0.08;
const HICCUP_LIFT = 0.12; // s nảy lên mỗi nhịp
const DUST_FLIP = 0.25;
const DUST_TIME: [number, number] = [2, 2.5];
const POUNCE_CROUCH = 1;
const POUNCE_SQUASH = 0.06;
const POUNCE_WIGGLE_HZ = 8;
const POUNCE_LEAP_TIME = 0.38;
/** Hệ số trọng số các hành động nhẹ theo mức sôi động 0–2. */
const PLAY_LEVEL = [0.5, 1, 1.5];
/** Hệ số cơ hội zoomies theo mức sôi động 0–2 (mức 0 không có). */
const ZOOMIES_LEVEL = [0, 1, 1.5];
/** Hệ số nhân trọng số bảng NEXT theo tâm trạng (kẹp 0,5–2 nên state nào cũng còn cơ hội). */
const MOOD_WEIGHTS: Partial<Record<MoodName, Partial<Record<AutoState, number>>>> = {
  bored: { walk: 1.5, dig: 1.5, spin: 1.5, sit: 0.7, pounce: 1.5 },
  tired: { sleep: 2, run: 0.5, fly: 0.5 },
  hungry: { eat: 1.5 },
  happy: { play: 1.5, run: 1.3 },
  excited: { run: 1.5, spin: 1.5 },
  annoyed: { groom: 1.5, dustbath: 1.5 },
};
/** Dáng đứng trên mặt đỡ; đổi qua lại giữa chúng thì giữ nguyên tâm phần hình nhìn thấy. */
const GROUNDED_ANIMS = new Set<AnyAnimationName>(["idle", "walk", "run", "sit", "sleep", "lie", "eat", "play", "stretch", "dizzy", "yawn", "groom", "dig", "squat", "tumble", "call", "slide", "sneeze", "pounce"]);
/** Animation tùy chọn chưa vẽ thì dùng tạm animation này. */
const FALLBACK: Partial<Record<AnyAnimationName, AnyAnimationName>> = { squat: "sit", sneeze: "sit", pounce: "sit", slide: "walk" };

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
  yawn: "yawn",
  groom: "groom",
  dig: "dig",
  spin: "run",
  approach: "walk",
  ride: "sit",
  potty: "squat",
  zoomies: "run",
  shake: "idle",
  roll: "tumble",
  sneeze: "sneeze",
  hiccup: "sit",
  dustbath: "lie",
  circle: "walk",
  scratch: "climb",
  pounce: "pounce",
  slide: "slide",
  ruminate: "lie",
  call: "call",
  wallow: "tumble",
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
  groom: [3, 5],
  dig: [2, 3],
  spin: [2, 2],
  roll: [2, 3],
  sneeze: [0.6, 0.6],
  dustbath: DUST_TIME,
  pounce: [POUNCE_CROUCH, POUNCE_CROUCH],
};

/** Weighted next-state table; the behavior "personality" of every pet. States without an animation are skipped. */
const NEXT: Record<Exclude<PetState, "fall" | "drag">, [AutoState, number][]> = {
  idle: [["walk", 45], ["run", 12], ["sit", 25], ["idle", 18], ["eat", 6], ["play", 6], ["fly", 10], ["spin", 4], ["dustbath", 4], ["pounce", 5]],
  walk: [["idle", 45], ["sit", 20], ["run", 15], ["walk", 20], ["fly", 8], ["dig", 6]],
  run: [["idle", 55], ["walk", 45]],
  sit: [["sleep", 35], ["idle", 45], ["walk", 20], ["eat", 8], ["groom", 10], ["sneeze", 1.2]],
  sleep: [["sit", 50], ["idle", 50]],
  lie: [["sit", 50], ["idle", 50]],
  eat: [["idle", 50], ["sit", 30], ["walk", 20], ["groom", 15]],
  play: [["idle", 40], ["run", 30], ["walk", 30]],
  fly: [["idle", 60], ["sit", 25], ["walk", 15]],
  stretch: [["idle", 40], ["walk", 45], ["sit", 15]],
  dizzy: [["sit", 60], ["idle", 40]],
  happy: [["idle", 50], ["walk", 35], ["run", 15]],
  chase: [["sit", 60], ["idle", 40]],
  seek: [["idle", 100]],
  climb: [["idle", 100]],
  // sau khi ngáp: khả năng đi ngủ gấp đôi so với từ sit
  yawn: [["sleep", 70], ["idle", 45], ["walk", 20]],
  groom: [["sit", 40], ["idle", 40], ["walk", 20]],
  dig: [["walk", 50], ["idle", 30], ["sit", 20], ["sneeze", 11]],
  spin: [["idle", 100]],
  approach: [["idle", 100]],
  ride: [["idle", 100]],
  potty: [["idle", 100]],
  zoomies: [["idle", 60], ["sit", 40]],
  shake: [["idle", 50], ["walk", 30], ["sit", 20]],
  roll: [["sit", 60], ["idle", 40]],
  sneeze: [["idle", 60], ["sit", 40]],
  hiccup: [["idle", 60], ["sit", 40]],
  dustbath: [["groom", 60], ["idle", 40]],
  circle: [["idle", 100]],
  scratch: [["idle", 100]],
  pounce: [["idle", 100]],
  slide: [["idle", 100]],
  ruminate: [["sit", 30], ["idle", 70]],
  call: [["idle", 100]],
  wallow: [["idle", 100]],
};

/** Vào state này thì báo sự kiện cho PetManager cập nhật tâm trạng và lời thoại. */
const EVENT_STATES: ReadonlySet<PetState> = new Set<PetState>(["dizzy", "zoomies", "shake", "roll", "sneeze", "hiccup", "dustbath", "pounce", "slide", "ruminate"]);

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
  private dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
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
  /** PetManager đặt khi pet vào một tương tác; thao tác của người dùng xóa cờ này để manager hủy tương tác. */
  engaged = false;
  /** Đang bị UFO nhấc: bị người dùng kéo thì cờ này tắt (startDrag), UFO bỏ cuộc. */
  abducted = false;
  /** approach: tâm x cần đi tới. */
  private target = 0;
  private running = false;
  /** ride: con đang cõng, và cú nhảy lên lưng nó. */
  private bearer: Pet | null = null;
  private hopFrom: Point = { x: 0, y: 0 };
  private hopTime = 0;
  private yawnPending = false;
  /** Chân đang ở mặt đất (taskbar), không phải mép cửa sổ. */
  private onFloor = false;
  mood = new Mood();
  events: PetEvent[] = [];
  /** Bị ném mạnh, chưa tiếp đất. */
  private thrown = false;
  /** Số cú nhảy cẫng còn lại. */
  private hops = 0;
  /** Vị trí bong bóng so với (x, y) của pet lúc nói, để bong bóng đi theo. */
  private bubbleOffset: BubbleAnchor | null = null;
  /** Mức sôi động 0–2 (PetManager đặt khi đồng bộ cài đặt). */
  liveliness = 1;
  /** Việc làm sau khi vươn vai lúc ngủ dậy (zoomies, giũ lông). */
  private queued: PetState | null = null;
  /** Tiếp đất xong thì vào state này thay cho idle. */
  private landInto: PetState | null = null;
  /** Vừa được thả ra khỏi tay người dùng, chưa tiếp đất. */
  private dropped = false;
  /** zoomies: giây tới lần đổi hướng kế tiếp. */
  private turnTimer = 0;
  private turnEvery = 0;
  /** circle: state sẽ vào sau khi xoay xong. */
  private after: PetState = "sleep";
  /** hiccup: số nhịp đã nấc. */
  private beat = 0;
  /** Câu nói ngay khi tiếp đất xong (vồ hụt: "?"). */
  private landSay: string | null = null;
  /** slide: vận tốc và gia tốc hãm (px/s, px/s²). */
  private slideV = 0;
  private slideDecel = 0;
  /** Tốc độ ngang lúc người dùng thả; > SLIDE_THROWN thì cánh cụt trượt khi chạm đất. */
  private throwVx = 0;
  /** Hệ số tốc độ đi (trâu cõng chim đi chậm ×0,7). */
  load = 1;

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
    this.interrupt();
    this.x = clamp(centerX - this.width / 2, 0, Math.max(0, stage.width - this.width));
    this.y = -this.height;
    this.vx = this.vy = 0;
    this.food = null;
    this.spawning = true;
    this.hops = 0;
    this.enter("fall");
    this.events.push("summon");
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
      if (this.has(this.state)) this.animator.play(this.animOf(this.state));
      else this.enter("fall");
    }
    // keep the feet where they were when the size changes
    this.y += oldHeight - this.height;
    this.flyBaseY += oldHeight - this.height;
  }

  /** Core states always; optional ones only when the sprite set has the animation. */
  has(state: PetState): boolean {
    return this.sprites.animations[this.animOf(state)] !== undefined;
  }

  private animOf(state: PetState): AnyAnimationName {
    const name = ANIMATION[state];
    return this.sprites.animations[name] ? name : (FALLBACK[name] ?? name);
  }

  private enter(state: PetState): void {
    if ((state === "walk" || state === "run" || state === "fly") && Math.random() < 0.35) {
      // occasionally change direction (walls also turn pets around in update)
      this.facing = this.facing === 1 ? -1 : 1;
    }
    if (state !== "climb") this.climbWall = null;
    if (state !== "stretch") this.queued = null;
    const from = this.state;
    if (EVENT_STATES.has(state)) this.events.push(state as PetEvent);
    this.animator.speed = state === "roll" || (state === "wallow" && WALLOW_ANIM[this.config.kind] === "tumble") ? ROLL_SPEED : 1;
    this.beat = 0;
    this.state = state;
    this.stateTime = 0;
    this.effectTimer = state === "ruminate" ? RUMINATE_BUBBLE / 2 : 0;
    this.stateDuration =
      state === "happy" ? HAPPY_DURATION
      : state === "chase" ? CHASE_DURATION
      : state === "dizzy" ? (from === "spin" ? SPIN_DIZZY : DIZZY_DURATION)
      : state === "stretch" || state === "yawn" ? this.animLength(state)
      : state === "zoomies" ? rand(...ZOOMIES_TIME)
      : state === "shake" ? SHAKE_TIME
      : state === "circle" ? CIRCLE_FLIPS * CIRCLE_FLIP_TIME
      : state === "hiccup" ? HICCUP_FIRST + Math.round(rand(...HICCUP_BEATS)) * HICCUP_BEAT
      : state === "ruminate" ? rand(...RUMINATE_TIME)
      : state === "slide" ? this.slideV / this.slideDecel
      : state === "call" || state === "wallow" || state === "scratch" || state === "fall" || state === "drag" || state === "seek" || state === "climb" || state === "approach" || state === "ride" || state === "potty" ? Infinity
      : rand(...DURATION[state]);
    const yawnChance = YAWN_CHANCE * (this.mood.name === "tired" ? 2 : 1);
    this.yawnPending = state === "sit" && !this.engaged && this.stateDuration > YAWN_AFTER && this.has("yawn") && Math.random() < yawnChance;
    if (state === "fly") {
      this.flyBaseY = this.y;
      this.flyHeight = rand(1, 2.5) * this.height;
      this.flyWave = Math.random() < 0.5 ? 0 : rand(0.15, 0.35) * this.height;
    }
    if (state === "zoomies") this.turnTimer = this.turnEvery = this.stateDuration / (Math.round(rand(...ZOOMIES_TURNS)) + 1);
    this.play(this.stateAnim(state));
  }

  private stateAnim(state: PetState): AnyAnimationName {
    if (state === "ruminate") return Math.random() < RUMINATE_POSE_SIT ? "sit" : "lie";
    if (state === "wallow") return WALLOW_ANIM[this.config.kind] ?? "sit";
    return this.animOf(state);
  }

  /** Bộ sprite có animation slide thật (animOf lùi về walk nên has() không đủ). */
  private get canSlide(): boolean {
    return SLIDERS.has(this.config.kind) && this.sprites.animations.slide !== undefined;
  }

  private prepareSlide(v = SLIDE_SPEED): void {
    this.slideV = v;
    this.slideDecel = (v * v) / (2 * rand(...SLIDE_DIST));
  }

  get facing(): 1 | -1 {
    return this.dir;
  }

  /** Quay đầu tại chỗ: khung không nằm giữa lưới nên lật ngang làm hình nhảy sang bên; dời x để bù. */
  set facing(f: 1 | -1) {
    if (f === this.dir) return;
    const frame = this.animator.frame;
    const shift = GROUNDED_ANIMS.has(this.animator.name) ? this.visibleCenter(frame, this.dir) - this.visibleCenter(frame, f) : 0;
    this.dir = f;
    this.x += Math.round(shift) * this.scale;
  }

  /**
   * Đổi animation. Giữa hai dáng đứng trên mặt đỡ thì dời x để tâm phần hình nhìn thấy đứng yên:
   * khung sit, idle... của một loài không vẽ cùng chỗ trong lưới, đổi dáng trông như pet nhảy ngang.
   */
  private play(name: AnyAnimationName): void {
    const prev = this.animator.name;
    if (name === prev) return;
    const anim = this.sprites.animations[name];
    if (anim && GROUNDED_ANIMS.has(prev) && GROUNDED_ANIMS.has(name) && this.sprites.animations[prev]) {
      const shift = this.visibleCenter(this.animator.frame, this.dir) - this.visibleCenter(anim.frames[0], this.dir);
      this.x += Math.round(shift) * this.scale;
    }
    this.animator.play(name);
  }

  /** Tâm x phần hình nhìn thấy của khung, tính bằng ô sprite từ mép trái khi vẽ. */
  private visibleCenter(frame: Frame, facing: 1 | -1): number {
    const b = frameBounds(frame);
    const c = b.x + b.width / 2;
    return facing === 1 ? c : this.sprites.width - c;
  }

  private animLength(name: AnyAnimationName): number {
    const a = this.sprites.animations[name];
    return a ? a.frames.length / a.fps : 0;
  }

  private nextState(): PetState {
    if (this.engaged) return "idle";
    if ((this.state === "sleep" || this.state === "lie") && this.has("stretch")) return "stretch";
    if (this.state === "spin") return this.has("dizzy") ? "dizzy" : "idle";
    const from = this.state as keyof typeof NEXT;
    const weights = MOOD_WEIGHTS[this.mood.name] ?? {};
    const kind = this.config.kind as string;
    const level = PLAY_LEVEL[this.liveliness] ?? 1;
    const allowed = (s: AutoState) =>
      this.has(s) &&
      (s !== "spin" || TAIL_CHASERS.has(kind)) &&
      (s !== "dig" || this.onFloor) &&
      (s !== "dustbath" || DUSTERS.has(kind)) &&
      (s !== "pounce" || (POUNCERS.has(kind) && this.liveliness > 0)) &&
      rhythm.allows(s);
    if (rhythm.morning() && (from === "idle" || from === "sit") && this.has("stretch") && Math.random() < MORNING_STRETCH) return "stretch";
    const next = pickWeighted(
      NEXT[from]
        .filter(([s]) => allowed(s))
        .map(([s, w]): [AutoState, number] => [s, w * (weights[s] ?? 1) * rhythm.weight(s) * (s === "dustbath" || s === "sneeze" ? level : 1)]),
    );
    const result = next === "sleep" && this.has("lie") && Math.random() < 0.5 ? "lie" : next;
    if (result === "run" && this.canSlide && Math.random() < (this.mood.name === "excited" ? 1 : SLIDE_CHANCE)) {
      this.prepareSlide();
      return "slide";
    }
    if (result === "sit" && RUMINANTS.has(kind) && this.has("lie") && Math.random() < RUMINATE_SIT * (PLAY_LEVEL[this.liveliness] ?? 1)) return "ruminate";
    if ((result === "sleep" || result === "lie") && CIRCLERS.has(kind) && Math.random() < CIRCLE_CHANCE) {
      this.after = result;
      return "circle";
    }
    return result;
  }

  // ---- interaction -------------------------------------------------------

  get busy(): boolean {
    return this.state === "drag" || this.state === "fall" || this.state === "fly" || this.state === "climb";
  }

  /** Pick the pet up by the scruff: the top of its drag pose snaps under the cursor. */
  startDrag(p: Point): void {
    this.abducted = false;
    this.throwVx = 0;
    this.interrupt();
    this.events.push(this.state === "sleep" || this.state === "lie" ? "dragSleeping" : "drag");
    this.hops = 0;
    this.landInto = null;
    this.landSay = null;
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
    this.dropped = true;
    this.throwVx = Math.abs(this.vx);
    this.thrown = Math.hypot(this.vx, this.vy) > TUMBLE_SPEED;
    if (this.thrown) this.events.push("thrown");
    if (this.thrown && this.sprites.animations.tumble) this.animator.play("tumble");
  }

  /** Click: the pet sits happily with hearts (also wakes it up). While chasing it only shows a heart, so a double-click can stop the chase. */
  pat(effects: Effects): void {
    if (this.busy) return;
    if (this.state === "slide" && !this.engaged) {
      // bấm lúc đang trượt: đẩy thêm một đoạn
      this.prepareSlide();
      this.stateDuration = this.stateTime + this.slideV / this.slideDecel;
      return;
    }
    const hiccuping = this.state === "hiccup";
    this.interrupt();
    if (hiccuping) this.say(effects, "!");
    if (this.state !== "chase" && this.mood.annoyed >= 50 && Math.random() < SULK_CHANCE) {
      // giận dỗi: quay lưng ngồi một lúc
      this.facing = this.facing === 1 ? -1 : 1;
      this.enter("sit");
      this.events.push("sulk");
      return;
    }
    if (this.state !== "chase") this.enter("happy");
    this.emitHeart(effects);
    this.events.push("pat");
  }

  /** Double-click: follow the cursor along the ground for a while; again to stop. */
  toggleChase(): void {
    if (this.busy) return;
    this.interrupt();
    if (this.state !== "chase") this.events.push("chase");
    this.enter(this.state === "chase" ? "idle" : "chase");
  }

  /** Menu chuột phải: ngủ ngay, hoặc thức dậy (vươn vai nếu có). */
  toggleSleep(): void {
    if (this.busy) return;
    this.interrupt();
    if (this.state === "sleep" || this.state === "lie") {
      this.events.push("woken");
      this.enter(this.has("stretch") ? "stretch" : "idle");
    } else this.enter("sleep");
  }

  /** Free to react to another pet (awake, on the ground, not busy with the user). */
  get sociable(): boolean {
    return !this.engaged && (this.state === "idle" || this.state === "walk" || this.state === "run" || this.state === "sit");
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
    this.interrupt();
    this.food = food;
  }

  /** The treat is gone (eaten by another pet or expired). */
  forgetFood(): void {
    if (!this.food) return;
    this.food = null;
    if (this.state !== "seek") return;
    this.events.push("lostFood");
    this.enter("sit");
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
    this.events.push("eat");
    this.enter(this.has("eat") ? "eat" : "happy");
  }

  get centerX(): number {
    return this.x + this.width / 2;
  }

  get feetY(): number {
    return this.y + this.height;
  }

  // ---- PetManager điều khiển khi pet đang trong tương tác ---------------------

  /**
   * Người dùng can thiệp: rời tương tác (manager thấy `engaged` tắt thì hủy tương tác).
   * State chỉ manager mới kết thúc được thì đổi về state tự do.
   */
  interrupt(): void {
    if (!this.engaged) return;
    this.engaged = false;
    this.bearer = null;
    if (this.state === "ride") {
      this.vx = this.vy = 0;
      this.enter("fall");
    } else if (this.stateDuration === Infinity && this.state !== "fall" && this.state !== "drag") {
      this.enter("idle");
    }
  }

  /** Vào state do manager chọn; hết `duration` thì về idle chờ manager. */
  perform(state: PetState, duration = Infinity): void {
    this.enter(state);
    this.stateDuration = duration;
  }

  /** Rời tương tác, sống tiếp theo bảng NEXT. */
  release(state: PetState = "idle"): void {
    this.engaged = false;
    this.bearer = null;
    if (state === "fall") this.vx = this.vy = 0;
    this.enter(state);
  }

  faceTo(x: number): void {
    this.facing = x >= this.centerX ? 1 : -1;
  }

  /** Đứng lại `duration` giây (ngửi, né); `turn`: quay đầu trước. */
  pause(duration: number, turn: boolean): void {
    if (turn) this.facing = this.facing === 1 ? -1 : 1;
    this.enter("idle");
    this.stateDuration = duration;
  }

  /** Tự làm một hành động ngay (dùng để thử); false nếu bộ sprite không có animation cần. */
  act(state: "zoomies" | "shake" | "roll" | "sneeze" | "hiccup" | "dustbath" | "pounce" | "circle" | "yawn" | "slide" | "ruminate"): boolean {
    if (this.busy || !this.has(state) || (state === "zoomies" && rhythm.quiet)) return false;
    if (state === "slide" ? !this.canSlide : state === "ruminate" && !RUMINANTS.has(this.config.kind)) return false;
    this.interrupt();
    if (state === "slide") this.prepareSlide();
    if (state === "circle") this.after = "sleep";
    this.enter(state);
    return true;
  }

  /** Ngáp lây: chỉ khi đang rảnh. */
  catchYawn(): boolean {
    if (!this.sociable || !this.has("yawn")) return false;
    this.enter("yawn");
    return true;
  }

  /** Leo cạnh cửa sổ `wall` (đứng sát cạnh đó) để lên nóc. */
  climbWindow(wall: Wall): void {
    this.facing = wall.left ? 1 : -1;
    this.x = wall.x - (this.facing === 1 ? this.width : 0);
    this.startWindowClimb(wall);
  }

  /** Đứng sát mép màn hình `side`, quay mặt vào tường (mài móng). */
  faceWall(side: 1 | -1, stage: Stage): void {
    this.facing = side === -1 ? -1 : 1;
    this.x = side === -1 ? 0 : Math.max(0, stage.width - this.width);
  }

  /** Cơ hội zoomies từ mức gốc `base`, theo mức sôi động và tâm trạng. */
  zoomChance(base: number): number {
    const mood = this.mood.name === "excited" ? 2 : this.mood.name === "bored" ? 1.5 : 1;
    return base * (ZOOMIES_LEVEL[this.liveliness] ?? 1) * mood * rhythm.zoomies();
  }

  /** Được dọn chỗ bẩn: quay về phía đó, hiện tim. */
  thank(x: number, effects: Effects): void {
    this.faceTo(x);
    this.emitHeart(effects);
  }

  /** Đi (hoặc chạy) tới tâm x; tới mép mặt đỡ thì đứng lại chứ không bước hụt. */
  walkTo(x: number, running = false): void {
    this.target = x;
    this.running = running;
    if (this.state !== "approach") this.enter("approach");
    this.faceTo(x);
  }

  get arrived(): boolean {
    return this.state === "approach" && Math.abs(this.target - this.centerX) < 1;
  }

  /** Nhảy theo đường rơi tự do. */
  leap(vx: number, vy: number): void {
    this.vx = vx;
    this.vy = vy;
    this.spawning = this.dizzyPending = false;
    if (Math.abs(vx) > 1) this.facing = vx > 0 ? 1 : -1;
    this.enter("fall");
  }

  /** Nhảy lên lưng `bearer` rồi ngồi đó, đi theo nó. */
  hopOnto(bearer: Pet): void {
    this.bearer = bearer;
    this.hopFrom = { x: this.x, y: this.y };
    this.hopTime = 0.4 + Math.abs(bearer.centerX - this.centerX) / 500;
    this.faceTo(bearer.centerX);
    this.enter("ride");
    this.animator.play("fall");
  }

  /** Đã ngồi yên trên lưng (xong cú nhảy). */
  get riding(): boolean {
    return this.state === "ride" && this.stateTime >= this.hopTime;
  }

  /** Scene (khinh khí cầu) giữ pet tại góc trên trái (x, y), ngồi hoặc vỗ cánh; gọi mỗi frame. Người dùng can thiệp thì state đổi khỏi "ride" và scene bỏ pet. */
  holdAt(x: number, y: number, anim: "sit" | "fly"): void {
    if (this.state !== "ride") {
      this.bearer = null;
      this.enter("ride");
      this.hopTime = 0;
    }
    this.animator.play(anim);
    this.x = x;
    this.y = y;
  }

  /** Bong bóng biểu cảm trên đầu, đi theo pet; mỗi pet chỉ một cái. */
  say(effects: Effects, text: string, life = 1.2, style?: BubbleStyle): void {
    const at = this.bubbleAnchor;
    this.bubbleOffset = { x: at.x - this.x, top: at.top - this.y, bottom: at.bottom - this.y };
    effects.bubble(this.id, at, text, this.fxSize, life, style);
  }

  get bubbleAnchor(): BubbleAnchor {
    const b = this.visibleBounds;
    return { x: b.x + b.width / 2, top: b.y - 2, bottom: b.y + b.height };
  }

  /** Nói được: không đang rơi, bị kéo, leo dở hay nhảy lên lưng. */
  get canTalk(): boolean {
    if (this.state === "climb") return this.clinging;
    if (this.state === "ride") return this.riding;
    return this.state !== "fall" && this.state !== "drag";
  }

  /** Tâm trạng trội; chóng mặt theo state. */
  get moodName(): MoodName {
    return this.state === "dizzy" ? "dizzy" : this.mood.name;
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
    return (running ? RUN_SPEED : WALK_SPEED) * this.sizeFactor * this.load;
  }

  /** Top-left y that puts the feet on the surface under `centerX` (surfaces up to `stepUp` above the feet count). */
  private groundAt(centerX: number, stage: Stage, stepUp: number): number {
    return floorBelow(centerX, this.y + this.height - stepUp, stage.height) - this.height;
  }

  update(dt: number, stage: Stage, effects: Effects, cursor: Point | null): void {
    if (!this.clinging) this.animator.update(dt);
    this.stateTime += dt;
    this.updateSquash(dt);
    const off = this.bubbleOffset;
    if (off) effects.moveBubble(this.id, { x: this.x + off.x, top: this.y + off.top, bottom: this.y + off.bottom });
    if (this.state === "drag") return;

    const maxX = Math.max(0, stage.width - this.width);
    if (this.state === "fall") return this.updateFall(dt, stage, effects, maxX);
    if (this.state === "fly") return this.updateFly(dt, stage, effects, maxX);
    if (this.state === "climb") return this.updateClimb(dt);
    if (this.state === "ride") return this.updateRide();

    // Grounded. If the surface moved away (window moved/closed, resize), start falling.
    const ground = this.groundAt(this.centerX, stage, STEP_UP);
    if (this.y < ground - 2) {
      this.interrupt();
      this.enter("fall");
      return;
    }
    this.y = ground;
    const floorY = this.y + this.height;
    this.onFloor = floorY >= stage.height - 1;
    if (this.food && this.state !== "seek" && this.state !== "dizzy") this.enter("seek");

    if (this.state === "seek" && this.food) {
      this.updateSeek(dt, effects, this.food, floorY, maxX);
    } else if (this.state === "walk" || this.state === "run" || this.state === "zoomies") {
      const zoomies = this.state === "zoomies";
      if (zoomies && (this.turnTimer -= dt) <= 0) {
        this.turnTimer = this.turnEvery;
        this.facing = this.facing === 1 ? -1 : 1;
        effects.dust(this.centerX, floorY, 4, -this.facing);
      }
      let x = this.x + this.facing * this.moveSpeed(this.state !== "walk") * (zoomies ? ZOOMIES_SPEED : 1) * dt;
      const lead = this.facing === 1 ? this.width : 0;
      // đang trong tương tác hoặc chạy điên: không leo tường, tới mép thì luôn quay đầu
      const climbs = this.has("climb") && !this.engaged && !zoomies && !rhythm.quiet;
      const wall = climbs ? wallAhead(this.x + lead, x + lead, this.facing, floorY, this.height) : null;
      if (wall && Math.random() < WINDOW_CLIMB_CHANCE) {
        this.x = wall.x - lead;
        this.startWindowClimb(wall);
        return;
      }
      if (x <= 0 || x >= maxX) {
        x = clamp(x, 0, maxX);
        if (climbs && Math.random() < CLIMB_CHANCE) {
          this.x = x;
          this.startClimb(stage);
          return;
        }
        this.facing = x <= 0 ? 1 : -1;
      } else if (this.groundAt(x + this.width / 2, stage, STEP_UP) > this.y + 2 && (this.engaged || zoomies || Math.random() < EDGE_TURN_CHANCE)) {
        // tới mép: một lần tung xúc xắc, không quay đầu thì frame sau bước hụt và rơi
        x = this.x;
        this.facing = this.facing === 1 ? -1 : 1;
      }
      this.x = x;
      if (this.state !== "walk") this.runDust(dt, effects, floorY);
    } else if (this.state === "approach") {
      this.updateApproach(dt, stage, effects, floorY, maxX);
    } else if (this.state === "slide") {
      this.updateSlide(dt, stage, effects, floorY, maxX);
    } else if (this.state === "eat" && !this.engaged && BOVINES.has(this.config.kind)) {
      // gặm cỏ: nhích dần tới trước, dừng ở mép mặt đỡ
      const x = this.x + this.facing * GRAZE_SPEED * dt;
      if (x > 0 && x < maxX && this.groundAt(x + this.width / 2, stage, STEP_UP) <= this.y + 2) this.x = x;
    } else if (this.state === "ruminate") {
      if ((this.effectTimer -= dt) <= 0) {
        this.effectTimer = RUMINATE_BUBBLE;
        if (Math.random() < 0.5 && this.canTalk) this.say(effects, "…");
      }
    } else if (this.state === "sit" && this.yawnPending && this.stateTime >= YAWN_AFTER) {
      this.enter("yawn");
    } else if (this.state === "dig" && (this.effectTimer -= dt) <= 0) {
      this.effectTimer = DIG_DUST_PERIOD;
      effects.dust(this.centerX, floorY, 1, this.facing);
    } else if (this.state === "spin" && (this.effectTimer -= dt) <= 0) {
      this.effectTimer = SPIN_FLIP;
      if (this.stateTime > SPIN_FLIP) this.facing = this.facing === 1 ? -1 : 1;
    } else if (this.state === "circle") {
      if ((this.effectTimer -= dt) <= 0) {
        this.effectTimer = CIRCLE_FLIP_TIME;
        this.facing = this.facing === 1 ? -1 : 1;
      }
    } else if (this.state === "dustbath") {
      if ((this.effectTimer -= dt) <= 0) {
        this.effectTimer = DUST_FLIP;
        this.facing = this.facing === 1 ? -1 : 1;
        effects.dust(this.centerX, floorY, 2);
      }
    } else if (this.state === "sneeze") {
      if (this.effectTimer === 0 && this.stateTime >= SNEEZE_RECOIL[0]) {
        this.effectTimer = 1;
        // rồng hắt ra hai tia lửa nhỏ
        if (this.config.kind === ("dragon" as string)) {
          const b = this.visibleBounds;
          effects.dust(this.facing === 1 ? b.x + b.width : b.x, b.y + b.height * 0.35, 2, -this.facing, "#ff9a3c");
        }
      }
    } else if (this.state === "hiccup") {
      const k = Math.floor((this.stateTime - HICCUP_FIRST) / HICCUP_BEAT);
      if (k >= this.beat && this.stateTime >= HICCUP_FIRST) {
        this.beat = k + 1;
        this.events.push("hic");
      }
    } else if (this.state === "pounce" && this.stateTime >= POUNCE_CROUCH) {
      // vồ tới trước một thân; mép mặt đỡ ở ngay phía trước thì thôi
      if (this.groundAt(this.centerX + this.facing * this.width, stage, STEP_UP) <= this.y + 2) {
        this.landSay = "?";
        this.leap((this.facing * this.width) / POUNCE_LEAP_TIME, -(GRAVITY * POUNCE_LEAP_TIME) / 2);
        return;
      }
    } else if (this.state === "shake" && this.effectTimer === 0) {
      // giũ: hạt văng ra hai bên một lần
      this.effectTimer = 1;
      const b = this.visibleBounds;
      const y = b.y + b.height * 0.55;
      effects.dust(b.x + b.width * 0.2, y, 3, 1);
      effects.dust(b.x + b.width * 0.8, y, 3, -1);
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

    if (this.stateTime >= this.stateDuration) this.enter(this.afterState());
  }

  /** Chọn state kế tiếp và báo các việc đi kèm (tự gặm, tự dậy, nhảy cẫng). */
  private afterState(): PetState {
    const from = this.state;
    if (from === "circle") return this.after;
    if (from === "slide") return this.engaged ? "idle" : "shake";
    if (from === "dustbath" && !this.engaged) return Math.random() < SNEEZE_AFTER_DUST ? "sneeze" : this.has("groom") ? "groom" : "idle";
    if (from === "eat" && !this.engaged && Math.random() < HICCUP_AFTER_EAT) return "hiccup";
    if (from === "eat" && !this.engaged && RUMINANTS.has(this.config.kind) && this.has("lie") && Math.random() < RUMINATE_AFTER_EAT) return "ruminate";
    if (from === "happy" && !this.engaged && this.onFloor && Math.random() < (HOP_CHANCE[this.mood.name] ?? 0)) {
      this.hops = 1;
      this.leap(0, -HOP_SPEED);
      return "fall";
    }
    if (from === "zoomies" && !this.engaged) {
      const rest = this.has("stretch") ? "stretch" : "idle";
      if (Math.random() >= ZOOMIES_LEAP) return rest;
      this.landInto = rest;
      this.leap(this.facing * 150 * this.sizeFactor, -380);
      return "fall";
    }
    const next = this.nextState();
    if (next === "eat" && !this.engaged) this.events.push("nibble");
    if ((from === "sleep" || from === "lie") && next !== "sleep" && next !== "lie") {
      this.events.push("wakeUp");
      if (!this.engaged) {
        const kind = this.config.kind as string;
        const roll = ROLL_CHANCE * (ROLLERS.has(kind) ? 2 : 1) * (PLAY_LEVEL[this.liveliness] ?? 1);
        this.queued =
          Math.random() < this.zoomChance(WAKE_ZOOMIES) ? "zoomies"
          : Math.random() < WAKE_SHAKE ? "shake"
          : this.has("roll") && Math.random() < roll ? "roll"
          : null;
      }
      // có vươn vai thì để zoomies/giũ lông sau khi vươn vai xong
      if (next === "stretch") return next;
    }
    const queued = this.queued;
    this.queued = null;
    return queued && !this.engaged ? queued : next;
  }

  /** Lướt theo đà, hãm dần; tới mép mặt đỡ hay tường thì dừng ngay tại đó. */
  private updateSlide(dt: number, stage: Stage, effects: Effects, floorY: number, maxX: number): void {
    const x = this.x + this.facing * this.slideV * dt;
    this.slideV = Math.max(0, this.slideV - this.slideDecel * dt);
    if (x <= 0 || x >= maxX || this.groundAt(x + this.width / 2, stage, STEP_UP) > this.y + 2) {
      this.slideV = 0;
      this.stateDuration = this.stateTime;
      return;
    }
    this.x = x;
    if ((this.effectTimer -= dt) <= 0) {
      this.effectTimer = SLIDE_DUST;
      effects.dust(this.centerX - this.facing * this.width * 0.35, floorY, 1, this.facing, "#ffffff");
    }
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
      if (this.thrown && !dizzy) this.events.push("landed");
      this.thrown = false;
      if (this.hops > 0 && !dizzy && !this.engaged) {
        this.hops--;
        this.leap(0, -HOP_SPEED);
        return;
      }
      const shake = this.dropped && !this.engaged && Math.random() < DROP_SHAKE;
      const slides = !dizzy && this.canSlide && this.throwVx > SLIDE_THROWN && !this.engaged;
      if (slides) this.prepareSlide();
      this.throwVx = 0;
      const land = this.landInto ?? (slides ? "slide" : shake ? "shake" : "idle");
      this.dropped = false;
      this.landInto = null;
      this.enter(dizzy ? "dizzy" : land);
      if (this.landSay && !dizzy) this.say(effects, this.landSay);
      this.landSay = null;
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
      if (this.clinging) {
        this.stateDuration = this.stateTime + rand(...CLIMB_HOLD);
        this.events.push("climb");
      }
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
    const rush = this.mood.name === "hungry" ? HUNGRY_RUSH : 1;
    const step = Math.min(Math.abs(dx), this.moveSpeed(true) * rush * dt);
    this.x = clamp(this.x + this.facing * step, 0, maxX);
    if (step > 0.5) this.runDust(dt, effects, floorY);
  }

  private updateApproach(dt: number, stage: Stage, effects: Effects, floorY: number, maxX: number): void {
    const dx = this.target - this.centerX;
    if (Math.abs(dx) < 1) {
      this.play("idle");
      return;
    }
    this.facing = dx > 0 ? 1 : -1;
    this.play(this.running ? "run" : "walk");
    const step = Math.min(Math.abs(dx), this.moveSpeed(this.running) * dt);
    const x = clamp(this.x + this.facing * step, 0, maxX);
    if (this.groundAt(x + this.width / 2, stage, STEP_UP) > this.y + 2) return;
    this.x = x;
    if (this.running) this.runDust(dt, effects, floorY);
  }

  /** Nhảy cung lên lưng con cõng, rồi bám theo đỉnh phần hình nhìn thấy của nó. */
  private updateRide(): void {
    const b = this.bearer;
    if (!b) return;
    const vb = b.visibleBounds;
    const goal = { x: vb.x + vb.width / 2 - this.width / 2, y: b.backY + b.scale - this.height };
    const k = Math.min(1, this.stateTime / this.hopTime);
    if (k < 1) {
      const arc = 4 * k * (1 - k) * this.height;
      this.x = this.hopFrom.x + (goal.x - this.hopFrom.x) * k;
      this.y = this.hopFrom.y + (goal.y - this.hopFrom.y) * k - arc;
      return;
    }
    const peck = PECKERS.has(this.config.kind) && BOVINES.has(b.config.kind) && this.sprites.animations.eat && Math.floor(this.stateTime * 1.2) % 3 === 2;
    this.animator.play(peck ? "eat" : "sit");
    this.facing = b.facing;
    this.x = goal.x;
    this.y = goal.y;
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
      this.play("sit");
      return;
    }
    const running = dist > CHASE_RUN_DISTANCE;
    this.facing = dx > 0 ? 1 : -1;
    this.play(running ? "run" : "walk");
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
    // rặn: thân nhún lên xuống 1 ô, 4 lần/giây
    if (p >= 1 && this.state === "potty" && Math.floor(this.stateTime * 4) % 2 === 1) s = POTTY_SHIVER;
    // chúi thấp rình mồi trước khi vồ
    if (p >= 1 && this.state === "pounce" && this.stateTime < POUNCE_CROUCH) s = POUNCE_SQUASH;
    this.squash = Math.round(s / SQUASH_STEP) * SQUASH_STEP;
  }

  draw(stage: Stage): void {
    const { ctx } = stage;
    const { width: sw, height: sh } = this.sprites;
    const img = spriteCache.get(this.sprites, this.animator.frame, this.config.colors);
    const r = this.drawRect;
    if (this.facing === 1) {
      ctx.drawImage(img.image, img.x, img.y, sw, sh, r.x, r.y, r.width, r.height);
    } else {
      ctx.save();
      ctx.translate(r.x + r.width, r.y);
      ctx.scale(-1, 1);
      ctx.drawImage(img.image, img.x, img.y, sw, sh, 0, 0, r.width, r.height);
      ctx.restore();
    }
  }

  /** Changes whenever the pet would look different on screen. */
  get renderKey(): string {
    const { body, accent } = this.config.colors;
    return `${frameId(this.animator.frame)}|${this.drawX}|${Math.round(this.y) - this.lift}|${this.facing}|${this.squash.toFixed(2)}|${this.scale}|${body}|${accent}`;
  }

  /** x khi vẽ, bám lưới pixel của sprite: đi chậm thì chỉ vẽ lại khi nhích đủ một ô. */
  private get drawX(): number {
    return (Math.round(this.x / this.scale) + this.jitter) * this.scale;
  }

  /** Độ lệch ngang (ô sprite) của các động tác rung: giũ lông, vẫy mông trước khi vồ, giật lùi khi hắt hơi. */
  private get jitter(): number {
    const t = this.stateTime;
    if (this.state === "shake") return Math.floor(t * SHAKE_HZ) % 2 === 0 ? 1 : -1;
    if (this.state === "pounce" && t < POUNCE_CROUCH) return Math.floor(t * POUNCE_WIGGLE_HZ) % 2 === 0 ? 1 : -1;
    if (this.state === "sneeze" && t >= SNEEZE_RECOIL[0] && t < SNEEZE_RECOIL[1]) return -this.facing;
    return 0;
  }

  /** px nhấc khỏi mặt đỡ: mỗi nhịp nấc nảy lên một ô. */
  private get lift(): number {
    if (this.state !== "hiccup") return 0;
    const t = this.stateTime - HICCUP_FIRST;
    return t >= 0 && t % HICCUP_BEAT < HICCUP_LIFT ? this.scale : 0;
  }

  /** Screen area the sprite image is drawn into. */
  get drawRect(): Rect {
    const x = this.drawX;
    const y = Math.round(this.y) - this.lift;
    if (this.squash === 0) return { x, y, width: this.width, height: this.height };
    // neo ở đáy giữa sprite; làm tròn ra ngoài để dirty-rect phủ hết vùng vẽ
    const sy = 1 - this.squash;
    const width = Math.ceil(this.width / sy);
    const height = Math.round(this.height * sy);
    return { x: Math.floor(x + (this.width - width) / 2), y: y + this.height - height, width, height };
  }

  /** y màn hình của mép trên phần hình ở cột giữa thân: chỗ con khác ngồi lên lưng. */
  get backY(): number {
    const frame = this.animator.frame;
    const b = frameBounds(frame);
    const col = Math.floor(b.x + b.width / 2);
    const top = frame.findIndex((row) => row[col] !== ".");
    return this.y + (top < 0 ? b.y : top) * this.scale;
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
