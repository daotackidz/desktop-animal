import type { Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";

/**
 * Phase 1 placeholder pet: a colored block pacing along the ground.
 * Replaced by the sprite-based pet in phase 2.
 */
export class PlaceholderPet {
  x: number;
  y = 0;
  readonly width = 48;
  readonly height = 48;
  private dir = 1;
  private readonly speed = 60; // px per second

  constructor(stage: Stage, private readonly color = "#f4a261") {
    this.x = stage.width / 2;
  }

  update(dt: number, stage: Stage): void {
    this.x += this.dir * this.speed * dt;
    if (this.x <= 0) {
      this.x = 0;
      this.dir = 1;
    } else if (this.x + this.width >= stage.width) {
      this.x = stage.width - this.width;
      this.dir = -1;
    }
    this.y = stage.height - this.height;
  }

  draw(stage: Stage): void {
    const { ctx } = stage;
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x, this.y, this.width, this.height);
    // eyes, facing the walking direction
    ctx.fillStyle = "#222";
    const eyeX = this.dir > 0 ? this.x + 30 : this.x + 10;
    ctx.fillRect(eyeX, this.y + 14, 6, 6);
  }

  get hitbox(): Rect {
    return { x: this.x, y: this.y, width: this.width, height: this.height };
  }
}
