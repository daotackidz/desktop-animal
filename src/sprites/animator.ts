import type { Animation, AnimationName, Frame, PetSpriteSet } from "./types";

/** Plays named animations of a sprite set, advancing by elapsed time. */
export class Animator {
  private current: AnimationName = "idle";
  private time = 0;

  constructor(private readonly sprites: PetSpriteSet) {}

  get name(): AnimationName {
    return this.current;
  }

  private get anim(): Animation {
    return this.sprites.animations[this.current];
  }

  /** Switch animation; restarts only when the name changes (or `restart` is set). */
  play(name: AnimationName, restart = false): void {
    if (name === this.current && !restart) return;
    this.current = name;
    this.time = 0;
  }

  update(dt: number): void {
    this.time += dt;
  }

  /** True once a non-looping animation has shown its last frame. */
  get finished(): boolean {
    const { frames, fps, loop } = this.anim;
    return !loop && this.time * fps >= frames.length;
  }

  get frame(): Frame {
    return this.anim.frames[this.frameIndex];
  }

  get frameIndex(): number {
    const { frames, fps, loop } = this.anim;
    const i = Math.floor(this.time * fps);
    return loop ? i % frames.length : Math.min(i, frames.length - 1);
  }
}
