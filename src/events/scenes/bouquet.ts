import type { Point, Rect } from "../../core/clickThrough";
import type { Pet } from "../../pets/pet";
import { BOUQUET } from "../art";
import { Actors } from "../actors";
import { Drops } from "../drops";
import { available, awake, bake, ImageArea, NO_RECTS, pick, rand, type EventScene, type SceneArea, type SceneHost } from "../scene";

const FALL_TIME = 9; // s để bó hoa rơi hết chiều cao màn hình

interface Carry {
  giver: Pet;
  to: Pet;
}

/** L5 (8/3, 20/10): 3–4 bó hoa rơi chậm; con nhặt được mang tới tặng con khác, không có con nào khác thì tự vui. */
export class BouquetScene implements EventScene {
  readonly id = "bouquet";
  done = false;
  areas: readonly SceneArea[] = [];
  hitRects: readonly Rect[] = NO_RECTS;
  private readonly s: number;
  private readonly W: number;
  private readonly actors = new Actors();
  private readonly drops: Drops;
  private pending: number[] = [];
  private carries: Carry[] = [];
  private time = 0;
  private img: HTMLCanvasElement | null;

  constructor(private readonly host: SceneHost) {
    const s = (this.s = host.scale);
    this.W = host.stage.width;
    this.img = bake(BOUQUET, s);
    this.drops = new Drops(host, this.actors, (_d, pet) => this.picked(pet), { hold: 0.3, tidy: 15, fall: host.stage.height / FALL_TIME, click: true });
    const n = Math.round(rand(3, 4));
    for (let i = 0; i < n; i++) this.pending.push(i * rand(1.2, 2.2));
    const { speech } = host;
    const talkers = awake(host.pets());
    for (const p of talkers) speech.react(p, "festive");
    if (talkers.length > 0) speech.react(pick(talkers), null, "bouquetSeen", true);
  }

  private picked(pet: Pet): void {
    const { speech, stage } = this.host;
    const others = this.host.pets().filter((p) => p !== pet && available(p, stage) && !this.actors.has(p) && !this.carries.some((c) => c.to === p));
    if (others.length === 0) {
      pet.perform("happy", 2);
      this.heartOver(pet);
      speech.react(pet, "gift", "bouquetThanks", true);
      return;
    }
    const to = others.reduce((a, b) => (Math.abs(b.centerX - pet.centerX) < Math.abs(a.centerX - pet.centerX) ? b : a));
    const carry = { giver: pet, to };
    this.carries.push(carry);
    const side = pet.centerX < to.centerX ? -1 : 1;
    this.actors.go(pet, to.centerX + side * (pet.width + to.width) * 0.45, false, 2.5, () => this.give(carry));
  }

  private give({ giver, to }: Carry): void {
    this.carries = this.carries.filter((c) => c.giver !== giver);
    const { speech } = this.host;
    giver.faceTo(to.centerX);
    giver.perform("happy", 2.5);
    this.heartOver(giver);
    speech.react(giver, "social", "bouquetGive", true);
    if (this.host.pets().includes(to) && !this.actors.has(to)) {
      to.faceTo(giver.centerX);
      to.perform("happy", 2.5);
      this.heartOver(to);
      speech.react(to, "gift", "bouquetThanks", true);
    }
  }

  private heartOver(p: Pet): void {
    const b = p.visibleBounds;
    this.host.effects.heart(b.x + b.width / 2, b.y, this.s);
  }

  update(dt: number): void {
    this.time += dt;
    const img = this.img;
    if (!img) return;
    while (this.pending.length > 0 && this.time >= this.pending[0]) {
      this.pending.shift();
      this.drops.add(img, rand(this.W * 0.1, this.W * 0.9), 0);
    }
    this.carries = this.carries.filter((c) => this.actors.has(c.giver));
    this.actors.step(dt, this.host.pets());
    this.drops.update(dt);
    this.hitRects = this.drops.hitRects;
    const out: SceneArea[] = [];
    this.drops.build(out);
    // bó hoa đang được mang: bám theo mõm con tặng
    for (const c of this.carries) {
      const b = c.giver.visibleBounds;
      const x = Math.round(c.giver.facing > 0 ? b.x + b.width - img.width * 0.4 : b.x - img.width * 0.6);
      const y = Math.round(b.y + b.height - img.height);
      out.push(new ImageArea({ x, y, width: img.width, height: img.height }, `bq${c.giver.id}|${x}|${y}`, false, img));
    }
    this.areas = out;
    if (this.pending.length === 0 && this.drops.empty && this.carries.length === 0) this.done = true;
  }

  /** Bấm vào bó hoa nằm sàn: tim bay lên, con rảnh gần nhất chạy tới ngửi rồi vui lên; bó hoa vẫn nằm đó. */
  click(p: Point): boolean {
    const d = this.drops.take(p);
    if (!d) return false;
    const { effects, stage } = this.host;
    effects.heart(d.x, d.y - d.img.height, this.s);
    this.drops.add(d.img, d.x, d.y, d.tag);
    const near = this.host.pets()
      .filter((q) => available(q, stage) && !this.actors.has(q))
      .reduce<Pet | null>((a, b) => (!a || Math.abs(b.centerX - d.x) < Math.abs(a.centerX - d.x) ? b : a), null);
    if (near) this.actors.go(near, d.x, false, 2.5, (q) => this.sniff(q));
    return true;
  }

  private sniff(pet: Pet): void {
    pet.perform("happy", 2.5);
    this.heartOver(pet);
    this.host.speech.react(pet, "gift", "bouquetSniff", true);
  }

  stop(): void {
    this.pending = [];
    this.carries = [];
    this.drops.stop();
    this.actors.release();
  }

  dispose(): void {
    this.actors.release();
    this.drops.dispose();
    this.carries = [];
    this.img = null;
    this.areas = [];
    this.done = true;
  }
}
