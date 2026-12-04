/**
 * Pixel-art sprite format.
 *
 * Each frame is an array of equal-length strings (rows). Every character is a
 * palette *role*, not a color, so recoloring a pet is just rendering the same
 * grid with a different palette (palette swap) — pixels stay crisp.
 *
 * Roles:
 *   .  transparent
 *   o  outline (dark)
 *   b  body / main color          (user-selectable)
 *   s  body shade                 (derived: darker body)
 *   l  body light / highlight     (derived: lighter body)
 *   a  accent / secondary color   (user-selectable: belly, spots, wings, mane...)
 *   e  eye (dark)
 *   w  white (eye shine, teeth, claws)
 *   p  pink (nose, inner ear, tongue, cheeks)
 *   y  yellow/orange (beak, bird feet, flames)
 *   g  green (leaves)
 */
export type Role = "o" | "b" | "s" | "l" | "a" | "e" | "w" | "p" | "y" | "g";
export const ROLES: readonly Role[] = ["o", "b", "s", "l", "a", "e", "w", "p", "y", "g"];

export type Frame = readonly string[];

export type AnimationName = "idle" | "walk" | "run" | "sit" | "sleep" | "fall" | "drag";
export const ANIMATION_NAMES: readonly AnimationName[] = ["idle", "walk", "run", "sit", "sleep", "fall", "drag"];

/**
 * Optional animations; a pet only performs the matching behavior when its set has the animation.
 *   lie     sleeping lying on its side        eat     snacking (food item drawn in the sprite)
 *   play    playing with a toy                stretch stretch + yawn (non-looping)
 *   dizzy   stars around head after a hard landing
 *   tumble  curled ball spinning while thrown  fly     flying (bird, dragon)
 *   climb   clinging to a wall and climbing up: the wall is the RIGHT edge of the grid (column width-1),
 *           belly/paws touch it, head points UP; mirrored for the left wall
 *   yawn    sitting yawn, non-looping         groom   sitting, licking a raised paw (bird: preening a wing), loops
 *   dig     standing, front paws scraping the ground, head down, facing right (dust is an effect), loops
 *   squat   squatting low to relieve itself, rear lowered, tail up, facing right, loops
 *   call    neck stretched up, mouth open calling (bark, crow, quack, moo), non-looping
 *   sneeze  sneeze, 3 frames: inhale head back eyes shut, burst head down mouth open, recover, non-looping
 *   pounce  stalking crouch, body low, rump up, eyes wide, rump wiggle, loops
 *   slide   belly-sliding on the ground, body flat, flippers back (penguin), loops
 */
export type OptionalAnimationName = "lie" | "eat" | "play" | "stretch" | "dizzy" | "tumble" | "fly" | "climb" | "yawn" | "groom" | "dig" | "squat" | "call" | "slide" | "sneeze" | "pounce";
export const OPTIONAL_ANIMATION_NAMES: readonly OptionalAnimationName[] = ["lie", "eat", "play", "stretch", "dizzy", "tumble", "fly", "climb", "yawn", "groom", "dig", "squat", "call", "slide", "sneeze", "pounce"];
export type AnyAnimationName = AnimationName | OptionalAnimationName;

export interface Animation {
  frames: readonly Frame[];
  /** Frames per second. */
  fps: number;
  loop: boolean;
}

export type PetKind = "cat" | "dog" | "bird" | "rabbit" | "hamster" | "dragon" | "penguin" | "duck" | "rooster" | "pig" | "buffalo" | "cow";

export interface PetColors {
  body: string;
  accent: string;
}

export interface PetSpriteSet {
  kind: PetKind;
  /** Display name (Vietnamese). */
  name: string;
  /** Grid size in sprite pixels; every frame must be exactly width x height. Sprites face RIGHT. */
  width: number;
  height: number;
  defaultColors: PetColors;
  animations: Record<AnimationName, Animation> & Partial<Record<OptionalAnimationName, Animation>>;
}
