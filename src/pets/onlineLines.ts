import { invoke } from "@tauri-apps/api/core";
import type { MoodName } from "./phrases";

/** Câu tiếng Anh tải từ Internet (lệnh Rust `fetch_phrases`), chỉ dùng khi túi câu tâm trạng đã nói hết trong ngày. */

interface Raw {
  source: string;
  text: string;
}

interface Cached {
  text: string;
  source: string;
  mood: MoodName;
  /** Lần nói gần nhất (ms), 0 = chưa nói. */
  usedAt: number;
}

interface Store {
  lines: Cached[];
  /** Ngày tải gần nhất (kể cả lần lỗi), dạng YYYY-MM-DD. */
  fetched: string;
}

const STORAGE_KEY = "desktop-animal.online-lines.v1";
const MAX_CACHE = 300;
const MIN_UNUSED = 50;
const MAX_LEN = 40;
const START_DELAY = 300; // s sau khi mở app
const REUSE_MS = 7 * 24 * 3600 * 1000;

/** Từ chặn: thô tục, kỳ thị, chính trị, tôn giáo, bạo lực, chết chóc, chất kích thích. So theo cả từ, chữ thường. */
const BLOCKED = new Set(
  (
    "fuck fucking fucked fucker shit shitty crap damn damned hell bitch bastard ass asshole arse dick cock penis vagina " +
    "pussy boob boobs tit tits sex sexy sexual porn nude naked horny orgasm condom virgin rape raped rapist slut whore " +
    "hooker stripper fetish erotic nsfw piss pissed cum suck sucks bloody bollocks wanker twat prick douche jerk " +
    "retard retarded idiot stupid moron dumb fat ugly gay lesbian queer tranny nigger nigga negro chink spic kike " +
    "gypsy midget cripple slave slavery nazi hitler racist racism sexist terrorist terrorism isis jihad bomb bombs " +
    "kill killed killing killer murder murdered murderer suicide die died dies dead death deadly corpse funeral grave " +
    "coffin blood gun guns shoot shooting shot rifle knife stab war wars weapon weapons violence violent abuse " +
    "torture hang hanged drown poison cancer disease covid virus pandemic hospital drunk drugs drug cocaine heroin " +
    "weed marijuana meth alcohol beer vodka whiskey wine cigarette smoke smoking god jesus christ allah church " +
    "religion religious bible pray prayer satan devil muslim christian jewish jew hindu buddhist atheist priest pope " +
    "politics political president election vote democrat republican trump biden obama putin government communist " +
    "liberal conservative abortion divorce cheat cheating affair wife husband girlfriend boyfriend dating"
  ).split(/\s+/),
);

const today = () => new Date().toLocaleDateString("sv");

/** Lọc trên máy trước khi lưu: độ dài, ký tự, đường dẫn, từ chặn. */
export function acceptable(text: string): boolean {
  const t = text.trim();
  if (t.length === 0 || [...t].length > MAX_LEN || /[\r\n@#]|https?:|www\.|\.com|\d{3,}/i.test(t)) return false;
  if (!/^[\p{Script=Latin}\d\s.,!?'"’‘“”:;()\-…~]+$/u.test(t)) return false;
  return !t.toLowerCase().split(/[^a-z']+/).some((w) => BLOCKED.has(w) || BLOCKED.has(w.replace(/'s$/, "")));
}

const KEYWORDS: [RegExp, MoodName][] = [
  [/\b(sleep|tired|rest|nap)/i, "tired"],
  [/\b(food|eat|pizza|hungry|lunch)/i, "hungry"],
  [/\b(friend|together|alone|miss)/i, "lonely"],
];

/** Ánh xạ sang tâm trạng: theo từ khóa trước, không có thì theo loại câu. Không bao giờ dùng cho Khó chịu. */
function moodFor(raw: Raw): MoodName {
  const hit = KEYWORDS.find(([re]) => re.test(raw.text));
  if (hit) return hit[1];
  if (raw.source !== "jokeapi") return "bored";
  const options: MoodName[] = ["happy", "excited", "bored"];
  return options[Math.floor(Math.random() * options.length)];
}

function load(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Store | null;
    if (raw && Array.isArray(raw.lines)) {
      const lines = raw.lines.filter((l) => l && typeof l.text === "string" && acceptable(l.text) && typeof l.usedAt === "number");
      return { lines, fetched: typeof raw.fetched === "string" ? raw.fetched : "" };
    }
  } catch {
    // cache hỏng: bỏ
  }
  return { lines: [], fetched: "" };
}

export class OnlineLines {
  private readonly store = load();
  private busy = false;

  /** Một câu chưa nói trong 7 ngày cho tâm trạng `mood`; đánh dấu đã nói. */
  take(mood: MoodName): string | null {
    const now = Date.now();
    const line = this.store.lines.find((l) => l.mood === mood && (l.usedAt === 0 || now - l.usedAt > REUSE_MS));
    if (!line) return null;
    line.usedAt = now;
    this.save();
    return line.text;
  }

  /** Tối đa một đợt tải mỗi ngày, sau khi mở app 5 phút, khi cache còn dưới 50 câu chưa dùng. Lỗi thì im lặng, mai thử lại. */
  tick(clock: number, enabled: boolean): void {
    if (!enabled || this.busy || clock < START_DELAY || this.store.fetched === today()) return;
    if (this.store.lines.filter((l) => l.usedAt === 0).length >= MIN_UNUSED) return;
    this.busy = true;
    invoke<Raw[]>("fetch_phrases")
      .then((raws) => this.add(raws))
      .catch(() => {})
      .finally(() => {
        this.busy = false;
        this.store.fetched = today();
        this.save();
      });
  }

  private add(raws: Raw[]): void {
    const known = new Set(this.store.lines.map((l) => l.text));
    for (const raw of raws) {
      const text = typeof raw?.text === "string" ? raw.text.trim() : "";
      if (known.has(text) || !acceptable(text)) continue;
      known.add(text);
      this.store.lines.push({ text, source: String(raw.source), mood: moodFor(raw), usedAt: 0 });
    }
    // bỏ câu cũ nhất trước
    this.store.lines = this.store.lines.slice(-MAX_CACHE);
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.store));
    } catch {
      // bỏ qua
    }
  }
}
