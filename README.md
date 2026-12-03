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

App không hiện trên taskbar — dùng **icon ở khay hệ thống** để ẩn/hiện thú cưng hoặc thoát.

## Kiến trúc

| Phần | File | Vai trò |
|---|---|---|
| Overlay window | `src-tauri/src/lib.rs` | Cửa sổ trong suốt, luôn trên cùng, phủ work area (chừa taskbar); tray menu |
| Cursor tracker | `src-tauri/src/lib.rs` | Thread Rust gửi vị trí chuột toàn cục (~60Hz) qua event `cursor-pos` |
| Click-through | `src/core/clickThrough.ts` | Hit-test pet; chỉ bắt chuột khi con trỏ nằm trên pet, còn lại click xuyên qua |
| Stage | `src/core/stage.ts` | Canvas toàn màn hình, xử lý DPI |
| Pets | `src/pets/` | Logic và hiển thị thú cưng |

## Tiến độ

- [x] GĐ 0 — Khởi tạo dự án
- [x] GĐ 1 — Overlay window + click-through chọn lọc
- [ ] GĐ 2 — Sprite & animation engine, đổi màu
- [ ] GĐ 3 — Behavior AI + hiệu ứng
- [ ] GĐ 4 — UI quản lý pet + tray
- [ ] GĐ 5 — Tương tác chuột
- [ ] GĐ 6 — Nhiều pet + lưu cấu hình
- [ ] GĐ 7 — Test, tối ưu, đóng gói
