import { LIMITS, type AppConfig } from "../config";
import type { Point, Rect } from "../core/clickThrough";
import { floorBelow } from "../core/platforms";
import type { Stage } from "../core/stage";
import { Effects, type FlierKind } from "../effects/effects";
import { EventDirector } from "../events/director";
import type { EventId } from "../events/scene";
import { GroundItems, type GroundItem } from "../effects/groundItems";
import { spriteCache } from "../sprites/spriteCache";
import { Hunger } from "./hunger";
import { lineUp } from "./follow";
import { GRAVITY, Pet } from "./pet";
import { CALLS } from "./phrases";
import { PlayDirector } from "./play";
import { PottyDirector } from "./potty";
import { rhythm } from "./rhythm";
import { SpeciesDirector } from "./species";
import { SpeechDirector } from "./speech";

const GREET_COOLDOWN = 30; // s
/** Not every encounter turns into a greeting; failed rolls still start the cooldown. */
const GREET_CHANCE = 0.6;
/** Share of greetings that turn into a game of tag instead. */
const TAG_CHANCE = 0.4;
const TAG_DURATION: [number, number] = [3, 5];

/**
 * Theo mức sôi động: giãn cách tối thiểu giữa hai tương tác mới (s), số tương tác cùng lúc,
 * thời gian mỗi pet nghỉ sau một tương tác (s), chu kỳ bướm bay qua (phút).
 */
const LIVELINESS = [
  { gap: 40, max: 1, rest: 90, butterfly: [15, 22] },
  { gap: 20, max: 2, rest: 60, butterfly: [10, 15] },
  { gap: 10, max: 3, rest: 30, butterfly: [5, 8] },
] as const;
const CROWD = 8; // từ chừng này pet trở lên được thêm 1 tương tác cùng lúc
const SCAN_PERIOD = 1; // s giữa hai lần dò cặp pet
const SAME_LEVEL = 4; // chân lệch nhau không quá chừng này px thì coi là cùng mặt đỡ
const LEAPFROG_KINDS = new Set(["rabbit", "dog", "cat", "hamster", "penguin"]);
const LEAPFROG_CHANCE = 0.2;
const LEAPFROG_COOLDOWN = 240;
const LEAPFROG_TURNS: [number, number] = [2, 4];
const GROOM_CHANCE = { same: 0.2, other: 0.05 };
const GROOM_COOLDOWN = 180;
const GROOM_TIME = 3.5;
const RIDE_CHANCE = 0.05; // mỗi lần dò
const BIG_BEARERS = new Set(["buffalo", "cow"]);
const BIRD_RIDERS = new Set(["bird", "duck"]);
const BIG_RIDE_BOOST = 3; // chim, vịt đậu lưng trâu, bò hay hơn
const BIG_RIDE_SLOW = 0.7; // trâu, bò cõng đi chậm lại
const RIDE_COOLDOWN = 300;
const RIDE_REACH = 200;
const RIDE_TIME: [number, number] = [4, 7];
const RIDERS = new Set(["bird", "duck", "hamster"]);
const SHARE_REACH = 500; // px: con xin ăn phải ở trong tầm này
const SHARE_CHANCE = 0.4;
const SHARE_CHANCE_BY_KIND: Partial<Record<string, number>> = { dragon: 0.8, hamster: 0 };
const FOLLOW_CHANCE = 0.04; // mỗi lần dò
const FOLLOW_COOLDOWN = 180; // toàn cục
const FOLLOW_REACH = 400;
const FOLLOW_MAX = 4; // số con theo sau
const FOLLOW_TIME: [number, number] = [8, 15];
const FOLLOW_SIT_GAP = 0.3; // s giữa hai con ngồi xuống lúc kết thúc
const BUTTERFLY_LIFE = 15;
const TALK_AFTER_GREET = 0.4;
const ANNOYED_GREET = 0.5; // đang khó chịu thì ít chào nhau hơn
const YAWN_REACH = 2; // × bề rộng: trong tầm này ngáp mới lây
const YAWN_CATCH = 0.35;
const YAWN_DELAY: [number, number] = [0.5, 1.5];
/** Tỉ lệ vật bay: bướm : lá : bong bóng xà phòng = 50 : 25 : 25; lá chỉ có từ tháng 9 đến tháng 12. */
const FLIER_WEIGHTS: [FlierKind, number][] = [["butterfly", 50], ["leaf", 25], ["soap", 25]];
const LEAF_MONTH = 8; // getMonth() từ tháng 9

export type DebugAction =
  | "poop" | "pee" | "zoomies" | "shake" | "roll" | "sneeze" | "hiccup" | "dustbath" | "pounce" | "circle" | "yawn"
  | "toy" | "scratch" | "drink" | "perch" | "butterfly" | "leaf" | "soap"
  | "wallow" | "swim" | "worm" | "call" | "crow" | "slide" | "ruminate" | "ride" | "hungry" | "share" | "follow";

type InteractionKind = "leapfrog" | "groom" | "ride" | "butterfly" | "share" | "follow";

interface Interaction {
  kind: InteractionKind;
  /** leapfrog: [con cúi, con nhảy]; groom: [con chải, con được chải]; ride: [con cõng, con cưỡi]; butterfly: [pet]; share: [con ăn, con xin]; follow: [đầu đàn, ...các con theo sau]. */
  members: Pet[];
  phase: number;
  /** Giây kể từ đầu giai đoạn hiện tại. */
  time: number;
  /** Hạn chót của giai đoạn: quá hạn thì hủy êm, không để pet kẹt. */
  limit: number;
  /** Số lượt còn lại (nhảy cóc, đổi vai chải lông). */
  turns: number;
  /** Mốc thời gian riêng của giai đoạn (lúc xuống khỏi lưng, lần vồ bướm tiếp theo). */
  mark: number;
  dir: 1 | -1;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
/** Hai vùng chạm nhau, tính cả lề 2px mỗi bên mà clearRect xóa thêm. */
const overlaps = (a: Rect, b: Rect) =>
  a.x - 4 < b.x + b.width && b.x - 4 < a.x + a.width && a.y - 4 < b.y + b.height && b.y - 4 < a.y + a.height;
/** Vùng vẽ có khóa: cluster hiệu ứng hoặc vật thể sàn. */
interface Area {
  rect: Rect;
  key: string;
}
const pairKey = (kind: string, a: Pet, b: Pet) => (a.id < b.id ? `${kind}|${a.id}|${b.id}` : `${kind}|${b.id}|${a.id}`);

/** Owns all on-screen pets and keeps them in sync with the saved configuration. */
export class PetManager {
  private pets: Pet[] = [];
  /** Đồng hồ mô phỏng (s); dừng khi overlay tạm dừng. */
  private clock = 0;
  /** Hết cooldown lúc nào, theo loại + cặp pet; giữ qua các lần đổi cài đặt. */
  private readonly cooldowns = new Map<string, number>();
  /** Pet được mời tương tác mới từ lúc nào (nghỉ sau tương tác trước). */
  private readonly restUntil = new Map<string, number>();
  private interactions: Interaction[] = [];
  private nextStart = 0;
  private scanTimer = SCAN_PERIOD;
  /** Lần bướm bay qua tiếp theo (theo `clock`); hẹn ở lần sync đầu tiên. */
  private butterflyAt = Infinity;
  private level: number = LIMITS.liveliness.default;
  /** Lần vẽ trước của từng pet: renderKey và vùng đã vẽ. */
  private drawn = new Map<Pet, { key: string; rect: Rect }>();
  /** Vùng hiệu ứng đã vẽ: khóa → vùng. */
  private drawnFx = new Map<string, Rect>();
  private hiddenIds = new Set<string>();
  /** Ngáp lây: con đang ngáp ở frame trước, con ngáp vì bị lây, các lượt ngáp đang chờ. */
  private yawning = new Set<Pet>();
  private caught = new Set<Pet>();
  private yawnDue: { pet: Pet; at: number }[] = [];
  readonly effects: Effects;
  readonly speech: SpeechDirector;
  readonly ground = new GroundItems();
  readonly potty: PottyDirector;
  readonly play: PlayDirector;
  readonly species: SpeciesDirector;
  readonly events: EventDirector;
  readonly hunger = new Hunger();

  constructor(private readonly stage: Stage) {
    this.effects = new Effects(stage);
    this.speech = new SpeechDirector(this.effects);
    this.potty = new PottyDirector(stage, this.effects, this.ground, this.speech);
    this.play = new PlayDirector(stage, this.effects, this.ground);
    this.species = new SpeciesDirector(stage, this.effects, this.ground, this.speech);
    this.events = new EventDirector({
      stage,
      effects: this.effects,
      speech: this.speech,
      pets: () => this.pets,
      blocked: () => this.interactions.some((ix) => ix.kind === "butterfly"),
      share: (winner) => this.shareFood(winner),
    });
  }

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
    spriteCache.prune(visible);
    this.level = config.liveliness;
    this.hunger.configure(config.hunger, config.hungerHours); // trước adopt: restore cần tốc độ đói
    for (const pet of this.pets) {
      pet.liveliness = config.liveliness;
      this.speech.adopt(pet);
    }
    this.potty.configure(config.potty);
    this.play.configure(config.liveliness);
    this.species.configure(config.liveliness);
    this.yawning.clear();
    this.yawnDue = [];
    rhythm.configure(config.quiet, config.daily);
    this.species.setQuiet(config.quiet);
    this.events.configure({ events: config.events && !config.quiet, weather: config.weather, level: config.liveliness, reminders: config.reminders, birthday: config.birthday });
    this.speech.configure(
      { talk: config.talk, lang: config.talkLang, reminders: config.reminders, online: config.onlineLines, level: config.liveliness },
      config.pets.map((p) => p.id),
    );
    if (this.butterflyAt === Infinity) this.scheduleButterfly();
    // pet bị ẩn hoặc xóa giữa chừng (hoặc vào chế độ yên tĩnh): hủy như khi bị kéo
    for (const ix of [...this.interactions]) {
      if (config.quiet || ix.members.some((m) => !this.pets.includes(m))) this.cancel(ix);
    }
  }

  /** Drop pets in from the top around `centerX`, side by side; pets being dragged are left alone. */
  summon(id: string | null, centerX: number): void {
    const targets = this.pets.filter((p) => (id === null || p.id === id) && p.state !== "drag");
    const gap = Math.max(0, ...targets.map((p) => p.width)) * 1.2;
    targets.forEach((pet, i) => pet.dropAt(centerX + (i - (targets.length - 1) / 2) * gap, this.stage));
  }

  update(dt: number, cursor: Point | null): void {
    this.clock += dt;
    // con đang cưỡi cập nhật sau con cõng để bám đúng vị trí mới
    for (const pet of this.pets) if (pet.state !== "ride") pet.update(dt, this.stage, this.effects, cursor);
    for (const pet of this.pets) if (pet.state === "ride") pet.update(dt, this.stage, this.effects, cursor);
    this.socialize();
    this.feeding();
    this.interact(dt);
    this.potty.step(dt, this.clock, this.pets);
    this.play.step(dt, this.clock, this.pets);
    this.species.step(dt, this.clock, this.pets);
    this.contagiousYawn();
    this.events.update(dt, this.clock, cursor);
    this.speech.update(dt, this.clock, this.pets, cursor);
    this.hunger.step(dt, this.clock, this.pets, cursor, this.speech);
    this.effects.update(dt);
    this.ground.update(dt);
  }

  /** When two moving pets bump into each other they may stop and greet. */
  private socialize(): void {
    if (rhythm.quiet) return;
    for (let i = 0; i < this.pets.length; i++) {
      const a = this.pets[i];
      for (let j = i + 1; j < this.pets.length; j++) {
        const b = this.pets[j];
        if (!a.sociable || !b.sociable) continue;
        if (a.state !== "walk" && a.state !== "run" && b.state !== "walk" && b.state !== "run") continue;
        const reach = (a.width + b.width) * 0.2;
        if (Math.abs(a.centerX - b.centerX) > reach) continue;
        if (Math.abs(a.feetY - b.feetY) > SAME_LEVEL) continue;
        const key = pairKey("greet", a, b);
        if (this.clock < (this.cooldowns.get(key) ?? 0)) continue;
        this.cooldowns.set(key, this.clock + GREET_COOLDOWN);
        const annoyed = a.moodName === "annoyed" || b.moodName === "annoyed";
        if (Math.random() > GREET_CHANCE * (annoyed ? ANNOYED_GREET : 1)) continue;
        if (Math.random() < TAG_CHANCE) {
          const duration = TAG_DURATION[0] + Math.random() * (TAG_DURATION[1] - TAG_DURATION[0]);
          a.playTag(b.centerX, false, duration);
          b.playTag(a.centerX, true, duration);
          continue;
        }
        a.greet(b.centerX, this.effects);
        b.greet(a.centerX, this.effects);
        this.speech.social(a, b);
        this.tryGroom(a, b);
        if (Math.random() < TALK_AFTER_GREET) this.speech.converse(a, b);
      }
    }
  }

  // ---- tương tác (khung chung) -------------------------------------------

  private get canOpen(): boolean {
    const lv = LIVELINESS[this.level];
    const max = lv.max + (this.pets.length >= CROWD ? 1 : 0);
    return this.interactions.length < max && this.clock >= this.nextStart;
  }

  /** Rảnh để được mời: tự do, không trong tương tác, đã nghỉ đủ sau tương tác trước. */
  private free(p: Pet): boolean {
    return p.sociable && this.rested(p);
  }

  private rested(p: Pet): boolean {
    return !p.engaged && this.clock >= (this.restUntil.get(p.id) ?? 0);
  }

  private coolingDown(key: string): boolean {
    return this.clock < (this.cooldowns.get(key) ?? 0);
  }

  private start(kind: InteractionKind, members: Pet[], dir: 1 | -1, turns: number, limit: number): Interaction {
    for (const m of members) m.engaged = true;
    const ix: Interaction = { kind, members, phase: 0, time: 0, limit, turns, mark: 0, dir };
    this.interactions.push(ix);
    this.nextStart = this.clock + LIVELINESS[this.level].gap;
    return ix;
  }

  private nextPhase(ix: Interaction, limit: number): void {
    ix.phase++;
    ix.time = 0;
    ix.limit = limit;
  }

  private close(ix: Interaction): void {
    if (ix.kind === "ride") ix.members[0].load = 1;
    this.interactions = this.interactions.filter((i) => i !== ix);
    for (const m of ix.members) this.restUntil.set(m.id, this.clock + LIVELINESS[this.level].rest);
  }

  /** Kết thúc êm: mỗi con vào state tương ứng trong `states` (mặc định idle). */
  private finish(ix: Interaction, ...states: Parameters<Pet["release"]>[0][]): void {
    this.close(ix);
    if (ix.kind === "butterfly") this.speech.butterfly(ix.members[0], true);
    else this.speech.social(...ix.members);
    ix.members.forEach((m, i) => m.engaged && m.release(states[i] ?? "idle"));
  }

  /** Bị ngắt hoặc quá hạn: con còn lại hiện "?" rồi về idle (đang ngủ thì ngủ tiếp, đang cưỡi thì rơi xuống). */
  private cancel(ix: Interaction): void {
    this.close(ix);
    for (const m of ix.members) {
      if (!m.engaged) continue;
      if (!this.pets.includes(m)) {
        m.engaged = false;
        continue;
      }
      if (m.state === "ride") m.release("fall");
      else if (m.state === "sleep" || m.state === "lie") m.release(m.state);
      else {
        m.say(this.effects, "?");
        m.release("idle");
      }
    }
  }

  private interact(dt: number): void {
    for (const ix of [...this.interactions]) {
      ix.time += dt;
      if (ix.kind === "follow") {
        // con theo sau bị kéo thì rời đoàn, các con phía sau dồn lên
        ix.members = ix.members.filter((m, i) => i === 0 || (m.engaged && this.pets.includes(m)));
        if (ix.members.length < 2 && ix.members[0].engaged) {
          this.finish(ix, "sit");
          continue;
        }
      }
      if (ix.members.some((m) => !m.engaged) || ix.time > ix.limit) {
        this.cancel(ix);
        continue;
      }
      if (ix.kind === "leapfrog") this.stepLeapfrog(ix);
      else if (ix.kind === "groom") this.stepGroom(ix, dt);
      else if (ix.kind === "ride") this.stepRide(ix);
      else if (ix.kind === "share") this.stepShare(ix);
      else if (ix.kind === "follow") this.stepFollow(ix);
      else this.stepButterfly(ix);
    }
    if ((this.scanTimer -= dt) > 0) return;
    this.scanTimer = SCAN_PERIOD;
    this.potty.scan(this.clock, this.pets, (p) => this.free(p) && !p.hungry);
    this.play.ballScan(this.clock, this.pets, (p) => this.free(p) && !p.hungry);
    if (!rhythm.quiet) this.play.scan(this.clock, this.pets, (p) => this.free(p) && !p.hungry);
    if (!rhythm.quiet && !this.play.busy) this.species.scan(this.clock, this.pets, (p) => this.free(p) && !p.hungry);
    this.events.scan(this.clock);
    this.scan();
  }

  /** Mỗi giây: bướm tới hạn thì thả bướm; rồi dò các cặp rảnh xem có mở được tương tác mới không. */
  private scan(): void {
    if (rhythm.quiet) return;
    // bong bóng xà phòng và lá của sự kiện thay cho bản đơn lẻ của Z6
    const rival = this.events.running === "bubbles" || this.events.running === "leaves";
    if (this.clock >= this.butterflyAt && this.interactions.length === 0 && !rival) {
      const candidates = this.pets.filter((p) => this.free(p));
      if (candidates.length > 0) {
        this.scheduleButterfly();
        this.startButterfly(candidates[Math.floor(Math.random() * candidates.length)]);
        return;
      }
    }
    if (!this.canOpen) return;
    if (this.tryFollow()) return;
    for (let i = 0; i < this.pets.length; i++) {
      const a = this.pets[i];
      if (!this.free(a)) continue;
      for (let j = i + 1; j < this.pets.length; j++) {
        const b = this.pets[j];
        if (!this.free(b)) continue;
        if (this.tryLeapfrog(a, b) || this.tryRide(a, b) || this.tryRide(b, a)) return;
      }
    }
  }

  private scheduleButterfly(): void {
    const [min, max] = LIVELINESS[this.level].butterfly;
    this.butterflyAt = this.clock + 60 * rand(min, max);
  }

  /** Chân cùng độ cao và mặt đỡ liền giữa hai con (lấy mẫu 3 điểm). */
  private sameSurface(a: Pet, b: Pet): boolean {
    const feet = a.feetY;
    if (Math.abs(feet - b.feetY) > SAME_LEVEL) return false;
    return [0.25, 0.5, 0.75].every((t) => this.surfaceAt(a.centerX + (b.centerX - a.centerX) * t, feet));
  }

  /** Có mặt đỡ ở độ cao `feet` tại x (ngoài màn hình thì không). */
  private surfaceAt(x: number, feet: number): boolean {
    if (x < 0 || x > this.stage.width) return false;
    return Math.abs(floorBelow(x, feet, this.stage.height) - feet) <= SAME_LEVEL;
  }

  // ---- B10 nhảy cóc -------------------------------------------------------

  /** Một con đang đi, con kia đang đi cùng hướng hoặc đứng/ngồi gần đó. */
  private tryLeapfrog(a: Pet, b: Pet): boolean {
    const walker = a.state === "walk" ? a : b.state === "walk" ? b : null;
    if (!walker || (a.state === "walk" && b.state === "walk" && a.facing !== b.facing)) return false;
    if (!LEAPFROG_KINDS.has(a.config.kind) || !LEAPFROG_KINDS.has(b.config.kind)) return false;
    if (Math.abs(a.centerX - b.centerX) > 2 * Math.max(a.width, b.width) || !this.sameSurface(a, b)) return false;
    // mép cửa sổ phải rộng ít nhất 4 lần bề rộng pet
    const mid = (a.centerX + b.centerX) / 2;
    const w = Math.max(a.width, b.width);
    if (!this.surfaceAt(mid - 2 * w, a.feetY) || !this.surfaceAt(mid + 2 * w, a.feetY)) return false;
    const key = pairKey("leapfrog", a, b);
    if (this.coolingDown(key)) return false;
    this.cooldowns.set(key, this.clock + LEAPFROG_COOLDOWN);
    if (Math.random() > LEAPFROG_CHANCE) return false;
    const dir = walker.facing;
    const [front, back] = (a.centerX - b.centerX) * dir > 0 ? [a, b] : [b, a];
    this.start("leapfrog", [front, back], dir, Math.round(rand(...LEAPFROG_TURNS)), 2);
    this.crouch(front, back, dir);
    this.speech.converse(back, front, "leapfrog");
    return true;
  }

  private crouch(front: Pet, back: Pet, dir: 1 | -1): void {
    front.perform("sit");
    back.perform("idle");
    front.facing = back.facing = dir;
  }

  private stepLeapfrog(ix: Interaction): void {
    const [front, back] = ix.members;
    if (ix.phase === 0) {
      if (ix.time < 0.6) return;
      const fb = front.visibleBounds;
      const landX = front.centerX + ix.dir * (fb.width + back.visibleBounds.width / 2 + 2 * back.scale);
      if (!this.surfaceAt(landX - back.width / 2, back.feetY) || !this.surfaceAt(landX + back.width / 2, back.feetY)) {
        this.finish(ix, "walk", "walk");
        return;
      }
      // đỉnh cung nhảy cao hơn đầu con đang cúi
      const vy = -Math.sqrt(2 * GRAVITY * (back.feetY - fb.y + back.height * 0.3));
      back.leap((landX - back.centerX) / ((2 * -vy) / GRAVITY), vy);
      this.nextPhase(ix, 3);
      return;
    }
    if (back.state === "fall") return;
    if (Math.abs(back.feetY - front.feetY) > SAME_LEVEL) {
      this.finish(ix);
      return;
    }
    if (--ix.turns <= 0) {
      front.say(this.effects, "♥");
      back.say(this.effects, "♥");
      front.facing = back.facing = ix.dir;
      this.finish(ix, "walk", "walk");
      return;
    }
    ix.members = [back, front];
    this.crouch(back, front, ix.dir);
    ix.phase = 0;
    ix.time = 0;
    ix.limit = 2;
  }

  // ---- B11 chải lông cho nhau (sau khi chào) --------------------------------

  private tryGroom(a: Pet, b: Pet): void {
    if (!this.canOpen || !this.rested(a) || !this.rested(b)) return;
    const key = pairKey("groom", a, b);
    if (this.coolingDown(key)) return;
    this.cooldowns.set(key, this.clock + GROOM_COOLDOWN);
    if (Math.random() > (a.config.kind === b.config.kind ? GROOM_CHANCE.same : GROOM_CHANCE.other)) return;
    const groomers = [a, b].filter((p) => p.has("groom"));
    if (groomers.length === 0) return;
    const groomer = groomers[Math.floor(Math.random() * groomers.length)];
    const other = groomer === a ? b : a;
    // chờ hết màn chào nhau (happy) rồi mới chải
    this.start("groom", [groomer, other], 1, 1, 4);
  }

  private stepGroom(ix: Interaction, dt: number): void {
    const [groomer, other] = ix.members;
    if (ix.phase === 0) {
      if (ix.time < 2.3) return;
      other.perform("sit");
      other.faceTo(groomer.centerX);
      const side = groomer.centerX < other.centerX ? -1 : 1;
      const gap = (groomer.visibleBounds.width + other.visibleBounds.width) * 0.4;
      groomer.walkTo(other.centerX + side * gap);
      this.nextPhase(ix, 5);
    } else if (ix.phase === 1) {
      if (!groomer.arrived) return;
      groomer.perform("groom");
      groomer.faceTo(other.centerX);
      other.faceTo(groomer.centerX);
      this.nextPhase(ix, GROOM_TIME + 1);
      this.speech.converse(groomer, other, "groom");
    } else {
      if (ix.time >= 2 && ix.time - dt < 2) other.say(this.effects, "♥");
      if (ix.time < GROOM_TIME) return;
      if (ix.turns > 0 && other.has("groom") && Math.random() < 0.5) {
        // đổi vai
        ix.turns--;
        ix.members = [other, groomer];
        other.perform("groom");
        groomer.perform("sit");
        ix.time = 0;
        return;
      }
      this.finish(ix, "sit", "sit");
    }
  }

  // ---- B12 đậu lên lưng ---------------------------------------------------

  private tryRide(bearer: Pet, rider: Pet, force = false): boolean {
    if (RIDERS.has(bearer.config.kind)) return false;
    const small = RIDERS.has(rider.config.kind) ? rider.scale <= bearer.scale : rider.height <= bearer.height * 0.7;
    if (!small) return false;
    if ((bearer.state !== "idle" && bearer.state !== "sit") || (rider.state !== "idle" && rider.state !== "sit")) return false;
    if (Math.abs(bearer.centerX - rider.centerX) > RIDE_REACH || !this.sameSurface(bearer, rider)) return false;
    const key = pairKey("ride", bearer, rider);
    const boost = BIG_BEARERS.has(bearer.config.kind) && BIRD_RIDERS.has(rider.config.kind) ? BIG_RIDE_BOOST : 1;
    if (!force && (this.coolingDown(key) || Math.random() > RIDE_CHANCE * boost)) return false;
    this.cooldowns.set(key, this.clock + RIDE_COOLDOWN);
    this.start("ride", [bearer, rider], 1, 0, 3);
    bearer.perform(bearer.state === "sit" ? "sit" : "idle");
    rider.hopOnto(bearer);
    return true;
  }

  private stepRide(ix: Interaction): void {
    const [bearer, rider] = ix.members;
    if (ix.phase === 0) {
      if (!rider.riding) return;
      if (!this.speech.converse(rider, bearer, "ride")) rider.say(this.effects, "♪");
      ix.mark = rand(...RIDE_TIME);
      if (BIG_BEARERS.has(bearer.config.kind)) bearer.load = BIG_RIDE_SLOW;
      if (Math.random() < 0.5) bearer.perform("walk", ix.mark * 0.7);
      this.nextPhase(ix, ix.mark + 1);
    } else if (ix.phase === 1) {
      if (ix.time < ix.mark) return;
      // nhảy xuống phía trước
      rider.leap(bearer.facing * 120 * rider.scale, -350);
      this.nextPhase(ix, 3);
    } else if (rider.state !== "fall") {
      this.finish(ix, "sit", "idle");
    }
  }

  // ---- B3 chia đồ ăn -----------------------------------------------------

  /** Con `winner` đang ăn: con đang đói (hoặc, nếu không chỉ xét con đói, con rảnh) gần nhất, cùng mặt đỡ, chạy tới xin. Người dùng kích hoạt nên không tính vào hạn mức. */
  private shareFood(winner: Pet, hungryOnly = false): boolean {
    if (winner.engaged) return false;
    let best: Pet | null = null;
    let bestDx = SHARE_REACH;
    for (const p of this.pets) {
      if (p === winner || p.engaged || !(p.hungry || (!hungryOnly && p.sociable)) || !this.sameSurface(winner, p)) continue;
      const dx = Math.abs(p.centerX - winner.centerX);
      if (dx < bestDx) [best, bestDx] = [p, dx];
    }
    if (!best) return false;
    const nextStart = this.nextStart;
    const ix = this.start("share", [winner, best], best.centerX < winner.centerX ? -1 : 1, 0, 8);
    this.nextStart = nextStart;
    const x = winner.centerX - ix.dir * (winner.width + best.width) * 0.45;
    best.walkTo(Math.min(this.stage.width - best.width / 2, Math.max(best.width / 2, x)), true);
    best.forgetFood(); // đang đi (không còn seek) nên chỉ xóa mục tiêu, không đổi state
    return true;
  }

  private stepShare(ix: Interaction): void {
    const [winner, asker] = ix.members;
    if (ix.phase === 0) {
      if (!asker.arrived) return;
      asker.perform("sit");
      asker.faceTo(winner.centerX);
      asker.say(this.effects, "?");
      this.nextPhase(ix, 4);
    } else if (ix.phase === 1) {
      if (ix.time < 0.9) return;
      const kind = winner.config.kind;
      ix.turns = Math.random() < (SHARE_CHANCE_BY_KIND[kind] ?? SHARE_CHANCE) ? 1 : 0;
      if (ix.turns) {
        const food = (p: Pet) => p.perform(p.has("eat") ? "eat" : "happy", 3);
        food(winner);
        food(asker);
        this.speech.react(winner, "social", "shareGive", true);
        this.speech.react(asker, "eat");
        asker.say(this.effects, "♥");
      } else {
        winner.say(this.effects, kind === "hamster" ? "💢" : "…");
        asker.say(this.effects, "💧");
        this.speech.react(asker, "lostFood");
      }
      this.nextPhase(ix, 5);
    } else if (ix.time >= (ix.turns ? 3 : 2)) {
      if (ix.turns) this.finish(ix);
      else {
        this.close(ix);
        for (const m of ix.members) if (m.engaged) m.release("idle");
      }
    }
  }

  // ---- B6 đi theo đầu đàn --------------------------------------------------

  /** Không chạy ở chế độ yên tĩnh (scan đã chặn). `leader` cho trước: gọi tay, bỏ qua xác suất và cooldown. */
  private tryFollow(leader?: Pet): boolean {
    if (!leader && (this.coolingDown("follow") || Math.random() > FOLLOW_CHANCE)) return false;
    const leaders = leader
      ? [leader]
      : this.pets.filter((p) => p.state === "walk" && this.free(p)).sort((a, b) => Number(b.config.kind === "dragon") - Number(a.config.kind === "dragon"));
    for (const lead of leaders) {
      const followers = this.pets
        .filter((p) => p !== lead && this.free(p) && (p.state === "idle" || p.state === "sit") && Math.abs(p.centerX - lead.centerX) <= FOLLOW_REACH && this.sameSurface(lead, p))
        .sort((a, b) => Math.abs(a.centerX - lead.centerX) - Math.abs(b.centerX - lead.centerX))
        .slice(0, FOLLOW_MAX);
      if (followers.length === 0) continue;
      this.cooldowns.set("follow", this.clock + FOLLOW_COOLDOWN);
      const time = rand(...FOLLOW_TIME);
      const dir = lead.facing;
      const ix = this.start("follow", [lead, ...followers], dir, 0, time + 3);
      ix.mark = time;
      lead.perform("walk", time + 1);
      lead.facing = dir;
      this.speech.react(lead, null, "followLead");
      for (const f of followers) f.say(this.effects, "!");
      return true;
    }
    return false;
  }

  private stepFollow(ix: Interaction): void {
    const [lead, ...rest] = ix.members;
    if (ix.phase === 0) {
      if (lead.facing !== ix.dir) {
        // đầu đàn quay đầu: con gần nhất thành con đứng ngay sau
        ix.dir = lead.facing;
        rest.sort((a, b) => Math.abs(a.centerX - lead.centerX) - Math.abs(b.centerX - lead.centerX));
        ix.members = [lead, ...rest];
      }
      if (ix.time < ix.mark) {
        lineUp(lead.centerX, ix.dir, lead.width, rest, lead.config.kind === "hamster", this.stage.width);
        return;
      }
      lead.perform("sit");
      this.nextPhase(ix, rest.length * FOLLOW_SIT_GAP + 3);
      return;
    }
    // kết thúc: các con theo sau ngồi lần lượt
    rest.forEach((m, i) => {
      if (ix.time >= (i + 1) * FOLLOW_SIT_GAP && m.state !== "sit") m.perform("sit");
    });
    if (ix.time < rest.length * FOLLOW_SIT_GAP + 0.6) return;
    if (Math.random() < 0.5) lead.say(this.effects, "♪");
    this.finish(ix, ...ix.members.map(() => "sit" as const));
  }

  // ---- A9 bắt bướm --------------------------------------------------------

  private pickFlier(): FlierKind {
    const month = new Date().getMonth();
    const options = FLIER_WEIGHTS.filter(([k]) => k !== "leaf" || month >= LEAF_MONTH);
    let r = Math.random() * options.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of options) if ((r -= w) <= 0) return k;
    return "butterfly";
  }

  private startButterfly(pet: Pet, variant: FlierKind = this.pickFlier()): void {
    const dir = pet.centerX < this.stage.width / 2 ? 1 : -1;
    const x = Math.min(this.stage.width - 20, Math.max(20, pet.centerX - dir * 250));
    // bong bóng xà phòng bay tầm đầu pet để nhảy lên chạm được; lá rơi từ trên cao xuống chỗ pet đứng
    const y = variant === "soap" ? pet.feetY - pet.height * 1.1 : variant === "leaf" ? Math.max(0, pet.feetY - pet.height * 4.5) : pet.feetY - pet.height * 2.2;
    this.effects.releaseButterfly(x, y, dir, pet.fxSize, BUTTERFLY_LIFE, variant, pet.feetY);
    const ix = this.start("butterfly", [pet], dir, 0, BUTTERFLY_LIFE + 5);
    ix.mark = 1.5;
    pet.faceTo(x);
    pet.perform("idle");
    pet.say(this.effects, "!");
    this.speech.butterfly(pet, false);
  }

  /** Bong bóng xà phòng bị chạm hoặc bấm trúng thì vỡ; kết thúc êm ở nhịp `stepButterfly` sau. */
  popSoap(p?: Point): boolean {
    const r = this.effects.soapRect;
    if (!r || (p && !(p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height))) return false;
    return this.effects.popSoap();
  }

  private stepButterfly(ix: Interaction): void {
    const [pet] = ix.members;
    const bf = this.effects.butterfly;
    if (!bf) {
      pet.say(this.effects, Math.random() < 0.5 ? "?" : CALLS[pet.config.kind]);
      this.finish(ix, "sit");
      return;
    }
    if (bf.variant === "soap" && (pet.state === "fall" || pet.state === "fly")) {
      const r = this.effects.soapRect;
      const b = pet.visibleBounds;
      if (r && r.x < b.x + b.width && b.x < r.x + r.width && r.y < b.y + b.height && b.y < r.y + r.height) this.effects.popSoap();
    }
    if (pet.state === "fall" || pet.state === "fly") return;
    const dx = bf.x - pet.centerX;
    if (bf.landed && Math.abs(dx) < pet.width * 0.5) {
      // lá đã nằm yên: đứng cạnh ngắm tới khi nó biến mất
      pet.faceTo(bf.x);
      pet.perform("idle");
      return;
    }
    if (!bf.landed && Math.abs(dx) < pet.width * 0.4 && ix.time >= ix.mark) {
      // vồ: luôn hụt vì bướm bay cao hơn đỉnh cú nhảy
      ix.mark = ix.time + rand(1.2, 2.2);
      pet.faceTo(bf.x);
      if (pet.has("fly")) {
        const facing = pet.facing;
        pet.perform("fly", rand(1.5, 2.5));
        pet.facing = facing;
      } else {
        pet.leap(Math.sign(dx) * 60 * pet.scale, -Math.sqrt(2 * GRAVITY * pet.height * 0.8));
      }
      return;
    }
    const x = Math.min(this.stage.width - pet.width / 2, Math.max(pet.width / 2, bf.x));
    pet.walkTo(x, Math.abs(dx) > pet.width * 2);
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
    this.potty.ate(winner);
    this.shareFood(winner, true); // chỉ con đang đói chạy tới (bánh riêng của feedPet thì không ai đói)
  }

  /**
   * Repaint only when something visible changed, and only the pets and effect areas that changed: clear the areas
   * they occupied last time and occupy now (a full-screen clear keeps the compositor busy), then redraw every pet and
   * effect area touching a cleared area.
   */
  render(): void {
    // con đang cưỡi vẽ sau con cõng
    const order = this.pets.some((p) => p.state === "ride")
      ? [...this.pets.filter((p) => p.state !== "ride"), ...this.pets.filter((p) => p.state === "ride")]
      : this.pets;
    const keys = order.map((p) => p.renderKey);
    const fx = this.effects.clusters();
    // vật thể sàn: vùng riêng, vẽ dưới pet; không có thì không tạo mảng mới
    const ground = this.ground.items;
    const scene = this.events.areas;
    const areas: Area[] = ground.length === 0 && scene.length === 0 ? fx : [...ground, ...scene, ...fx];
    // không gì đổi (trường hợp thường gặp nhất): thoát trước khi tạo các Set/Map bên dưới
    if (
      this.drawn.size === order.length &&
      order.every((pet, i) => this.drawn.get(pet)?.key === keys[i]) &&
      areas.every((c) => this.drawnFx.has(c.key)) &&
      [...this.drawnFx.keys()].every((key) => areas.some((c) => c.key === key))
    ) return;
    const now = order.map((p, i) => ({ key: keys[i], rect: p.drawRect }));

    const dirty: Rect[] = [];
    const redraw = new Set<Pet>();
    for (const [pet, d] of this.drawn) if (!order.includes(pet)) dirty.push(d.rect);
    order.forEach((pet, i) => {
      const d = this.drawn.get(pet);
      if (d?.key === now[i].key) return;
      redraw.add(pet);
      if (d) dirty.push(d.rect);
      dirty.push(now[i].rect);
    });
    // vùng hiệu ứng mới hoặc đổi hình thì vẽ lại; vùng cũ không còn thì xóa
    const fxKeys = new Set(areas.map((c) => c.key));
    for (const [key, rect] of this.drawnFx) if (!fxKeys.has(key)) dirty.push(rect);
    const redrawFx = new Set<Area>(areas.filter((c) => !this.drawnFx.has(c.key)));
    for (const c of redrawFx) dirty.push(c.rect);
    if (dirty.length === 0) return;
    // hiệu ứng có độ trong suốt, vẽ chồng lên chính nó sẽ đậm dần: vùng hiệu ứng chạm vùng bị xóa phải vẽ lại cả vùng;
    // con chạm vùng bị xóa cũng vẽ lại cả con. Lặp tới khi không thêm gì
    for (let added = true; added; ) {
      added = false;
      order.forEach((pet, i) => {
        if (redraw.has(pet) || !dirty.some((r) => overlaps(r, now[i].rect))) return;
        redraw.add(pet);
        dirty.push(now[i].rect);
        added = true;
      });
      for (const c of areas) {
        const old = this.drawnFx.get(c.key);
        if (redrawFx.has(c) || !dirty.some((r) => overlaps(r, c.rect) || (old !== undefined && overlaps(r, old)))) continue;
        redrawFx.add(c);
        dirty.push(c.rect);
        if (old) dirty.push(old);
        added = true;
      }
    }

    const { ctx } = this.stage;
    for (const r of dirty) ctx.clearRect(Math.floor(r.x) - 2, Math.floor(r.y) - 2, Math.ceil(r.width) + 4, Math.ceil(r.height) + 4);
    const groundNow = ground.length > 0 ? ground.filter((c) => redrawFx.has(c)) : ground;
    if (ground.length > 0) this.ground.draw(ctx, groundNow);
    for (const a of scene) if (a.under && redrawFx.has(a)) a.draw(ctx);
    for (const pet of order) if (redraw.has(pet)) pet.draw(this.stage);
    // lớp trước của vũng che chân pet
    if (ground.length > 0) this.ground.draw(ctx, groundNow, true);
    for (const a of scene) if (!a.under && redrawFx.has(a)) a.draw(ctx);
    this.effects.draw(ctx, fx.filter((c) => redrawFx.has(c)).flatMap((c) => c.items));
    this.drawn = new Map(order.map((pet, i) => [pet, now[i]]));
    this.drawnFx = new Map(areas.map((c) => [c.key, redrawFx.has(c) ? c.rect : this.drawnFx.get(c.key)!]));
  }

  /** Forget what was drawn (after the canvas was resized/cleared). */
  invalidate(): void {
    this.drawn.clear();
    this.drawnFx.clear();
  }

  /** Topmost pet under the point (pets drawn later are on top). */
  petAt(p: Point): Pet | null {
    const hit = (pet: Pet) => {
      const r = pet.hitbox;
      return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
    };
    const rider = this.pets.find((pet) => pet.state === "ride" && hit(pet));
    if (rider) return rider;
    for (let i = this.pets.length - 1; i >= 0; i--) if (hit(this.pets[i])) return this.pets[i];
    return null;
  }

  get hitboxes(): Rect[] {
    const boxes = [...this.pets.map((p) => p.hitbox), ...this.effects.bubbleRects];
    const toy = this.play.toyRect;
    if (toy) boxes.push(toy);
    boxes.push(...this.species.hitRects);
    const soap = this.effects.soapRect;
    if (soap) boxes.push(soap);
    const extra = this.events.hitRects;
    const withGround = this.ground.hitRects.length === 0 ? boxes : boxes.concat(this.ground.hitRects);
    return extra.length === 0 ? withGround : withGround.concat(extra);
  }

  /** Bấm vào vật thể của sự kiện đang chạy (hộp quà, xe tuần lộc, UFO). */
  eventClick(p: Point): boolean {
    return this.events.click(p);
  }

  /** Thử nhanh từ console (bật DEBUG_KEY): `pets.event("sleigh" | "snow" | "ufo" | "fireworks" | "lion" | "blossom" | "balloons" | "rain" | "rainbow" | "leaves" | "meteor" | "firefly" | "flock" | "bubbles" | "guest" | "midautumn" | "halloween" | "bouquet" | "birthday" | "hotair" | "plane" | "icecart" | "wind")`, bỏ trống = ngẫu nhiên; `index`: pet bị UFO bắt. */
  event(id: EventId | null = null, index?: number): boolean {
    return this.events.trigger(id, index === undefined ? undefined : this.pets[index]);
  }

  /** Thả bóng (khay, menu chuột phải): gọi tay nên chạy cả khi ở chế độ yên tĩnh. */
  dropBall(): boolean {
    return this.play.dropBall(this.pets);
  }

  /** Đồ chơi đang nằm dưới điểm `p` (để nhấc lên ném). */
  toyAt(p: Point): boolean {
    return this.play.toyAt(p);
  }

  /** Ngáp lây: con ngáp thì con rảnh ở gần có 35% ngáp theo sau 0,5–1,5 s. Không có con nào ngáp thì không tốn gì. */
  private contagiousYawn(): void {
    if (this.pets.length < 2 && this.yawnDue.length === 0) return;
    for (const pet of this.pets) {
      if (pet.state !== "yawn") {
        this.yawning.delete(pet);
        continue;
      }
      if (this.yawning.has(pet)) continue;
      this.yawning.add(pet);
      // ngáp vì bị lây thì không lây tiếp
      if (!this.caught.delete(pet)) this.spreadYawn(pet);
    }
    if (this.yawnDue.length === 0) return;
    const due = this.yawnDue.filter((d) => this.clock >= d.at);
    if (due.length === 0) return;
    this.yawnDue = this.yawnDue.filter((d) => this.clock < d.at);
    for (const { pet } of due) {
      if (this.pets.includes(pet) && pet.catchYawn()) this.caught.add(pet);
    }
  }

  private spreadYawn(from: Pet): void {
    for (const other of this.pets) {
      if (other === from || !other.sociable || !other.has("yawn") || this.yawnDue.some((d) => d.pet === other)) continue;
      if (Math.abs(other.feetY - from.feetY) > SAME_LEVEL) continue;
      if (Math.abs(other.centerX - from.centerX) > YAWN_REACH * Math.max(other.width, from.width)) continue;
      if (Math.random() < YAWN_CATCH) this.yawnDue.push({ pet: other, at: this.clock + rand(...YAWN_DELAY) });
    }
  }

  /** Chất thải dưới điểm `p` (để click dọn). */
  wasteAt(p: Point): GroundItem | null {
    return this.ground.at(p);
  }

  get wasteCount(): number {
    return this.ground.waste.length;
  }

  clean(item: GroundItem): void {
    this.potty.clean(item, this.pets);
  }

  cleanAll(): void {
    this.potty.cleanAll(this.pets);
  }

  /**
   * Thử nhanh từ console (bật DEBUG_KEY); `index`: pet thứ mấy.
   * Vệ sinh: "poop" | "pee"; pet tự làm: "zoomies" | "shake" | "roll" | "sneeze" | "hiccup" | "dustbath" | "pounce" | "circle" | "yawn";
   * vật thể: "toy" | "scratch" | "drink" | "perch"; đặc trưng loài: "wallow" | "swim" | "worm" | "call" | "crow" | "slide" | "ruminate";
   * "hungry": ép pet đói lâu; "share": pet `index` ăn và con gần nhất chạy tới xin; "follow": pet `index` dẫn đầu, các con rảnh ở gần đi theo; "ride": pet `index` đậu lên lưng con khác ở gần; vật bay: "butterfly" | "leaf" | "soap". "yawn" cho cả những con ở gần ngáp lây.
   */
  debug(action: DebugAction, index = 0): boolean {
    const pet = this.pets[index];
    if (!pet) return false;
    if (action === "toy" || action === "scratch" || action === "drink" || action === "perch") return this.play.start(action, pet);
    if (action === "wallow" || action === "swim" || action === "worm" || action === "call" || action === "crow") return this.species.start(action, pet);
    if (action === "slide" || action === "ruminate") return pet.act(action);
    if (action === "hungry") {
      pet.mood.full = 10; // đói lâu: bong bóng bánh và đi tìm chủ (nếu tính năng đang bật)
      pet.mood.refresh(this.clock, this.pets.length <= 1);
      return true;
    }
    if (action === "share") {
      if (pet.busy || pet.engaged || this.interactions.length > 0) return false;
      pet.eat();
      return this.shareFood(pet);
    }
    if (action === "follow") {
      if (pet.busy || pet.engaged || this.interactions.length > 0) return false;
      return this.tryFollow(pet);
    }
    if (action === "ride") {
      if (this.interactions.length > 0) return false;
      return this.pets.some((bearer) => bearer !== pet && this.tryRide(bearer, pet, true));
    }
    if (action === "butterfly" || action === "leaf" || action === "soap") {
      if (pet.busy || pet.engaged || this.interactions.length > 0) return false;
      this.startButterfly(pet, action);
      return true;
    }
    if (action === "poop" || action === "pee") {
      if (pet.busy || pet.engaged) return false;
      return this.potty.start(pet, action === "pee");
    }
    return pet.act(action);
  }
}
