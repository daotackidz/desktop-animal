import type { Point, Rect } from "../../core/clickThrough";
import type { Lines } from "../../pets/phrases";
import { EVENT_PALETTE, PLANE_FRAMES, PLANE_H, PLANE_VARIANTS, PLANE_W } from "../art";
import { inChristmasWindow, inDayRange, inHalloweenWindow, inMidAutumnWindow, inTetWindow, isBirthday, isValentine } from "../calendar";
import { bake, blit, contains, ImageArea, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const CROSS = 14; // s bay ngang màn hình
const FLUTTER = 1.2; // s băng phấp phới sau khi bấm
const READ_AT = 3; // s sau khi vào thì một con đọc băng rôn
const BANNER_ROPE = 8; // ô
const ROPE_Y = 6; // ô, tính từ đỉnh sprite máy bay

const line = (vi: string, en: string): Lines => ({ vi: [vi], en: [en] });

/** Câu băng rôn theo thời điểm: lời chào buổi, lời chúc lễ đang trong cửa sổ, câu nhắc nghỉ (chỉ khi `reminders` bật). Mỗi câu ≤ 24 ký tự. */
export function bannerLines(d: Date, reminders: boolean, birthday: string): Lines[] {
  const h = d.getHours();
  const pool: Lines[] = [
    h < 11 ? line("Chúc buổi sáng vui vẻ!", "Have a great morning!") : h < 14 ? line("Trưa rồi, nhớ ăn nha!", "Lunchtime! Eat well!") : h < 18 ? line("Chiều nay làm tốt nha!", "Have a good afternoon!") : line("Chúc buổi tối vui vẻ!", "Have a lovely evening!"),
    line("Chúc ngày tốt lành!", "Have a nice day!"),
    line("Cười lên nào ♪", "Smile! ♪"),
    line("Thú cưng yêu bạn ♥", "Your pets love you ♥"),
  ];
  const festive: Lines[] = [];
  if (inTetWindow(d)) festive.push(line("Chúc mừng năm mới!", "Happy Lunar New Year!"));
  if (inChristmasWindow(d)) festive.push(line("Giáng sinh vui vẻ!", "Merry Christmas!"));
  if (isValentine(d)) festive.push(line("Valentine vui nha ♥", "Happy Valentine's ♥"));
  if (inDayRange(d, 3, 8, 8)) festive.push(line("Chúc mừng ngày 8/3!", "Happy Women's Day!"));
  if (inDayRange(d, 10, 20, 20)) festive.push(line("Chúc mừng ngày 20/10!", "Happy Women's Day!"));
  if (inMidAutumnWindow(d)) festive.push(line("Trung Thu vui vẻ!", "Happy Mid-Autumn!"));
  if (inHalloweenWindow(d)) festive.push(line("Halloween vui nha!", "Happy Halloween!"));
  if (isBirthday(d, birthday)) festive.push(line("Sinh nhật vui vẻ nha!", "Happy birthday to you!"));
  // lễ đang diễn ra được ưu tiên: mỗi câu lễ có 3 phiếu
  for (const f of festive) pool.push(f, f, f);
  if (reminders) pool.push(line("Uống nước đi nào!", "Drink some water!"), line("Nghỉ mắt xíu nha!", "Rest your eyes!"), line("Đứng dậy vươn vai!", "Stand up and stretch!"));
  return pool;
}

/** V3: máy bay nhỏ kéo băng rôn bay ngang ở độ cao 8%; một con đọc băng rôn; bấm băng thì phấp phới và rơi 3 tim. */
export class PlaneScene implements EventScene {
  readonly id = "plane";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[];
  private readonly s: number;
  private readonly W: number;
  private readonly dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private readonly tw: number;
  private readonly th: number;
  private readonly y: number;
  private readonly speed: number;
  private readonly text: string;
  private readonly hit: Rect;
  private x: number;
  private time = 0;
  private flutter = 0;
  private read = false;
  private rate = 1;
  private images: HTMLCanvasElement[] | null;

  constructor(private readonly host: SceneHost, lines: readonly Lines[]) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.text = host.speech.text(pick(lines));
    // băng rôn vẽ một lần: chữ không bao giờ bị lật dù máy bay bay sang trái
    const fs = 5 * s + 2;
    const probe = document.createElement("canvas").getContext("2d")!;
    probe.font = `bold ${fs}px "Segoe UI", sans-serif`;
    const bh = Math.round(fs * 1.7);
    const bw = Math.ceil(probe.measureText(this.text).width) + 8 * s;
    const pw = PLANE_W * s;
    const ph = PLANE_H * s;
    const planeY = Math.max(0, Math.round(bh / 2 - ROPE_Y * s));
    const ropeY = planeY + ROPE_Y * s;
    this.tw = bw + BANNER_ROPE * s + pw;
    this.th = Math.max(planeY + ph, Math.ceil(ropeY + bh / 2));
    const palette = { ...EVENT_PALETTE, ...pick(PLANE_VARIANTS) };
    this.images = PLANE_FRAMES.map((frame) => {
      const canvas = document.createElement("canvas");
      canvas.width = this.tw;
      canvas.height = this.th;
      const ctx = canvas.getContext("2d")!;
      const left = this.dir > 0;
      const planeX = left ? bw + BANNER_ROPE * s : 0;
      const bannerX = left ? 0 : pw + BANNER_ROPE * s;
      blit(ctx, bake(frame, s, palette), { x: planeX, y: planeY, width: pw, height: ph }, !left);
      ctx.fillStyle = EVENT_PALETTE.K;
      ctx.fillRect(left ? bw : pw, ropeY, BANNER_ROPE * s, s);
      const by = Math.round(ropeY - bh / 2);
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(bannerX, by, bw, bh);
      ctx.fillStyle = EVENT_PALETTE.r;
      ctx.fillRect(bannerX, by, bw, s);
      ctx.fillRect(bannerX, by + bh - s, bw, s);
      ctx.fillStyle = EVENT_PALETTE.e;
      ctx.font = `bold ${fs}px "Segoe UI", sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText(this.text, bannerX + bw / 2, by + bh / 2 + 1);
      return canvas;
    });
    this.y = Math.round((this.H * 0.08) / s) * s;
    this.speed = (this.W + this.tw) / CROSS;
    this.x = this.dir > 0 ? -this.tw : this.W;
    this.hit = { x: 0, y: this.y, width: this.tw, height: this.th };
    this.hitRects = [this.hit];
  }

  private get H(): number {
    return this.host.stage.height;
  }

  update(dt: number): void {
    this.time += dt;
    const images = this.images;
    if (!images) return;
    this.x += this.dir * this.speed * this.rate * dt;
    if (this.flutter > 0) this.flutter -= dt;
    if (!this.read && this.time >= READ_AT) {
      this.read = true;
      const talkers = this.host.pets().filter((p) => p.canTalk && p.state !== "sleep");
      if (talkers.length > 0) this.host.speech.shout(pick(talkers), this.text);
    }
    const s = this.s;
    const x = Math.round(this.x / s) * s;
    const wave = this.flutter > 0 ? Math.round(Math.sin(this.flutter * 30) * 2) * s : 0;
    const y = this.y + wave;
    const frame = Math.floor(this.time * 12) % 2;
    this.hit.x = x;
    this.hit.y = y;
    this.areas = [new ImageArea({ x, y, width: this.tw, height: this.th }, `pl|${frame}|${x}|${y}`, false, images[frame])];
    if (this.dir > 0 ? x > this.W : x + this.tw < 0) this.done = true;
  }

  click(p: Point): boolean {
    if (this.rate > 1 || this.flutter > 0 || !contains(this.hit, p)) return false;
    this.flutter = FLUTTER;
    for (let i = 0; i < 3; i++) this.host.effects.heart(this.hit.x + rand(0.1, 0.9) * this.tw, this.hit.y + this.th, this.s);
    return true;
  }

  stop(): void {
    this.rate = 6;
    this.hitRects = NO_RECTS;
  }

  dispose(): void {
    this.images = null;
    this.areas = [];
    this.hitRects = NO_RECTS;
    this.done = true;
  }
}
