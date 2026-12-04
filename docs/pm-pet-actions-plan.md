# Kế hoạch: thêm hành động cho thú cưng

Tác giả: Agent PM. Trạng thái: **chờ người dùng duyệt**. Không trùng với `docs/pm-new-features-spec.md` (F1–F10); chỗ nào phụ thuộc F7, F8, F9 thì có ghi rõ.

Ký hiệu:
- **Độ khó**: S ≤ 1 ngày, M 2–3 ngày, L ≥ 1 tuần. Đã tính cả công vẽ.
- **CPU**: S không đổi; M tăng nhẹ (< 0,3% một nhân, tính trung bình khi áp tần suất ở mục 4); L cần đo trước khi làm.
- **Ưu tiên**: P0 làm ngay, P1 nên làm, P2 để sau.
- **Khung/loài**: số khung cần vẽ thêm cho mỗi loài. "0" nghĩa là dùng lại animation có sẵn hoặc chỉ thêm hiệu ứng.

## 1. Hiện trạng liên quan (đọc từ code)

- **State** (`pet.ts`): idle, walk, run, sit, sleep, lie, eat, play, stretch, dizzy, fly, climb, cùng các state do người dùng gây ra là happy, chase, seek, drag, fall.
  - Bảng `NEXT` chọn state tiếp theo theo trọng số.
  - `sociable` = idle, walk, run hoặc sit.
- **Gặp nhau** (`petManager.socialize`):
  - Điều kiện: hai con cùng `sociable`, ít nhất một con đang đi hoặc chạy, và lệch nhau theo trục x ≤ 0,2 × tổng bề rộng.
  - Cooldown 30 giây cho mỗi cặp. Gặp nhau thì 60% có phản ứng; trong số đó 40% thành đuổi bắt, còn lại chào nhau bằng tim.
- **Sprite** (`compose.ts` + `pets/*.ts`):
  - Mỗi khung được ghép từ bộ phận (đầu, thân, chân, đuôi). Mặt có sẵn các kiểu: mắt `wide/happy/blink/lid`, miệng `open/yawn/chew`.
  - Vì vậy một tư thế "ngồi + mắt tròn" hay "ngồi + há miệng" chỉ tốn khoảng 1 dòng code mỗi loài, rẻ hơn nhiều so với vẽ tư thế mới.
- **Hiệu ứng** (`effects.ts`): bụi, Zzz, tim, sao, bánh. Chưa có **bong bóng biểu cảm**.
- **Hai điểm cần sửa khi làm phần tương tác**:
  1. `socialize()` không xét trục y. Một con đứng trên mép cửa sổ vẫn có thể "chào" con dưới đất ngay bên dưới.
  2. `sync()` gọi `lastGreet.clear()`, nên mỗi lần đổi cài đặt là toàn bộ cooldown bị xóa.

## 2. Bảng tổng quan

| # | Tên | Mô tả ngắn | Loài | Số con | Khung/loài | Độ khó | CPU | Ưu tiên |
|---|---|---|---|---|---|---|---|---|
| E0 | Bong bóng biểu cảm (nền) | Ô pixel trên đầu chứa `! ? ♪ … ♥ 💢 💧` | tất cả | 1 | 0 (chỉ vẽ 7 icon, dùng chung) | S | S | P0 |
| E1 | Khung tương tác (nền) | Quản lý cặp hoặc nhóm, hủy khi người dùng can thiệp | — | — | 0 | M | S | P0 |
| A1 | Nhìn theo con trỏ | Con trỏ lại gần thì pet đang ngồi/đứng quay mặt theo | tất cả | 1 | 0 | S | S | P0 |
| A2 | Giật mình | Cửa sổ gần đó mở, đóng hoặc di chuyển: `!`, nhảy nhỏm, mắt tròn | tất cả | 1 | 1 (ghép mặt `wide`) | S | S | P1 |
| A3 | Nhảy cẫng | Vui thì nảy tại chỗ 2–3 lần (kiểu "binky" của thỏ) | thỏ, hamster, chó | 1 | 0 (dùng `fall`) | S | S | P1 |
| A4 | Tiếng riêng | Chim hót `♪`, rồng phì khói hoặc tia lửa nhỏ | chim, rồng | 1 | 2 (ghép miệng `open`) | S | S | P1 |
| A5 | Ngáp khi ngồi | Ngồi lâu thì ngáp một cái rồi có thể đi ngủ | tất cả | 1 | 2 (ghép miệng `yawn`) | S | S | P2 |
| A6 | Liếm lông / rỉa lông | Ngồi liếm chân; chim rỉa cánh | tất cả | 1 | 4 | M | S | P1 |
| A7 | Đào bới | Bới đất, bụi bay ra phía sau | chó, thỏ, hamster | 1 | 3 | M | S | P2 |
| A8 | Đuổi theo đuôi | Xoay vòng tại chỗ | chó, mèo, rồng | 1 | 0–4 (bản 0 khung: chạy tại chỗ, lật hướng) | S | S | P2 |
| A9 | Bắt bướm | Bướm pixel bay ngang, pet đuổi theo và nhảy vồ | tất cả (chim, rồng bay đuổi) | 1 | 0 (thêm hiệu ứng bướm) | M | M | P2 |
| B1 | Ngủ chung | Một con ngủ, con khác lại nằm sát bên | tất cả | 2–3 | 0 | M | S | P0 |
| B2 | Chạm mũi khi chào | Nâng cấp "chào nhau": tiến sát, quay mặt vào nhau, dừng 1 giây rồi hiện tim | tất cả | 2 | 0 | S | S | P0 |
| B3 | Chia đồ ăn | Con thua chạy tới thì con thắng có thể chia | tất cả | 2 | 0 | S | S | P0 |
| B4 | Thì thầm | Hai con ngồi cạnh nhau, thay phiên hiện bong bóng | tất cả | 2 | 0 | S | S | P0 |
| B5 | Đánh thức nhau | Con thức tới khều con đang ngủ | tất cả | 2 | 0 | S | S | P1 |
| B6 | Đi theo đầu đàn | Cả nhóm xếp hàng đi theo một con | tất cả | 2–5 | 0 | M | M | P1 |
| B7 | Rình rồi vồ | Mèo rón rén, vồ hụt; chim bay lên, hamster chạy | mèo săn chim, hamster | 2 | mèo 4 | M | S | P1 |
| B8 | Sủa – xù lông | Chó sủa, mèo dựng lông rồi chạy đi | chó + mèo | 2 | chó 2, mèo 3 | M | S | P1 |
| B9 | Vật nhau | Đám mây bụi kiểu hoạt hình, hai con lộn vòng | tất cả, trừ chim | 2 | 0 (dùng `tumble` + mây bụi) | M | M | P1 |
| B10 | Nhảy cóc | Con sau nhảy qua đầu con trước, đổi lượt | thỏ, chó, mèo, hamster | 2 | 0 (dùng `sit`, `fall`) | M | S | P2 |
| B11 | Chải lông cho nhau | Một con liếm hoặc rỉa đầu con kia | tất cả | 2 | 0 (dùng A6) | M | S | P2 |
| B12 | Đậu lên lưng / chồng tháp | Chim hoặc hamster ngồi trên lưng con to; nhiều con chồng thành tháp | nhỏ lên to | 2–3 | 0–1 | L | M | P2 |
| B13 | Chuyền bóng | Đẩy bóng qua lại | tất cả | 2+ | 0 | M | M | Hoãn, chờ F8 |

**Tổng công vẽ**: GĐ A gần như không cần vẽ. Hành động tốn công vẽ nhất là A6 liếm lông (4 khung × 6 loài = 24 khung), làm ở GĐ C.

## 3. Nhóm A: hành động đơn

Quy ước chung cho nhóm A:
- Chỉ chen vào khi pet đang ở một state tự do: thêm dòng vào bảng `NEXT` với trọng số nhỏ.
- Mọi thao tác của người dùng (vuốt ve, kéo, gọi về, cho ăn) đều cắt ngang ngay.

- **A1 Nhìn theo con trỏ**
  - Pet đang idle hoặc sit, con trỏ cách ≤ 3 × chiều cao pet và đứng yên ≥ 0,5 giây: pet quay `facing` về phía con trỏ.
  - Mỗi lần quay cách nhau ít nhất 1,5 giây để không giật qua lại.
  - Không cần khung mới. Chỉ vẽ lại khi lật hướng.
- **A2 Giật mình**
  - Kích hoạt khi mặt đỡ hoặc cạnh cửa sổ cách pet ≤ 2 × chiều cao pet xuất hiện, mất đi hoặc dịch chuyển. Dùng dữ liệu `platforms`/`walls` đã có, không quét thêm.
  - Xác suất 50%, cooldown 20 giây mỗi con.
  - Diễn biến: bong bóng `!` và nảy lên `vy = -300`. Khi rơi thì hiện khung "mắt tròn", tiếp đất thì sit 1 giây.
  - Pet đang ngủ chỉ mở mắt, không nảy.
- **A3 Nhảy cẫng**
  - Thay một phần state `happy` của thỏ, hamster và chó: 30% số lần được vuốt ve, và sau khi ăn xong.
  - Nảy 2–3 cái, mỗi cái `vy` ≈ -350, có vx nhỏ đổi chiều.
  - Không nảy khi đứng trên mép cửa sổ hẹp hơn 3 lần bề rộng pet.
- **A4 Tiếng riêng**
  - Chim đang sit: 15% hót, bong bóng `♪` 3 lần trong 3 giây.
  - Rồng đang sit hoặc idle: 10% phì 2–3 hạt khói hay lửa (dùng màu `y`), là hiệu ứng mới giống bụi.
  - Không có âm thanh.
- **A5 Ngáp khi ngồi**: sit kéo dài trên 5 giây thì 20% ngáp 1 lần (ghép miệng `yawn`, 2 khung), sau đó tỉ lệ chuyển sang sleep tăng gấp đôi.
- **A6 Liếm lông / rỉa lông**
  - Thêm state `groom` có trọng số từ sit (10) và từ eat (15).
  - Kéo dài 3–5 giây. Cần 4 khung: chân giơ lên miệng, lưỡi `p`.
  - Riêng chim là rỉa cánh.
- **A7 Đào bới**
  - Từ walk, 5%: dừng lại, bới 2–3 giây, bụi bay về phía sau (dùng `dust` với `dir`).
  - Chỉ đào ở mặt đất taskbar, không đào trên mép cửa sổ.
- **A8 Đuổi theo đuôi**
  - Từ idle, 3%: chạy tại chỗ, lật `facing` mỗi 0,2 giây trong 2 giây, xong thì vào dizzy ngắn (1 giây).
  - Bản đầu không cần vẽ. Nếu thấy chưa đẹp thì vẽ thêm 4 khung cuộn tròn nhìn từ bên.
- **A9 Bắt bướm**
  - Cứ khoảng 10–15 phút, nếu không có tương tác nào đang diễn ra, một con bướm pixel (hiệu ứng dùng chung) bay ngang qua trong 15 giây.
  - Pet gần nhất đang tự do đuổi theo bằng run và nhảy vồ (`fall`). Chim và rồng đuổi bằng `fly`.
  - Không bao giờ bắt được: bướm bay lên rồi biến mất.
  - CPU M, vì suốt 15 giây có vật thể chuyển động liên tục.

## 4. Quy tắc chung cho tương tác

**Khung tương tác (E1)**
- `PetManager` giữ danh sách `interactions`, mỗi phần tử gồm: loại, thành viên, giai đoạn, hạn chót. Mỗi pet có `engaged` trỏ tới tương tác của nó; một pet chỉ ở trong tối đa 1 tương tác.
- Pet khi tham gia vẫn dùng các state sẵn có (walk, sit, sleep…). Thêm 3 state nội bộ:
  - `approach`: đi tới điểm x;
  - `follow`: giữ khoảng cách sau một con;
  - `ride`: bám theo vị trí con khác.
- **Người dùng luôn thắng.** Các hàm `startDrag`, `dropAt` (gọi về), `toggleChase`, `toggleSleep`, `goEat`, `feedPet`, vuốt ve, ẩn hay xóa pet đều gọi `interrupt()`. Khi đó:
  - tương tác của pet bị hủy;
  - con còn lại hiện `?` và về idle, hoặc giữ state hiện tại nếu đang ngủ.
- Mỗi giai đoạn đều có **hạn chót** (mặc định 1,5 × thời lượng dự kiến). Quá hạn thì hủy êm, không để pet kẹt.

**Tần suất, để màn hình không ồn**
- Toàn màn hình: tối đa **1 tương tác mới mỗi 20 giây**.
- Tối đa **2 tương tác cùng lúc**; với 8 pet trở lên thì tối đa 3.
- Mỗi pet nghỉ 60 giây sau một tương tác. Mỗi cặp và mỗi loại tương tác có cooldown riêng (xem từng mục).
- Cooldown lưu theo `id` và **không bị xóa khi đổi cài đặt** (sửa `lastGreet.clear()`).
- Tương tác do người dùng kích hoạt (cho ăn, B3) không tính vào hạn mức.
- Với F7 (chế độ yên tĩnh): chỉ giữ B1, B3, B4. Với F9 (nhịp ngày đêm): ban đêm B1 có xác suất gấp đôi.

**Mép cửa sổ và mặt đất**
- "Cùng mặt đỡ" nghĩa là chân hai con lệch nhau ≤ 4px và mặt đỡ nối liền giữa hai con (lấy mẫu `floorBelow` ở 3 điểm). Mọi tương tác **có di chuyển lại gần** đều đòi hỏi cùng mặt đỡ.
- Tương tác chỉ hiện bong bóng (B4, B8) cho phép lệch tầng nếu khoảng cách dọc ≤ 2 × chiều cao.
- Trên mép cửa sổ:
  - cấm tương tác có nhảy (B7 vồ, B9, B10, B12) khi mép hẹp hơn 4 × bề rộng pet;
  - cửa sổ di chuyển hoặc đóng làm pet rơi: coi là bị cắt ngang và hủy như khi bị kéo.
- Pet đang climb hoặc fly không được mời. Riêng chim là ngoại lệ ở B7 và B12.

**Nhiều màn hình**
- Overlay là một canvas chung, nên tương tác không phân biệt màn hình.
- Giới hạn khoảng cách "đi tới" là ≤ 500px để hai con hiếm khi phải băng qua cả màn hình.
- Chế độ chỉ dùng màn hình chính: không có gì khác biệt.

**Pet đang ẩn**
- Pet ẩn không nằm trong `pets`, nên không được mời.
- Ẩn giữa chừng: hủy và xử lý như bị kéo.
- Overlay tạm dừng (F4 toàn màn hình): tương tác đóng băng theo vòng lặp, chạy tiếp khi hiện lại vì `dt` đã bị chặn.

**CPU**
- Phần logic O(n²) với n ≤ 12, khoảng 66 cặp ở 30 bước/giây, không đáng kể.
- Chi phí thật nằm ở việc vẽ lại:
  - bong bóng chỉ vẽ lại khi xuất hiện, đổi icon hoặc mờ dần theo bậc;
  - các tương tác có di chuyển tốn như đi bộ bình thường.
- Mục tiêu: trung bình tăng ≤ 0,3% một nhân khi có 4 pet. Đo 5 phút, so với bản trước GĐ A.

## 5. Nhóm B: tương tác giữa các con

**Ma trận quan hệ theo cặp loài**: điều chỉnh xác suất chọn loại tương tác khi gặp nhau.

| Cặp | Thiên về | Ghi chú |
|---|---|---|
| Cùng loài | B1, B11, B9, B4 | thân nhất |
| Mèo → chim, hamster | B7 rình vồ | không bao giờ bắt được |
| Chó ↔ mèo | B8 sủa – xù lông 40%, B9 vật nhau 30% | đối đầu cho vui, xem Q3 |
| Chó ↔ chó, thỏ ↔ thỏ | B9, B10 | ồn ào nhất |
| Rồng ↔ bất kỳ | rồng hay làm đầu đàn ở B6 và làm "đế" ở B12 | rồng là "đàn anh" |
| Hamster ↔ bất kỳ | B1 ngủ chung; ở B3 không bao giờ chia | tính hay giữ đồ ăn |
| Chim ↔ bất kỳ | B4, B12 (đậu lên lưng) | không vật nhau |

### B1. Ngủ chung (P0)
- **Kích hoạt**:
  - A vừa vào sleep hoặc lie;
  - B đang `sociable`, cùng mặt đỡ, cách ≤ 400px;
  - xác suất 25%, cooldown cặp 5 phút.
  - Con thứ 3 được nhập với xác suất 10%, tối đa 3 con.
- **Diễn biến**:
  - A ngủ như bình thường.
  - B vào `approach`, đi tới cạnh A (khe hở 0,2 × bề rộng), quay mặt cùng chiều hoặc đối diện A, rồi vào cùng tư thế sleep hay lie với A.
  - Hạn ngủ của B = phần thời gian còn lại của A cộng ngẫu nhiên 0–3 giây.
- **Kết thúc**: A tỉnh và vươn vai trước, B tỉnh sau 1–3 giây. Lúc tỉnh, 30% cả hai hiện `♥`.
- **Bị ngắt**:
  - B bị kéo khi đang đi tới: hủy.
  - A bị vuốt ve hoặc kéo: B hiện `?` và ngủ tiếp một mình hết hạn của nó.

### B2. Chạm mũi khi chào (P0, nâng cấp chào nhau có sẵn)
- **Kích hoạt**: giống `socialize()` hiện nay, nhưng thêm điều kiện cùng mặt đỡ.
- **Diễn biến**:
  - Cả hai dừng, quay mặt vào nhau.
  - Con nào còn xa thì bước tới cho khe hở ≈ 0, tối đa 0,5 giây.
  - Đứng idle 1 giây rồi mới vào `happy` và hiện tim như hiện tại.
- **Kết thúc**: như `greet()`.
- **Bị ngắt**: con còn lại hiện `?`.
- **Theo cặp loài**: thay đổi kết quả tùy cặp, ví dụ chó–mèo có thể chuyển sang B8.

### B3. Chia đồ ăn (P0)
- **Kích hoạt**:
  - `feed()` có con thắng W đang ăn;
  - một con thua L tới nơi trong vòng 1,5 giây, cách ≤ 1,5 × bề rộng;
  - mỗi lần cho ăn chỉ xét 1 con thua, con đến sớm nhất.
- **Diễn biến**:
  - L ngồi trước mặt W và hiện `?`.
  - Xác suất W chia: mặc định 40%, rồng 80%, hamster 0%.
  - **W chia**: W hiện `♥`, L chuyển sang eat (animation eat đã vẽ sẵn đồ ăn), hai con ăn cùng lúc.
  - **W không chia**: hamster hiện `💢`, con khác hiện `…`. L hiện `💧`, ngồi 2 giây rồi đi.
- **Kết thúc**: ăn xong thì tự chuyển state như bình thường.
- **Bị ngắt**: kéo W hoặc L thì con kia ăn hoặc ngồi tiếp. Không áp dụng với `feedPet` (bánh riêng cho 1 con).

### B4. Thì thầm (P0)
- **Kích hoạt**: hai con cùng sit hoặc idle, cách nhau ≤ 1,5 × bề rộng; mỗi giây kiểm tra với xác suất 2%; cooldown cặp 3 phút.
- **Diễn biến**:
  - Quay mặt vào nhau.
  - Thay phiên hiện 3–5 bong bóng, mỗi cái 1,2 giây. Chọn ngẫu nhiên từ `… ♪ ? ! ♥`; bong bóng sau có quy tắc "trả lời" bong bóng trước, ví dụ `?` thì đáp `!`.
- **Kết thúc**: bong bóng cuối là `♥` hoặc `♪`, rồi mỗi con tự đi.
- **Bị ngắt**: con còn lại hiện `?`.

### B5. Đánh thức nhau (P1)
- **Kích hoạt**: A đang sleep hoặc lie lâu hơn 5 giây; B `sociable`, cùng mặt đỡ, cách ≤ 300px; 10%; cooldown A 3 phút.
- **Diễn biến**:
  - B đi tới, đứng sát và hiện `!`.
  - A bị khều: 50% tỉnh (vươn vai, sau đó 50% cả hai thành đuổi bắt).
  - 50% còn lại A hiện `💢` và ngủ tiếp, B hiện `…` rồi bỏ đi.
- **Bị ngắt**: như B1.

### B6. Đi theo đầu đàn (P1)
- **Kích hoạt**:
  - Đầu đàn L đang walk; có ≥ 1 con khác đang idle hoặc sit, cùng mặt đỡ, cách ≤ 400px;
  - xác suất 15%, cooldown toàn cục 3 phút;
  - rồng được ưu tiên làm L.
- **Diễn biến**:
  - Mỗi con theo sau hiện `!`, rồi vào `follow`: giữ khoảng cách 0,9 × bề rộng × thứ tự, cùng hướng với L. Bị tụt lại thì chạy, đã sát thì đi.
  - L đi 8–15 giây, tạm tắt leo tường và bay.
  - Tới mép cửa sổ: L quay đầu, cả đoàn quay theo.
- **Kết thúc**: L sit, các con theo sau sit lần lượt cách nhau 0,3 giây; 50% L hiện `♪`.
- **Bị ngắt**:
  - L bị kéo: cả đoàn dừng và hiện `?`.
  - Một con trong đoàn bị kéo: con đó rời đoàn, các con phía sau dồn lên.
- **Theo cặp loài**: đoàn hamster đi sát nhau hơn (khoảng cách 0,6), trông như đoàn tàu.

### B7. Mèo rình rồi vồ (P1)
- **Kích hoạt**:
  - Mèo M đang idle, sit hoặc walk; con mồi P là chim hoặc hamster đang idle, sit, eat hoặc walk;
  - cùng mặt đỡ, cách 150–400px;
  - 30%, cooldown M 4 phút.
- **Diễn biến của M**:
  - Quay về phía P, vào tư thế rình (khung mới, bò thấp), đi với 0,5 × tốc độ đi.
  - Khi cách 1,2 × bề rộng: nhún mông 1 giây (2 khung), rồi vồ bằng cung nhảy `fall` (vx ≈ 300, vy ≈ -350).
- **Diễn biến của P**:
  - Khi M cách 2,5 × bề rộng hoặc lúc M bắt đầu nhún: P hiện `!`.
  - Chim: `fly` bay đi.
  - Hamster: run chạy ngược hướng, dùng lại `playTag`.
- **Kết thúc**: M đáp xuống chỗ trống, hiện `?`, sit, rồi 30% liếm lông (nếu đã có A6). Không bao giờ bắt được.
- **Bị ngắt**:
  - P bị kéo: M đứng dậy, hiện `?`.
  - M bị kéo: P tiếp tục việc của nó, không biết gì.
  - P đang ngủ: M không vồ, chuyển sang B5.

### B8. Chó sủa – mèo xù lông (P1)
- **Kích hoạt**: chó C và mèo M gặp nhau theo `socialize()`, có thể lệch tầng; 40% số lần chó–mèo gặp nhau; cooldown cặp 5 phút.
- **Diễn biến**:
  - C: sit, quay về phía M, sủa 3 nhịp (2 khung miệng `open`) kèm bong bóng `!` có vạch rung.
  - M: dựng lưng xù lông (3 khung, đuôi dựng), giữ 1,5 giây.
  - Sau đó 60% M chạy đi và C đuổi theo (đuổi bắt có sẵn). 40% M hiện `💢` rồi quay đi chậm, C hiện `?`.
- **Bị ngắt**: con còn lại về idle.

### B9. Vật nhau (P1)
- **Kích hoạt**: hai con cùng mặt đỡ gặp nhau theo `socialize()` (không có chim); 30% trong số lần "chơi"; mép đủ rộng; cooldown cặp 4 phút.
- **Diễn biến**:
  - Hai con nhảy vào nhau, cả hai chuyển sang `tumble`, vị trí rung ±3px quanh điểm giữa.
  - Đám mây bụi (hiệu ứng mới) che phần giữa, bắn sao và bụi trong 2–3 giây.
- **Kết thúc**: hai con bật ra hai phía (vx ±200, vy -250). Tiếp đất thì 50% dizzy ngắn, 50% hiện `♥`.
- **Bị ngắt**: kéo một con thì con kia tiếp đất và sit, mây tan ngay.
- **CPU**: mây chuyển động liên tục nhưng chỉ 3 giây và đã bị giới hạn tần suất.

### B10. Nhảy cóc (P2)
- **Kích hoạt**: hai con cùng đi một hướng, cách ≤ 2 × bề rộng, cùng mặt đỡ; thuộc nhóm thỏ, chó, mèo, hamster; 20%.
- **Diễn biến**:
  - Con trước sit cúi xuống.
  - Con sau nhảy cung `fall` qua đầu (vx đủ để đáp cách 1 × bề rộng phía trước), rồi tới lượt nó sit.
  - Đổi lượt 2–4 lần.
- **Kết thúc**: cả hai hiện `♥`, rồi walk.
- **Bị ngắt**:
  - Con đang trên không bị kéo: hủy.
  - Con đang cúi bị kéo: con kia đáp xuống rồi hiện `?`.
- **Biên**: điểm đáp phải có mặt đỡ cùng độ cao, nếu không thì kết thúc sớm.

### B11. Chải lông cho nhau (P2, cần A6)
- **Kích hoạt**: sau B1 hoặc B2 của hai con cùng loài, 20%. Khác loài thì 5%.
- **Diễn biến**: A quay vào B, chơi khung liếm của A6 với đầu chạm đầu B. B sit với mắt `happy`, sau 2 giây hiện `♥`.
- **Kết thúc**: 50% đổi vai.
- **Bị ngắt**: con còn lại về sit.

### B12. Đậu lên lưng / chồng tháp (P2, L)
- **Kích hoạt**:
  - Con nhỏ R (chim, hamster; hoặc con có chiều cao hiển thị ≤ 0,7 × con kia) và con to B đang idle hoặc sit;
  - cách ≤ 200px; 10%; cooldown 5 phút.
- **Diễn biến**:
  - Chim bay tới, hamster nhảy cung, đáp lên đỉnh `visibleBounds` của B.
  - R vào `ride`: mỗi bước, vị trí R = vị trí B + độ lệch.
  - B có thể đi chậm 3–6 giây.
  - **Bản tháp**: 3 con, xếp từ to đến nhỏ, chỉ khi người dùng bật.
- **Kết thúc**: R nhảy xuống phía trước.
- **Bị ngắt**:
  - B bị kéo: R rơi tự do (`fall`) như bình thường.
  - R bị kéo: B đi tiếp.
- **Kỹ thuật**: R phải được vẽ sau B và `petAt()` phải ưu tiên R. Cần xem lại thứ tự mảng pets, vì vậy xếp L.

### B13. Chuyền bóng: hoãn
Phụ thuộc F8 (thả bóng). Khi đã có F8: con chạm bóng đẩy bóng về phía con gần nhất cùng mặt đỡ; con kia chạy tới đẩy lại; tối đa 4 lượt.

## 6. Đề xuất giai đoạn

| GĐ | Nội dung | Vẽ mới | Lý do |
|---|---|---|---|
| **A** | E0, E1, sửa lỗi trục y và cooldown; A1, B1, B2, B3, B4, B5 | ~0 khung | Giá trị cao nhất: pet "biết nhau" rõ rệt mà gần như không cần vẽ. Tạo nền cho mọi mục sau |
| **B** | A2, A3, A4, B6, B7, B8, B9 | ~1–3 khung mỗi loài, cộng mèo 7, chó 2 | Có cá tính theo loài, phần vẽ chủ yếu ghép từ bộ phận có sẵn |
| **C** | A5, A6, A7, B10, B11 | 24 khung (A6) + 9 (A7) + 12 (A5) | Tốn công vẽ cho cả 6 loài |
| **D** | A8, A9, B12, B13 | 0–24 khung | Phức tạp (thứ tự vẽ, hit-test) hoặc phụ thuộc F8 |

Mỗi GĐ đều phải đo lại CPU: 4 pet, 5 phút, so với mốc trước đó, tăng ≤ 0,3% một nhân. Chạy thêm `npm run sprites` để kiểm tra khung mới.

## 7. Cần người dùng duyệt

**Chọn hành động** (đánh dấu cái muốn làm):
- [ ] E0 Bong bóng biểu cảm
- [ ] E1 Khung tương tác + sửa lỗi trục y và cooldown
- [ ] A1 Nhìn theo con trỏ
- [ ] A2 Giật mình
- [ ] A3 Nhảy cẫng
- [ ] A4 Chim hót / rồng phì khói
- [ ] A5 Ngáp khi ngồi
- [ ] A6 Liếm lông / rỉa lông
- [ ] A7 Đào bới
- [ ] A8 Đuổi theo đuôi
- [ ] A9 Bắt bướm
- [ ] B1 Ngủ chung
- [ ] B2 Chạm mũi khi chào
- [ ] B3 Chia đồ ăn
- [ ] B4 Thì thầm
- [ ] B5 Đánh thức nhau
- [ ] B6 Đi theo đầu đàn
- [ ] B7 Mèo rình rồi vồ
- [ ] B8 Chó sủa – mèo xù lông
- [ ] B9 Vật nhau
- [ ] B10 Nhảy cóc
- [ ] B11 Chải lông cho nhau
- [ ] B12 Đậu lên lưng / chồng tháp
- [ ] B13 Chuyền bóng (sau F8)
- [ ] Thứ tự giai đoạn A → B → C → D như mục 6

**Câu hỏi mở**:
- **Q1. Mức sôi động**:
  - Giữ mặc định 1 tương tác mới mỗi 20 giây và tối đa 2 cùng lúc?
  - Có cần thanh trượt "Mức hòa đồng" (ít / vừa / nhiều) trong Cài đặt không? Đề xuất: chưa cần, chỉ dựa vào F7.
- **Q2. Rình vồ (B7)**:
  - Kịch bản "săn" có ổn không, với điều kiện luôn vồ hụt?
  - Có áp dụng cho hamster, hay chỉ với chim?
- **Q3. Chó với mèo**: muốn có đối đầu (B8) cho vui, hay chỉ giữ các tương tác thân thiện?
- **Q4. Bong bóng**: chỉ dùng ký hiệu `! ? ♪ … ♥ 💢 💧` (đề xuất, không phải bản địa hóa), hay muốn có chữ như "Gâu!", "Meo~"?
- **Q5. Quan hệ lâu dài**: có muốn các con "thân dần" sau nhiều lần chơi (lưu theo cặp) không? Đề xuất: không làm ở đợt này.
- **Q6. Trên mép cửa sổ**: cho phép tương tác như quy tắc mục 4, hay chỉ cho phép dưới đất cho an toàn?
- **Q7. Menu chuột phải**: có muốn thêm mục "Chơi với… > [tên con khác]" để người dùng chủ động gọi một tương tác không?
- **Q8. Chồng tháp (B12)**: có đáng công L không, hay chỉ làm bản "chim đậu lên lưng"?
- **Q9. Âm thanh**: xác nhận không có âm thanh cho mọi hành động trên.
