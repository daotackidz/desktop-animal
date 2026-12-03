# Desktop Animal

Thú cưng pixel art đi lại trên màn hình desktop. Xây dựng bằng **Tauri 2** (Rust) + **TypeScript/Canvas** (Vite).

## Yêu cầu

- Node.js 20+
- Rust (stable, MSVC toolchain) + Visual Studio Build Tools (C++)
- WebView2 (có sẵn trên Windows 10/11)

## Chạy

```powershell
npm install
npm run tauri dev     # chế độ phát triển
npm run tauri build   # đóng gói installer
```

App không hiện trên taskbar — dùng **icon ở khay hệ thống**: click trái mở cửa sổ **Cài đặt** (thêm/xóa pet, chọn loại, tên, màu, kích thước, tốc độ); click phải để ẩn/hiện thú cưng hoặc thoát.

## Tương tác

- **Click** vào pet: vuốt ve (pet ngồi, hiện tim; đánh thức pet đang ngủ)
- **Kéo** pet: nhấc lên kiểu túm gáy; **vung và thả** để ném
- **Double-click**: pet chạy theo con trỏ ~15 giây (double-click lần nữa để dừng)

Overlay không chiếm focus, nên click vào pet không làm mất focus cửa sổ đang dùng.

## Công cụ sprite

`npm run sprites [kind...]` — kiểm tra dữ liệu sprite và xuất ảnh xem trước `previews/<kind>.png` (mỗi hàng một animation; nửa phải là bản đổi màu).

## Kiến trúc

| Phần | File | Vai trò |
|---|---|---|
| Overlay window | `src-tauri/src/lib.rs` | Cửa sổ trong suốt, luôn trên cùng, phủ work area (chừa taskbar); tray menu; cửa sổ cài đặt ẩn thay vì đóng |
| Cursor tracker | `src-tauri/src/lib.rs` | Thread Rust gửi vị trí chuột toàn cục (~60Hz) qua event `cursor-pos` |
| Click-through | `src/core/clickThrough.ts` | Hit-test pet; chỉ bắt chuột khi con trỏ nằm trên pet, còn lại click xuyên qua |
| Stage | `src/core/stage.ts` | Canvas toàn màn hình, xử lý DPI |
| Sprites | `src/sprites/` | Định dạng pixel-art theo *role* (`types.ts`), đổi màu palette-swap (`palette.ts`), cache canvas, animator; dữ liệu 6 pet trong `pets/` |
| Pets | `src/pets/` | `pet.ts`: vật lý (trọng lực, nảy, ném) + máy trạng thái hành vi; `interaction.ts`: click/kéo/double-click; `petManager.ts`: đồng bộ pet theo cấu hình |
| Hiệu ứng | `src/effects/` | Bụi khi chạy/tiếp đất, Zzz khi ngủ, tim (dùng ở GĐ 5) |
| Cấu hình | `src/config.ts` | Danh sách pet lưu trong localStorage; cửa sổ cài đặt ghi, overlay đọc qua event `config-changed` |
| Cài đặt | `settings.html`, `src/settings/` | Cửa sổ quản lý pet |

## Tiến độ

- [x] GĐ 0 — Khởi tạo dự án
- [x] GĐ 1 — Overlay window + click-through chọn lọc
- [x] GĐ 2 — Sprite & animation engine, đổi màu
- [x] GĐ 3 — Behavior AI + hiệu ứng
- [x] GĐ 4 — UI quản lý pet + tray
- [x] GĐ 5 — Tương tác chuột
- [ ] GĐ 6 — Nhiều pet + lưu cấu hình
- [ ] GĐ 7 — Test, tối ưu, đóng gói
