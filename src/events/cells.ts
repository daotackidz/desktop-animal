import type { Rect } from "../core/clickThrough";
import type { Stage } from "../core/stage";
import type { SceneArea } from "./scene";

const CELL = 128;

/**
 * Gom nhiều vật nhỏ theo ô lưới 128 px (như tuyết): chỉ ô có vật đổi mới bẩn, mỗi ô một vùng vẽ.
 * Mảng cố định theo `max`; gọi begin() → add() từng vật → build() mỗi frame.
 */
export class CellGrid {
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly ids: Int16Array;
  private readonly cellOf: Int16Array;
  private n = 0;
  private cols = 1;
  private hash = new Int32Array(0);
  private box = new Float32Array(0);

  constructor(
    private readonly stage: Stage,
    max: number,
    private readonly tag: string,
    private readonly drawItem: (ctx: CanvasRenderingContext2D, i: number, x: number, y: number) => void,
  ) {
    this.px = new Float32Array(max);
    this.py = new Float32Array(max);
    this.ids = new Int16Array(max);
    this.cellOf = new Int16Array(max);
  }

  begin(): void {
    this.cols = Math.ceil(this.stage.width / CELL);
    const cells = this.cols * Math.ceil(this.stage.height / CELL);
    if (this.hash.length < cells) {
      this.hash = new Int32Array(cells);
      this.box = new Float32Array(cells * 4);
    }
    this.hash.fill(0, 0, cells);
    this.n = 0;
  }

  /** Vật `i` ở (x, y) đã làm tròn, hộp vẽ w×h; `sig` đổi khi hình của vật đổi. */
  add(i: number, x: number, y: number, w: number, h: number, sig: number): void {
    const cols = this.cols;
    const rows = Math.ceil(this.stage.height / CELL);
    const col = Math.min(cols - 1, Math.max(0, Math.floor(x / CELL)));
    const c = Math.min(rows - 1, Math.max(0, Math.floor(y / CELL))) * cols + col;
    this.px[i] = x;
    this.py[i] = y;
    this.ids[this.n++] = i;
    this.cellOf[i] = c;
    const b = c * 4;
    if (this.hash[c] === 0) {
      this.box[b] = x;
      this.box[b + 1] = y;
      this.box[b + 2] = x + w;
      this.box[b + 3] = y + h;
    } else {
      this.box[b] = Math.min(this.box[b], x);
      this.box[b + 1] = Math.min(this.box[b + 1], y);
      this.box[b + 2] = Math.max(this.box[b + 2], x + w);
      this.box[b + 3] = Math.max(this.box[b + 3], y + h);
    }
    this.hash[c] = (Math.imul(this.hash[c] | 1, 31) + x * 7 + y * 13 + sig * 5) | 0;
  }

  build(out: SceneArea[]): void {
    const cells = this.cols * Math.ceil(this.stage.height / CELL);
    for (let c = 0; c < cells; c++) {
      if (this.hash[c] === 0) continue;
      const b = c * 4;
      const rect: Rect = { x: this.box[b], y: this.box[b + 1], width: this.box[b + 2] - this.box[b], height: this.box[b + 3] - this.box[b + 1] };
      out.push(new CellArea(this, c, rect, `${this.tag}|${c}|${this.hash[c]}`));
    }
  }

  drawCell(ctx: CanvasRenderingContext2D, c: number): void {
    for (let k = 0; k < this.n; k++) {
      const i = this.ids[k];
      if (this.cellOf[i] === c) this.drawItem(ctx, i, this.px[i], this.py[i]);
    }
    ctx.globalAlpha = 1;
  }
}

class CellArea implements SceneArea {
  readonly under = false;
  constructor(private readonly grid: CellGrid, private readonly cell: number, readonly rect: Rect, readonly key: string) {}
  draw(ctx: CanvasRenderingContext2D): void {
    this.grid.drawCell(ctx, this.cell);
  }
}
