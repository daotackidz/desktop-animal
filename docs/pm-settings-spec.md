# Spec: cửa sổ "Quản lý thú cưng" (Cài đặt)

Tác giả: Agent PM. Phạm vi: `settings.html`, `src/settings/*`, `src/config.ts`, tray trong `src-tauri/src/lib.rs`.

## 1. Hiện trạng

Luồng hiện có:
- Mở: click trái icon khay hoặc menu khay "Cài đặt…" (cửa sổ 760x560, tạo khi mở, hủy khi đóng).
- Sidebar: danh sách pet (thumbnail động, tên, loại, nút ✕), nút "＋ Thêm thú cưng", toggle khởi động cùng Windows.
- Editor (pet đang chọn): preview lớn, lưới chọn Loại, Tên, Màu chính/phụ (picker + 8 mẫu + "Mặc định"), Kích thước 1–4×, Tốc độ 0.5–2×.
- Mọi thay đổi tự lưu (debounce 150 ms) và overlay cập nhật ngay qua `config-changed`.
- Khay (click phải): Cài đặt…, Cho ăn, Ẩn / Hiện thú cưng (ẩn cả overlay), Thoát.

Điểm khó dùng:
1. "Thêm" chọn loại theo vòng (`số pet % 6`), người dùng không đoán được sẽ ra con gì, phải thêm rồi đổi loại: 2–3 thao tác thay vì 1.
2. Nút ✕ luôn hiện, nằm sát mục, xóa ngay, không xác nhận, không hoàn tác. Bấm nhầm là mất tên và màu đã chỉnh.
3. Đổi loại thì màu luôn bị reset về màu mặc định của loại mới, mất màu đã chỉnh.
4. Thêm nhiều con cùng loại thì tên trùng ("Mèo", "Mèo"), khó phân biệt trong danh sách.
5. Chỉ ẩn/hiện được toàn bộ (qua khay). Muốn tạm cất một con thì phải xóa nó và mất cấu hình.
6. Không biết con nào trên màn hình ứng với mục nào trong danh sách. Pet có thể kẹt ở màn hình phụ hoặc trên mép cửa sổ khó với tới, và không có cách gọi về.
7. Không có cách tạo nhanh một con giống con đang có (cùng màu, kích thước).
8. Khi danh sách trống chỉ có dòng "Chưa có thú cưng nào.", không gợi ý cách thêm nhanh.

## 2. Mục tiêu

- Thêm đúng con mình muốn bằng 1 click.
- Không thể mất cấu hình pet do bấm nhầm.
- Quản lý từng con (ẩn, gọi về) mà không ảnh hưởng con khác.
- Giữ cửa sổ một màn hình, không thêm trang/tab mới, không thêm thư viện.

## 3. Cân nhắc từng đề xuất

| Đề xuất | Quyết định | Lý do |
|---|---|---|
| Thêm nhanh theo loại 1 click | **P0** | Sửa điểm khó dùng #1, thao tác thường gặp nhất. |
| Hoàn tác khi xóa | **P0** | Sửa #2. Toast "Hoàn tác" nhanh hơn hộp xác nhận (không chặn luồng). |
| Đổi loại giữ tên và màu | **P0** | Sửa #3. Chỉ đổi hành vi một hàm, chi phí thấp. |
| Ẩn/hiện từng con | **P0** | Sửa #5. Thay cho việc xóa rồi tạo lại. |
| Tên tự đánh số khi trùng loại | **P0** | Sửa #4, chi phí rất thấp. Không chặn trùng tên do người dùng tự gõ. |
| Gọi pet về | **P1** | Sửa #6, cần thêm 1 event sang overlay. Có ích nhưng không chặn việc dùng hằng ngày. |
| Nhân bản | **P1** | Sửa #7, rẻ (copy cấu hình). Nhu cầu ít hơn thêm nhanh. |
| Phím tắt (Delete, Ctrl+Z, Ctrl+D) | **P2** | Tiện cho người dùng thạo, không bắt buộc. |
| Đổi thứ tự | **Bỏ** | Thứ tự không ảnh hưởng gì trên màn hình (pet đi lung tung), chỉ là thứ tự danh sách. Kéo-thả tốn code mà lợi ích gần như không có. |
| Mục khay "Gọi thú cưng về" | **P1** | Dùng khi pet kẹt mà không muốn mở Cài đặt. |
| Mục khay thêm pet / chọn từng pet | **Bỏ** | Menu khay dài, trùng chức năng với cửa sổ Cài đặt. |

## 4. Tính năng

### P0-1. Thêm nhanh theo loại

Luồng:
1. Người dùng bấm "＋ Thêm thú cưng" ở cuối danh sách.
2. Hiện popover ngay trên nút gồm 6 ô loại (thumbnail idle + tên), cùng kiểu với lưới Loại trong editor.
3. Bấm một ô → tạo pet loại đó (màu, kích thước, tốc độ mặc định), thêm vào cuối danh sách, tự chọn nó, đóng popover, lưu ngay. Pet rơi xuống màn hình như hiện tại.
4. Esc hoặc click ra ngoài → đóng popover, không tạo gì.

Tên mặc định: tên loại; nếu đã có pet trùng tên đó thì thêm số nhỏ nhất chưa dùng: "Mèo", "Mèo 2", "Mèo 3".

Trạng thái UI:
- Đủ `LIMITS.maxPets` (12): nút Thêm bị disable, tooltip "Tối đa 12 thú cưng". Hiện số đếm "n/12" cạnh tiêu đề "Thú cưng".
- Danh sách trống: thay dòng "Chưa có thú cưng nào." bằng chính lưới 6 loại (không cần popover) kèm chữ "Chọn một con để bắt đầu".

Tiêu chí chấp nhận:
- [ ] Từ lúc mở cửa sổ, thêm một con Rồng mất đúng 2 click (Thêm → Rồng), con mới là Rồng và được chọn.
- [ ] Thêm 3 Mèo khi đã có "Mèo" → tên "Mèo 2", "Mèo 3", "Mèo 4". Xóa "Mèo 2" rồi thêm Mèo → "Mèo 2".
- [ ] Ở 12 pet, nút Thêm disable; popover không mở được.
- [ ] Esc đóng popover, số pet không đổi.
- [ ] Danh sách trống hiển thị lưới loại; bấm một loại tạo pet ngay.

### P0-2. Xóa có hoàn tác

Luồng:
1. Nút ✕ chỉ hiện khi hover hoặc khi mục đang được chọn (giảm bấm nhầm).
2. Bấm ✕ → pet bị xóa ngay khỏi danh sách và màn hình, lưu ngay (như hiện tại).
3. Hiện toast ở đáy sidebar: "Đã xóa *Tên* · **Hoàn tác**", tự ẩn sau 6 giây.
4. Bấm Hoàn tác → khôi phục đúng cấu hình (cùng `id`, tên, màu, kích thước, tốc độ, trạng thái ẩn) vào đúng vị trí cũ trong danh sách, chọn lại nó, lưu ngay.

Trường hợp biên:
- Xóa liên tiếp nhiều con: toast chỉ giữ lần xóa gần nhất (một bước hoàn tác). Đơn giản, đủ cho bấm nhầm.
- Xóa con cuối cùng: cho phép. Danh sách trống hiển thị lưới loại (P0-1). Overlay không còn pet. Hoàn tác vẫn dùng được.
- Đóng cửa sổ khi toast đang hiện: việc xóa đã lưu, mất khả năng hoàn tác (không lưu lịch sử xóa).
- Hoàn tác khi đã thêm đủ 12 sau khi xóa: không thể xảy ra quá giới hạn vì xóa xong mới thêm được 1; nếu danh sách đã đủ 12 thì nút Hoàn tác disable kèm tooltip.
- Pet hoàn tác xuất hiện lại bằng cách rơi từ trên xuống (vị trí cũ trên màn hình không giữ).

Tiêu chí chấp nhận:
- [ ] Không có mục nào hiện ✕ khi không hover và không được chọn.
- [ ] Xóa rồi Hoàn tác trong 6 giây: cấu hình giống hệt trước khi xóa (so sánh JSON trong localStorage, trừ thứ tự nếu không đổi thì giống cả thứ tự).
- [ ] Sau 6 giây toast biến mất, không còn cách hoàn tác.
- [ ] Xóa A rồi xóa B: Hoàn tác chỉ khôi phục B.

### P0-3. Đổi loại giữ tên và màu

Luồng: bấm một ô trong lưới Loại của editor (như hiện tại).

Quy tắc (áp dụng riêng cho tên và cho từng màu):
- Nếu giá trị đang là mặc định của loại cũ → đổi sang mặc định của loại mới.
- Nếu người dùng đã chỉnh (khác mặc định) → giữ nguyên.
- Tên dạng tự đánh số ("Mèo 2") tính là mặc định → thành "Chó 2" theo luật đánh số của P0-1.
- Kích thước, tốc độ, trạng thái ẩn, `id` giữ nguyên.

Tiêu chí chấp nhận:
- [ ] Pet "Mèo" màu mặc định đổi sang Chó → tên "Chó", màu mặc định của Chó.
- [ ] Pet tên "Mướp" màu chính #ff0000 đổi sang Chó → tên "Mướp", màu chính #ff0000, màu phụ (chưa chỉnh) = mặc định của Chó.
- [ ] Đổi loại không làm pet trên màn hình biến mất rồi rơi lại (giữ vị trí, vì `id` không đổi).
- [ ] Nút "Mặc định" trong mục Màu vẫn đưa màu về mặc định của loại hiện tại.

### P0-4. Ẩn/hiện từng con

Luồng:
1. Mỗi mục trong danh sách có nút con mắt (luôn hiện, cạnh ✕).
2. Bấm → pet biến mất khỏi màn hình (không ăn, không chơi đuổi bắt), mục trong danh sách mờ đi kèm chữ nhỏ "Đang ẩn". Lưu ngay.
3. Bấm lại → pet rơi xuống màn hình ở vị trí ngẫu nhiên như pet mới.
4. Pet ẩn vẫn chọn và chỉnh sửa được trong editor.

Trường hợp biên:
- Ẩn tất cả: overlay trống, không có thông báo gì thêm (khác "Ẩn / Hiện thú cưng" ở khay là ẩn cả overlay; hai cơ chế độc lập).
- Pet ẩn vẫn tính vào giới hạn 12.
- Cho ăn khi mọi pet đều ẩn: bánh rơi, không ai ăn (hành vi hiện có khi 0 pet).

Tiêu chí chấp nhận:
- [ ] Ẩn 1 trong 3 pet → màn hình còn 2 con; khởi động lại app vẫn còn 2 con.
- [ ] Mục bị ẩn hiển thị mờ và có nhãn "Đang ẩn".
- [ ] Cấu hình cũ (không có trường ẩn) mở lên: mọi pet đều hiện.

### P1-1. Gọi pet về

Luồng:
- Trong editor, cạnh preview có nút "Gọi về": pet đó rơi từ mép trên xuống giữa màn hình chính rồi ngồi (hành vi rơi hiện có). Đồng thời giúp người dùng nhận ra con nào là con nào.
- Menu khay thêm mục "Gọi thú cưng về" (sau "Cho ăn"): mọi pet đang hiện cùng rơi về quanh giữa màn hình chính (rải cách nhau một khoảng để không chồng lên nhau).

Trường hợp biên:
- Pet đang ẩn: nút "Gọi về" disable, tooltip "Pet đang ẩn".
- Overlay đang bị ẩn bằng khay: gọi về đồng thời hiện overlay lại (người dùng bấm gọi về là muốn thấy pet).
- Pet đang bị kéo bằng chuột: bỏ qua lệnh gọi với con đó.

Tiêu chí chấp nhận:
- [ ] Bấm "Gọi về" → trong ~2 giây pet nằm trên sàn, tâm cách giữa màn hình chính không quá 1 chiều rộng pet.
- [ ] Mục khay gọi về đủ mọi pet đang hiện, kể cả pet trên màn hình phụ.
- [ ] Khi overlay đang ẩn, gọi về làm overlay hiện lại.

### P1-2. Nhân bản

Luồng: trong editor có nút "Nhân bản" → tạo pet mới cùng loại, màu, kích thước, tốc độ; `id` mới; tên theo luật đánh số dựa trên tên gốc ("Mướp" → "Mướp 2"); chèn ngay sau pet gốc; chọn pet mới; luôn ở trạng thái hiện.

Trường hợp biên: đủ 12 → nút disable, tooltip như nút Thêm.

Tiêu chí chấp nhận:
- [ ] Nhân bản "Mướp" → có "Mướp 2" ngay dưới, cùng màu/kích thước/tốc độ, chỉnh "Mướp 2" không làm đổi "Mướp".
- [ ] Ở 12 pet nút Nhân bản disable.

### P2-1. Phím tắt trong cửa sổ Cài đặt

- Delete: xóa pet đang chọn (khi focus không nằm trong ô nhập).
- Ctrl+Z: hoàn tác lần xóa gần nhất (khi toast còn hiện).
- Ctrl+D: nhân bản pet đang chọn.
- ↑/↓ trên danh sách: chuyển pet được chọn.

Tiêu chí: mỗi phím làm đúng hành vi của nút tương ứng; gõ Delete trong ô Tên chỉ xóa ký tự.

## 5. Quy tắc chung

- Trùng tên: cho phép (không chặn khi người dùng tự gõ). Chỉ tự đánh số khi app tự đặt tên.
- Tên rỗng: danh sách hiển thị tên loại (như hiện tại); không bắt buộc nhập.
- Tên bị cắt khoảng trắng đầu/cuối khi lưu; tối đa 40 ký tự (như hiện tại).
- Mọi thao tác tự lưu, không có nút "Lưu".

## 6. Wireframe

```
+------------------------------------------------------------------------+
| Desktop Animal — Cài đặt                                         _ □ x |
+-----------------------+------------------------------------------------+
| Thú cưng       3/12   |            +----------------------+            |
| Desktop Animal        |            |   (preview động)     |            |
|                       |            +----------------------+            |
| [img] Mướp      (o) x |         [ Gọi về ]  [ Nhân bản ]               |
|       Mèo             |  +- Loại ------------------------------------+ |
| [img] Chó        (o)  |  | [Mèo*] [Chó] [Chim] [Thỏ] [Hamster] [Rồng] | |
|       Chó             |  +-------------------------------------------+ |
| [img] Rồng       (-)  |  +- Thông tin -------------------------------+ |
|  mờ   Rồng · Đang ẩn  |  | Tên  [Mướp_____________________]          | |
|                       |  +-------------------------------------------+ |
| [ ＋ Thêm thú cưng ]  |  +- Màu sắc ---------------------------------+ |
|   +---------------+   |  | Màu chính [■] ■■■■■■■■                    | |
|   |Mèo Chó Chim   |<-popover khi bấm Thêm                          | |
|   |Thỏ Hams Rồng  |   |  | Màu phụ   [■] ■■■■■■■■      [Mặc định]   | |
|   +---------------+   |  +-------------------------------------------+ |
|                       |  +- Hiển thị & chuyển động ------------------+ |
| [x] Khởi động cùng Win|  | Kích thước ===o== 2×   Tốc độ ==o==== 1.0× | |
|                       |  +-------------------------------------------+ |
| Đã xóa Bông · Hoàn tác|  <- toast 6 giây                               |
+-----------------------+------------------------------------------------+
(o) = đang hiện, (-) = đang ẩn, x = xóa (chỉ hiện khi hover/được chọn)
```

Danh sách trống:
```
| Thú cưng       0/12   |                                                |
| Chọn một con để       |   Chọn một thú cưng để chỉnh sửa,              |
| bắt đầu:              |   hoặc thêm thú cưng mới.                      |
| [Mèo] [Chó] [Chim]    |                                                |
| [Thỏ] [Hams] [Rồng]   |                                                |
```

Menu khay (click phải):
```
Cài đặt…
Cho ăn
Gọi thú cưng về        <- mới (P1)
Ẩn / Hiện thú cưng
Thoát
```

## 7. Dữ liệu cấu hình

`PetConfig` thêm một trường:

```ts
/** Pet vẫn được lưu nhưng không hiện trên màn hình. */
hidden: boolean;
```

- Giữ nguyên `STORAGE_KEY = "desktop-animal.config.v1"`, không cần migrate.
- `sanitizeConfig`: `hidden: p.hidden === true` → cấu hình cũ không có trường này thì mọi pet hiện.
- `newPetConfig`: `hidden: false`.
- Overlay (`PetManager.sync`) chỉ tạo `Pet` cho các mục `!hidden`.
- Hạ phiên bản app: bản cũ bỏ qua trường `hidden` (sanitize không chép) → pet ẩn sẽ hiện lại; chấp nhận được.

Event mới (không lưu vào cấu hình): `summon` gửi tới overlay, payload `{ id: string | null }` (`null` = tất cả pet đang hiện). Phát từ cửa sổ Cài đặt (nút Gọi về) và từ Rust (mục khay).

Trạng thái hoàn tác chỉ nằm trong bộ nhớ cửa sổ Cài đặt, không lưu.

## 8. Câu hỏi mở

1. Có cho xóa con cuối cùng không? Spec đang cho phép (overlay trống, có Hoàn tác). Phương án khác: chặn xóa khi còn 1 con.
2. Đổi loại: giữ màu đã chỉnh có thể cho kết quả xấu với loại mới (ví dụ màu lông mèo trên rồng). Người dùng có muốn luôn giữ màu, hay giữ theo quy tắc "đã chỉnh thì giữ" như spec?
3. Thời gian toast hoàn tác: 6 giây có đủ không?
4. "Gọi thú cưng về" ở khay có cần không, hay chỉ nút trong Cài đặt là đủ?
5. Ẩn từng con: khi hiện lại, pet rơi ở vị trí ngẫu nhiên. Có cần rơi ở giữa màn hình (như Gọi về) để dễ thấy không?
6. Giới hạn 12 pet có giữ nguyên không (ảnh hưởng CPU, xem README mục Hiệu năng)?
