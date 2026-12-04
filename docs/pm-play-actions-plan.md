# Kế hoạch: hành động vui chơi và sinh hoạt

Tác giả: Agent PM. Trạng thái: **chờ người dùng duyệt** (người dùng đã cho PM tự quyết, nên mỗi điểm đều có phương án đề xuất).
Không trùng với `pm-pet-actions-plan.md` (A1–A9, B1–B13), `pm-mood-bubbles-plan.md` và `pm-new-features-spec.md` (F1–F10). Chỗ nào dùng lại hoặc phụ thuộc vào các mục đó thì có ghi rõ.

Ký hiệu chi phí (giống plan trước):
- **Vẽ**: số khung mới mỗi loài. "0" là dùng lại animation có sẵn, hoặc chỉ ghép thêm hiệu ứng hay dịch vài pixel.
- **CPU**: S không đổi; M tăng nhẹ (< 0,3% một nhân, tính trung bình); L phải đo trước khi làm.
- **Ưu tiên**: P0 làm ngay, P1 nên làm, P2 để sau.

## 0. Hiện trạng liên quan (đọc từ code)

- **State** (`pet.ts`): idle, walk, run, sit, sleep, fall, drag, happy, chase, lie, eat, play, stretch, dizzy, fly, seek, climb, yawn, groom, dig, spin, approach, ride.
  - Hành vi ngẫu nhiên nằm ở bảng `NEXT`, có trọng số nhân theo tâm trạng.
  - Tương tác nhiều con là `interactions` trong `petManager.ts`: leapfrog, groom, ride, butterfly. Hàm `scan()` chạy mỗi 1 giây.
  - Thanh "độ sôi nổi" là `LIVELINESS[0..2]`, quy định `gap`, `max`, `rest`, `butterfly`.
- **Tâm trạng** (`mood.ts`): 5 chỉ số là vui, năng lượng (NL), no, chán, bực. Có thêm cờ phấn khích. Trôi mỗi 5 giây.
- **Hiệu ứng** (`effects.ts`): dust, zzz, heart, star, treat, bubble, butterfly. Chỉ những vùng có hiệu ứng đổi mới bị vẽ lại (`clusters()` + khóa `particleKey`).
- **Sprite**: lưới 48×40, quay mặt sang phải. Khung được ghép từ bộ phận (`compose.ts`). Mặt có sẵn mắt `wide/happy/blink/lid` và miệng `open/yawn/chew`.
- **Chuột**: click trái vào pet là vuốt, kéo là ném, phải chuột mở menu (`petMenu.ts`). Không dùng phím tắt.
- **Vòng lặp**: `setTimeout` 30 Hz; `render()` chỉ vẽ lại các vùng bẩn.

## 1. Ý tưởng tham khảo (chỉ lấy cơ chế, không lấy nhân vật hay hình)

| Nguồn | Cơ chế lấy | Áp dụng |
|---|---|---|
| Tamagotchi | Thỉnh thoảng pet để lại chất thải, người chơi bấm để dọn; trước khi đi có vạch "bốc mùi" báo trước | Có vạch báo và click dọn. **Bỏ** phần ốm/chết (trái nguyên tắc F10: không bao giờ phạt) |
| Pou | Phòng tắm (xà phòng, rửa, sấy); pet bẩn thì kém vui | Chỉ giữ ý "giũ lông, tắm cát". Không thêm chỉ số "sạch" |
| Neko / Oneko | Mèo cào mép cửa sổ, rửa mặt, ngáp, ngủ khi rảnh | Mèo mài móng ở mép cửa sổ (dùng lại `climb`) |
| Shimeji / eSheep | Pet bám tường và cửa sổ; hành vi bật tắt bằng tần suất | Mọi hành vi mới có trọng số, ăn theo `LIVELINESS` |
| Chó, mèo thật | Zoomies (cơn chạy điên cuồng, hay gặp sau khi đi vệ sinh hoặc tắm); chó cúi mời chơi; chó xoay vòng trước khi nằm; giũ lông khi vừa ngủ dậy; mèo bới để lấp chất thải; chó đá chân sau sau khi đi | Z1, Z4, S3, S4, V1 |
| Lợn, trâu | Không có tuyến mồ hôi hiệu quả nên đắm bùn để mát và chống côn trùng | Vũng bùn, vũng nước (L1, L2) |
| Bò, trâu | Nhai lại chiếm khoảng 35–40% thời gian trong ngày | Nằm nhai lại (L4) |
| Cánh cụt | Đi bộ chậm, trượt bụng để đi nhanh mà đỡ tốn sức | L7 |
| Gà, chim | Tắm bụi, bới đất bằng chân, gà trống gáy sáng | L5, L6 |
| Hamster, thỏ | Tắm cát; thỏ ngủ thì "đổ rầm" nằm nghiêng | S6, R2 |

## 2. Bảng hành động mới

Cột "Kích hoạt": **NG** ngẫu nhiên (thêm vào `NEXT`), **MĐ** theo tâm trạng, **TG** theo giờ, **SK** sau một sự kiện, **Menu** từ menu chuột phải.

### 2.1 Vệ sinh (V)

| # | Tên | Hành vi từng bước | Kích hoạt | Animation | Hiệu ứng / vật thể | Chuột | Mood | Chi phí | Ưu tiên |
|---|---|---|---|---|---|---|---|---|---|
| V1 | Đi ị | 1) Vạch bốc mùi nhỏ hiện cạnh pet 1,5 s. 2) Đi chậm tới chỗ trống gần nhất trên cùng mặt đỡ, không trùng chất thải khác. 3) Mèo: `dig` 1 s. 4) `squat` 1,5–2 s, thân rung ±1 px (dùng `squash` có sẵn). 5) Cục ị rơi ra phía sau đuôi. 6) Mèo: 50% `dig` quay lưng lại cục ị để lấp, cục ị biến mất ngay. Chó: 50% `dig` quay lưng, kèm bụi bắn phía sau. 7) 30% sang Z1 zoomies | SK: 2–6 phút sau khi ăn bánh (`eat`) thì 70% có; NG: tối đa 1 lần / 40 phút khi no ≥ 50 | `squat` (mới, lùi về `sit`), `dig` dùng lại | Vật thể sàn `poop`, vạch bốc mùi | Click cục ị để dọn | Sau khi đi: vui +3, bực −5. Xem quy tắc dọn ở mục 3 | Vẽ 2 khung/loài; CPU S | P0 |
| V2 | Đi tè | Giống V1 nhưng không có vạch báo, `squat` 1 s, để lại vũng nhỏ. **Chó**: tới mép màn hình hoặc mép cửa sổ (góc tường) rồi mới đi, coi như "đánh dấu lãnh thổ". Loài chim (bird, duck, rooster, penguin) không có V2 | NG: tối đa 1 lần / 30 phút; chó +50% khi vừa đi dạo xong | `squat` dùng chung | Vật thể sàn `puddle`, tự khô | Click để lau | Như V1 | 0 khung thêm; CPU S | P1 |
| V3 | Dọn dẹp | Người dùng click vào chất thải: hiện lấp lánh ✨ 0,4 s rồi biến mất. Con "chủ" của nó, nếu đang rảnh và ở gần, quay về phía chỗ đó và hiện ♥ | Chuột | 0 | Hiệu ứng `sparkle` (4 khung, dùng chung) | Click; menu "Dọn dẹp (n)" khi có ≥ 1 vật thể | Con chủ: vui +5, bực −5. Các con còn lại: chán −5 | CPU S | P0 |
| V4 | Né chất thải | Một con đang đi tới gần chất thải chưa dọn (≤ 0,6 × bề rộng của nó): 25% dừng lại, hiện bong bóng biểu cảm `💢` hoặc `…`, rồi quay đầu. Chó thì 30% dừng lại ngửi 1 s (`idle`, đầu cúi) | Mỗi frame chỉ so x với ≤ 3 vật thể | 0 | Bong bóng E0 | — | Bực +3, cooldown 30 s mỗi con | CPU S | P1 |
| V5 | Đặc trưng loài khi đi | Rồng: thải ra **cục than hồng**, 20 s sau nguội thành tro rồi tự tan. Chim, vịt, gà, cánh cụt: chấm nhỏ trắng xám, chỉ tồn tại 30 s. Trâu, bò: bãi to gấp 1,5 lần, tồn tại lâu hơn | — | 0 | Thêm biến thể hình cho `poop` | Click như V3 | — | Vẽ 3 icon; CPU S | P1 |

### 2.2 Tự chơi (Z)

| # | Tên | Hành vi từng bước | Kích hoạt | Animation | Hiệu ứng / vật thể | Chuột | Mood | Chi phí | Ưu tiên |
|---|---|---|---|---|---|---|---|---|---|
| Z1 | Cơn chạy điên (zoomies) | `run` với tốc độ ×1,6, đổi hướng 2–4 lần trong 3–5 s, mỗi lần đổi có bụi; chặng cuối 40% nhảy nhỏ (dùng `leap` + `fall`) rồi `idle` thở (`stretch` nếu có) | SK: sau V1 30%, sau khi ngủ dậy 10%; MĐ: phấn khích ×2, chán ×1,5. Không có ở mức sôi nổi 0 | 0 (`run`, `fall`) | Bụi có sẵn | Click thì dừng, chuyển `happy` | Vui +5, NL −8, chán −30 | CPU S | P0 |
| Z2 | Tự chơi đồ chơi | Đồ chơi hiện cạnh pet (cuộn len cho mèo; bóng nhỏ cho chó, rồng; cà rốt mini cho thỏ; hạt hướng dương cho hamster; trái thông cho chim). Pet `play` 1–2 s, đẩy đồ chơi lăn đi (vận tốc 120–220 px/s, ma sát), `run` đuổi theo, lặp 2–4 lần, rồi đồ chơi mờ dần biến mất | NG trong `play` (thay 50% số lần `play` tại chỗ); MĐ: chán ×1,5 | 0 (`play`, `run`) | Vật thể `toy`, tối đa 1 trên màn hình. Dùng chung vật lý với bóng F8 nếu F8 đã làm | Người dùng kéo ném được đồ chơi, pet chạy theo | Vui +8, chán −35, NL −5 | Vẽ 5 icon; CPU M khi lăn, S khi đứng yên | P1 |
| Z3 | Mài móng ở mép tường | Mèo đi tới mép màn hình hoặc mép cửa sổ, chạy animation `climb` **tại chỗ** (không đi lên) 2 s, để lại 3 vạch xước nhỏ, mờ dần trong 5 s | NG: mèo, sau `walk` tới sát tường 15%; MĐ: bực ×2 | 0 (`climb`) | Vạch xước (hiệu ứng tĩnh) | — | Bực −15 | CPU S | P1 |
| Z4 | Lăn lộn ngửa bụng | Nằm `tumble` chậm (fps ÷ 2), lắc qua lại 2–3 nhịp, không di chuyển x, rồi `sit` | NG sau `lie`/`sleep` 10%; chó, mèo, lợn, trâu ×2 | 0 (`tumble`) | — | Click lúc đang lăn: `happy`, hiện ♥ (gãi bụng) | Vui +5, chán −15 | CPU S | P1 |
| Z5 | Vồ "kẻ thù vô hình" | Mèo, chó con: `sit` cúi thấp 1 s (mắt `wide`), vồ tới trước 1 thân (`leap`), tiếp đất, nhìn quanh với bong bóng `?` | NG: idle 4% (mèo, hamster, chó); MĐ: chán ×1,5 | 0 | Bong bóng E0 | — | Chán −15 | CPU S | P2 |
| Z6 | Vật bay ngang (biến thể bướm A9) | Ngoài bướm, khi tới lượt có thể thả **lá rơi** (rơi lả lướt, chạm sàn thì nằm 5 s) hoặc **bong bóng xà phòng** (bay lên, pet chạm vào thì vỡ thành 4 chấm). Dùng nguyên luồng đuổi và vồ của butterfly | Như butterfly; tỉ lệ bướm : lá : xà phòng = 50 : 25 : 25. Lá chỉ xuất hiện tháng 9–12 | 0 | 2 kiểu hạt mới | Click vào bong bóng xà phòng thì vỡ (pet hiện `?`) | Như butterfly | Vẽ 2 icon; CPU như A9 | P2 |

### 2.3 Sinh hoạt (S)

| # | Tên | Hành vi từng bước | Kích hoạt | Animation | Hiệu ứng / vật thể | Chuột | Mood | Chi phí | Ưu tiên |
|---|---|---|---|---|---|---|---|---|---|
| S1 | Uống nước | Bát nước hiện ở chỗ trống cạnh pet; pet tới, `eat` (đầu cúi) 2–3 s, có 2–3 giọt nước nhỏ bắn lên; bát mờ dần biến mất | SK: sau Z1, sau chạy theo chuột (chase) 15 s; NG: 3% từ idle. Trâu, bò, vịt ×2 | `eat` dùng lại (với loài mà `eat` vẽ sẵn đồ ăn: lúc uống vẫn hiện đồ ăn, chấp nhận) | Vật thể `bowl` (tĩnh) + giọt (dust màu xanh) | — | NL +5, bực −5 | Vẽ 1 icon; CPU S | P1 |
| S2 | Giũ lông | Đứng `idle`, dịch x ±1 px xen kẽ ở 12 Hz trong 0,8 s (chỉ đổi `drawX`), có 6 giọt hoặc hạt bụi văng ra 2 bên | SK: ngủ dậy 30%; sau khi ra khỏi vũng (L1, L2) 100%; sau khi bị thả rơi 20% | 0 | dust, đổi màu theo ngữ cảnh | — | Bực −5 | CPU S | P0 |
| S3 | Xoay vòng trước khi nằm | Trước khi vào `lie`/`sleep`: lật `facing` 3 lần, mỗi lần 0,25 s, kèm `walk` tại chỗ, rồi nằm | Thay 40% số lần vào `lie`/`sleep` của chó, mèo, lợn, rồng | 0 | — | — | — | CPU S | P1 |
| S4 | Hắt hơi | `sit`, miệng `open` (ghép mặt) 0,3 s, giật lùi 2 px, bong bóng "Hắt xì!" / "Achoo!". Rồng hắt ra một tia lửa nhỏ (2 hạt star màu cam) | NG: 1% mỗi lần chọn `sit`; SK: sau khi đào (`dig`) 10%, sau tắm cát S6 20% | 0–1 (ghép mặt) | Bong bóng có sẵn | — | Vui +2 | CPU S | P1 |
| S5 | Nấc cụt | 4–6 lần, mỗi lần cách 1,2 s: nảy lên 3 px (`leap` rất nhỏ) và hiện chữ "hic" nhỏ | SK: sau khi ăn bánh 8% | 0 | Chữ "hic" (bubble cỡ nhỏ, không đuôi) | Click thì hết nấc (pet hiện `!`) | Bực +2 | CPU S | P2 |
| S6 | Tắm cát / tắm bụi | Hamster, thỏ, gà, chim: nằm `lie`, lăn nửa vòng (dùng 2 khung giữa của `tumble`), bụi tung lên 2 s, rồi `groom` | NG: 4% từ idle (hamster, gà, thỏ, chim); MĐ: bực ×1,5 | 0 | dust | — | Bực −15, vui +3 | CPU S | P1 |
| S7 | Ngủ chỗ cao | Mèo, chim: lúc buồn ngủ thì 30% chọn cửa sổ gần nhất có nóc rộng ≥ 2 thân, leo lên (đã có `climb` + platforms), rồi `lie` | MĐ: mệt | 0 | — | — | — | CPU S (dùng lại logic leo) | P2 |
| S8 | Ngáp lây | Một con ngáp (`yawn`) thì con khác trong vòng 2 thân 35% ngáp theo sau 0,5–1,5 s | SK `yawn` | 0 | — | — | — | CPU S | P2 |

### 2.4 Đặc trưng loài (L), gồm 6 loài mới

| # | Loài | Tên | Hành vi từng bước | Kích hoạt | Animation | Hiệu ứng / vật thể | Chuột | Mood | Chi phí | Ưu tiên |
|---|---|---|---|---|---|---|---|---|---|---|
| L1 | lợn, trâu | Đắm bùn | Vũng bùn xuất hiện trên sàn (vẽ phẳng 2 lớp: lớp sau dưới pet, lớp **trước che phần chân**). Pet đi vào; lợn `tumble` chậm, trâu `lie`. Bùn bắn tung 2 lần. 8–15 s sau đi ra, rồi S2 giũ. Lợn để lại 3 vết chân bùn, mờ trong 10 s | NG: 5% từ idle; MĐ: bực ×2, mệt ×1,5; 11h–15h ×1,5 (trưa nóng) | 0 (`tumble`, `lie`) | Vật thể `wallow` (biến thể bùn), tối đa 1 | Click vào vũng thì bắn bùn (dust nâu), pet `happy` | Bực −25, vui +8, NL +5 | Vẽ 1 vũng 2 lớp; CPU S | P1 |
| L2 | vịt (và trâu) | Bơi | Như L1 nhưng là `wallow` biến thể nước. Vịt `sit` trong ao (lớp trước che chân thành ra như đang nổi), trôi qua lại chậm 10 px/s, 2 vòng gợn sóng 2 khung, đổi khung mỗi 0,5 s. Con khác đi ngang: chó 30% nhảy vào rồi S2; mèo né (V4) | NG: vịt 8%, trâu 3%; trâu chọn nước hay bùn 50/50 | 0 (`sit`) | Vật thể `wallow` (nước) | Click thì vịt kêu "Quạc!" | Vui +8, chán −30 | Dùng chung L1; CPU S | P1 |
| L3 | trâu, bò | Gặm cỏ | Hình `eat` của trâu, bò **vẽ thành gặm cỏ** (đầu cúi sát đất, có búi cỏ `g` dưới mõm). Vừa gặm vừa nhích tới trước 4 px mỗi 1,5 s | Thay `eat` | 0 (đặc tả `eat` cho loài mới) | — | — | No +5 (như tự gặm) | 0 khung thêm | P0 (cùng sprite) |
| L4 | trâu, bò | Nhai lại | `lie` hoặc `sit`, miệng `chew` ghép 2 khung, 2 fps, 6–12 s. Thỉnh thoảng hiện bong bóng `…`. Bò vẫy đuôi (đã nằm trong khung lie nếu designer vẽ 2 khung đuôi) | Sau L3 60%; NG thay 30% `sit` | 0–2 (ghép mặt `chew`) | — | Click: bò "Bò…" / "Moo" | Bực −10 | Vẽ 0–2 khung; CPU S | P1 |
| L5 | gà trống | Gáy sáng | Đứng `call`: vươn cổ, mỏ mở, vỗ cánh 2 nhịp. Bong bóng "Ò ó o o!" / "Cock-a-doodle-doo!". Gà khác (nếu có) gáy đáp sau 1–2 s | TG: lần đầu app chạy trong 5h–8h mỗi ngày; mỗi giờ tròn từ 5h–8h 30%. Ngoài giờ: 0,5% từ idle. **Không gáy** khi F7 yên tĩnh hoặc khi tắt lời thoại | `call` (mới) | Bong bóng | Click lúc gáy: hiện ♪ | Vui +5 | Vẽ 3 khung; CPU S | P0 |
| L6 | gà trống, vịt | Bới đất tìm giun | `dig` (gà cào chân ra sau), dừng, cúi mổ (`eat`), 30% có chấm giun hồng nhỏ, nuốt ngay | NG thay `dig` của chó | 0 (`dig`, `eat`) | dust | — | No +3, chán −10 | 0 khung thêm | P1 |
| L7 | cánh cụt | Trượt bụng | Đang `walk` thì đổ người nằm sấp (`slide`), lướt 150–250 px với vận tốc đầu 220 px/s, ma sát giảm dần, có vệt trắng nhỏ phía sau. Dừng thì đứng dậy, rũ người (S2). Bị ném xuống đất có vận tốc ngang > 300 thì trượt luôn thay vì lăn | NG thay 60% `run` của cánh cụt; MĐ: phấn khích ×2 | `slide` (mới) | dust trắng | Click lúc trượt: trượt thêm 1 đoạn (đẩy) | Vui +6, NL −2 (đỡ tốn hơn chạy) | Vẽ 2 khung; CPU S | P0 |
| L8 | cánh cụt, vịt | Lạch bạch | Không phải hành động riêng mà là **yêu cầu cho khung `walk`**: thân nghiêng trái phải ±1 px, chân ngắn. Vịt, cánh cụt cùng loài ưu tiên B6 đi hàng (vịt mẹ, vịt con) | — | đặc tả `walk` | — | — | — | 0 | P0 (cùng sprite) |
| L9 | chim + trâu | Chim đậu lưng trâu | B12 có sẵn: ưu tiên cặp chim (hoặc vịt) → trâu, bò. Chim ngồi, thỉnh thoảng mổ lưng trâu (`eat` khung 1). Trâu đi chậm ×0,7 | Trọng số `tryRide` ×3 cho cặp này | 0 | — | — | Cả hai vui +5 | 0 | P1 |
| L10 | lợn | Ủn đất tìm củ | `dig` bằng mõm (đầu cúi), 25% đào ra nấm hay củ nhỏ (icon) rồi ăn (`eat`) | NG thay `dig` | 0 | 1 icon | Click vào củ: pet chạy tới ăn | No +5 | Vẽ 1 icon | P2 |
| L11 | bò, trâu | Vẫy đuôi đuổi ruồi | Khi gần chất thải chưa dọn hoặc trong 12h–16h: 1 con ruồi 3 px bay vòng quanh thân 6 s, đổi khung cánh 4 fps; con vật hất đầu (dịch đầu bằng ghép bộ phận) | SK/TG | 0 | Hạt `fly` | Click trúng ruồi thì ruồi bay mất, pet ♥ | Bực +5 lúc có ruồi, −10 khi ruồi bị đuổi | CPU S | P2 |
| L12 | thỏ | Đổ rầm khi ngủ | Không qua `sit`: `idle` → `lie` ngay, squash 0,15 s như vừa tiếp đất | Thay 50% `lie` của thỏ | 0 | — | — | — | 0 | P2 |
| L13 | hamster | Nhét má | Sau `eat`, 5 s tiếp theo mặt có má phồng (ghép bộ phận má `cheek`) rồi trở lại bình thường | SK `eat` | 1 bộ phận ghép | — | — | — | Vẽ 1 bộ phận | P2 |
| L14 | rồng | Ủ lửa sưởi | `lie`, cứ 2 s phì 1 làn khói (dùng `zzz` đổi màu xám, chữ thành vòng tròn) | Thay 30% `lie` của rồng | 0 | — | — | NL +2 | 0 | P2 |
| L15 | gà trống, vịt, bò, trâu, chó | Tiếng kêu | `call` + bong bóng ("Quạc quạc", "Bò…", "Nghé ọ", "Gâu!" khi tru). Chung một cơ chế với A4 | NG 2% từ idle; tôn trọng tắt lời thoại | `call` | Bong bóng | Click lúc đang kêu: kêu đáp | Vui +2 | Dùng chung L5 | P1 |

**Không làm** (đã cân nhắc): ốm hay chết vì bẩn (trái F10); chỉ số "Sạch" thứ 6 (thêm áp lực, phải lưu thêm, mà V4 đã đủ biểu hiện); bánh xe hamster (cần vật thể quay liên tục ở 8–12 fps trong thời gian dài, CPU M kéo dài, để sau); vịt chổng mông lặn (cần animation riêng chỉ để dùng trong ao, để sau); âm thanh.

## 3. Quy tắc chất thải

| Điểm | Quy định đề xuất |
|---|---|
| Hình | Pixel art kiểu emoji dễ thương: cục ị là **xoắn 3 tầng màu nâu sữa, có 1 chấm sáng**, **không vẽ mặt**, cỡ 8×7 ô sprite. Vũng tè là **hình oval 10×3 ô màu vàng nhạt trong suốt 60%**. Không vẽ chi tiết thô tục. Rồng: cục than hồng; chim: chấm trắng xám 3×3. Vạch bốc mùi gồm 3 đường lượn màu xanh lá nhạt, đổi khung 4 fps |
| Giới hạn | Toàn màn hình tối đa **3 cục ị + 2 vũng**; mỗi pet chỉ có tối đa 1 chất thải chưa dọn. Đã chạm giới hạn thì V1, V2 không kích hoạt (không xóa cái cũ, để người dùng tự dọn) |
| Tự biến mất | Cục ị: **3 phút** (mờ dần trong 2 s cuối). Vũng tè: **khô sau 40 s** (nhạt dần, alpha đổi 4 bậc, không đổi mỗi frame). Chấm của chim: 30 s. Than rồng: 20 s rồi thành tro, 10 s sau tan |
| Vị trí | Chỉ trên mặt đỡ pet đang đứng (sàn, taskbar, nóc cửa sổ). Cửa sổ di chuyển hoặc đóng thì vật thể trên cửa sổ đó mất luôn, không rơi xuống |
| Dọn | Click trái vào vật thể (vùng bấm nới ra 4 px). Menu phải chuột trên pet có mục "Dọn dẹp (n)" để dọn hết, chỉ hiện khi n ≥ 1. Kéo chuột qua vật thể **không** dọn, để khỏi dọn nhầm khi đang ném pet |
| Mood | Đi xong: vui +3, bực −5. Được dọn: con chủ vui +5, bực −5. Bị bỏ lâu: không phạt theo thời gian, chỉ có V4 (bực +3 khi đi ngang, cooldown 30 s) |
| Lời thoại | Thêm vào thư viện câu (`phrases.ts`) 3 nhóm: sau khi đi ("Nhẹ cả người~"), được dọn ("Cảm ơn nha!"), V4 ("Ai làm đây…"). Áp cooldown của speech hiện có |
| Cài đặt | Công tắc **"Cho pet đi vệ sinh"**, đề xuất **mặc định BẬT** vì người dùng chủ động yêu cầu, hình đã dễ thương, tự biến mất và không bao giờ phạt. Tắt thì V1, V2, V4, V5, L11 (phần ruồi gần chất thải) ngừng, và vật thể đang có biến mất ngay. Lưu trong config như các công tắc khác. Ngoài ra **tự tắt khi F4 đang ẩn pet** (ứng dụng toàn màn hình) |
| Lưu giữa các lần mở | **Không lưu.** Mở lại app là màn hình sạch |

## 4. Animation tùy chọn mới (thêm vào `OptionalAnimationName`)

Chỉ 3 tên mới. Mọi thứ khác dùng lại animation có sẵn, hoặc là đặc tả cho khung bắt buộc của loài mới.

| Tên | Dùng cho | Loài | Khung | fps / loop | Đặc tả hình (lưới 48×40, quay mặt sang phải) | Không có thì |
|---|---|---|---|---|---|---|
| `squat` | V1, V2 | tất cả 12 loài | 2 | 3, loop | Như `sit` nhưng mông hạ thấp hơn 2–3 ô và đẩy lùi ra sau, đuôi dựng lên (mèo, chó, lợn, bò, trâu: đuôi cong lên trên). Khung 2 khác khung 1 ở chỗ mắt nhắm chặt (`lid`) và thân thấp hơn 1 ô. Chim, gà, vịt, cánh cụt: thân chúi nhẹ về trước, đuôi chổng lên. Đứng yên tại chỗ, chân không đổi chỗ | `sit` |
| `call` | L5, L15, A4 | gà trống, vịt, bò, trâu, chó (các loài khác không cần) | 3 | 5, không loop | Khung 1: đứng, đầu ngửa lên 2 ô. Khung 2: cổ vươn tối đa, mỏ hoặc miệng mở to. Khung 3: như khung 2 nhưng ngực phồng thêm 1 ô (gà vỗ cánh lên trên). Chân giữ nguyên chỗ | `sit` + ghép miệng `open` |
| `slide` | L7 | cánh cụt (sau này có thể thêm rái cá, hải cẩu) | 2 | 6, loop | Nằm sấp thân ngang, đầu hướng về trước, 2 cánh ép sát thân duỗi ra sau, chân duỗi thẳng ra sau. Chiều cao ≤ 14 ô, đáy chạm sàn. Khung 2 khác ở chỗ cánh đẩy lệch 1 ô (như đang chèo) | `walk` |

Đặc tả **khung bắt buộc** cho 6 loài mới, liên quan tới plan này:
- Trâu, bò: `eat` vẽ thành **gặm cỏ** (đầu cúi chạm đất, búi cỏ màu `g`). `lie` vẽ đuôi ở 2 vị trí khác nhau để vẫy được. Có miệng `chew` để ghép L4.
- Vịt, cánh cụt: `walk` lạch bạch (thân nghiêng ±1 ô). `sit` vẽ chân gọn dưới thân, để khi đặt vào ao (L2) thì lớp nước chỉ che chân.
- Lợn: `dig` vẽ thành **ủn mõm** (đầu cúi, mõm sát đất). `tumble` vẽ tròn, để khi lăn bùn trông như lăn tròn.
- Gà trống: `dig` vẽ thành **cào chân** ra sau.

**Icon vật thể và hiệu ứng** (không phải animation pet, vẽ bằng `drawPixels` như icon bong bóng): poop (3 biến thể), puddle, vạch bốc mùi (2 khung), sparkle (4 khung), bowl, 5 đồ chơi, wallow (bùn và nước, mỗi loại gồm lớp sau, lớp trước và 2 khung gợn), lá, bong bóng xà phòng, ruồi (2 khung), củ, giun.

## 5. Chia giai đoạn

### GĐ1: nền vật thể sàn + vệ sinh (V1–V5, S2, Z1)

Nội dung:
- Lớp **vật thể sàn** `GroundItem`: vị trí, kind, biến thể, tuổi, mặt đỡ, hitbox.
  - Vẽ **trước** pet (nằm dưới pet).
  - Tham gia dirty-rect như cluster tĩnh: khóa chỉ đổi khi alpha qua bậc mới.
- Click dọn. Menu "Dọn dẹp". Công tắc cài đặt.
- `squat` cho 6 loài hiện có.
- Câu thoại mới.
- Z1 và S2 vì cả hai 0 khung và đi kèm V1.

File dự kiến đụng tới:
- `src/effects/effects.ts`, hoặc file mới `src/effects/groundItems.ts`
- `src/pets/petManager.ts` (lên lịch trong `scan()`, `render()` thêm lớp sàn, `hitboxes`)
- `src/pets/pet.ts` (state `potty`, `zoomies`, `shake`)
- `src/pets/interaction.ts` (click vào vật thể trước khi xét pet)
- `src/pets/petMenu.ts`
- `src/pets/mood.ts` (MoodEvent `relieved`, `cleaned`, `disgust`)
- `src/pets/phrases.ts`
- `src/config.ts` + `src/settings/ui.ts` (công tắc `potty`)
- `src/sprites/types.ts`
- `src/sprites/pets/*.ts` (×6, thêm `squat`)

Tiêu chí kiểm thử:
- [ ] Cho ăn 3 lần (rút ngắn thời gian chờ bằng hằng số test) → trong 6 phút có ít nhất 1 lần đi ị, có vạch báo trước.
- [ ] Không bao giờ quá 3 cục ị + 2 vũng; mỗi pet ≤ 1.
- [ ] Click vào cục ị → lấp lánh rồi biến mất, con chủ hiện ♥. Click trượt ra ngoài thì vẫn xuyên xuống ứng dụng phía dưới.
- [ ] Kéo ném pet ngang qua cục ị → cục ị không bị dọn.
- [ ] Tắt công tắc → mọi vật thể biến mất ngay, 30 phút không có V1, V2.
- [ ] Không ai dọn → cục ị tự mờ sau 3 phút, vũng khô sau 40 s.
- [ ] Đóng cửa sổ có cục ị trên nóc → cục ị biến mất, không lơ lửng.
- [ ] Chất thải đứng yên, không pet nào đi qua: profiler cho thấy **0 lệnh vẽ** cho vùng đó ở các frame sau frame đầu.
- [ ] CPU trung bình với 6 pet và 3 cục ị chênh ≤ 0,1% một nhân so với lúc không có.

### GĐ2: tự chơi + sinh hoạt (Z2–Z6, S1, S3–S8)

Nội dung: đồ chơi `toy` (dùng chung vật lý với F8 nếu đã có; nếu chưa có thì GĐ2 xây vật lý tối giản và F8 dùng lại), bát nước, mài móng, lăn lộn, vồ, hắt hơi, nấc, tắm cát, ngủ chỗ cao, ngáp lây, biến thể vật bay.

File dự kiến:
- `src/pets/pet.ts` (state `toyPlay`, `drink`, `roll`, `sneeze`, `hiccup`, `dustbath`; bảng `NEXT`, hệ số mood)
- `src/pets/petManager.ts` (toy, bowl, ngáp lây, biến thể butterfly)
- `src/effects/effects.ts` (hạt mới: lá, xà phòng, xước, giọt)
- `src/pets/interaction.ts` (kéo ném đồ chơi)
- `src/pets/phrases.ts`

Tiêu chí kiểm thử:
- [ ] Mỗi hành động mới quan sát được ≥ 1 lần trong 20 phút ở mức sôi nổi 2 (bản test tăng trọng số).
- [ ] Mức sôi nổi 0: không có Z1, Z2, Z5.
- [ ] Đồ chơi tối đa 1, tự mất sau ≤ 20 s; đồ chơi đứng yên thì không vẽ lại.
- [ ] Kéo ném đồ chơi được, pet đuổi theo.
- [ ] Đang làm hành động mới mà người dùng kéo pet thì hủy sạch: đồ chơi hay bát biến mất, state về bình thường.
- [ ] CPU khi đồ chơi lăn tăng ≤ 0,3% một nhân.

### GĐ3: 6 loài mới + đặc trưng loài (L1–L15)

Điều kiện: sprite 6 loài mới đã xong (ngoài plan này), gồm `squat` và đặc tả ở mục 4.

Nội dung:
- Mở rộng `PetKind`.
- Thêm `call`, `slide`.
- Vật thể `wallow` 2 biến thể.
- Gặm cỏ, nhai lại, gáy sáng, bới giun, trượt bụng, chim đậu lưng trâu, tiếng kêu.
- Quan hệ loài cho các tương tác B có sẵn (bảng cặp trong `pm-pet-actions-plan.md` mục 5).

File dự kiến:
- `src/sprites/types.ts`, `src/sprites/registry.ts`, `src/sprites/pets/{penguin,rooster,buffalo,pig,cow,duck}.ts`
- `src/pets/pet.ts`
- `src/pets/petManager.ts` (`LEAPFROG_KINDS`, trọng số `tryRide`, wallow, gà gáy theo giờ)
- `src/pets/phrases.ts` (câu theo loài)
- `src/effects/effects.ts`
- `src/settings/ui.ts` (danh sách loài)

Tiêu chí kiểm thử:
- [ ] Đổi giờ máy sang 6:00, mở app có gà trống → gáy trong 30 s, chỉ một lần cho mốc đó. Bật F7 → không gáy.
- [ ] Cánh cụt bị ném ngang xuống đất → trượt và dừng đúng trên mặt đỡ, không trượt xuyên mép cửa sổ (rơi xuống như `walk` ra mép).
- [ ] Vũng tối đa 1; trâu hoặc lợn vào vũng thì lớp trước che chân đúng; pet khác vẽ đè lên vẫn đúng thứ tự.
- [ ] Trâu + chim cùng màn hình: trong 15 phút ở mức sôi nổi 1, chim đậu lưng trâu ít nhất 1 lần.
- [ ] Bò, trâu gặm cỏ (eat) không hiện bánh; nhai lại hiện miệng `chew`.
- [ ] 12 pet (2 con mỗi loài trong 6 loài) chạy 30 phút: RAM tăng ≤ 10 MB so với 6 pet; CPU trung bình ≤ mức hiện tại × 1,3.

### GĐ4 (để sau, tùy phản hồi)

Bánh xe hamster, vịt chổng mông lặn, chó gãi tai bằng chân sau (animation `scratch`), mèo nhồi bột (`knead`). Mỗi mục cần 1 animation riêng; chỉ làm khi người dùng muốn.

## 6. Tối ưu CPU và RAM

### 6.1 Nguyên tắc cho mọi thứ mới

1. **Vật thể tĩnh vẽ 1 lần.** Mỗi icon (kind × biến thể × cỡ ô) render một lần ra canvas phụ rồi cache, giống `spriteCache`. Khi vẽ chỉ gọi 1 lần `drawImage`. Cache nhỏ (< 30 bitmap nhỏ), xóa mục khi đổi tỉ lệ pet.
2. **Khóa vẽ lại lượng tử hóa.** Alpha mờ dần dùng 4 bậc; gợn sóng và vạch bốc mùi 2 khung ở 2–4 fps. Khóa cluster chỉ đổi khi bậc đổi, nhờ vậy `render()` không vẽ lại 30 lần mỗi giây.
3. **Không timer riêng.** Mọi lịch (V1 sau khi ăn, gà gáy, hết hạn vật thể) dùng `clock` và kiểm trong `scan()` (1 Hz) hoặc tick tâm trạng (5 s). Không gọi `setTimeout` cho từng pet hay từng vật thể.
4. **Giới hạn cứng**: chất thải 3 + 2, toy 1, bowl 1, wallow 1, vật bay 1 (dùng chung lượt butterfly), ruồi 1.
5. **Hạt ít**: mỗi lần bắn bụi, giọt hay bùn ≤ 6 hạt. Thêm trần tổng ≤ 60 hạt; vượt trần thì bỏ hạt dust cũ nhất.
6. **Kiểm tra gần**: V4 và các luật "đi ngang vật thể" chỉ so `centerX` với ≤ 5 vật thể trên cùng mặt đỡ, không quét hình.
7. **Vật thể trong hitbox**: thêm vào `hitboxes` chỉ khi công tắc bật. `clickThrough` vẫn chỉ gọi `setIgnoreCursorEvents` khi trạng thái hover đổi, nên không tốn thêm IPC.
8. **Không thêm animation khi tái dùng được**: chỉ 3 tên mới, các hành động khác dùng dịch pixel, squash và lật hướng sẵn có.

### 6.2 Điểm nghi ngờ trong code hiện tại

Chưa đo; đề xuất đo bằng Performance panel trước khi sửa.

1. **Rác bộ nhớ đều đặn 30 lần mỗi giây kể cả khi không có gì đổi.**
   - `PetManager.render()` tạo mới các mảng `order`, `now`, `fx`, `dirty` và chuỗi `renderKey` cho từng pet.
   - `Effects.clusters()` tạo chuỗi `particleKey` cho từng hạt.
   - `Effects.update()` luôn `filter` ra mảng mới.
   - `hitboxes` (gọi trong `clickThrough.refresh()` mỗi frame và mỗi sự kiện `cursor-pos` 30 Hz) tạo mảng và object `Rect` mới.
   - Từng thứ nhỏ, nhưng cộng lại thành GC định kỳ. Hướng sửa: early-return khi không pet nào đổi khóa và không có hạt; chỉ `filter` khi có hạt hết hạn; dùng lại mảng.
2. **Vòng lặp 30 Hz chạy cả khi mọi pet đang ngủ.**
   - Có thể **ngủ đông thông minh**: nếu không pet nào di chuyển và không có hạt động, hẹn `setTimeout` tới đúng thời điểm animator đổi khung kế tiếp (sleep, lie thường ≤ 4 fps).
   - Có sự kiện chuột hoặc config thì đánh thức ngay. Độ mượt giữ nguyên vì mọi lần đổi khung vẫn được vẽ đúng lúc.
3. **`order.includes(pet)` trong `render()`** là O(n²). Không đáng kể với ≤ 12 pet; chỉ cần lưu ý khi tăng giới hạn số pet.
4. **Dirty-rect lan truyền**: vòng `for (added = true; …)` lặp tới khi ổn định. Thêm lớp vật thể sàn sẽ làm vùng bẩn lan qua vật thể khi pet đi ngang. Chấp nhận được (1 `drawImage`), nhưng vật thể sàn nên là **cluster riêng**, không gộp với bong bóng hay hạt bay, để khỏi kéo vẽ lại cả bong bóng.
5. **`idsByContent` trong `spriteCache.ts`** lưu chuỗi nội dung của mọi frame từng thấy và không bao giờ xóa. Hiện bị chặn trên bởi số frame tĩnh nên ổn. Nếu sau này có frame sinh động (vd ghép má L13 theo thời gian) thì phải bảo đảm frame được tạo sẵn một lần, không tạo mới mỗi lượt.
6. **Đo bóng chữ bong bóng** (`measureText` lúc tạo) đã chỉ chạy một lần mỗi bong bóng, ổn. Chữ "hic" (S5) và "Ò ó o" nên dùng chung đường bong bóng, không tạo đường vẽ chữ mới.

## 7. Câu hỏi mở

1. **Mặc định bật "Cho pet đi vệ sinh"?** PM đề xuất BẬT (lý do ở mục 3). Nếu người dùng hay mở app khi chia sẻ màn hình hoặc họp, có thể đổi thành TẮT. Cần người dùng chốt.
2. **Đi tè cho mọi loài có vú, hay chỉ chó?** Đề xuất: mọi loài có vú, riêng chó tìm góc tường. Nếu thấy nhiều quá thì rút chỉ còn chó.
3. **Cục ị có mặt cười như emoji không?** Đề xuất KHÔNG vẽ mặt, chỉ chấm sáng, cho đỡ "lố" ở môi trường văn phòng.
4. **Gà gáy sáng có phá lệ chế độ yên tĩnh F7 không?** Đề xuất: không (F7 thắng).
5. **Cỡ trâu, bò so với mèo**: cùng lưới 48×40 thì trâu nhỏ bằng mèo. Đề xuất cho loài lớn hệ số `scale` mặc định 1,3 (vẽ vẫn 48×40, phóng nguyên số lần ở cache). Cần xác nhận với plan sprite 6 loài mới.
6. **Đồ chơi Z2 và bóng F8 dùng chung vật lý?** Đề xuất có; ai làm trước thì xây, người sau dùng lại.
7. **Vật thể trên nóc cửa sổ** biến mất khi cửa sổ di chuyển: có cần bám theo cửa sổ không? Đề xuất không (đơn giản, rẻ).
8. **Phát hiện ngoài phạm vi**:
   - `socialize()` chưa xét trục y.
   - `sync()` xóa cooldown chào nhau.
   - Hai điểm này đã ghi trong plan trước; chưa kiểm lại xem đã sửa chưa.

### Chốt (điều phối, người dùng cho phép tự quyết)
1. BẬT mặc định. 2. Mọi loài có vú, chó tìm góc tường. 3. Không vẽ mặt. 4. F7 thắng. 5. KHÔNG hệ số scale riêng: thêm mới mặc định size = 1 (yêu cầu cũ của người dùng); trâu/bò được vẽ to kín lưới 48×40. 6. Có, dùng chung. 7. Không bám cửa sổ. 8. Dev GĐ1 kiểm và sửa nếu còn.
