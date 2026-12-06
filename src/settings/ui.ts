import { HUNGER_HOURS, LIMITS, TALK_LANGS, type AppConfig, type HungerHours, type PetConfig, type TalkLang } from "../config";
import { PET_KINDS, SPRITE_SETS } from "../sprites/registry";
import type { AnimationName, PetColors, PetKind } from "../sprites/types";
import { mountPreview } from "./preview";

export interface SettingsActions {
  select(id: string): void;
  add(kind: PetKind): void;
  duplicate(pet: PetConfig): void;
  remove(id: string): void;
  undoRemove(): void;
  setHidden(pet: PetConfig, hidden: boolean): void;
  summon(pet: PetConfig): void;
  setKind(pet: PetConfig, kind: PetKind): void;
  setName(pet: PetConfig, name: string): void;
  setColor(pet: PetConfig, role: keyof PetColors, hex: string): void;
  resetColors(pet: PetConfig): void;
  setScale(pet: PetConfig, scale: number): void;
  setSpeed(pet: PetConfig, speed: number): void;
  setLiveliness(level: number): void;
  setTalk(patch: Partial<TalkOptions>): void;
  setPotty(on: boolean): void;
  setEvents(patch: Partial<Pick<AppConfig, "events" | "weather">>): void;
  setFlags(patch: Partial<Pick<AppConfig, "quiet" | "daily" | "autoHide">>): void;
  setHunger(patch: Partial<Pick<AppConfig, "hunger" | "hungerHours">>): void;
  setBirthday(birthday: string): void;
}

export type TalkOptions = Pick<AppConfig, "talk" | "talkLang" | "reminders" | "onlineLines">;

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

const SVG_NS = "http://www.w3.org/2000/svg";
// Mắt mở = đang hiện; mắt bị gạch = đang ẩn.
const EYE_PATHS = ["M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z", "M12 9a3 3 0 1 1 0 6a3 3 0 0 1 0-6Z"];
const EYE_OFF_PATHS = [...EYE_PATHS, "M4 4l16 16"];

function eyeIcon(hidden: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of hidden ? EYE_OFF_PATHS : EYE_PATHS) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

const BODY_PRESETS = ["#f2b07a", "#ffffff", "#3a3a3a", "#8b5a2b", "#f5c6d6", "#9ad0ff", "#b8e986", "#c9b6ff"];
const ACCENT_PRESETS = ["#ffffff", "#fde68a", "#fca5a5", "#a7f3d0", "#93c5fd", "#d8b4fe", "#5b3a29", "#f9a8d4"];
const PREVIEW_CYCLE: readonly AnimationName[] = ["idle", "walk", "run", "sit", "sleep"];
const PREVIEW_STEP_MS = 2500;
const THUMB_PIXEL = 1;
const FULL_TITLE = `Tối đa ${LIMITS.maxPets} thú cưng`;
const LIVELINESS_LABELS = ["Ít", "Vừa", "Nhiều"];
const TALK_LANG_LABELS: Record<TalkLang, string> = { vi: "Tiếng Việt", en: "English", mix: "Trộn" };
const HUNGER_LABELS: Record<HungerHours, string> = { 8: "Chậm (8 giờ)", 4: "Vừa (4 giờ)", 2: "Nhanh (2 giờ)" };

/** DOM for the settings window. Methods rebuild their region; controls only call back into `actions`. */
export class SettingsUi {
  private readonly listEl = h("ul", { className: "pet-list" });
  private readonly editorEl = h("section", { className: "editor" });
  private readonly countEl = h("span", { className: "count" });
  private readonly addBtn = h("button", {
    className: "btn primary",
    type: "button",
    textContent: "＋ Thêm thú cưng",
  });
  private readonly addWrap = h("div", { className: "add-wrap" }, this.addBtn);
  private popover: HTMLElement | null = null;
  private readonly toastEl = h("div", { className: "toast", hidden: true });
  private readonly generalEl = h("div", { className: "general" });
  private full = false;

  constructor(root: HTMLElement, private readonly actions: SettingsActions) {
    this.addBtn.addEventListener("click", () => (this.popover ? this.closePopover() : this.openPopover()));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.closePopover();
    });
    document.addEventListener("pointerdown", (e) => {
      if (this.popover && !this.addWrap.contains(e.target as Node)) this.closePopover();
    });
    root.append(
      h(
        "div",
        { className: "layout" },
        h(
          "aside",
          { className: "sidebar" },
          h(
            "header",
            { className: "brand" },
            h("div", { className: "brand-head" }, h("h1", { textContent: "Thú cưng" }), this.countEl),
            h("p", { textContent: "Desktop Animal" }),
          ),
          this.listEl,
          this.addWrap,
          this.generalEl,
          h("div", { className: "autostart-slot" }),
          this.toastEl,
        ),
        this.editorEl,
      ),
    );
  }

  renderList(pets: readonly PetConfig[], selectedId: string | null): void {
    const items: Node[] = pets.map((pet) => this.listItem(pet, pet.id === selectedId));
    if (pets.length === 0) {
      items.push(
        h(
          "li",
          { className: "empty" },
          h("p", { textContent: "Chọn một con để bắt đầu:" }),
          this.kindGrid(null, (kind) => this.actions.add(kind)),
        ),
      );
    }
    this.listEl.replaceChildren(...items);
    this.countEl.textContent = `${pets.length}/${LIMITS.maxPets}`;
    this.full = pets.length >= LIMITS.maxPets;
    this.addWrap.hidden = pets.length === 0;
    this.addBtn.disabled = this.full;
    this.addBtn.title = this.full ? FULL_TITLE : "";
    if (this.full || pets.length === 0) this.closePopover();
  }

  renderEditor(pet: PetConfig | null): void {
    this.editorEl.replaceChildren(
      pet
        ? this.editor(pet)
        : h("div", { className: "empty-state", textContent: "Chọn một thú cưng để chỉnh sửa, hoặc thêm thú cưng mới." }),
    );
  }

  /** Cài đặt chung cho mọi pet. */
  renderGeneral(liveliness: number, talk: TalkOptions, potty: boolean, fx: Pick<AppConfig, "events" | "weather" | "quiet" | "daily" | "autoHide" | "hunger" | "hungerHours" | "birthday">): void {
    const { min, max } = LIMITS.liveliness;
    const hours = h(
      "select",
      { disabled: !fx.hunger },
      ...HUNGER_HOURS.map((n) => h("option", { value: String(n), textContent: HUNGER_LABELS[n], selected: n === fx.hungerHours })),
    );
    hours.addEventListener("change", () => this.actions.setHunger({ hungerHours: Number(hours.value) as HungerHours }));
    const lang = h(
      "select",
      { disabled: !talk.talk },
      ...TALK_LANGS.map((l) => h("option", { value: l, textContent: TALK_LANG_LABELS[l], selected: l === talk.talkLang })),
    );
    lang.addEventListener("change", () => this.actions.setTalk({ talkLang: lang.value as TalkLang }));
    // năm 2000 (nhuận) để chọn được 29/2; chỉ lưu MM-DD
    const birthday = h("input", { type: "date", min: "2000-01-01", max: "2000-12-31", value: fx.birthday ? `2000-${fx.birthday}` : "" });
    birthday.addEventListener("change", () => this.actions.setBirthday(birthday.value ? birthday.value.slice(5) : ""));
    const viOnly = talk.talkLang === "vi";
    this.generalEl.replaceChildren(
      this.slider("Mức sôi động", min, max, 1, liveliness, (v) => LIVELINESS_LABELS[v] ?? "", (v) => this.actions.setLiveliness(v)),
      h("p", { className: "hint", textContent: "Cũng ảnh hưởng tới sự kiện bất ngờ." }),
      this.toggle("Chế độ yên tĩnh (pet chỉ ngồi, nằm, ngủ)", fx.quiet, (on) => this.actions.setFlags({ quiet: on })),
      this.toggle("Nhịp ngày đêm (đêm ngủ nhiều, sáng vươn vai)", fx.daily, (on) => this.actions.setFlags({ daily: on })),
      this.toggle("Tự ẩn khi có ứng dụng toàn màn hình", fx.autoHide, (on) => this.actions.setFlags({ autoHide: on })),
      this.toggle("Pet biết đói và nhớ chủ", fx.hunger, (on) => this.actions.setHunger({ hunger: on })),
      this.field("Tốc độ đói", hours),
      this.field("Sinh nhật của bạn (tùy chọn)", birthday),
      this.toggle("Cho pet đi vệ sinh", potty, (on) => this.actions.setPotty(on)),
      this.toggle("Sự kiện bất ngờ trên màn hình", fx.events, (on) => this.actions.setEvents({ events: on })),
      this.toggle("Hiệu ứng thời tiết (mưa, tuyết, lá rơi)", fx.weather, (on) => this.actions.setEvents({ weather: on }), !fx.events),
      this.toggle("Cho pet nói chuyện", talk.talk, (on) => this.actions.setTalk({ talk: on })),
      this.field("Ngôn ngữ lời thoại", lang),
      this.toggle("Nhắc nghỉ ngơi, uống nước", talk.reminders, (on) => this.actions.setTalk({ reminders: on })),
      this.toggle("Lấy thêm câu nói từ Internet", talk.onlineLines, (on) => this.actions.setTalk({ onlineLines: on }), viOnly),
      h("p", {
        className: "hint",
        textContent: viOnly
          ? "Chỉ có câu tiếng Anh: chọn English hoặc Trộn để dùng."
          : "Mỗi ngày tải tối đa một lần câu đùa và lời khuyên tiếng Anh từ jokeapi.dev và adviceslip.com. Không gửi dữ liệu của bạn.",
      }),
    );
  }

  private toggle(label: string, checked: boolean, onChange: (on: boolean) => void, disabled = false): HTMLElement {
    const input = h("input", { type: "checkbox", checked, disabled });
    input.addEventListener("change", () => onChange(input.checked));
    return h("label", { className: disabled ? "toggle disabled" : "toggle" }, input, label);
  }

  /** Toast "Đã xóa … · Hoàn tác"; `null` hides it. */
  renderUndo(removed: { name: string; full: boolean } | null): void {
    this.toastEl.hidden = removed === null;
    if (!removed) {
      this.toastEl.replaceChildren();
      return;
    }
    const undo = h("button", { className: "link-btn", type: "button", textContent: "Hoàn tác", disabled: removed.full });
    undo.title = removed.full ? FULL_TITLE : "";
    undo.addEventListener("click", () => this.actions.undoRemove());
    this.toastEl.replaceChildren("Đã xóa ", h("strong", { textContent: removed.name }), " · ", undo);
  }

  private openPopover(): void {
    if (this.addBtn.disabled) return;
    this.popover = h(
      "div",
      { className: "add-popover" },
      this.kindGrid(null, (kind) => {
        this.closePopover();
        this.actions.add(kind);
      }),
    );
    this.addWrap.append(this.popover);
  }

  private closePopover(): void {
    this.popover?.remove();
    this.popover = null;
  }

  private listItem(pet: PetConfig, selected: boolean): HTMLElement {
    const thumb = h("canvas", { className: "thumb" });
    mountPreview(thumb, { cycle: ["idle", "walk"], stepMs: 1500 }, () => ({ kind: pet.kind, colors: pet.colors, pixel: THUMB_PIXEL }));
    const kindName = SPRITE_SETS[pet.kind].name;
    const select = h(
      "button",
      { className: "pet-item", type: "button" },
      thumb,
      h(
        "span",
        { className: "pet-text" },
        h("strong", { textContent: pet.name.trim() || kindName }),
        h("small", { textContent: pet.hidden ? `${kindName} · Đang ẩn` : kindName }),
      ),
    );
    select.addEventListener("click", () => this.actions.select(pet.id));
    const eye = h("button", {
      className: "icon-btn eye",
      type: "button",
      title: pet.hidden ? "Đang ẩn — bấm để hiện" : "Đang hiện — bấm để ẩn",
    });
    eye.append(eyeIcon(pet.hidden));
    eye.setAttribute("aria-pressed", String(pet.hidden));
    eye.addEventListener("click", () => this.actions.setHidden(pet, !pet.hidden));
    const remove = h("button", { className: "icon-btn remove", type: "button", title: "Xóa thú cưng", textContent: "✕" });
    remove.addEventListener("click", () => this.actions.remove(pet.id));
    const classes = ["pet-row", selected && "selected", pet.hidden && "is-hidden"].filter(Boolean).join(" ");
    return h("li", { className: classes }, select, eye, remove);
  }

  private editor(pet: PetConfig): HTMLElement {
    const set = SPRITE_SETS[pet.kind];
    const preview = h("canvas", { className: "preview-canvas" });
    mountPreview(preview, { cycle: PREVIEW_CYCLE, stepMs: PREVIEW_STEP_MS }, () => ({
      kind: pet.kind,
      colors: pet.colors,
      pixel: pet.scale + 2,
    }));

    return h(
      "div",
      { className: "editor-inner" },
      h("div", { className: "preview-wrap" }, preview),
      this.petActions(pet),
      this.card("Loại", this.kindGrid(pet.kind, (kind) => this.actions.setKind(pet, kind))),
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

  private petActions(pet: PetConfig): HTMLElement {
    const summon = h("button", { className: "btn", type: "button", textContent: "Gọi về", disabled: pet.hidden });
    summon.title = pet.hidden ? "Pet đang ẩn" : "";
    summon.addEventListener("click", () => this.actions.summon(pet));
    const duplicate = h("button", { className: "btn", type: "button", textContent: "Nhân bản", disabled: this.full });
    duplicate.title = this.full ? FULL_TITLE : "";
    duplicate.addEventListener("click", () => this.actions.duplicate(pet));
    return h("div", { className: "pet-actions" }, summon, duplicate);
  }

  private card(title: string, ...children: Child[]): HTMLElement {
    return h("section", { className: "card" }, h("h2", { textContent: title }), ...children);
  }

  private field(label: string, control: HTMLElement): HTMLElement {
    return h("label", { className: "field" }, h("span", { className: "field-head" }, h("span", { textContent: label })), control);
  }

  /** Six kind cards; `selected` is highlighted (null = none). */
  private kindGrid(selected: PetKind | null, onPick: (kind: PetKind) => void): HTMLElement {
    return h(
      "div",
      { className: "kind-grid" },
      ...PET_KINDS.map((kind) => {
        const isSelected = kind === selected;
        const thumb = h("canvas", { className: "kind-thumb" });
        mountPreview(thumb, { cycle: ["idle"], stepMs: PREVIEW_STEP_MS }, () => ({
          kind,
          colors: SPRITE_SETS[kind].defaultColors,
          pixel: THUMB_PIXEL,
        }));
        const btn = h(
          "button",
          { className: isSelected ? "kind-card selected" : "kind-card", type: "button" },
          thumb,
          h("span", { textContent: SPRITE_SETS[kind].name }),
        );
        btn.setAttribute("aria-pressed", String(isSelected));
        btn.addEventListener("click", () => onPick(kind));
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
