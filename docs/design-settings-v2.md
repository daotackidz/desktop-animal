# Design: Cài đặt v2

Tác giả: Agent Designer. Dựa trên `docs/pm-settings-v2-spec.md`. CSS thuần, giữ token `--bg --card --border --text --muted --accent --accent-soft --danger` và font system-ui trong `src/settings/settings.css`.
Đã chốt: tab ngang ở header; không nhớ tab; danh sách trống -> lưới 12 loài ở vùng editor; 640x460 lưới cuộn, không thu nhỏ thumbnail.

## 1. Wireframe (760x560; 640x460 giống hệt, chỉ hẹp/thấp hơn)

Trang Thú cưng, có pet, đang xem editor:
```
+------------------------------------------------------------+
| Desktop Animal      [Thú cưng]  Cài đặt chung              | header 44px
+------------------------------------------------------------+
| Thú cưng    3/12 |  [preview canvas]                       |
| > Mèo     👁  ✕  |  Tên / Màu / Kích thước ...             |
|   Chó 2   👁     |  (editor cuộn dọc riêng)                |
|   Vịt  Đang ẩn   |                                         |
|   (list cuộn)    |                                         |
| [＋ Thêm thú cưng]|                                         | ghim đáy sidebar
+------------------------------------------------------------+
```
Đang chọn loại để thêm (editor đổi chế độ, sidebar giữ nguyên):
```
| Thú cưng  3/12 | Chọn một loài                  [Hủy]   |
| ... list ...   | [Mèo ][Chó ][Thỏ ][Vịt ]   760: 4 cột  |
| [＋ Thêm] (act)| [Gà  ][Heo ][Chim][Rồng]   640: 3 cột  |
|                | [...][...][...][...]  (vùng cuộn dọc)  |
```
Danh sách trống (không có Hủy, không cần bấm Thêm):
```
| Thú cưng  0/12 | Chọn một loài để bắt đầu               |
| Chưa có thú    | [lưới 12 loài như trên]                |
| cưng           |                                        |
| [＋ Thêm] (act)|                                        |
```
Trang Cài đặt chung (một cột max 560px, canh giữa, cuộn dọc):
```
+------------------------------------------------------------+
| Desktop Animal       Thú cưng  [Cài đặt chung]             |
+------------------------------------------------------------+
|        HÀNH VI                                             |
|        +--------------------------------------------+      |
|        | toggle/slider/select ...                   |      |
|        +--------------------------------------------+      |
|        SỰ KIỆN  (card)   LỜI THOẠI (card)   HỆ THỐNG (card)|
+------------------------------------------------------------+
```

## 2. DOM / class

```
#app > .app                       (grid rows: 44px 1fr)
  header.app-header
    .brand-name                   "Desktop Animal"
    nav.tabs[role=tablist]
      button.tab[role=tab][aria-selected]  x2  (data-tab="pets"|"general")
  main.app-body
    section.page.page-pets[hidden?]          (grid cols: 210px 1fr)
      aside.sidebar                          (grid rows: auto 1fr auto)
        .sidebar-head > h2 + .count
        ul.pet-list  > li.pet-row(.selected/.is-hidden) > .pet-item + .icon-btn.eye + .icon-btn.remove
        .add-bar > button.btn.primary#add  (+ .hint khi đủ 12 nếu cần)
      .editor                                (overflow-y:auto)
        .editor-inner                        (editor pet hiện có)
        .kind-picker[hidden?]                (thay editor-inner khi chọn loại)
          .kind-picker-head > h2 + button.btn#cancel
          .kind-grid > button.kind-card x12
    section.page.page-general[hidden?]
      .general-scroll (overflow-y:auto) > .general-col (max-width:560px; margin:0 auto)
        section.group x4 > h2.group-title + .card.group-card (chứa .toggle/.field/select/.hint cũ)
  .toast                                     (position:fixed; left:16px; bottom:16px; z-index:20)
```
Bỏ `.add-wrap`, `.add-popover`, `.sidebar .kind-grid`, `.brand`, `.layout`. `.page[hidden]` dùng sẵn rule `[hidden]{display:none!important}`.

## 3. CSS bố cục then chốt

```css
.app        { display:grid; grid-template-rows:44px 1fr; height:100%; }
.app-header { display:flex; align-items:center; gap:24px; padding:0 16px;
              background:var(--card); border-bottom:1px solid var(--border); }
.app-body   { min-height:0; overflow:hidden; }
.page       { height:100%; min-height:0; }
.page-pets  { display:grid; grid-template-columns:clamp(200px,28%,230px) minmax(0,1fr); }
.sidebar    { display:grid; grid-template-rows:auto minmax(150px,1fr) auto; min-height:0;
              gap:8px; padding:12px; }
.pet-list   { min-height:0; overflow-y:auto; }      /* giữ rule flex cột cũ */
.add-bar    { padding-top:8px; border-top:1px solid var(--border); }
.add-bar .btn { width:100%; }
.editor     { min-height:0; overflow-y:auto; padding:20px 24px; }
.kind-grid  { display:grid; grid-template-columns:repeat(auto-fill,minmax(110px,1fr)); gap:8px; }
.general-scroll { height:100%; overflow-y:auto; padding:20px 24px; }
.general-col{ display:flex; flex-direction:column; gap:16px; max-width:560px; margin:0 auto; }
```
- Chỉ 3 vùng cuộn: `.pet-list`, `.editor`, `.general-scroll`. `html/body` giữ `overflow:hidden`.
- Sidebar: hàng giữa `minmax(150px,1fr)` đảm bảo list >= 150px; ở 640x460 còn dư ~290px (460-44-12*2-head 24-add 52-gap 16).
- Lưới loài: ở 640 (editor 440, nội dung 392) ra 3 cột; ở 760 (editor 550-550, nội dung ~502) ra 4 cột. Ngưỡng 4 cột là nội dung >= 464px (khác nhẹ so với "460px" trong spec, dev không cần chỉnh). Thumbnail giữ kích thước, chỉ cuộn.
- `.kind-card` giữ style cũ; thêm `min-width:0`, tên loài `text-overflow:ellipsis`.
- `.group-title`: tái dùng kiểu `.card h2` (12px, uppercase, `--muted`), margin `0 0 6px 4px`. `.group-card` = `.card` hiện có (gap 12px) và dùng lại `.general`.
- `.toast` đổi sang fixed, tối đa `calc(100% - 32px)`, không chiếm chỗ trong luồng.

## 4. Trạng thái

| Phần tử | Trạng thái | Kiểu |
|---|---|---|
| `.tab` | mặc định | `--muted`, nền trong, padding 6px 12px, bo 8px, font 13px 600 |
| | hover | `--text`, nền `rgba(0,0,0,.035)` |
| | active (`aria-selected=true`) | `--accent` chữ, nền `--accent-soft`; không dùng gạch chân |
| | focus-visible | `outline:2px solid var(--accent); outline-offset:2px` |
| Mọi button/input/select | focus-visible | outline như trên (thay cho `:focus` hiện tại của input/select, giữ border `--accent`) |
| `.pet-item`, `.kind-card` | hover | giữ `rgba(0,0,0,.035)` / border `#c7cbd9` |
| `.pet-row.selected` | | nền `--accent-soft` (giữ); ✕ hiện |
| `.pet-row.is-hidden` | pet đang ẩn | `.pet-item` opacity .5 (giữ), nhãn "Đang ẩn" ở `small`, mắt gạch chéo; hàng vẫn bấm được |
| `.add-bar .btn` | disabled (đủ 12) | opacity .5, `cursor:not-allowed`, `title="Tối đa 12 thú cưng"`; đếm `.count` "12/12" đổi `--danger` |
| `.add-bar .btn` | đang ở chế độ chọn loại | thêm `aria-pressed=true`, giữ nền primary |
| `.kind-card:disabled`/trống | không có | mọi loài luôn bấm được |
| Điều khiển phụ thuộc (tốc độ đói, ngôn ngữ) | tắt | `.toggle.disabled`, `select:disabled` opacity .5 (giữ) |
| Danh sách trống | | `.empty` "Chưa có thú cưng" muted 13px, ở trong `.pet-list` |

Esc trong chế độ chọn loại = Hủy (không đổi style). Chuyển tab đổi `hidden` giữa 2 `.page`, không phá DOM editor (giữ pet đang chọn).
