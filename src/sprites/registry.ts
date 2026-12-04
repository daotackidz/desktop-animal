import bird from "./pets/bird";
import cat from "./pets/cat";
import dog from "./pets/dog";
import dragon from "./pets/dragon";
import hamster from "./pets/hamster";
import rabbit from "./pets/rabbit";
import penguin from "./pets/penguin";
import duck from "./pets/duck";
import rooster from "./pets/rooster";
import pig from "./pets/pig";
import buffalo from "./pets/buffalo";
import cow from "./pets/cow";
import type { PetKind, PetSpriteSet } from "./types";

export const SPRITE_SETS: Record<PetKind, PetSpriteSet> = { cat, dog, bird, rabbit, hamster, dragon, penguin, duck, rooster, pig, buffalo, cow };
export const PET_KINDS = Object.keys(SPRITE_SETS) as PetKind[];
