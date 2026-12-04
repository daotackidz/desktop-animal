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

File cài đặt sau khi build nằm ở `src-tauri/target/release/bundle/`:
- `nsis/Desktop Animal_<version>_x64-setup.exe` (~1.4 MB, khuyên dùng)
- `msi/Desktop Animal_<version>_x64_en-US.msi` (~2 MB)

Chỉ một bản app chạy tại một thời điểm: mở app lần nữa sẽ mở cửa sổ Cài đặt của bản đang chạy.

App không hiện trên taskbar — dùng **icon ở khay hệ thống**: click trái mở cửa sổ **Cài đặt** (thêm/xóa pet, chọn loại, tên, màu, kích thước, tốc độ); click phải để **cho ăn**, **gọi thú cưng về**, ẩn/hiện thú cưng hoặc thoát.

## Tương tác

- **Click** vào pet: vuốt ve (pet ngồi, hiện tim; đánh thức pet đang ngủ)
- **Kéo** pet: nhấc lên kiểu túm gáy; **vung và thả** để ném
- **Double-click**: pet chạy theo con trỏ ~15 giây (double-click lần nữa để dừng)

Pet tự đi lại, ngồi, ngủ (cuộn tròn hoặc nằm nghiêng), vươn vai khi thức dậy, ăn vặt, chơi đồ chơi; rơi mạnh thì chóng mặt (sao quay quanh đầu), bị ném nhanh thì cuộn tròn lộn vòng. Chim và rồng thỉnh thoảng bay một vòng rồi đáp xuống.

Pet đứng và đi được trên **mép trên các cửa sổ** đang hiện (không tính cửa sổ maximize); đi tới đầu mép thì quay lại hoặc nhảy xuống, cửa sổ di chuyển hay đóng thì pet rơi theo. Pet còn **leo tường**: chạm mép màn hình hoặc cạnh bên của cửa sổ (chạm xuống gần chân) thì có thể leo lên; leo hết cạnh cửa sổ thì trèo lên mép trên và đi tiếp, đoạn cạnh bị che thì bám một lúc rồi nhảy xuống.

**Cho ăn** (menu khay, hoặc chạy `desktop-animal.exe --feed` khi app đang chạy): một chiếc bánh rơi xuống, các pet chạy tới giành, con đến trước được ăn. Hai pet gặp nhau thì chào nhau hoặc chơi đuổi bắt.

Có nhiều màn hình xếp cùng một hàng (cùng chiều cao vùng làm việc và tỉ lệ DPI) thì pet đi lại được qua tất cả; bố trí khác thì pet chỉ ở màn hình chính.

Overlay không chiếm focus, nên click vào pet không làm mất focus cửa sổ đang dùng.

## Công cụ sprite

`npm run sprites [kind...]` — kiểm tra dữ liệu sprite và xuất ảnh xem trước `previews/<kind>.png` (mỗi hàng một animation; nửa phải là bản đổi màu).
`node scripts/sprite-tool.ts --icon cat` rồi `npx tauri icon previews/icon.png` — tạo lại icon app từ sprite.

## Hiệu năng

Overlay chạy 30 bước/giây bằng `setTimeout` (không dùng `requestAnimationFrame`, vốn đánh thức renderer mỗi vsync) và chỉ vẽ lại khi hình trên màn hình thật sự đổi: pet bám lưới pixel của sprite nên đi chậm chỉ vẽ lại khi nhích đủ một ô, hiệu ứng chỉ vẽ lại khi hạt nhích đủ một ô hoặc mờ đi rõ. Chỉ xóa vùng quanh pet thay vì cả màn hình. Cửa sổ Cài đặt chỉ được tạo khi mở và bị hủy khi đóng.

Bản release, 1 pet, overlay phủ 2 màn hình 1920x1080: khoảng 4–7% của **một** nhân CPU (trước GĐ 12 là ~20%), ~220 MB bộ nhớ riêng (gần như toàn bộ là WebView2; GPU process là phần CPU lớn nhất còn lại).

## Kiến trúc

| Phần | File | Vai trò |
|---|---|---|
| Overlay window | `src-tauri/src/lib.rs` | Cửa sổ trong suốt, luôn trên cùng, không chiếm focus, phủ work area (chừa taskbar, tự khớp lại khi đổi độ phân giải); tray menu; cửa sổ Cài đặt tạo khi cần; single-instance; autostart |
| Cursor tracker | `src-tauri/src/lib.rs` | Thread Rust đọc vị trí chuột toàn cục (`GetCursorPos`, ~30Hz) và gửi qua event `cursor-pos` khi đổi |
| Click-through | `src/core/clickThrough.ts` | Hit-test pet; chỉ bắt chuột khi con trỏ nằm trên pet, còn lại click xuyên qua |
| Platforms | `src-tauri/src/lib.rs`, `src/core/platforms.ts` | Thread Rust liệt kê mép trên và cạnh bên các cửa sổ nhìn thấy (bỏ phần bị che), gửi qua event `platforms` / `walls`; `floorBelow()` tìm mặt đỡ dưới chân pet, `wallAhead()` tìm cạnh để leo |
| Stage | `src/core/stage.ts` | Canvas toàn màn hình, xử lý DPI |
| Sprites | `src/sprites/` | Định dạng pixel-art theo *role* (`types.ts`), đổi màu palette-swap (`palette.ts`), ghép frame từ các bộ phận (`compose.ts`), cache canvas, animator; dữ liệu 6 pet 48x40 trong `pets/` |
| Pets | `src/pets/` | `pet.ts`: vật lý (trọng lực, nảy, ném) + máy trạng thái hành vi; `interaction.ts`: click/kéo/double-click; `petManager.ts`: đồng bộ pet theo cấu hình |
| Hiệu ứng | `src/effects/` | Bụi khi chạy/tiếp đất, Zzz khi ngủ, tim khi vuốt ve / hai pet gặp nhau, sao khi chóng mặt |
| Cấu hình | `src/config.ts` | Danh sách pet lưu trong localStorage; cửa sổ cài đặt ghi, overlay đọc qua event `config-changed` |
| Cài đặt | `settings.html`, `src/settings/` | Cửa sổ quản lý pet |

## Tiến độ

- [x] GĐ 0 — Khởi tạo dự án
- [x] GĐ 1 — Overlay window + click-through chọn lọc
- [x] GĐ 2 — Sprite & animation engine, đổi màu
- [x] GĐ 3 — Behavior AI + hiệu ứng
- [x] GĐ 4 — UI quản lý pet + tray
- [x] GĐ 5 — Tương tác chuột
- [x] GĐ 6 — Nhiều pet + lưu cấu hình + khởi động cùng Windows
- [x] GĐ 7 — Test, tối ưu, đóng gói
- [x] GĐ 8 — Vẽ lại 6 pet (48x40), động tác mới, đi trên mép cửa sổ, bay
- [x] GĐ 9 — Content-Security-Policy
- [x] GĐ 10 — Đa màn hình
- [x] GĐ 11 — Cho ăn, đuổi bắt
- [x] GĐ 12 — Giảm CPU (~20% → 4–7% một nhân)
- [x] GĐ 13 — Leo tường; quản lý pet: thêm nhanh theo loại, xóa có hoàn tác, đổi loại giữ tên/màu, ẩn/hiện, gọi về, nhân bản

## Giới hạn hiện tại

- Đa màn hình chỉ gộp các màn hình cùng hàng, cùng chiều cao và tỉ lệ DPI.
