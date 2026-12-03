import { ClickThroughController } from "./core/clickThrough";
import { Stage } from "./core/stage";
import { PlaceholderPet } from "./pets/placeholderPet";

const stage = new Stage(document.getElementById("stage") as HTMLCanvasElement);
const pets = [new PlaceholderPet(stage)];
const clickThrough = new ClickThroughController(() => pets.map((p) => p.hitbox));

let last = performance.now();
function frame(now: number) {
  // Clamp dt so a backgrounded/suspended webview doesn't teleport pets on resume.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  stage.clear();
  for (const pet of pets) {
    pet.update(dt, stage);
    pet.draw(stage);
  }
  clickThrough.refresh();
  requestAnimationFrame(frame);
}

clickThrough.start().catch((err) => console.error(err));
requestAnimationFrame(frame);
