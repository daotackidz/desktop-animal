import type { TalkLang } from "../config";
import type { Point } from "../core/clickThrough";
import type { BubbleStyle, Effects } from "../effects/effects";
import { loadMoods, Mood, saveMoods, type MoodEvent } from "./mood";
import { OnlineLines } from "./onlineLines";
import type { Pet, PetEvent } from "./pet";
import {
  CALLS,
  DIALOGUES,
  EVENT_LINES,
  KIND_LINES,
  MOOD_LINES,
  REMINDER_LINES,
  TIME_LINES,
  type DialogueTag,
  type EventTopic,
  type Lang,
  type Lines,
  type MoodName,
  type ReminderTopic,
  type TimeSlot,
} from "./phrases";

export interface SpeechSettings {
  talk: boolean;
  lang: TalkLang;
  reminders: boolean;
  online: boolean;
  level: number;
}

/** Theo mức sôi động: cooldown câu tâm trạng mỗi pet, giãn cách toàn màn hình, số bong bóng chữ cùng lúc, xác suất, cooldown cặp hội thoại. */
const LEVELS = [
  { cooldown: 180, gap: 30, max: 1, pEvent: 0.3, pMood: 0.05, pair: 600 },
  { cooldown: 90, gap: 15, max: 2, pEvent: 0.5, pMood: 0.1, pair: 300 },
  { cooldown: 45, gap: 8, max: 3, pEvent: 0.7, pMood: 0.2, pair: 180 },
] as const;
const CROWD = 8;
const EVENT_COOLDOWN = 8;
const MOOD_TICK = 5;
const SPEAK_CHECK = 10;
const QUEUE_WAIT = 2;
const TURN_GAP = 0.25;
const SILENCE = 600;
const SAVE_PERIOD = 60;
const KIND_SHARE = 0.3;
const MIX_EN = 0.3;
const SLEEP_TALK = 0.2;
const NEAR = 1.5; // hai con đứng/ngồi cách nhau ≤ 1,5 × bề rộng thì có thể nói chuyện
const NEAR_TALK = 0.5;
const SAME_LEVEL = 4;
const CURSOR_STILL = 3;
const CURSOR_REACH = 3; // × chiều cao pet
const USER_ACTIVE = 120;
const LONELY_SEEK = 0.2;
const NIGHT_REPEAT = 1800;
const NIGHT_MAX = 3;
const REMINDER_EXTRA = 1.5;
const REMINDERS: [ReminderTopic, number][] = [["eyes", 3600], ["water", 5400], ["move", 7200]];
const STILL = new Set(["idle", "sit", "eat", "groom"]);
const SLEEPING = new Set(["sleep", "lie"]);
const TONES: Partial<Record<MoodName, string>> = {
  excited: "#fff4c2",
  bored: "#ece8f6",
  lonely: "#ece8f6",
  tired: "#e4eefc",
  hungry: "#ffe9d6",
  annoyed: "#ffdada",
};
const REMINDER_BG = "#e3f7e6";

const EVENT_MOOD: Partial<Record<PetEvent, MoodEvent>> = {
  pat: "pat",
  sulk: "pat",
  eat: "eat",
  lostFood: "lostFood",
  nibble: "nibble",
  thrown: "thrown",
  dizzy: "dizzy",
  dragSleeping: "dragSleeping",
  woken: "woken",
  summon: "summon",
  climb: "climb",
  chase: "chase",
  relieved: "relieved",
  disgust: "disgust",
  zoomies: "zoomies",
  shake: "shake",
  toy: "toy",
  scratch: "scratch",
  roll: "roll",
  pounce: "pounce",
  drink: "drink",
  sneeze: "sneeze",
  hiccup: "hiccup",
  dustbath: "dustbath",
  slide: "slide",
  wallow: "wallow",
  swim: "swim",
  ruminate: "ruminate",
  crow: "crow",
  call: "call",
  worm: "worm",
};
const EVENT_TOPIC: Partial<Record<PetEvent, EventTopic>> = {
  relieved: "relieved",
  disgust: "disgust",
  zoomies: "zoomies",
  shake: "shake",
  toy: "toy",
  scratch: "scratch",
  roll: "roll",
  drink: "drink",
  sneeze: "sneeze",
  dustbath: "dustbath",
  perch: "perch",
  slide: "slide",
  wallow: "wallow",
  swim: "swim",
  ruminate: "ruminate",
  worm: "worm",
  pat: "pat",
  eat: "eat",
  lostFood: "lostFood",
  landed: "thrown",
  drag: "drag",
  dragSleeping: "drag",
  woken: "woken",
  wakeUp: "wakeUp",
  summon: "summon",
  climb: "climb",
  chase: "chase",
};
/** Sự kiện pet tự gặp (không do người dùng): theo giãn cách toàn màn hình như câu tâm trạng. */
const AMBIENT = new Set<EventTopic>(["wakeUp", "climb", "butterflyMiss", "relieved", "disgust", "zoomies", "shake", "toy", "scratch", "roll", "drink", "dustbath", "perch", "slide", "wallow", "swim", "ruminate", "worm"]);
/** Câu là phản hồi chính của hành động: luôn hiện, không xét xác suất. */
const ALWAYS = new Set<PetEvent>(["sneeze"]);
/** Người dùng can thiệp: hủy hội thoại của con đó. */
const USER_EVENTS = new Set<PetEvent>(["pat", "sulk", "thrown", "drag", "dragSleeping", "woken", "summon", "chase"]);

type Kind = "event" | "mood" | "reminder";

interface Pending {
  text: string;
  life: number;
  style: BubbleStyle;
  kind: Kind;
  until: number;
  /** Được nói khi đang bị kéo (câu "bị kéo"). */
  dragOk?: boolean;
  onShow?: () => void;
}

interface Talk {
  members: [Pet, Pet];
  turns: string[];
  i: number;
  next: number;
  /** Hạn chót chờ chỗ cho lượt hiện tại. */
  wait: number;
  tag?: DialogueTag;
}

const lifeOf = (text: string) => Math.min(4.5, Math.max(2, 1.6 + 0.09 * [...text].length));
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const dayKey = (d: Date) => d.toLocaleDateString("sv");

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Điều phối lời thoại và tâm trạng của mọi pet: cooldown, hạn mức bong bóng, chống che nhau, túi câu không lặp. */
export class SpeechDirector {
  settings: SpeechSettings = { talk: true, lang: "vi", reminders: false, online: false, level: 1 };
  private clock = 0;
  private pets: Pet[] = [];
  private readonly store = loadMoods();
  /** Tâm trạng theo id, giữ cả khi pet bị ẩn rồi hiện lại (pet được tạo mới). */
  private readonly moods = new Map<string, Mood>();
  private readonly bags = new Map<string, string[]>();
  private readonly lastSaid = new Map<string, string>();
  /** Túi câu tâm trạng đã rỗng trong ngày: khóa → [ngày, số câu từ lúc đó]. */
  private readonly exhausted = new Map<string, [string, number]>();
  private readonly online = new OnlineLines();
  private readonly cooldown = new Map<Pet, number>();
  private readonly eventCooldown = new Map<Pet, number>();
  private readonly silenced = new Map<string, number>();
  private readonly pairCooldown = new Map<string, number>();
  private readonly pending = new Map<Pet, Pending>();
  private readonly sleepTalked = new Set<Pet>();
  private readonly cursorGreeted = new Set<Pet>();
  private readonly reminded = new Map<ReminderTopic, number>();
  private talk: Talk | null = null;
  private lastStart = -Infinity;
  private moodTimer = MOOD_TICK;
  private checkTimer = SPEAK_CHECK;
  private saveTimer = SAVE_PERIOD;
  private lastNight = -Infinity;
  private welcome = false;
  private cursor: Point | null = null;
  private cursorStill = 0;
  private cursorMoved = -Infinity;

  constructor(private readonly effects: Effects) {}

  configure(settings: SpeechSettings, ids: readonly string[]): void {
    this.settings = settings;
    if (!settings.talk) {
      this.cancelTalk();
      for (const [pet, p] of this.pending) if (p.kind !== "reminder") this.pending.delete(pet);
    }
    // pet đã xóa: bỏ mục tâm trạng đã lưu
    for (const id of Object.keys(this.store.pets)) if (!ids.includes(id)) delete this.store.pets[id];
  }

  /** Pet mới lên màn hình: dùng lại tâm trạng đang có, hoặc nạp bản đã lưu lần mở app trước. */
  adopt(pet: Pet): void {
    const known = this.moods.get(pet.id);
    if (known) {
      pet.mood = known;
      return;
    }
    this.moods.set(pet.id, pet.mood);
    const saved = this.store.pets[pet.id];
    pet.mood.lastMet = this.clock;
    if (saved && pet.mood.restore(saved)) this.welcome = true;
  }

  save(): void {
    for (const pet of this.pets) this.store.pets[pet.id] = pet.mood.snapshot();
    saveMoods(this.store);
  }

  update(dt: number, clock: number, pets: Pet[], cursor: Point | null): void {
    this.clock = clock;
    this.pets = pets;
    this.trackCursor(dt, cursor);
    for (const pet of pets) {
      for (const ev of pet.events) this.onEvent(pet, ev);
      pet.events.length = 0;
    }
    if (this.talk) this.stepTalk();
    this.flush();
    if ((this.moodTimer -= dt) <= 0) {
      this.moodTimer = MOOD_TICK;
      this.tickMoods();
    }
    if ((this.checkTimer -= dt) <= 0) {
      this.checkTimer = SPEAK_CHECK;
      this.check();
    }
    if ((this.saveTimer -= dt) <= 0) {
      this.saveTimer = SAVE_PERIOD;
      this.save();
    }
  }

  // ---- sự kiện -------------------------------------------------------------

  private onEvent(pet: Pet, ev: PetEvent): void {
    if (ev === "hic") {
      if (this.settings.talk && !this.isSilenced(pet) && pet.canTalk) pet.say(this.effects, "hic", 0.9, { bg: TONES[pet.moodName] });
      return;
    }
    const moodEv = EVENT_MOOD[ev];
    const tooMuch = moodEv ? pet.mood.apply(moodEv, this.clock) : false;
    this.refresh(pet);
    if (USER_EVENTS.has(ev)) this.cancelTalk(pet);
    if (ev === "thrown") {
      // ném ra thì tắt bong bóng ngay, tiếp đất mới nói
      this.effects.clearBubble(pet.id);
      this.pending.delete(pet);
      return;
    }
    if (ev === "sulk") {
      if (this.settings.talk) this.queue(pet, this.lang() === "en" ? "Hmph!" : "Hứ!", "event");
      return;
    }
    const topic = tooMuch ? "patTooMuch" : EVENT_TOPIC[ev];
    if (topic) this.eventLine(pet, topic, ev === "drag" || ev === "dragSleeping", ALWAYS.has(ev));
  }

  /** Câu sự kiện: theo xác suất p_event, cooldown ngắn 8 giây mỗi pet, không bị giãn cách toàn màn hình chặn. */
  private eventLine(pet: Pet, topic: EventTopic, dragOk = false, force = false): void {
    if (!this.settings.talk || this.clock < (this.eventCooldown.get(pet) ?? 0)) return;
    if (!force && Math.random() > LEVELS[this.settings.level].pEvent) return;
    this.queue(pet, this.draw(`ev:${topic}`, EVENT_LINES[topic]), AMBIENT.has(topic) ? "mood" : "event", { dragOk });
  }

  /** Sự kiện bất ngờ: cộng tâm trạng, rồi nói câu của `topic` (`force`: bỏ qua xác suất). */
  react(pet: Pet, mood: MoodEvent | null, topic?: EventTopic, force = false): void {
    if (mood) pet.mood.apply(mood, this.clock);
    this.refresh(pet);
    if (topic) this.eventLine(pet, topic, pet.state === "drag", force);
  }

  /** Có được kêu thành tiếng không: lời thoại bật và con này không bị tắt tiếng. */
  canCall(pet: Pet): boolean {
    return this.settings.talk && !this.isSilenced(pet);
  }

  /** Tiếng kêu đi kèm animation `call` (gáy, quạc, bò...): bong bóng ngay, tôn trọng tắt lời thoại. */
  shout(pet: Pet, text: string | Lines): void {
    if (!this.canCall(pet)) return;
    this.queue(pet, typeof text === "string" ? text : pick(text[this.lang()]), "event");
  }

  /** Một câu theo ngôn ngữ đang chọn (băng rôn, chữ trên vật thể). */
  text(lines: Lines): string {
    return pick(lines[this.lang()]);
  }

  /** Pet ngoài danh sách (thú lạc) nói ngay một câu theo ngôn ngữ đang chọn. */
  voice(pet: Pet, lines: Lines, life = 2.5): void {
    if (this.canCall(pet)) pet.say(this.effects, pick(lines[this.lang()]), life);
  }

  /** Chào nhau hoặc kết thúc êm một tương tác. */
  social(...members: Pet[]): void {
    for (const pet of members) {
      pet.mood.apply("social", this.clock);
      this.refresh(pet);
    }
  }

  butterfly(pet: Pet, gone: boolean): void {
    pet.mood.apply(gone ? "butterflyGone" : "butterfly", this.clock);
    this.refresh(pet);
    if (gone) this.eventLine(pet, "butterflyMiss");
  }

  /** Người dùng dọn chất thải của `owner`: con chủ vui, các con khác bớt chán. */
  cleaned(owner: Pet | null, pets: readonly Pet[]): void {
    for (const pet of pets) {
      pet.mood.apply(pet === owner ? "cleaned" : "cleanedOther", this.clock);
      this.refresh(pet);
    }
    if (owner) this.eventLine(owner, "cleaned");
  }

  /** Click vào bong bóng: tắt sớm, pet đáp "Hì!". */
  bubbleClicked(owner: string): void {
    const pet = this.pets.find((p) => p.id === owner);
    this.effects.clearBubble(owner);
    if (!pet) return;
    this.cancelTalk(pet);
    pet.mood.apply("bubbleClick", this.clock);
    this.refresh(pet);
    this.queue(pet, EVENT_LINES.bubbleClick[this.lang()][0], "event");
  }

  // ---- menu ------------------------------------------------------------------

  isSilenced(pet: Pet): boolean {
    return this.clock < (this.silenced.get(pet.id) ?? 0);
  }

  setSilenced(pet: Pet, on: boolean): void {
    this.silenced.set(pet.id, on ? this.clock + SILENCE : 0);
    if (!on) return;
    this.cancelTalk(pet);
    this.pending.delete(pet);
    this.effects.clearBubble(pet.id);
  }

  /** "Nói gì đi!": một câu theo tâm trạng ngay, bỏ qua cooldown. */
  sayNow(pet: Pet): void {
    this.silenced.delete(pet.id);
    const mood = pet.moodName;
    const text = this.moodLine(pet, mood === "normal" ? "kind" : mood);
    this.queue(pet, text, "event", { style: { bg: TONES[mood] } });
  }

  /** F10: bong bóng bánh; lời thoại bật thì kèm câu đói, tắt thì chỉ còn icon. Trả về false nếu pet đang bị tắt tiếng. */
  hungry(pet: Pet): boolean {
    if (this.isSilenced(pet)) return false;
    if (this.settings.talk) this.queue(pet, `🍰 ${this.draw("mood:hungry", MOOD_LINES.hungry)}`, "mood", { style: { bg: TONES.hungry } });
    else pet.say(this.effects, "🍰", 2.5, { bg: TONES.hungry });
    return true;
  }

  // ---- hội thoại 2 con ------------------------------------------------------

  /** Mở một cuộc hội thoại (A nói trước). Có `tag` thì dùng kịch bản của tương tác đó. */
  converse(a: Pet, b: Pet, tag?: DialogueTag): boolean {
    const lv = LEVELS[this.settings.level];
    if (!this.settings.talk || this.talk || this.isSilenced(a) || this.isSilenced(b)) return false;
    if (this.effects.talkers.length >= this.maxBubbles) return false;
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (!tag && (this.clock < this.lastStart + lv.gap || this.clock < (this.pairCooldown.get(key) ?? -Infinity))) return false;
    const lang = this.lang();
    const options = DIALOGUES.flatMap((d) => {
      if (d.lang !== lang || d.tag !== (tag ?? d.tag)) return [];
      if (!tag && d.tag && !this.situation(d.tag, a, b)) return [];
      const fits = (x: Pet, y: Pet) => (!d.a || d.a === x.config.kind) && (!d.b || d.b === y.config.kind);
      const pairs: [Pet, Pet][] = [];
      if (fits(a, b)) pairs.push([a, b]);
      if (!tag && fits(b, a)) pairs.push([b, a]);
      // kịch bản riêng cho tình huống hay cặp loài được ưu tiên gấp 3
      const weight = d.tag || d.a || d.b ? 3 : 1;
      return pairs.flatMap((m) => Array<[Pet, Pet, readonly string[]]>(weight).fill([m[0], m[1], d.turns]));
    });
    if (options.length === 0) return false;
    const [first, second, turns] = pick(options);
    this.pairCooldown.set(key, this.clock + lv.pair);
    this.lastStart = this.clock;
    this.talk = { members: [first, second], turns: [...turns], i: 0, next: this.clock, wait: this.clock + QUEUE_WAIT, tag };
    return true;
  }

  private situation(tag: DialogueTag, a: Pet, b: Pet): boolean {
    if (tag === "hungry") return a.moodName === "hungry" && b.moodName === "hungry";
    if (tag === "bored") return [a, b].every((p) => p.moodName === "bored" || p.moodName === "lonely");
    if (tag === "night") return this.isNight(new Date());
    return false;
  }

  private stepTalk(): void {
    const t = this.talk!;
    const [a, b] = t.members;
    if (!this.pets.includes(a) || !this.pets.includes(b)) return this.cancelTalk();
    if (this.clock < t.next) return;
    if (t.i >= t.turns.length) {
      this.talk = null;
      return;
    }
    const speaker = t.members[t.i % 2];
    const far = Math.abs(a.centerX - b.centerX) > 4 * Math.max(a.width, b.width);
    if (this.isSilenced(speaker) || SLEEPING.has(speaker.state) || (!t.tag && far)) return this.cancelTalk();
    const text = t.turns[t.i].replace("{kêu}", CALLS[speaker.config.kind]);
    const room = this.effects.talkers.filter((id) => id !== a.id && id !== b.id).length < this.maxBubbles;
    const lift = room && speaker.canTalk ? this.effects.fit(speaker.id, speaker.bubbleAnchor, text, speaker.fxSize) : null;
    if (lift === null) {
      // đang nhảy, hết chỗ hoặc bị che: chờ tối đa 2 giây rồi bỏ
      if (this.clock > t.wait) this.cancelTalk();
      return;
    }
    const life = lifeOf(text);
    speaker.say(this.effects, text, life, { bg: TONES[speaker.moodName], lift });
    t.i++;
    t.next = this.clock + life + TURN_GAP;
    t.wait = t.next + QUEUE_WAIT;
  }

  /** Hủy hội thoại (của `pet`, hoặc bất kỳ) và tắt bong bóng của cả hai con. */
  private cancelTalk(pet?: Pet): void {
    const t = this.talk;
    if (!t || (pet && !t.members.includes(pet))) return;
    this.talk = null;
    for (const m of t.members) this.effects.clearBubble(m.id);
  }

  // ---- hàng chờ và hiển thị ---------------------------------------------------

  private get maxBubbles(): number {
    return LEVELS[this.settings.level].max + (this.pets.length >= CROWD ? 1 : 0);
  }

  private queue(pet: Pet, text: string, kind: Kind, extra: Partial<Pending> = {}): void {
    const old = this.pending.get(pet);
    // câu tâm trạng không chen câu sự kiện đang chờ
    if (old && old.kind !== "mood" && kind === "mood") return;
    const life = lifeOf(text) + (kind === "reminder" ? REMINDER_EXTRA : 0);
    const style = { bg: TONES[pet.moodName], ...extra.style };
    this.pending.set(pet, { text, life, kind, until: this.clock + QUEUE_WAIT, ...extra, style });
    this.flush();
  }

  /** Hiện các câu đang chờ khi pet nói được và còn chỗ; chờ quá 2 giây thì bỏ (câu sự kiện rút thành "!"). */
  private flush(): void {
    for (const [pet, p] of this.pending) {
      if (!this.pets.includes(pet)) {
        this.pending.delete(pet);
        continue;
      }
      const ready = this.canSpeak(pet, p.dragOk) && !(SLEEPING.has(pet.state) && !p.style.dream);
      const room =
        this.effects.talkers.filter((id) => id !== pet.id).length < this.maxBubbles &&
        (p.kind !== "mood" || this.clock >= this.lastStart + LEVELS[this.settings.level].gap);
      const lift = ready && room ? this.effects.fit(pet.id, pet.bubbleAnchor, p.text, pet.fxSize) : null;
      if (lift !== null) {
        this.pending.delete(pet);
        pet.say(this.effects, p.text, p.life, { ...p.style, lift });
        if (p.kind === "mood") this.lastStart = this.clock;
        this.eventCooldown.set(pet, this.clock + EVENT_COOLDOWN);
        p.onShow?.();
        continue;
      }
      if (this.clock <= p.until) continue;
      this.pending.delete(pet);
      if (p.kind === "event" && ready) pet.say(this.effects, "!");
    }
  }

  private canSpeak(pet: Pet, dragOk = false): boolean {
    if (this.isSilenced(pet)) return false;
    return pet.canTalk || (dragOk && pet.state === "drag");
  }

  // ---- định kỳ ---------------------------------------------------------------

  /** Mỗi 5 giây: tâm trạng trôi, con trỏ ở gần, con cô đơn đi về phía bạn. */
  private tickMoods(): void {
    const night = this.isNight(new Date());
    const c = this.cursor;
    for (const pet of this.pets) {
      pet.mood.tick(pet.state, this.clock, night);
      this.refresh(pet);
      if (c && this.cursorStill >= CURSOR_STILL && pet.canTalk) {
        const b = pet.visibleBounds;
        if (Math.hypot(c.x - (b.x + b.width / 2), c.y - (b.y + b.height / 2)) <= CURSOR_REACH * pet.height) {
          pet.mood.apply("cursorNear", this.clock);
          if (!this.cursorGreeted.has(pet) && !SLEEPING.has(pet.state)) {
            this.cursorGreeted.add(pet);
            this.eventLine(pet, "cursorNear");
          }
        }
      }
      if (pet.mood.name === "lonely" && pet.state === "walk" && !pet.engaged && Math.random() < LONELY_SEEK) {
        const friend = this.nearest(pet);
        if (friend) pet.faceTo(friend.centerX);
      }
    }
  }

  /** Mỗi 10 giây: câu tâm trạng, nói mớ, hội thoại khi đứng gần, câu theo giờ, nhắc nhở, tải câu online. */
  private check(): void {
    const s = this.settings;
    this.online.tick(this.clock, s.online && s.lang !== "vi");
    if (s.reminders) this.remind();
    if (!s.talk) return;
    const lv = LEVELS[s.level];
    if (this.welcome) {
      const pet = this.pets.find((p) => p.canTalk && !SLEEPING.has(p.state));
      if (pet) {
        this.welcome = false;
        this.queue(pet, this.draw("ev:welcome", EVENT_LINES.welcome), "event");
      }
    }
    this.timeOfDay();
    for (const pet of shuffle([...this.pets])) {
      if (this.isSilenced(pet) || this.pending.has(pet)) continue;
      if (SLEEPING.has(pet.state)) {
        if (this.sleepTalked.has(pet)) continue;
        this.sleepTalked.add(pet);
        if (Math.random() < SLEEP_TALK) {
          this.queue(pet, this.draw("ev:sleepTalk", EVENT_LINES.sleepTalk), "mood", { style: { dream: true } });
        }
        continue;
      }
      this.sleepTalked.delete(pet);
      if (pet.engaged || this.clock < (this.cooldown.get(pet) ?? 0) || Math.random() > lv.pMood) continue;
      if (pet.state === "walk") {
        // đang đi: một nửa số lần dừng lại ngồi rồi mới nói
        if (Math.random() < 0.5 || !pet.has("sit")) continue;
        pet.perform("sit", 3 + Math.random() * 3);
      } else if (!STILL.has(pet.state)) continue;
      this.cooldown.set(pet, this.clock + lv.cooldown);
      const mood = pet.moodName;
      if (mood === "normal" && Math.random() < 0.5) continue;
      this.queue(pet, this.moodLine(pet, mood === "normal" ? "kind" : mood), "mood");
    }
    this.nearbyTalk();
  }

  /** Hai con cùng đứng/ngồi gần nhau trên cùng mặt đỡ thì có thể nói chuyện. */
  private nearbyTalk(): void {
    for (let i = 0; i < this.pets.length; i++) {
      for (let j = i + 1; j < this.pets.length; j++) {
        const [a, b] = [this.pets[i], this.pets[j]];
        if (a.engaged || b.engaged || !(["idle", "sit"].includes(a.state) && ["idle", "sit"].includes(b.state))) continue;
        if (Math.abs(a.feetY - b.feetY) > SAME_LEVEL) continue;
        if (Math.abs(a.centerX - b.centerX) > NEAR * Math.max(a.width, b.width)) continue;
        if (Math.random() < NEAR_TALK && this.converse(a, b)) return;
      }
    }
  }

  private isNight(d: Date): boolean {
    return d.getHours() >= 23 || d.getHours() < 4;
  }

  /** Câu theo giờ: mỗi khung một lần mỗi ngày (khuya: 30 phút một lần, tối đa 3 lần), một pet ngẫu nhiên nói. */
  private timeOfDay(): void {
    const now = new Date();
    const h = now.getHours() + now.getMinutes() / 60;
    const day = dayKey(now);
    const slot: TimeSlot | null =
      [0, 6].includes(now.getDay()) && this.store.said.weekend !== day ? "weekend"
      : h >= 5 && h < 10 ? "morning"
      : h >= 11.5 && h < 13.5 ? "noon"
      : h >= 17 && h < 18 ? "evening"
      : this.isNight(now) ? "night"
      : null;
    if (!slot) return;
    // khuya qua nửa đêm vẫn tính là đêm của ngày hôm trước
    const night = dayKey(new Date(now.getTime() - 4 * 3600 * 1000));
    const [nightDay, count] = (this.store.said.night ?? "").split("#");
    const nightCount = nightDay === night ? Number(count) || 0 : 0;
    if (slot === "night" ? nightCount >= NIGHT_MAX || this.clock < this.lastNight + NIGHT_REPEAT : this.store.said[slot] === day) return;
    const speakers = this.pets.filter((p) => p.canTalk && !p.engaged && !SLEEPING.has(p.state) && !this.isSilenced(p));
    if (speakers.length === 0) return;
    this.queue(pick(speakers), this.draw(`time:${slot}`, TIME_LINES[slot]), "mood", {
      onShow: () => {
        if (slot === "night") {
          this.lastNight = this.clock;
          this.store.said.night = `${night}#${nightCount + 1}`;
        } else this.store.said[slot] = day;
      },
    });
  }

  /** Nhắc nghỉ mắt / uống nước / vận động khi người dùng đang ngồi máy; không nhắc 22h–7h. */
  private remind(): void {
    const hour = new Date().getHours();
    if (hour >= 22 || hour < 7 || this.clock - this.cursorMoved > USER_ACTIVE || !this.cursor) return;
    const due = REMINDERS.find(([topic, period]) => this.clock - (this.reminded.get(topic) ?? 0) >= period);
    if (!due) return;
    const c = this.cursor;
    const speaker = this.pets
      .filter((p) => p.canTalk && !SLEEPING.has(p.state) && !this.isSilenced(p) && !this.pending.has(p))
      .sort((p, q) => Math.abs(p.centerX - c.x) - Math.abs(q.centerX - c.x))[0];
    if (!speaker) return;
    const [topic] = due;
    this.queue(speaker, this.draw(`remind:${topic}`, REMINDER_LINES[topic]), "reminder", {
      style: { bg: REMINDER_BG, reminder: true },
      onShow: () => this.reminded.set(topic, this.clock),
    });
  }

  private trackCursor(dt: number, cursor: Point | null): void {
    const prev = this.cursor;
    this.cursor = cursor;
    if (!cursor) return;
    if (prev && prev.x === cursor.x && prev.y === cursor.y) {
      this.cursorStill += dt;
      return;
    }
    this.cursorStill = 0;
    this.cursorMoved = this.clock;
    this.cursorGreeted.clear();
  }

  private nearest(pet: Pet): Pet | null {
    let best: Pet | null = null;
    for (const p of this.pets) {
      if (p === pet || Math.abs(p.feetY - pet.feetY) > SAME_LEVEL) continue;
      if (!best || Math.abs(p.centerX - pet.centerX) < Math.abs(best.centerX - pet.centerX)) best = p;
    }
    return best;
  }

  private refresh(pet: Pet): void {
    pet.mood.refresh(this.clock, this.pets.length <= 1);
  }

  // ---- chọn câu ----------------------------------------------------------------

  private lang(): Lang {
    const l = this.settings.lang;
    return l === "mix" ? (Math.random() < MIX_EN ? "en" : "vi") : l;
  }

  /** Câu tâm trạng; 30% là câu theo loài. Túi tiếng Anh đã nói hết trong ngày thì cứ 3 câu có 1 câu online (nếu có). */
  private moodLine(pet: Pet, mood: Exclude<MoodName, "normal"> | "kind"): string {
    const lang = this.lang();
    const kind = pet.config.kind;
    if (mood === "kind" || mood === "dizzy" || Math.random() < KIND_SHARE) {
      if (mood === "dizzy") return this.draw("ev:thrown", EVENT_LINES.thrown, lang);
      return this.draw(`kind:${kind}`, KIND_LINES[kind], lang);
    }
    const key = `mood:${mood}`;
    const spent = this.exhausted.get(`${key}|${lang}`);
    if (lang === "en" && this.settings.online && mood !== "annoyed" && spent?.[0] === dayKey(new Date()) && ++spent[1] % 3 === 0) {
      const line = this.online.take(mood);
      if (line) return line;
    }
    return this.draw(key, MOOD_LINES[mood], lang);
  }

  /** Túi câu đã xáo: nói lần lượt, không lặp tới khi túi rỗng rồi xáo lại. */
  private draw(group: string, lines: Lines, lang = this.lang()): string {
    const key = `${group}|${lang}`;
    let bag = this.bags.get(key);
    if (!bag || bag.length === 0) {
      if (bag) this.exhausted.set(key, [dayKey(new Date()), 0]);
      bag = shuffle([...lines[lang]]);
      // tránh nói lại đúng câu vừa nói khi xáo túi mới
      if (bag.length > 1 && bag[bag.length - 1] === this.lastSaid.get(key)) bag.unshift(bag.pop()!);
      this.bags.set(key, bag);
    }
    const text = bag.pop()!;
    this.lastSaid.set(key, text);
    return text;
  }
}
