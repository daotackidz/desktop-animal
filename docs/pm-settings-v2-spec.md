# Spec: Cài đặt v2 (sửa bố cục sidebar)

Tác giả: Agent PM. Phạm vi: `src/settings/{ui.ts,main.ts,settings.css,preview.ts}`, `settings.html`. Không đổi `src/config.ts`, không đổi cửa sổ Rust (760x560, min 640x460).
Kế thừa `docs/pm-settings-spec.md` (thêm 1 click theo loại, hoàn tác xóa 1 bước/6 giây, ẩn/hiện từng con, gọi về, nhân bản, tối đa 12 pet, tự đánh số tên, đổi loại giữ tên/màu đã chỉnh). Spec này chỉ thay bố cục; mọi hành vi cũ giữ nguyên.

## 1. Lỗi cần sửa

- Sidebar 230px không cuộn, chứa brand + `.pet-list` (flex:1) + nút Thêm + ~16 điều khiển chung + autostart + toast. Khối chung chiếm hết chiều cao, `.pet-list` bị bóp về 0px: thêm pet xong không thấy trong danh sách.
- Popover chọn loại (12 loài, lưới 3 cột, mở lên trên nút Thêm) bị cắt mép trên cửa sổ.
- Nguyên nhân gốc: hai việc khác bản chất (quản lý pet, cài đặt toàn cục) tranh nhau một cột cao cố định.

## 2. Bố cục mới

Cửa sổ chia 2 trang trong cùng cửa sổ, chuyển bằng thanh tab ngang ở trên cùng (không thêm cửa sổ, không thêm thư viện):

```
+--------------------------------------------------------------+
| Desktop Animal        [ Thú cưng ] [ Cài đặt chung ]         |  <- header cố định, ~44px
+--------------------------------------------------------------+
| Trang "Thú cưng":                                            |
| +----------------+-----------------------------------------+ |
| | Thú cưng  3/12 | editor pet đang chọn (cuộn dọc riêng)   | |
| | [danh sách]    |                                         | |
| |  cuộn riêng    |                                         | |
| | [＋ Thêm]      |                                         | |
| +----------------+-----------------------------------------+ |
| toast (nổi, góc dưới trái, trên mọi trang)                   |
+--------------------------------------------------------------+
```

Quy tắc kích thước:
- Header cố định. Phần thân = `100vh - header`, `overflow: hidden`; mỗi vùng con tự `overflow-y: auto` (`min-height: 0` trên mọi flex cha). Không có cuộn ở cấp `html/body`.
- Trang Thú cưng: sidebar 200-230px gồm tiêu đề + đếm "n/12", `.pet-list` (flex:1, cuộn), nút Thêm (ghim đáy sidebar). `.pet-list` luôn cao tối thiểu 3 mục (>= 150px) ở 640x460.
- Trang Cài đặt chung: một cột, rộng tối đa ~560px, cuộn dọc, gồm các nhóm có tiêu đề (mục 5).
- Khởi động cùng Windows chuyển sang nhóm "Hệ thống"; không còn nằm ở sidebar.
- Tab đang mở không lưu giữa các lần mở cửa sổ; mặc định mở trang "Thú cưng".

## 3. Danh sách pet

- Luôn nhìn thấy khi ở trang Thú cưng; tự cuộn khi dài (12 mục).
- Pet vừa thêm (hoặc nhân bản, hoặc hoàn tác xóa) được chọn và `scrollIntoView({block:"nearest"})` ngay sau khi render.
- Mục chọn, nút ✕ (hover/được chọn), con mắt, nhãn "Đang ẩn": giữ như spec cũ.
- Danh sách trống: giữ lưới loại ở sidebar không còn đủ chỗ -> hiển thị lưới 12 loại ở vùng editor (xem mục 4), sidebar chỉ ghi "Chưa có thú cưng".

## 4. Luồng Thêm

1. Bấm "＋ Thêm thú cưng" (sidebar) -> vùng editor chuyển sang chế độ "Chọn loại": tiêu đề "Chọn một loài", lưới 12 ô (thumbnail idle + tên), nút "Hủy" (hoặc Esc). Không dùng popover, không có phần tử nào đặt ngoài vùng cuộn được.
2. Lưới tự co cột theo bề rộng: 4 cột khi vùng editor >= 460px, ngược lại 3 cột; vùng này cuộn dọc nếu thiếu cao (640x460 phải chọn được cả 12 loài, kể cả phải cuộn).
3. Bấm một ô -> tạo pet (mặc định loại đó, đặt tên theo luật đánh số), thêm cuối danh sách, chọn, cuộn tới, quay về editor, lưu ngay. Hủy/Esc/bấm lại một pet trong danh sách -> thoát chế độ chọn, không tạo gì.
4. Tiến trình 1 click theo loại giữ nguyên: 2 click tổng cộng (Thêm -> loài).
5. Đủ 12: nút Thêm disable + tooltip "Tối đa 12 thú cưng". Danh sách trống: vùng editor hiển thị thẳng lưới chọn loại (không cần bấm Thêm), không có nút Hủy.
6. Nếu đang ở trang Cài đặt chung mà người dùng muốn thêm: phải chuyển tab (không có nút Thêm ngoài trang Thú cưng).

## 5. Nhóm Cài đặt chung (giữ đủ mọi điều khiển hiện có trong `renderGeneral`)

| Nhóm | Điều khiển |
|---|---|
| Hành vi | Mức sôi động; Yên tĩnh; Nhịp ngày đêm; Tự ẩn khi toàn màn hình; Đói & nhớ chủ + tốc độ đói; Đi vệ sinh |
| Sự kiện | Sự kiện bất ngờ; Thời tiết; Sinh nhật (ô ngày) |
| Lời thoại | Nói chuyện + ngôn ngữ; Nhắc nghỉ; Câu nói Internet |
| Hệ thống | Khởi động cùng Windows |

- Mỗi nhóm: tiêu đề nhỏ + khung riêng, nhãn và mô tả giữ nguyên chữ hiện có.
- Điều khiển phụ thuộc (tốc độ đói chỉ hiện/enable khi bật Đói, ngôn ngữ khi bật Nói chuyện...) giữ đúng logic hiện có.
- Toggle/slider/select giữ cùng `id`/handler; không đổi khóa cấu hình, không đổi `STORAGE_KEY`.

## 6. Hiệu năng

- Preview canvas (editor) và thumbnail động trong danh sách chỉ vẽ khi nhìn thấy: ở trang Cài đặt chung, hoặc chế độ chọn loại, hoặc cửa sổ bị `document.hidden` -> hủy `requestAnimationFrame` (`rafId = 0`), không tick animation.
- Quay lại trang Thú cưng / cửa sổ hiện lại -> khởi động lại vòng rAF đúng 1 lần (không nhân đôi vòng lặp khi chuyển tab liên tục).
- Thumbnail trong lưới 12 loại chỉ vẽ khi lưới hiển thị; khi thoát chế độ chọn thì dừng.
- Không đổi tần suất lưu (debounce 150 ms) và event `config-changed`.

## 7. Ngoài phạm vi

Không thêm tính năng, không thêm thư viện, không đổi dữ liệu cấu hình, không đổi kích thước cửa sổ, không đổi khay, không phím tắt mới (P2 cũ vẫn để P2).

## 8. Tiêu chí nghiệm thu (tester)

Chạy mọi mục ở cả hai kích thước 640x460 (tối thiểu) và 760x560 (mặc định).

Bố cục:
- [ ] A1. Không có thanh cuộn ở cấp cửa sổ; không phần tử nào bị cắt ở mép cửa sổ (kể cả nút Thêm, toast, header).
- [ ] A2. Với 1 pet: danh sách thấy mục đó, nút Thêm thấy rõ không cần cuộn.
- [ ] A3. Với 12 pet: danh sách cuộn riêng, nút Thêm vẫn ghim thấy được; mục thứ 12 cuộn tới được.
- [ ] A4. `.pet-list` cao >= 150px ở 640x460 (đo bằng DevTools), không bao giờ 0px, ở cả hai trang.
- [ ] A5. Trang Cài đặt chung: thấy đủ 4 nhóm, cuộn tới được toggle cuối cùng (Khởi động cùng Windows); 100% điều khiển cũ có mặt (đối chiếu danh sách mục 5).

Thêm / xóa / hoàn tác:
- [ ] B1. Từ 0 pet: lưới 12 loại hiện thẳng ở vùng editor; bấm 1 loài -> pet xuất hiện trong danh sách, được chọn.
- [ ] B2. Từ N pet (N<12): Thêm -> chọn loài = đúng 2 click; pet mới ở cuối danh sách, được chọn, nằm trong vùng nhìn thấy (kể cả khi N=11, danh sách đang cuộn).
- [ ] B3. Lưới loại thấy đủ 12 loài ở cả hai kích thước (cuộn được nếu cần), không bị cắt cứng; Esc/Hủy thoát và số pet không đổi.
- [ ] B4. N=12: nút Thêm disable, tooltip "Tối đa 12 thú cưng"; đếm "12/12".
- [ ] B5. Xóa một pet: toast hiện trong vùng nhìn thấy; Hoàn tác trong 6 giây khôi phục đúng cấu hình và vị trí, pet được chọn và cuộn tới. Sau 6 giây toast mất.
- [ ] B6. Đặt tên trùng loại: "Mèo", "Mèo 2", "Mèo 3" như spec cũ.
- [ ] B7. Ẩn/hiện, Gọi về, Nhân bản vẫn hoạt động (hồi quy spec cũ P0-4, P1-1, P1-2).

Chuyển tab / lưu:
- [ ] C1. Chuyển qua lại Thú cưng <-> Cài đặt chung 20 lần: pet đang chọn giữ nguyên, không lỗi console, không mất cấu hình.
- [ ] C2. Đổi một toggle ở Cài đặt chung rồi chuyển tab, đóng cửa sổ, mở lại: giá trị được giữ (kiểm tra `localStorage` `desktop-animal.config.v1`) và overlay phản ứng ngay (event `config-changed`).
- [ ] C3. Sửa tên/màu pet rồi chuyển tab trong < 150 ms: thay đổi vẫn được lưu (không mất do debounce).
- [ ] C4. JSON cấu hình sau khi chỉ đổi bố cục (không thao tác) giống hệt trước.

Hiệu năng:
- [ ] D1. Ở trang Cài đặt chung: không còn callback rAF của preview (Performance panel: không frame vẽ canvas; hoặc log `rafId === 0`).
- [ ] D2. Thu nhỏ/che cửa sổ (`document.hidden`): rAF dừng; hiện lại: chạy lại, preview animate bình thường.
- [ ] D3. Chuyển tab 20 lần liên tục: số vòng rAF đồng thời = 1 (không tăng tốc animation).
- [ ] D4. Với 12 pet ở trang Thú cưng: CPU cửa sổ Cài đặt không cao hơn bản hiện tại (so sánh Task Manager, sai lệch <= 10%).

## 9. Câu hỏi mở

1. Tab ngang ở header (đề xuất) hay tab dọc trên sidebar? Đề xuất header vì sidebar vốn đã hẹp (200-230px) ở 640px.
2. Có nhớ tab cuối dùng giữa các lần mở cửa sổ không? Spec đang chọn: không (luôn mở trang Thú cưng).
3. Danh sách trống: giữ mô tả ở mục 4.5 (lưới ở vùng editor) có ổn không, hay giữ lưới nhỏ ở sidebar như spec cũ?
4. Lưới 12 loại trên 640x460 có thể cần cuộn (3 cột x 4 hàng). Chấp nhận, hay thu nhỏ thumbnail để vừa không cuộn?
