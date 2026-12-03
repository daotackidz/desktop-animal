import { LIMITS, type PetConfig } from "../config";
import { PET_KINDS, SPRITE_SETS } from "../sprites/registry";
import type { AnimationName, PetColors, PetKind } from "../sprites/types";
import { mountPreview } from "./preview";

export interface SettingsActions {
  select(id: string): void;
  add(): void;
  remove(id: string): void;
  setKind(pet: PetConfig, kind: PetKind): void;
  setName(pet: PetConfig, name: string): void;
  setColor(pet: PetConfig, role: keyof PetColors, hex: string): void;
  resetColors(pet: PetConfig): void;
  setScale(pet: PetConfig, scale: number): void;
  setSpeed(pet: PetConfig, speed: number): void;
}

type Child = Node | string | false | null | undefined;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c): c is Node | string => c !== false && c != null));
  return el;
}

const BODY_PRESETS = ["#f2b07a", "#ffffff", "#3a3a3a", "#8b5a2b", "#f5c6d6", "#9ad0ff", "#b8e986", "#c9b6ff"];
const ACCENT_PRESETS = ["#ffffff", "#fde68a", "#fca5a5", "#a7f3d0", "#93c5fd", "#d8b4fe", "#5b3a29", "#f9a8d4"];
const PREVIEW_CYCLE: readonly AnimationName[] = ["idle", "walk", "run", "sit", "sleep"];
const PREVIEW_STEP_MS = 2500;
const THUMB_PIXEL = 2;

/** DOM for the settings window. Methods rebuild their region; controls only call back into `actions`. */
export class SettingsUi {
  private readonly listEl = h("ul", { className: "pet-list" });
  private readonly editorEl = h("section", { className: "editor" });
  private readonly addBtn = h("button", {
    className: "btn primary",
    type: "button",
    textContent: "＋ Thêm thú cưng",
  });

  constructor(root: HTMLElement, private readonly actions: SettingsActions) {
    this.addBtn.addEventListener("click", () => actions.add());
    root.append(
      h(
        "div",
        { className: "layout" },
        h(
          "aside",
          { className: "sidebar" },
          h("header", { className: "brand" }, h("h1", { textContent: "Thú cưng" }), h("p", { textContent: "Desktop Animal" })),
          this.listEl,
          this.addBtn,
        ),
        this.editorEl,
      ),
    );
  }

  renderList(pets: readonly PetConfig[], selectedId: string | null): void {
    const items: Node[] = pets.map((pet) => this.listItem(pet, pet.id === selectedId));
    if (pets.length === 0) items.push(h("li", { className: "empty", textContent: "Chưa có thú cưng nào." }));
    this.listEl.replaceChildren(...items);
    const full = pets.length >= LIMITS.maxPets;
    this.addBtn.disabled = full;
    this.addBtn.title = full ? `Tối đa ${LIMITS.maxPets} thú cưng` : "";
  }

  renderEditor(pet: PetConfig | null): void {
    this.editorEl.replaceChildren(
      pet
        ? this.editor(pet)
        : h("div", { className: "empty-state", textContent: "Chọn một thú cưng để chỉnh sửa, hoặc thêm thú cưng mới." }),
    );
  }

  private listItem(pet: PetConfig, selected: boolean): HTMLElement {
    const thumb = h("canvas", { className: "thumb" });
    mountPreview(thumb, { cycle: ["idle", "walk"], stepMs: 1500 }, () => ({ kind: pet.kind, colors: pet.colors, pixel: THUMB_PIXEL }));
    const kindName = SPRITE_SETS[pet.kind].name;
    const select = h(
      "button",
      { className: "pet-item", type: "button" },
      thumb,
      h("span", { className: "pet-text" }, h("strong", { textContent: pet.name || kindName }), h("small", { textContent: kindName })),
    );
    select.addEventListener("click", () => this.actions.select(pet.id));
    const remove = h("button", { className: "icon-btn", type: "button", title: "Xóa thú cưng", textContent: "✕" });
    remove.addEventListener("click", () => this.actions.remove(pet.id));
    return h("li", { className: selected ? "pet-row selected" : "pet-row" }, select, remove);
  }

  private editor(pet: PetConfig): HTMLElement {
    const set = SPRITE_SETS[pet.kind];
    const preview = h("canvas", { className: "preview-canvas" });
    mountPreview(preview, { cycle: PREVIEW_CYCLE, stepMs: PREVIEW_STEP_MS }, () => ({
      kind: pet.kind,
      colors: pet.colors,
      pixel: pet.scale * 2,
    }));

    return h(
      "div",
      { className: "editor-inner" },
      h("div", { className: "preview-wrap" }, preview),
      this.card("Loại", this.kindGrid(pet)),
      this.card("Thông tin", this.field("Tên", this.nameInput(pet, set.name))),
      this.card(
        "Màu sắc",
        this.colorRow(pet, "body", "Màu chính", BODY_PRESETS),
        this.colorRow(pet, "accent", "Màu phụ", ACCENT_PRESETS),
        this.resetButton(pet),
      ),
      this.card(
        "Hiển thị & chuyển động",
        h(
          "div",
          { className: "two-col" },
          this.slider("Kích thước", LIMITS.scale.min, LIMITS.scale.max, 1, pet.scale, (v) => `${v}×`, (v) =>
            this.actions.setScale(pet, v),
          ),
          this.slider("Tốc độ", LIMITS.speed.min, LIMITS.speed.max, 0.1, pet.speed, (v) => `${v.toFixed(1)}×`, (v) =>
            this.actions.setSpeed(pet, v),
          ),
        ),
      ),
    );
  }

  private card(title: string, ...children: Child[]): HTMLElement {
    return h("section", { className: "card" }, h("h2", { textContent: title }), ...children);
  }

  private field(label: string, control: HTMLElement): HTMLElement {
    return h("label", { className: "field" }, h("span", { className: "field-head" }, h("span", { textContent: label })), control);
  }

  private kindGrid(pet: PetConfig): HTMLElement {
    return h(
      "div",
      { className: "kind-grid" },
      ...PET_KINDS.map((kind) => {
        const selected = kind === pet.kind;
        const thumb = h("canvas", { className: "kind-thumb" });
        mountPreview(thumb, { cycle: ["idle"], stepMs: PREVIEW_STEP_MS }, () => ({
          kind,
          colors: SPRITE_SETS[kind].defaultColors,
          pixel: THUMB_PIXEL,
        }));
        const btn = h(
          "button",
          { className: selected ? "kind-card selected" : "kind-card", type: "button" },
          thumb,
          h("span", { textContent: SPRITE_SETS[kind].name }),
        );
        btn.setAttribute("aria-pressed", String(selected));
        btn.addEventListener("click", () => this.actions.setKind(pet, kind));
        return btn;
      }),
    );
  }

  private nameInput(pet: PetConfig, placeholder: string): HTMLInputElement {
    const input = h("input", { type: "text", maxLength: 40, value: pet.name, placeholder });
    input.addEventListener("input", () => this.actions.setName(pet, input.value));
    return input;
  }

  private colorRow(pet: PetConfig, role: keyof PetColors, label: string, presets: readonly string[]): HTMLElement {
    const picker = h("input", { type: "color", value: pet.colors[role], title: label });
    picker.addEventListener("input", () => this.actions.setColor(pet, role, picker.value));
    const swatches = presets.map((hex) => {
      const swatch = h("button", { className: "swatch", type: "button", title: hex });
      swatch.style.background = hex;
      swatch.addEventListener("click", () => {
        picker.value = hex;
        this.actions.setColor(pet, role, hex);
      });
      return swatch;
    });
    return h(
      "div",
      { className: "color-row" },
      h("span", { className: "color-label", textContent: label }),
      picker,
      h("div", { className: "swatches" }, ...swatches),
    );
  }

  private resetButton(pet: PetConfig): HTMLElement {
    const btn = h("button", { className: "btn", type: "button", textContent: "Mặc định" });
    btn.addEventListener("click", () => this.actions.resetColors(pet));
    return h("div", { className: "actions-row" }, btn);
  }

  private slider(
    label: string,
    min: number,
    max: number,
    step: number,
    value: number,
    format: (v: number) => string,
    onInput: (v: number) => void,
  ): HTMLElement {
    const out = h("output", { textContent: format(value) });
    const input = h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(value) });
    input.addEventListener("input", () => {
      const v = Number(input.value);
      out.textContent = format(v);
      onInput(v);
    });
    return h("label", { className: "field" }, h("span", { className: "field-head" }, h("span", { textContent: label }), out), input);
  }
}
