import type { Pet } from "../pets/pet";

const GO_LIMIT = 8; // s tối đa để đi tới chỗ

interface Job {
  pet: Pet;
  hold: number;
  then: ((pet: Pet) => void) | null;
  t: number;
  arrived: boolean;
}

/**
 * Pet được scene sai đi: đi/chạy tới x, làm `then`, giữ `hold` giây rồi trả về. Pet bị can thiệp (engaged tắt)
 * hoặc bị ẩn thì bỏ việc, không đụng tới nữa.
 */
export class Actors {
  private jobs: Job[] = [];

  has(pet: Pet): boolean {
    return this.jobs.some((j) => j.pet === pet);
  }

  go(pet: Pet, x: number, running: boolean, hold: number, then: ((pet: Pet) => void) | null = null): void {
    this.jobs = this.jobs.filter((j) => j.pet !== pet); // một pet một việc
    pet.engaged = true;
    pet.walkTo(x, running);
    this.jobs.push({ pet, hold, then, t: 0, arrived: false });
  }

  step(dt: number, pets: readonly Pet[]): void {
    for (let i = this.jobs.length - 1; i >= 0; i--) {
      const j = this.jobs[i];
      j.t += dt;
      if (!j.pet.engaged || !pets.includes(j.pet)) {
        this.jobs.splice(i, 1);
        continue;
      }
      if (!j.arrived) {
        if (!j.pet.arrived && j.t < GO_LIMIT) continue;
        j.arrived = true;
        j.t = 0;
        j.then?.(j.pet);
      } else if (j.t >= j.hold) {
        j.pet.release("idle");
        this.jobs.splice(i, 1);
      }
    }
  }

  /** Bỏ việc của pet mà không trả về: nơi khác (chia đồ ăn) đã nhận pet. */
  forget(pet: Pet): void {
    this.jobs = this.jobs.filter((j) => j.pet !== pet);
  }

  release(): void {
    for (const j of this.jobs) if (j.pet.engaged) j.pet.release("idle");
    this.jobs = [];
  }
}
