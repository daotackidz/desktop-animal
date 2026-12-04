# Spec: chức năng mới (sau GĐ 14)

Tác giả: Agent PM. Phạm vi: overlay (`src/main.ts`, `src/pets/*`, `src/effects/*`), cửa sổ Cài đặt (`src/settings/*`), khay và thread Rust (`src-tauri/src/lib.rs`).

Ký hiệu ước lượng: **Độ khó** S (≤ 1 ngày) / M (2–3 ngày) / L (≥ 1 tuần). **CPU**: S = không đổi hoặc giảm, M = tăng nhẹ (< 0,5% một nhân), L = tăng rõ (cần đo, chỉ làm khi có cách giảm bù).

## 1. Hiện trạng liên quan

- Khay (click phải): Cài đặt…, Cho ăn, Gọi thú cưng về, Ẩn / Hiện thú cưng, Thoát. Không có phím tắt.
- Cửa sổ Cài đặt có "Gọi về", "Nhân bản", ẩn từng con; không có "Cho ăn".
- Overlay luôn chạy 30 bước/giây kể cả khi người dùng đang chơi game hay xem video toàn màn hình; nút Ẩn chỉ `hide()` cửa sổ.
- Leo cạnh cửa sổ chỉ xảy ra khi đáy cạnh nằm gần chân pet (`wallAhead()`: `w.bottom >= feetY - petHeight/2`). Cửa sổ "lơ lửng" (không xuống sát taskbar) gần như không leo được.
- Click phải lên pet hiện không làm gì. Không có cách biết con nào trên màn hình là con nào trong danh sách.

## 2. Tổng hợp ưu tiên

| # | Chức năng | Ưu tiên | Độ khó | CPU |
|---|---|---|---|---|
| F1 | Phím tắt toàn hệ thống | P0 | S | S |
| F2 | Nút "Cho ăn" trong Cài đặt | P0 | S | S |
| F3 | Nhảy lên cửa sổ lơ lửng | P0 | M | S |
| F4 | Tự ẩn khi có ứng dụng toàn màn hình | P0 | M | S (giảm) |
| F5 | Menu chuột phải trên pet | P1 | M | S |
| F6 | Hiện tên khi rê chuột + "Tìm" trong Cài đặt | P1 | S | S |
| F7 | Chế độ yên tĩnh (pet ít đi lại) | P1 | S | S (giảm) |
| F8 | Thả quả bóng | P2 | M | M |
| F9 | Nhịp ngày đêm | P2 | S | S |
| F10 | Pet đói và nhớ chủ (nhu cầu nhẹ) | P2 | M | S |

Không làm (đã cân nhắc): phản ứng khi gõ phím (cần hook bàn phím toàn cục, nhạy cảm quyền riêng tư); tải pet/skin từ mạng (vi phạm CSP, không gọi mạng); phụ kiện quần áo (cần vẽ thêm nhiều frame cho 6 loài, để sau khi có nhu cầu); âm thanh (dễ gây phiền ở văn phòng, chưa có yêu cầu).

## 3. Chi tiết

### F1. Phím tắt toàn hệ thống — P0, độ khó S, CPU S

Mục tiêu: ẩn pet ngay khi cần (họp, chia sẻ màn hình), gọi về / cho ăn mà không phải tìm icon khay.

Phím mặc định (xem Câu hỏi mở Q1):
- `Ctrl+Alt+H`: Ẩn / Hiện thú cưng (cùng hành vi mục khay).
- `Ctrl+Alt+G`: Gọi thú cưng về.
- `Ctrl+Alt+F`: Cho ăn.

Luồng: người dùng bấm tổ hợp ở bất kỳ ứng dụng nào → hành động xảy ra ngay, không cần focus app. Mục khay hiện kèm phím tắt ("Ẩn / Hiện thú cưng   Ctrl+Alt+H").

Quy tắc:
- Dùng plugin chính thức `tauri-plugin-global-shortcut` (chạy trong tiến trình, không gọi mạng). Đăng ký khi khởi động, hủy khi thoát.
- Cài đặt có mục "Phím tắt" với 1 công tắc bật/tắt chung (mặc định bật). Không cho đổi tổ hợp ở bản này (giữ đơn giản).
- Gọi về / Cho ăn khi overlay đang ẩn: hiện overlay trước rồi mới làm (giống `show_overlay_on_summon`).

Trường hợp biên:
- Tổ hợp đã bị app khác chiếm: bỏ qua tổ hợp đó, không báo lỗi chặn; trong Cài đặt hiện dòng nhỏ "Ctrl+Alt+H đang bị ứng dụng khác dùng".
- Bấm giữ (lặp phím): chỉ xử lý sự kiện nhấn, bỏ lặp; Ẩn/Hiện không nhấp nháy.
- Đang kéo pet mà bấm Ẩn: thả pet (hủy kéo) rồi ẩn.

Tiêu chí nghiệm thu:
- [ ] Focus ở Notepad, bấm `Ctrl+Alt+H` → pet biến mất; bấm lại → hiện lại ở chỗ cũ.
- [ ] Overlay đang ẩn, bấm `Ctrl+Alt+G` → overlay hiện và pet rơi xuống cạnh con trỏ.
- [ ] Tắt công tắc "Phím tắt" → 3 tổ hợp không còn tác dụng, app khác dùng được chúng.
- [ ] Giữ `Ctrl+Alt+H` 2 giây → chỉ đổi trạng thái 1 lần.
- [ ] CPU lúc rảnh không đổi so với trước (đo 60 giây, 1 pet).

### F2. Nút "Cho ăn" trong Cài đặt — P0, độ khó S, CPU S

Mục tiêu: người mở Cài đặt chơi với pet không phải quay lại khay.

Luồng: ở đầu sidebar (cạnh tiêu đề "Thú cưng n/12") có nút "🍪 Cho ăn" → phát sự kiện `feed` như mục khay. Bánh rơi ở phía màn hình không bị cửa sổ Cài đặt che (dùng lại cơ chế `avoid` của Gọi về).

Quy tắc:
- Cho ăn chung mọi pet đang hiện (giống khay), không theo từng con.
- Bánh đang rơi / chưa ăn hết mà bấm tiếp: thay bánh cũ bằng bánh mới (giữ hành vi `feed()` hiện tại).

Trường hợp biên:
- Không có pet nào đang hiện (tất cả ẩn hoặc danh sách trống): nút disable, tooltip "Không có thú cưng nào đang hiện".
- Overlay đang ẩn qua khay: hiện overlay rồi thả bánh.

Tiêu chí nghiệm thu:
- [ ] Bấm "Cho ăn" → bánh rơi, các pet chạy tới, con đến trước ăn; bánh không rơi sau cửa sổ Cài đặt.
- [ ] Ẩn hết pet → nút disable.

### F3. Nhảy lên cửa sổ lơ lửng — P0, độ khó M, CPU S

Mục tiêu: pet dưới đất lên được cửa sổ nhỏ hoặc cửa sổ không kéo xuống sát taskbar, giống con vật thật nhảy lên bàn.

Luồng (tự động, người dùng chỉ nhìn):
1. Pet đi dưới đất, đi ngang qua dưới một cửa sổ có mép trên nhìn thấy.
2. Nếu mép trên cách chân ≤ **tầm nhảy** → pet có thể dừng, ngồi xổm 0,3 giây, nhảy lên đứng trên mép.
3. Nếu mép trên quá cao nhưng **đáy cạnh bên** cách chân ≤ tầm nhảy → pet nhảy bám vào cạnh bên rồi leo tiếp như leo tường hiện có.

Quy tắc:
- Tầm nhảy = 2,5 × chiều cao pet (theo cỡ 1–4×), chim và rồng = không giới hạn (bay lên).
- Xác suất thử nhảy khi đi qua mỗi cửa sổ: 30% (tránh pet nhảy liên tục). Sau khi nhảy, 20 giây không thử lại.
- Chỉ áp dụng khi pet ở trạng thái đi/chạy tự do; không áp dụng khi đang chạy theo con trỏ, đang giành bánh, đang đuổi bắt.
- Dùng dữ liệu `platforms`/`walls` đã có; không thêm quét cửa sổ mới, không tăng tần số quét.
- Animation nhảy: dùng frame có sẵn (ngồi → chạy/rơi); không cần vẽ thêm. Nếu muốn frame "nhún nhảy" riêng thì vẽ mới, tự làm.

Trường hợp biên:
- Cửa sổ di chuyển / đóng giữa lúc nhảy: pet rơi bình thường (giống đứng trên mép hiện nay).
- Mép trên bị cửa sổ khác che một phần: chỉ nhảy lên đoạn nhìn thấy, điểm đáp phải nằm trọn trong đoạn đó.
- Cửa sổ maximize: không phải mặt đỡ, không nhảy.
- Mép trên vượt khỏi đỉnh màn hình: không nhảy.

Tiêu chí nghiệm thu:
- [ ] Đặt một cửa sổ cao 300px, đáy cách taskbar 100px; 1 mèo cỡ 1×; trong 5 phút pet lên được mép trên ít nhất 1 lần.
- [ ] Cửa sổ có đáy cao hơn tầm nhảy và mép trên cũng cao hơn → pet không bao giờ lên được (trừ chim/rồng).
- [ ] Đang chạy theo con trỏ, pet không tự nhảy lên cửa sổ.
- [ ] CPU 1 pet không đổi quá 0,3% so với trước (đo 60 giây).

### F4. Tự ẩn khi có ứng dụng toàn màn hình — P0, độ khó M, CPU S (giảm)

Mục tiêu: pet không đè lên game, video, trình chiếu; máy không tốn CPU vẽ pet khi không ai nhìn.

Luồng: người dùng mở video toàn màn hình / game / PowerPoint trình chiếu → pet trên màn hình đó biến mất. Thoát toàn màn hình → pet hiện lại ở đúng chỗ cũ, không rơi lại.

Quy tắc:
- Thread quét cửa sổ hiện có (Rust) kiểm thêm: cửa sổ foreground phủ kín toàn bộ một màn hình (không chỉ work area) và không phải desktop/explorer shell → coi là toàn màn hình.
- Khi có toàn màn hình trên màn hình chứa overlay: ẩn overlay và **dừng vòng lặp vẽ** (không chạy 30 bước/giây). Khi hết thì hiện lại và chạy tiếp, dt bị chặn như hiện tại nên pet không "nhảy cóc".
- Đa màn hình: bản đầu ẩn cả overlay nếu bất kỳ màn hình nào có ứng dụng toàn màn hình (đơn giản; xem Q3).
- Có công tắc trong Cài đặt "Tự ẩn khi xem toàn màn hình" (mặc định bật).
- Trạng thái ẩn do người dùng (khay/phím tắt) ưu tiên hơn: người dùng đã ẩn thì thoát toàn màn hình không tự hiện lại.

Trường hợp biên:
- Cửa sổ maximize thường (vẫn thấy taskbar): không tính là toàn màn hình.
- Alt+Tab ra khỏi game nhưng game vẫn mở: foreground đổi → pet hiện lại.
- Đang cho ăn khi bị ẩn: bánh giữ nguyên, tiếp tục khi hiện lại.

Tiêu chí nghiệm thu:
- [ ] Mở video YouTube toàn màn hình trong trình duyệt → pet biến mất trong ≤ 1 giây; thoát → hiện lại đúng vị trí.
- [ ] Khi đang ẩn do toàn màn hình, CPU của app ≤ 1% một nhân.
- [ ] Maximize Notepad → pet vẫn hiện.
- [ ] Tắt công tắc → pet vẫn hiện trên video toàn màn hình.
- [ ] Đã ẩn bằng khay, mở rồi thoát toàn màn hình → pet vẫn ẩn.

### F5. Menu chuột phải trên pet — P1, độ khó M, CPU S

Mục tiêu: thao tác với đúng con đang nhìn thấy, không phải mở Cài đặt rồi tìm trong danh sách.

Luồng: click phải lên pet → menu nhỏ (menu gốc của hệ điều hành qua Tauri, không vẽ HTML trên overlay):
- Tên pet (dòng tiêu đề, không bấm được)
- Cho ăn (chỉ con này: bánh rơi ngay trước mặt nó, con khác không giành)
- Đi ngủ / Thức dậy
- Chạy theo chuột
- Ẩn con này
- Cài đặt con này… (mở Cài đặt, chọn sẵn pet đó)

Quy tắc:
- Click phải chỉ bắt khi con trỏ nằm trên pet (dùng hit-test hiện có); ngoài pet vẫn click xuyên qua.
- Mở menu không lấy focus khỏi app đang dùng lâu hơn thời gian menu hiện.
- Pet đứng yên (ngồi) trong lúc menu mở.

Trường hợp biên:
- Pet đang bị kéo / đang rơi: không mở menu.
- Pet bị xóa trong Cài đặt khi menu đang mở: chọn mục nào cũng không làm gì.
- Hai pet chồng nhau: menu thuộc con trên cùng (giống `petAt()`).

Tiêu chí nghiệm thu:
- [ ] Click phải lên pet → menu hiện đúng tên pet; click phải ra ngoài pet → app bên dưới nhận click phải.
- [ ] "Cài đặt con này…" → cửa sổ Cài đặt mở, pet đó đang được chọn.
- [ ] "Ẩn con này" → con đó biến mất, trong Cài đặt nó ở trạng thái ẩn.
- [ ] "Cho ăn" ở 1 con khi có 3 con → chỉ con đó chạy tới ăn.

### F6. Hiện tên khi rê chuột + "Tìm" trong Cài đặt — P1, độ khó S, CPU S

Mục tiêu: biết con nào là con nào.

Luồng:
- Rê chuột lên pet 0,6 giây → tên pet hiện trong nhãn nhỏ trên đầu; rời chuột → nhãn tắt sau 1 giây.
- Trong Cài đặt, rê chuột lên một mục trong danh sách → pet tương ứng trên màn hình nhảy nhẹ một cái và hiện tên 2 giây.

Quy tắc:
- Nhãn vẽ trên canvas overlay, chỉ vẽ lại khi bật/tắt (không làm tăng tần số vẽ).
- Tên rỗng thì hiện tên loài.
- Có công tắc "Hiện tên khi rê chuột" (mặc định bật).

Trường hợp biên: pet sát mép trên màn hình → nhãn hiện dưới chân; pet đang ẩn → rê trong Cài đặt không làm gì.

Tiêu chí nghiệm thu:
- [ ] Rê chuột lên pet → thấy tên trong ≤ 1 giây.
- [ ] Rê lên mục "Mèo 2" trong Cài đặt → đúng con Mèo 2 nhảy và hiện tên.

### F7. Chế độ yên tĩnh — P1, độ khó S, CPU S (giảm)

Mục tiêu: muốn có pet trên màn hình nhưng không bị phân tâm khi làm việc.

Luồng: mục khay "Chế độ yên tĩnh" (có dấu tích) hoặc công tắc trong Cài đặt → pet thôi chạy nhảy, chủ yếu ngồi, nằm, ngủ; thỉnh thoảng đi vài bước.

Quy tắc:
- Khi bật: không chạy, không bay, không leo, không nhảy lên cửa sổ, không tự chào/đuổi bắt; vẫn phản ứng khi người dùng vuốt ve, kéo thả, cho ăn, gọi về.
- Áp dụng cho mọi pet. Lưu qua lần khởi động sau.

Trường hợp biên: bật lúc pet đang leo tường → pet leo nốt hoặc nhảy xuống rồi mới yên tĩnh; đang đuổi bắt → dừng ngay.

Tiêu chí nghiệm thu:
- [ ] Bật yên tĩnh, quan sát 5 phút: không có lần chạy/bay/leo nào.
- [ ] CPU ở chế độ yên tĩnh không cao hơn chế độ thường.
- [ ] Khởi động lại app → chế độ vẫn bật.

### F8. Thả quả bóng — P2, độ khó M, CPU M

Mục tiêu: thêm một trò chơi đơn giản ngoài cho ăn.

Luồng: mục khay / nút Cài đặt "Thả bóng" → quả bóng rơi xuống, nảy; pet chạy tới đẩy bóng lăn đi, pet khác có thể đuổi theo. Người dùng kéo và ném được bóng. Bóng tự biến mất sau 60 giây không ai chạm.

Quy tắc: tối đa 1 bóng; bóng có trọng lực, nảy, ma sát, đứng được trên mép cửa sổ; hình bóng tự vẽ pixel-art. Bóng đứng yên thì không vẽ lại.

Tiêu chí nghiệm thu:
- [ ] Thả bóng → ít nhất 1 pet chạy tới đẩy trong 10 giây.
- [ ] Kéo ném bóng được; click xuyên qua vẫn đúng ngoài bóng/pet.
- [ ] CPU khi bóng đang lăn tăng ≤ 0,5% một nhân; bóng đứng yên thì như lúc không có bóng.

### F9. Nhịp ngày đêm — P2, độ khó S, CPU S

Mục tiêu: pet có cảm giác "sống" theo giờ thật.

Quy tắc: theo giờ máy, 22:00–6:00 pet ngủ nhiều gấp đôi, ít chạy; 6:00–9:00 hay vươn vai. Không cần mạng, không cần quyền mới. Có thể tắt trong Cài đặt.

Tiêu chí nghiệm thu: [ ] Đổi giờ máy sang 23:00, quan sát 10 phút: thời gian ngủ/nằm nhiều hơn rõ so với 14:00.

### F10. Pet đói và nhớ chủ — P2, độ khó M, CPU S

Mục tiêu: lý do để quay lại tương tác (cho ăn, vuốt ve) mà không gây áp lực.

Quy tắc:
- Mỗi pet có mức "no" giảm dần, 4 giờ từ no đến đói. Đói thì thỉnh thoảng hiện bong bóng hình bánh trên đầu. Cho ăn → no.
- **Không bao giờ** có hậu quả xấu (không ốm, không chết, không bỏ đi). Chỉ là biểu hiện.
- Lưu mức no kèm thời điểm, tính tiếp khi mở lại app.
- Có công tắc tắt hẳn.

Tiêu chí nghiệm thu:
- [ ] Đặt thời gian giảm còn 1 phút (bản test) → bong bóng bánh xuất hiện; cho ăn → tắt.
- [ ] Tắt app 5 giờ rồi mở → pet ở trạng thái đói.

## 4. Câu hỏi mở

- **Q1. Tổ hợp phím tắt**: dùng `Ctrl+Alt+H/G/F` như đề xuất, hay bộ khác (ví dụ `Win+Shift+…`)? Có cần cho người dùng tự đổi phím ngay ở bản này không (đề xuất: không)?
- **Q2. Thứ tự làm P0**: F4 (tự ẩn toàn màn hình) có cần làm trước F3 không? F4 vừa giảm CPU vừa tránh phiền khi chơi game.
- **Q3. Toàn màn hình trên đa màn hình**: ẩn cả overlay (đơn giản, đề xuất) hay chỉ ẩn pet trên màn hình đang toàn màn hình (pet ở màn hình kia vẫn chạy, phức tạp hơn)?
- **Q4. Chế độ yên tĩnh (F7)**: áp dụng chung mọi pet (đề xuất) hay mỗi pet một mức "năng động" riêng trong Cài đặt?
- **Q5. Menu chuột phải (F5)**: dùng menu gốc Windows (nhanh, đồng bộ giao diện hệ thống) hay menu tự vẽ hợp phong cách pixel (tốn công, phải xử lý focus/click-through)?
- **Q6. Nhu cầu đói (F10)**: có muốn yếu tố "nuôi" này không, hay giữ app thuần trang trí? Nếu có, mặc định bật hay tắt?
- **Q7. F3 xác suất nhảy**: 30% mỗi lần đi qua cửa sổ có thể khiến pet ở trên cửa sổ quá thường xuyên với người dùng nhiều cửa sổ nhỏ. Chấp nhận, hay giảm còn 15%?
