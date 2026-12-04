# Kế hoạch: sự kiện ngẫu nhiên trên màn hình

Phạm vi: những sự kiện "đến từ bên ngoài" xuất hiện trên overlay (xe Giáng sinh thả quà, pháo hoa Tết, mưa, UFO…) và cách các con thú phản ứng.
Không bao gồm hành động vui chơi hay vệ sinh của từng con (xem `docs/pm-play-actions-plan.md`), cũng không bao gồm tương tác giữa các con (xem `docs/pm-pet-actions-plan.md`).

Ngày viết: 04/12/2026. Giáng sinh còn 3 tuần, Tết Đinh Mùi rơi vào 06/02/2027, nên GĐ1 và GĐ2 được sắp theo hai mốc này.

## 0. Hiện trạng liên quan (đọc từ code)

- **Vòng lặp và vẽ**: chạy 30 Hz. `PetManager.render()` chỉ vẽ lại vùng bẩn. Effects gom hạt thành `FxCluster` (rect + key); một cluster chỉ vẽ lại khi key đổi.
- **Effects** (`effects.ts`) có các loại hạt: dust, zzz, heart, star, treat, bubble, butterfly. Hình là lưới chuỗi ký tự như `HEART` hay `TREAT`. Bảng `ICONS` đã dùng thêm ký tự màu `r`.
- **Thức ăn**: `feed()` thả một treat, mọi pet `goEat()`, con tới trước được ăn. `feedPet()` chỉ cho một con ăn. Mỗi lần chỉ có **một** treat (`hasTreat`).
- **Tương tác** (`petManager.ts`): `interactions` gồm leapfrog, groom, ride, butterfly. Hàm `scan()` chạy mỗi 1 giây. Bảng `LIVELINESS[0..2]` quy định `gap/max/rest/butterfly`. Bướm hẹn giờ qua `butterflyAt`.
- **Điều khiển pet** (`pet.ts`) có sẵn `walkTo`, `perform(anim, s)`, `leap`, `interrupt`, `busy`, `say`, `startDrag/dragTo/endDrag`, `goEat`, `forgetFood`. UFO và các sự kiện khác dùng lại được hết.
- **Tâm trạng** (`mood.ts`): `MoodEvent` → [vui, NL, no, chán, bực, phấn khích]. Bong bóng thoại nằm trong `speech.ts` + `phrases.ts`, có hàng đợi, cooldown và mức `level` theo liveliness.
- **Chuột** (`interaction.ts` + `core/clickThrough.ts`): overlay mặc định xuyên click. Overlay chỉ nhận chuột khi con trỏ nằm trong `getHitboxes()`. Pointerdown kiểm theo thứ tự `petAt` → `bubbleAt`. Chuột phải mở `petMenu.ts`, là menu gốc của Tauri (`Menu.new`, hỗ trợ submenu).
- **Khay** (`lib.rs::setup_tray`) có các mục Cài đặt, Cho ăn, Gọi thú cưng về, Ẩn/Hiện, Thoát. Rust phát event sang overlay theo kiểu `feed` và `summon`.
- **Toàn màn hình**: spec F4 (`pm-new-features-spec.md`) **chưa có trong code** (`lib.rs` không có kiểm tra foreground/fullscreen). `list_windows()` (EnumWindows) và thread `spawn_platform_tracker` đã có sẵn trên Windows.
- **Config** (`config.ts`) có các trường `liveliness` 0..2, `talk`, `talkLang`, `reminders`, `onlineLines`. Chưa có trường nào cho sự kiện.
- **Liên quan plan khác**: `pm-play-actions-plan.md` GĐ1 xây lớp **`GroundItem`** (vật thể sàn có hitbox và click). Quà rơi xuống sàn nên **dùng lại lớp này** nếu nó xong trước. Nếu chưa, director tự giữ danh sách vật thể của mình, theo cùng giao diện, để sau gộp lại.

## 1. Ý tưởng tham khảo (chỉ lấy cơ chế)

| Nguồn | Cơ chế | Áp dụng |
|---|---|---|
| Sự kiện mùa trong game (vd Terraria, Animal Crossing): bật theo ngày hệ thống | Sự kiện lễ chỉ có trong khoảng ngày; có ngày "chắc chắn xảy ra" | Cửa sổ ngày lễ, ưu tiên, bảo đảm 1 lần/ngày chính |
| Game nông trại/đời sống: thời tiết ngẫu nhiên đổi hành vi NPC | Mưa → nhân vật tìm chỗ trú; có cầu vồng sau mưa | Mưa, cầu vồng, tuyết |
| "Golden cookie" / vật thể bay qua cho click | Vật thể hiếm bay ngang vài giây, click để nhận thưởng | Click xe quà, sao băng, UFO |
| Desktop pet cổ (eSheep, Shimeji): nhân vật phụ thỉnh thoảng ghé (UFO bắt cừu trong eSheep) | Khách ghé, bắt cóc rồi thả lại | UFO, thú lạc ghé thăm |
| Lễ Việt Nam | Lì xì đỏ, múa lân, pháo hoa giao thừa, mai/đào; Trung Thu có đèn ông sao, rước đèn, bánh nướng, trăng rằm | Nhóm L2, L3 |

Nguyên tắc chung: **không phạt**. Sự kiện chỉ cộng vui/no hoặc gây "sợ" nhẹ có hồi phục. Không có sự kiện nào làm pet biến mất vĩnh viễn hay khiến người dùng phải canh.

## 2. Danh mục sự kiện

Ký hiệu cột:
- **Cỡ**: L = lớn (choán sự chú ý, có vật thể to hoặc nhiều hạt, điều khiển pet); N = nhỏ (vài giây, ít vật thể).
- **Ưu tiên**: P0/P1/P2.
- **CPU**: ước lượng **thêm** so với lúc không có sự kiện, trên máy văn phòng, 6 pet, tính theo % một nhân. S < 0,5%, M 0,5–2%, L 2–4%.
- **RAM**: bitmap cache tạo lúc sự kiện bắt đầu và giải phóng khi kết thúc.

Kích thước ghi theo **pixel sprite**. Khi vẽ, nhân với `fxScale = max(2, max scale các pet đang hiện)`, giống `fxSize` của treat, để vật thể cùng cỡ pixel với pet.

### 2.0 Tính cách loài dùng cho phản ứng

| Loài | Gan/nhát | Mưa | Tuyết | Bay | Ghi chú |
|---|---|---|---|---|---|
| cat | tò mò, hơi nhát | ghét | thích vồ | – | vồ hạt rơi |
| dog | gan, hăng | bình thường | rất thích | – | sủa vật lạ, chạy đuổi |
| bird | nhát | ghét | ghét | có | bay theo vật bay |
| rabbit | nhát | ghét | thích | – | nhảy cẫng |
| hamster | rất nhát | ghét | bình thường | – | trốn, ôm đồ ăn |
| dragon | rất gan | ghét (lửa) | bình thường | có | đuổi UFO/ma, phun lửa nhỏ (dùng `{lửa}`) |
| penguin | gan | thích | **rất thích** | – | trượt bụng nếu plan khác có |
| rooster | gan | ghét | ghét | – | gáy khi sao băng, pháo hoa |
| buffalo | bình thản | **rất thích** | ghét | – | đứng yên nhìn |
| pig | tò mò | rất thích | bình thường | – | ham quà, ham đồ ăn |
| cow | bình thản | thích | bình thường | – | "Moo" chậm |
| duck | tò mò | **rất thích** | bình thường | có (thấp) | lạch bạch chạy ra giữa mưa |

Mã hóa thành bảng `TRAITS[kind] = { brave: 0..2, rain: -1|0|1|2, snow: …, flies }`. Loài mới chưa có sprite thì vẫn có dòng trong bảng; khi vẽ xong sẽ tự dùng.

Phản ứng chuẩn (dùng lại cho mọi sự kiện):
- **Chạy tới**: `walkTo(x, true)`.
- **Nhìn theo**: `perform("sit")`, quay `facing` về phía vật thể.
- **Mừng**: `perform("happy"/"play")` + tim. Con có `fly` thì bay vòng.
- **Sợ**: `walkTo` chạy ngược phía vật thể, rồi `sit` co lại. Mood `scared`. Con gan (`brave 2`) thì đuổi theo thay vì chạy.
- **Kệ**: con đang ngủ hoặc `lie` không bị đánh thức, trừ khi sự kiện ghi rõ.

Pet **không bao giờ** được chọn làm vai chính khi đang `drag`, `fall`, ride, hoặc đang ở trong một `interaction`.

### 2.1 Nhóm L: lễ theo ngày thật

#### L1. Xe tuần lộc phát quà (Giáng sinh): P0, L, CPU M

- **Điều kiện**: cửa sổ 15/12–26/12. Ngày chính 24/12 18:00 → 25/12 23:59 **bảo đảm 1 lần** (lần đầu thỏa cổng của director, xem mục 3). Ngoài ngày chính thì đi theo tần suất thường.
- **Kịch bản**:
  1. Pet có tai thính (dog, cat, rabbit) ngẩng đầu, bong bóng "!" (0,5 s).
  2. Xe trượt do 2 tuần lộc kéo bay vào từ mép trái hoặc phải, ở độ cao 12–22% màn hình, nhấp nhô hình sin biên độ 6 px. Sau xe có vệt lấp lánh (hạt `star` nhỏ, ≤ 8 hạt sống cùng lúc).
  3. Tốc độ = bề rộng overlay / 10 s, kẹp trong 150–400 px/s. Màn hình đôi thì chậm vừa đủ để không quá 14 s.
  4. Xe thả `min(số pet đang hiện, 4) + 1` hộp quà tại các x ngẫu nhiên (cách nhau ≥ 80 px, tránh 5% mép). Quà rơi có trọng lực như treat, chạm sàn nảy 1 lần.
  5. Mỗi hộp được giao cho con **gần nhất chưa có quà**. Con đó chạy tới. Hộp thừa thuộc con nào tới trước.
  6. Pet tới nơi: hộp lắc 0,4 s, rồi bật nắp (3 frame), bên trong lộ ra **1 trong**: bánh (pet `eat`), kẹo gậy (pet `eat`), quả bóng (pet `play` 3 s), mưa tim/sao (pet `happy`). Tỉ lệ 35/25/20/20.
  7. Hộp mở xong mờ dần 1 s. Hộp không ai mở thì 60 s sau mờ đi.
- **Thời lượng**: xe 8–14 s; toàn sự kiện ≤ 75 s.
- **Chuột**:
  - Click hộp quà trên sàn: người dùng mở hộ. Hộp mở ngay, con gần nhất chạy tới nhận, cuối cùng hiện ♥ hướng về con trỏ.
  - Click xe đang bay: xe thả thêm **1** hộp ngay dưới (tối đa 1 lần mỗi sự kiện) + 6 sao. Bong bóng của một pet: "Thêm quà kìa!".
- **Mood**: mở quà `gift` (+15 vui, +10 no nếu là đồ ăn, −30 chán, phấn khích). Con nhìn thấy xe `festive` (+5 vui, −15 chán).
- **Thoại** (theo mood; ví dụ VI): "Quà! Quà của tớ!", "Ông già tuyết ơi, bên này!", "Hộp này lắc kêu leng keng…". Con bực: "Hừ, quà thì nhận vậy." EN: "Presents!", "Is that one mine?".
- **Kèm**: 50% có W3 tuyết nhẹ (30 hạt) trong lúc xe bay. Tuyết này **là một phần của L1**, không tính là sự kiện riêng.
- **CPU/RAM**: xe 72×28 ×fxScale 2 = 144×56 px, 4 frame → ~130 KB. Quà 5 biến thể ×6 frame ~ 30 KB. Mỗi frame chỉ bẩn vùng xe + vệt sao + hộp đang rơi → M (≈1%).

#### L2. Tết Nguyên Đán (âm lịch): P0, GĐ2

Cửa sổ Tết: từ `Tết − 7` (khoảng 23 tháng Chạp) đến `Tết + 6` (mùng 7). Ngày tra theo bảng ở mục 4.

**L2a. Múa lân + lì xì: L, CPU M**
- Kịch bản:
  1. Tiếng trống được thể hiện bằng chữ "tùng tùng" trong bong bóng ký hiệu gần mép màn hình.
  2. Một con lân nhảy múa dọc đáy màn hình, từ mép này sang mép kia, 12–16 s, có 2 lần dừng lắc đầu.
  3. Mỗi lần dừng thì bung 2–3 phong bao lì xì đỏ bay lên rồi rơi xuống sàn.
  4. Pet gan chạy theo lân. Pet nhát (hamster, bird) lùi lại, sau khi lân đi qua mới ra nhặt lì xì.
- Chuột: click phong bao → mở ra sao vàng, con gần nhất được ♥, bong bóng "Chúc mừng năm mới!" (EN "Happy Lunar New Year!"). Click lân → lân lắc đầu thêm một lần và tung 1 phong bao (tối đa 1).
- Mood: `gift` cho con nhặt; `festive` cho con thấy.
- Thời lượng ≤ 60 s.

**L2b. Pháo hoa giao thừa và năm mới: L, CPU M–L**
- Điều kiện:
  - Đêm giao thừa âm lịch: `Tết − 1` 23:50 → `Tết` 00:30, **bảo đảm** đúng 00:00 nếu app đang chạy (bắn trong phút 00:00–00:01).
  - Đêm 31/12 dương lịch: 23:50 → 1/1 00:30, cùng quy tắc.
  - Ngoài khung đó: trong cửa sổ Tết, từ 19:00–23:00, xác suất thường.
- Kịch bản: 6–10 quả pháo bắn lên từ đáy (vệt 1 px), nổ thành 20–28 tia theo 1 trong 4 bảng màu, kéo dài 25–40 s. Pet ngồi nhìn lên; rooster gáy; dog sủa 1 lần; hamster chui ra sau con lớn nhất (đứng sau, `walkTo`).
- Chuột: click vào khoảng trời **không** bắt được (overlay xuyên click). Chỉ click được **quả pháo đang bay lên**, khi đó nó nổ to gấp 1,5 lần. Đây là phụ, không bắt buộc.
- Mood: `festive`.
- Trần hạt: **≤ 3 chùm nổ cùng lúc × 28 tia = 84 hạt**.

**L2c. Cành mai/đào nở: N, CPU S**
- Mai (miền Nam) hay đào (miền Bắc) chọn ngẫu nhiên.
- Kịch bản:
  1. Một cành hoa "mọc" từ mép dưới trái hoặc phải: 4 frame nở dần trong 2 s.
  2. Cành đứng yên 90 s, 8–12 cánh hoa rơi lững lờ. Pet tới ngồi dưới gốc.
  3. Cành thu lại theo các frame ngược.
- Vẽ cành 1 lần ra cache, đứng yên nên **0 lệnh vẽ** ở các frame sau khi nở. Chỉ cánh hoa động.
- Click cành: rụng thêm 5 cánh.

#### L3. Trung Thu (rằm tháng 8 âm): P1, GĐ4, L, CPU M

- **Điều kiện**: cửa sổ `rằm − 6` → `rằm + 1`, ưu tiên 18:00–22:00. Đêm rằm bảo đảm 1 lần sau 19:00.
- **Kịch bản**:
  1. Nếu sau 18:00, một vầng trăng tròn hiện mờ dần ở góc trên (vẽ 1 lần, tĩnh).
  2. Một đèn ông sao 5 cánh lắc lư đi vào từ mép, như được rước (đèn treo trên que, không vẽ người).
  3. Các pet **xếp hàng đi theo đèn** (dùng lại B6 "đi theo đầu đàn" nếu đã có, với đầu đàn là chiếc đèn), 15–20 s.
  4. Cuối đường, đèn dừng, rơi ra 1 bánh nướng/bánh dẻo cho mỗi con (treat biến thể, logic giao như quà L1).
- **Chuột**: click đèn → đèn xoay một vòng, tung 4 sao. Click bánh → bẻ đôi, 2 con gần nhất cùng ăn (dùng lại B3 chia đồ ăn nếu có).
- **Mood**: `festive`, `eat`.

#### L4. Halloween: P2, GĐ4, L, CPU S–M

- **Điều kiện**: 25/10–31/10, ưu tiên 18:00–24:00; 31/10 bảo đảm 1 lần.
- **Kịch bản**:
  1. Một quả bí ngô có mặt cười lăn vào từ mép.
  2. Từ bí ngô bay ra một con ma vải trắng đơn giản cùng 2–3 con dơi, bay chập chờn ngang màn hình trong 12 s.
  3. Pet nhát chạy trốn (`scared`). Dragon và dog đuổi theo.
  4. Hết giờ, ma "bụp" thành khói (dust) và rơi ra kẹo.
- **Chuột**: click ma → "Bù!" (bong bóng), ma tan ngay, kẹo rơi; pet đang sợ chuyển sang mừng.
- **Mood**: thấy ma `scared` (con nhát), con gan `festive`; nhặt kẹo `gift`. Không có hình ghê rợn; dễ thương là chính.

#### L5. Valentine và ngày phụ nữ (14/2, 8/3, 20/10): P1, GĐ2 (14/2) / GĐ4 (8/3, 20/10), N, CPU S

- **Điều kiện**: đúng ngày, 08:00–22:00.
- **Kịch bản**:
  1. 3–5 bóng bay hình tim trôi lên từ đáy, lắc nhẹ, trong 15–20 s.
  2. Nếu có 2 pet gần nhau, chúng ngồi cạnh nhau và một trái tim to hiện giữa 2 đầu (dùng `heart` cỡ lớn).
  3. Ngày 8/3 và 20/10 thay bóng tim bằng **bó hoa** rơi chậm; con nhặt được mang tới con khác (giống B3).
- **Chuột**: click bóng → nổ thành mưa 6 tim nhỏ.
- **Mood**: `festive`, `social`.

#### L6. Sinh nhật người dùng: P2, GĐ4, L, CPU S

- **Điều kiện**: chỉ khi người dùng nhập ngày sinh trong Cài đặt (mặc định trống). Đúng ngày, bảo đảm 1 lần sau khi mở máy 2 phút.
- **Kịch bản**:
  1. Một chiếc bánh kem có nến rơi xuống giữa sàn.
  2. Mọi pet chạy tới quây quanh.
  3. Lần lượt mỗi con nói một câu chúc, theo kiểu hội thoại 2 con của plan mood: "Chúc mừng sinh nhật!", "Sinh nhật vui vẻ nha!".
  4. Pháo giấy (confetti: dùng lại hạt pháo hoa, rơi chậm, ≤ 40 hạt).
- **Chuột**: click nến → nến tắt (3 frame lửa → khói), confetti bung, mọi pet `happy`. Nếu người dùng không click, 30 s sau pet tự "thổi".
- **Mood**: `festive` + `eat` (miếng bánh).

### 2.2 Nhóm W: thời tiết và thiên nhiên

Thời tiết **không đánh thức** pet đang ngủ. Có công tắc riêng "Hiệu ứng thời tiết" để người không thích màn hình bị "rơi đồ" tắt đi.

#### W1. Mưa rào: P1, GĐ3, L, CPU M

- **Điều kiện**: bất kỳ lúc nào. Trọng số ×2 vào tháng 5–10 (mùa mưa VN). Không chạy trong cửa sổ Giáng sinh và Tết.
- **Kịch bản**:
  1. 2–3 đám mây xám trôi vào ở độ cao 5–15%.
  2. Mưa **chỉ rơi dưới mây** (giới hạn vùng bẩn theo bề rộng mây), ≤ 60 giọt sống cùng lúc. Giọt là vạch 1×4 px, chạm sàn tóe 2 hạt dust.
  3. Mưa kéo dài 30–50 s, mây trôi chậm 10–20 px/s.
- **Phản ứng**:
  - Loài ghét mưa: nếu đang ở dưới mây thì chạy ra khỏi vùng mưa, ngồi co lại, mood `wet`.
  - Loài thích mưa (duck, buffalo, pig, penguin): chạy **vào** vùng mưa, `happy` hoặc `play`.
  - Pet đứng trên nóc cửa sổ: bỏ qua, coi như có mái.
- **Chuột**: click mây → mây "vắt" ra một cơn mưa dày gấp đôi trong 3 s, rồi mây tan sớm. Dùng để kết thúc nhanh.
- **Sau mưa**: 40% chuyển thẳng sang W2 cầu vồng (tính chung một lượt sự kiện).

#### W2. Cầu vồng: P1, GĐ3, N, CPU S

- Cung 7 màu bán trong suốt, vẽ **1 lần** ra canvas cache, hiện dần 2 s, giữ 15 s, mờ dần 3 s. Alpha dùng 6 bậc để key chỉ đổi 6 lần.
- Pet đang thức ngồi quay mặt về phía cầu vồng; 1 con ngẫu nhiên nói: "Đẹp quá…", "Cầu vồng kìa!".
- Mood: `festive` (nhẹ: +5 vui).

#### W3. Tuyết rơi: P0 (đi cùng L1 ở GĐ1), L, CPU M

- **Điều kiện**: tháng 12–2. Riêng 15/12–26/12 trọng số ×3.
- **Kịch bản**:
  1. Bông tuyết 3 cỡ rơi lắc ngang theo hình sin, ≤ 80 bông sống cùng lúc.
  2. Kéo dài 45–75 s; 10 s đầu tăng dần mật độ, 10 s cuối giảm dần.
  3. Chạm sàn: bông mờ đi trong 1 s, **không tích tụ** (tích tụ tốn bộ nhớ và vẽ).
- **Phản ứng**:
  - Thích tuyết: cat nhảy vồ bông gần đầu (`leap` thấp); dog và penguin chạy vòng `happy`.
  - Ghét tuyết (bird, rooster, buffalo): `sit` co lại.
- **Chuột**: click một bông tuyết gần pet (bông to có hitbox) → nó nở thành sao 6 cánh, con gần nhất `happy`. Phụ, không bắt buộc.
- **Mood**: `festive` hoặc `wet` theo bảng loài.

#### W4. Lá rơi: P2, GĐ3, N, CPU S

- **Điều kiện**: tháng 9–11.
- 10–15 lá (3 màu) rơi lắc lư, lật mặt 2 frame, trong 25 s. Cat vồ lá; dog đuổi một chiếc lá. Lá chạm sàn nằm 3 s rồi mờ.
- Click lá → lá xoay vòng bay lên rồi rơi lại.

#### W5. Sao băng: P1, GĐ3, N, CPU S

- **Điều kiện**: 19:00–05:00; hiếm (trọng số 0,5).
- Một vệt sáng chéo ở nửa trên màn hình, 1,2–1,8 s, đuôi 12 điểm mờ dần. Pet đang thức ngẩng đầu, một con nói "Ước gì…", "Mau ước đi!". Rooster gáy.
- **Chuột**: click trúng sao băng khi nó còn bay (hitbox rộng hơn 2 lần để dễ trúng) → "Điều ước được ghi nhận!" ✨, mọi pet +10 vui, −20 chán. Không trúng thì không sao.
- Thời lượng tổng 4 s, nên đây là sự kiện rẻ nhất.

#### W6. Đom đóm: P2, GĐ3, N, CPU S

- **Điều kiện**: 19:00–23:00, tháng 4–9.
- 6–8 đốm vàng nhấp nháy (alpha 4 bậc) bay ngẫu nhiên gần sàn trong 30 s. Cat và dog vồ. Click đốm → đốm bay vút lên.

#### W7. Gió thổi: P2, GĐ4, N, CPU S

- 8–10 s gió: lá hoặc giấy bay ngang. Pet nhẹ (bird, hamster) bị đẩy trượt 30–60 px, nói "Ui gió!". Các con khác nheo mắt đi chậm.
- Không có vật thể click.

### 2.3 Nhóm V: vui ngẫu nhiên

#### V1. UFO bắt cóc: P0 (GĐ1), L, CPU S–M

- **Điều kiện**: bất kỳ lúc nào, có ≥ 1 pet đang hiện, đang thức, không bận.
- **Kịch bản**:
  1. Đĩa bay bay vào ở độ cao 10%, lượn tới trên đầu pet được chọn. Ưu tiên con đứng trên sàn và không phải con người dùng vừa tương tác trong 30 s.
  2. Đĩa dừng, tia sáng hình thang bán trong suốt chiếu xuống (vẽ bằng code, 2 frame sọc nhấp nháy) trong 1,5 s.
  3. Pet bị nhấc lên: dùng lại `startDrag` + `dragTo` mỗi frame theo đường cong lên đáy UFO (anim `drag` sẵn có), bong bóng "Á á á!".
  4. Đĩa mang pet bay ra khỏi mép màn hình. Pet **vẫn tồn tại** nhưng không vẽ (cờ `away`, loại khỏi hitbox và tương tác), 5–8 s.
  5. Đĩa quay lại từ mép kia, thả pet xuống bằng tia sáng: `endDrag({0,0})` từ độ cao thấp, nên **không** sinh `thrown`.
  6. Pet `dizzy` 1,5 s (nếu có anim), cầm theo "quà vũ trụ" (sao lấp lánh). Đĩa bay đi.
- **Pet khác**: con gan (dog, dragon, rooster) chạy tới chỗ bị bắt, sủa hoặc phun lửa nhỏ lên trời. Con nhát chạy trốn. Khi pet trở về, mọi con chạy tới chào (dùng lại "chào nhau" / B2 chạm mũi).
- **Chuột**:
  - Click UFO **trong lúc chiếu tia hoặc đang nhấc**: UFO giật mình (rung 0,3 s), thả pet ngay xuống đất và bay vụt đi. Pet được cứu chạy về phía con trỏ, hiện ♥, mood `rescued`.
  - Click UFO lúc khác: UFO nháy đèn đổi màu.
  - Kéo pet đang bị nhấc: được phép, hủy bắt cóc, UFO bay đi.
- **An toàn**:
  - Tắt app hoặc đổi config giữa chừng → `sync()` gặp pet `away` thì đặt lại vị trí trên sàn như lúc spawn.
  - Ẩn pet đó bằng menu → hủy sự kiện.
  - Không bao giờ chọn pet duy nhất đang được người dùng kéo.
- **Mood**: con bị bắt khi về `dizzy` + `gift` (cộng ròng vui). Con khác `scared` hoặc `festive` theo độ gan. Được cứu: `rescued` (+10 vui, −10 bực, phấn khích).
- **Thời lượng**: 15–20 s.
- **CPU/RAM**: UFO 40×16 ×2, 4 frame ~ 20 KB.

#### V2. Khinh khí cầu: P2, GĐ4, N, CPU S

- Khinh khí cầu sọc màu trôi chậm chéo lên trong 25–30 s.
- Bird hoặc dragon (nếu có) bay theo, đậu lên thành giỏ 5 s rồi bay về.
- Click → thả túi cát (dust) hoặc 1 treat rơi xuống (40%).

#### V3. Máy bay kéo băng rôn: P2, GĐ4, N, CPU S

- Máy bay nhỏ bay ngang ở độ cao 8%, kéo băng rôn vải. Chữ trên băng vẽ 1 lần bằng font bong bóng sẵn có.
- Nội dung lấy từ danh sách ngắn theo thời điểm:
  - lời chào buổi;
  - lời chúc lễ đang trong cửa sổ;
  - câu nhắc nghỉ, chỉ khi `reminders` bật.
- Pet đọc theo: một con nói lại câu đó.
- Click băng rôn → băng phấp phới, rơi 3 tim.

#### V4. Đàn chim bay ngang: P1, GĐ3, N, CPU S

- 5–7 chim nhỏ bay hình chữ V ngang trời trong 8 s.
- Bird (và duck nếu có) bay lên nhập đàn một đoạn rồi quay về. Cat rình theo bóng. Rooster ngẩng nhìn.
- Click đàn chim → đàn tản ra rồi xếp lại.

#### V5. Xe kem: P1, GĐ4, L, CPU S–M

- **Điều kiện**: 10:00–18:00, trọng số ×2 vào tháng 4–8.
- **Kịch bản**:
  1. Xe đẩy bán kem chạy dọc sàn, có bong bóng ký hiệu "♪".
  2. Xe dừng ở giữa 6 s, các pet **xếp hàng** (dùng `walkTo` tới các x cách nhau `pet.width`).
  3. Mỗi con nhận 1 cây kem: `eat` với đồ ăn là cây kem. Nếu chưa có frame riêng thì dùng `eat` sẵn có kèm icon kem bên cạnh.
  4. Xe đi tiếp ra khỏi màn hình.
- **Chuột**: click xe khi đang dừng → thêm 1 cây kem cho con xếp cuối hoặc con đến muộn.
- **Mood**: `eat`.

#### V6. Bong bóng xà phòng: P1, GĐ3, N, CPU S

- 8–12 bong bóng (vòng tròn viền + đốm sáng, vẽ bằng code, cache theo 3 cỡ) trôi lên từ một điểm ngẫu nhiên trên sàn trong 20 s.
- Pet nhảy chọc vỡ (`leap` thấp); vỡ thì tóe 4 hạt.
- Click bóng → vỡ.

#### V7. Thú lạc ghé thăm: P1, GĐ3, N, CPU S, **0 hình mới**

- Một con thuộc **loài người dùng chưa nuôi**, màu ngẫu nhiên, dùng sprite sẵn có (render qua `spriteCache`), đi vào từ mép.
- Con khách chào 1–2 pet gần nhất (chạm mũi), nói "Xin chào, tớ đi ngang qua thôi!", ngồi 10 s, rồi đi ra mép kia. Tổng 25–35 s.
- Không lưu vào config. Con khách không tương tác gì thêm.
- **Chuột**: click khách → nó vẫy (happy) + bong bóng tên loài. **Không** có nút "nhận nuôi" (xem Câu hỏi mở).

## 3. Bộ điều phối sự kiện (EventDirector)

### 3.1 Quy tắc

1. **Mỗi lúc chỉ chạy 1 sự kiện**, cả lớn lẫn nhỏ. Đơn giản và tránh màn hình rối. Ngoại lệ duy nhất là tuyết đi kèm L1, vì nó là một phần của L1.
2. **Không chạy cùng lượt bướm**: nếu interaction `butterfly` đang chạy thì chờ. Các interaction khác (leapfrog, groom, ride) được phép chạy song song. Pet đang trong interaction thì không được chọn làm vai chính, và không bị kéo vào phản ứng.
3. **Khoảng cách giữa hai sự kiện** theo thanh liveliness (không thêm thanh trượt mới):

| Liveliness | Khoảng chờ ngẫu nhiên | Tỉ lệ sự kiện lớn / nhỏ |
|---|---|---|
| 0 Ít | 45–75 phút | 30 / 70 |
| 1 Vừa (mặc định) | 20–40 phút | 50 / 50 |
| 2 Nhiều | 8–15 phút | 60 / 40 |

4. **Chống lặp**:
   - Cùng một sự kiện cách nhau ≥ 3 giờ; sự kiện lễ trong cửa sổ lễ thì ≥ 45 phút.
   - Không chọn sự kiện trùng **nhóm** với lần ngay trước (vd mưa rồi tuyết), trừ khi đang trong cửa sổ lễ.
   - Lần chạy cuối của từng sự kiện lưu trong `localStorage` khóa `desktop-animal.events.v1`, để khởi động lại app không bị lặp ngay.
5. **Ưu tiên lễ**:
   - Trong cửa sổ lễ, mỗi lượt có **60%** chọn sự kiện của lễ đó, 40% chọn từ pool thường. Pool thường vẫn lọc theo tháng và giờ.
   - **Bảo đảm**: các mốc ghi "bảo đảm" ở trên chạy 1 lần mỗi năm. Director đặt hẹn riêng vượt qua khoảng chờ, nhưng vẫn qua các cổng ở mục 5.
   - Đã chạy thì đánh dấu `guaranteed[id] = năm`.
6. **Cổng chặn** (chỉ hoãn, không hủy; kiểm lại mỗi 10 s):
   - App mới mở < 3 phút (trừ mốc bảo đảm giao thừa và sinh nhật, chỉ cần > 20 s).
   - Không có pet nào đang hiện, hoặc overlay đang ẩn (khay/F4).
   - **Người dùng vắng**: con trỏ không đổi vị trí ≥ 10 phút. Tận dụng `cursor-pos` sẵn có. Không ai xem thì không tốn CPU vẽ sự kiện.
   - **Ứng dụng toàn màn hình hoặc trình chiếu / chế độ không làm phiền**: xem 3.2.
   - Chế độ yên tĩnh F7 (nếu đã có): chặn mọi sự kiện, kể cả bảo đảm.
7. **Chọn sự kiện**: lọc các sự kiện đủ điều kiện (ngày, giờ, tháng, công tắc, cooldown, đủ pet). Chọn theo trọng số = trọng số gốc × hệ số mùa × hệ số lễ. Không có gì đủ điều kiện thì hẹn lại sau 5 phút.
8. **Chi phí khi rảnh**:
   - Director không có `setTimeout` riêng. Nó kiểm `clock >= nextAt` trong `scan()` (1 Hz) sẵn có: một phép so sánh mỗi giây.
   - Lúc không có sự kiện: không cấp phát, không có cluster, không có hitbox, 0 lệnh vẽ.

### 3.2 Tránh ứng dụng toàn màn hình: **khả thi trên Windows**

- **Đề xuất**: trong thread `spawn_platform_tracker` sẵn có, gọi `SHQueryUserNotificationState` (shell32). API này trả `QUNS_BUSY` (app toàn màn hình), `QUNS_RUNNING_D3D_FULL_SCREEN` (game) và `QUNS_PRESENTATION_MODE` (trình chiếu). Đây chính là tín hiệu Windows dùng để chặn thông báo, rất rẻ (1 lời gọi mỗi chu kỳ).
- Khi trạng thái **đổi**, phát event `busy-changed { busy }` sang overlay.
- Thêm phép so khớp rect cửa sổ foreground với rect màn hình làm dự phòng (trùng logic F4).
- F4 (tự ẩn overlay) dùng chung tín hiệu này. Làm director trước thì chỉ làm phần "phát tín hiệu", còn phần ẩn overlay để F4.
- Nếu sự kiện **đang chạy** mà người dùng vào toàn màn hình: kết thúc nhanh. Vật thể bay ra khỏi màn hình trong 1 s; quà chưa mở biến mất; pet `away` được thả về.
- macOS/Linux: **không khả thi rẻ** trong phạm vi hiện tại. Bỏ cổng này ở các nền đó; vẫn còn cổng "người dùng vắng".

### 3.3 Cài đặt

| Trường config | Kiểu | Mặc định | UI |
|---|---|---|---|
| `events` | boolean | **bật** | công tắc "Sự kiện bất ngờ trên màn hình" |
| `weather` | boolean | **bật** | công tắc "Hiệu ứng thời tiết (mưa, tuyết, lá rơi)"; mờ đi khi `events` tắt |
| `birthday` | `"MM-DD"` hoặc `""` | `""` | ô chọn ngày "Sinh nhật của bạn (tùy chọn)" (GĐ4) |

- Tần suất ăn theo thanh "độ sôi nổi" sẵn có. Thêm dòng phụ dưới thanh: "Cũng ảnh hưởng tới sự kiện bất ngờ".
- `sanitizeConfig` kiểm kiểu; `birthday` phải khớp `^\d{2}-\d{2}$` và là ngày hợp lệ.
- Tắt `events` giữa chừng → sự kiện đang chạy kết thúc nhanh như 3.2.

### 3.4 Nút gọi thử

- **Khay**: thêm submenu **"Gọi sự kiện ▸"** gồm "Ngẫu nhiên" và tên từng sự kiện đã làm. Rust phát `trigger-event { id: string | null }` sang overlay, theo mẫu `feed`.
- **Menu chuột phải pet**: thêm mục **"Gọi sự kiện bất ngờ"** (ngẫu nhiên), đặt sau "Nói gì đi!". Với UFO thì nếu gọi từ menu một pet, chính con đó bị bắt.
- **Gọi tay**:
  - Bỏ qua ngày, giờ, cooldown, cổng vắng/toàn màn hình, và chạy được cả khi công tắc `events` tắt (người dùng chủ động).
  - Vẫn giữ luật 1 sự kiện: đang có sự kiện thì sự kiện cũ kết thúc nhanh rồi mới chạy cái mới.
  - Gọi tay **không** tính vào mốc "bảo đảm" và không dời lịch ngẫu nhiên.
- Sự kiện lễ gọi tay ngoài mùa vẫn chạy, để thử. Mục "Ngẫu nhiên" chỉ chọn trong các sự kiện hợp mùa.

## 4. Lịch âm cho Tết và Trung Thu: bảng cứng

- **Đề xuất**: bảng ngày cứng 2026–2035 trong `src/events/calendar.ts`, không thêm thư viện âm lịch (thư viện vài chục KB và phải tính thiên văn lúc chạy).
- Mỗi lần mở app tính 1 lần cho năm hiện tại.

| Năm | Tết (mùng 1 tháng Giêng) | Thứ | Trung Thu (rằm tháng 8) |
|---|---|---|---|
| 2026 | 17/02 | Ba | 25/09 |
| 2027 | 06/02 | Bảy | 15/09 |
| 2028 | 26/01 | Tư | 03/10 |
| 2029 | 13/02 | Ba | 22/09 |
| 2030 | 03/02 | CN | 12/09 |
| 2031 | 23/01 | Năm | 01/10 |
| 2032 | 11/02 | Tư | 19/09 |
| 2033 | 31/01 | Hai | 08/09 |
| 2034 | 19/02 | CN | 27/09 |
| 2035 | 08/02 | Năm | 16/09 |

Dạng dữ liệu:
```ts
const TET: Record<number, string> = { 2026: "02-17", 2027: "02-06", /* … */ 2035: "02-08" };
const MID_AUTUMN: Record<number, string> = { 2026: "09-25", /* … */ 2035: "09-16" };
```

- Mọi so sánh ngày dùng **ngày địa phương của máy**, chỉ so `YYYY-MM-DD`. Cửa sổ lễ = cộng/trừ số ngày trên `Date` địa phương.
- **Sau 2035** (năm không có trong bảng): tắt riêng L2 và L3, các sự kiện khác vẫn chạy. Ghi `console.warn` một lần.
- **Đối chiếu nguồn**:
  - Tết 2026–2028 đã khớp với nguồn công khai (officeholidays, timeanddate). Thứ của Tết 2034 (CN) và 2035 (Năm) khớp với bảng thứ của qppstudio.
  - Trung Thu 2026–2035 khớp với bảng của chinaeducationaltours. Có một nguồn ghi 2032 là 21/09, khác 19/09.
  - Lịch Việt (UTC+7) và lịch Trung (UTC+8) có thể lệch 1 ngày ở vài năm hiếm. Dev cần đối chiếu lại toàn bảng với lịch Việt (lịch âm Hồ Ngọc Đức) trước khi ghép GĐ2. Xem Câu hỏi mở.
- Ngày lễ dương lịch: hằng số `MM-DD` (12-24, 12-25, 12-31, 01-01, 02-14, 03-08, 10-20, 10-31).

## 5. Sprite và hiệu ứng mới (đặc tả cho designer)

Định dạng giống pet: lưới chuỗi ký tự, mỗi ký tự là một màu. Khác pet ở chỗ dùng **bảng màu cố định `EVENT_PALETTE`**, không đổi màu theo người dùng, trừ hộp quà có 3 biến thể palette. Chiều mặc định: quay sang **phải**, code lật khi đi sang trái.

Bảng màu đề xuất (designer chốt mã hex):
- `o` viền tối, `w` trắng, `k` xám, `K` xám đậm;
- `r` đỏ, `R` đỏ đậm, `y` vàng, `Y` cam;
- `g` xanh lá, `G` xanh lá đậm;
- `u` xanh dương, `U` xanh dương đậm;
- `n` nâu, `N` nâu đậm;
- `p` hồng, `v` tím.

Ký tự `r` đã có trong `ICONS`, nên giữ nghĩa đỏ.

**Tái dùng, không vẽ mới**: heart, star, dust, treat, bong bóng chữ, toàn bộ sprite pet (thú lạc V7), anim `drag`/`dizzy`/`eat`/`play`/`sit`/`happy`/`fly`. Những thứ sau **vẽ bằng code, không cần sprite**: tia UFO, giọt mưa, cầu vồng, sao băng, pháo hoa, confetti, bong bóng xà phòng, đom đóm, băng rôn.

| # | Vật thể | GĐ | Kích thước (px sprite) | Frame | fps | Ghi chú |
|---|---|---|---|---|---|---|
| 1 | Xe trượt + 2 tuần lộc + người lái đội mũ đỏ chung chung | 1 | 72×28 | 4 (chân tuần lộc phi) | 8 | dây cương nối; không theo nhân vật thương mại nào |
| 2 | Hộp quà + nơ | 1 | 12×12 (lúc mở cao 16) | 6: đóng, lắc trái, lắc phải, nắp bật, nắp bay, hộp mở | 10 | 3 biến thể palette: đỏ/nơ vàng, xanh lá/nơ đỏ, xanh dương/nơ trắng |
| 3 | Kẹo gậy | 1 | 6×10 | 1 | – | đồ trong quà |
| 4 | Quả bóng nhỏ | 1 | 7×7 | 2 (lăn) | 8 | dùng chung với F8/Z2 nếu plan khác vẽ rồi |
| 5 | Bông tuyết | 1 | 1×1, 3×3, 5×5 | 1 mỗi cỡ | – | trắng + viền xanh nhạt `u` cho cỡ 5 |
| 6 | UFO | 1 | 40×16 | 4 (đèn viền chạy vòng) | 8 | vòm kính, thân xám, đèn vàng/hồng |
| 7 | Phong bao lì xì | 2 | 8×12 | 2 (lắc) | 6 | đỏ, viền vàng, hoa văn vàng đơn giản |
| 8 | Lân | 2 | 40×28 | 4 (đầu ngẩng–cúi, chân bước) | 8 | đầu lân + thân vải, đỏ/vàng; không vẽ người múa (chỉ thấy 2 cặp chân quần) |
| 9 | Cành mai / đào | 2 | 32×48 | 4 (nở dần), frame cuối đứng yên | 2 | 2 biến thể palette: mai vàng / đào hồng |
| 10 | Cánh hoa | 2 | 3×3 | 2 (lật) | 6 | vàng / hồng |
| 11 | Bóng bay tim | 2 | 10×14 + dây 1×8 | 1 | – | đỏ, hồng |
| 12 | Đám mây xám | 3 | 48×20 | 1, 2 biến thể | – | |
| 13 | Lá | 3 | 5×5 | 2 (lật) | 6 | 3 palette: vàng, cam, nâu |
| 14 | Chim nhỏ (đàn) | 3 | 7×5 | 2 (vỗ cánh) | 8 | bóng tối một màu |
| 15 | Đèn ông sao trên que | 4 | 14×14 + que 1×10 | 2 (lắc) | 4 | đỏ/vàng, nhân đèn vàng sáng |
| 16 | Bánh trung thu | 4 | 8×8 | 1 | – | nướng nâu / dẻo trắng |
| 17 | Trăng tròn | 4 | 24×24 | 1 | – | vàng nhạt, vết lõm nhạt |
| 18 | Bí ngô mặt cười | 4 | 14×12 | 2 (lăn) | 6 | |
| 19 | Ma vải | 4 | 14×16 | 2 (vạt áo phất) | 6 | mắt chấm, dễ thương |
| 20 | Dơi | 4 | 10×6 | 2 | 8 | |
| 21 | Bó hoa | 4 | 10×14 | 1 | – | |
| 22 | Bánh kem + nến | 4 | 20×16 | 3 (lửa nến) + 2 (khói) | 6 | |
| 23 | Khinh khí cầu | 4 | 28×40 | 1 | – | sọc 3 màu, giỏ nâu |
| 24 | Máy bay nhỏ | 4 | 32×14 | 2 (cánh quạt) | 12 | |
| 25 | Xe kem | 4 | 40×28 | 2 (bánh xe) | 6 | ô che sọc |
| 26 | Cây kem ốc quế | 4 | 5×10 | 1, 3 palette | – | |

Tổng GĐ1: **6 vật thể, ~17 frame**.

## 6. Tối ưu CPU và RAM (giữ nguyên đồ họa và độ mượt)

1. **Không sự kiện thì không tốn gì**:
   - Code sự kiện nằm trong module `src/events/`. Mỗi scene là một class **chỉ được khởi tạo khi sự kiện bắt đầu** và bị bỏ tham chiếu khi kết thúc.
   - Ngoài lịch hẹn (vài số), director không giữ gì.
   - Có thể `import()` động từng scene để không tốn RAM bundle. Không bắt buộc, vì code nhỏ.
2. **Cache frame theo sự kiện**:
   - Khi bắt đầu, render mọi frame của vật thể ra `OffscreenCanvas` ở `fxScale` (theo mẫu `spriteCache`). Mỗi lần vẽ chỉ còn 1 `drawImage`.
   - Kết thúc thì xóa cache. RAM đỉnh mỗi sự kiện ≤ 300 KB (lớn nhất là L1).
   - Bitmap tĩnh lớn (cầu vồng, trăng, cành mai) vẽ 1 lần.
3. **Tích hợp dirty-rect**:
   - Scene trả về `FxCluster[]` cùng định dạng Effects, nên `render()` không cần sửa logic.
   - Mỗi vật thể lớn là **một cluster riêng**. Key = id frame + vị trí làm tròn tới pixel màn hình, nên vật đứng yên không bị vẽ lại.
   - Hạt (tuyết, mưa, pháo) gom theo ô lưới 128×128. Chỉ ô có hạt đổi mới bẩn. Không bao giờ xóa cả màn hình.
4. **Trần hạt** (cứng, theo sự kiện): tuyết 80, mưa 60, pháo hoa 84 (3 chùm × 28), confetti 40, cánh hoa 12, lá 15, bong bóng 12, đom đóm 8, vệt sao 8.
   - Hạt sự kiện dùng **mảng cố định tái sử dụng** (pool), không `push`/`filter` mỗi frame, để tránh GC (xem 6.2 của play plan).
5. **Độ mượt**:
   - Vật thể to di chuyển mỗi frame ở 30 Hz như pet (không hạ fps).
   - Anim nội bộ (chân tuần lộc, đèn UFO) theo fps riêng 6–12.
   - Vị trí làm tròn số nguyên, `imageSmoothingEnabled = false`.
6. **Hitbox**: chỉ thêm vào `getHitboxes()` các vật thể **có click** và đang hiện. Danh sách tạo lại khi vật thể đổi, không tạo mỗi frame. `clickThrough` vẫn chỉ gọi IPC khi trạng thái hover đổi.
7. **Cổng "người dùng vắng" và toàn màn hình** (mục 3.1, 3.2) giúp không vẽ khi không ai xem.
8. **Ước lượng**:
   - Lúc rảnh: +0%.
   - Sự kiện nhỏ: < 0,5% một nhân.
   - L1, W3, L2b: 1–3% một nhân trong ≤ 75 s.
   - RAM đỉnh +0,3 MB, trở về như cũ sau sự kiện.
   - Đo bằng Performance panel ở tiêu chí kiểm thử.

## 7. Chia giai đoạn

### GĐ1: director + Giáng sinh (mục tiêu phát hành trước 15/12/2026)

Nội dung:
- `EventDirector`: lịch theo liveliness, chống lặp, lưu `events.v1`, cổng (khởi động, không có pet, vắng, toàn màn hình qua `SHQueryUserNotificationState`), ưu tiên lễ, mốc bảo đảm.
- `calendar.ts` với bảng Tết và Trung Thu đầy đủ ngay từ GĐ1 (dữ liệu nhỏ, GĐ2 dùng luôn).
- Config `events`, `weather` + 2 công tắc trong Cài đặt.
- Khay "Gọi sự kiện ▸" và mục menu pet.
- Hạ tầng scene: cluster, hitbox, click, pool hạt, cache frame, kết thúc nhanh.
- Sự kiện: **L1 Xe tuần lộc phát quà**, **W3 Tuyết rơi**, **V1 UFO bắt cóc**.
- MoodEvent mới: `gift`, `festive`, `scared`, `rescued`, `wet`. Câu thoại VI/EN cho 3 sự kiện.

File dự kiến:
- Mới:
  - `src/events/director.ts`
  - `src/events/calendar.ts`
  - `src/events/scene.ts` (interface + pool hạt + cache)
  - `src/events/art.ts` (EVENT_PALETTE + lưới)
  - `src/events/scenes/sleigh.ts`, `snow.ts`, `ufo.ts`
  - `src/events/traits.ts`
- Sửa:
  - `src/pets/petManager.ts`: giữ director, `scan()`, `render()` thêm cluster scene, `hitboxes`, giao quà, cờ `away`
  - `src/pets/pet.ts`: cờ `away` (không vẽ, không hitbox), nếu cần thêm hàm `look(x)`
  - `src/pets/interaction.ts`: pointerdown xét vật thể sự kiện sau `petAt`, trước `bubbleAt`
  - `src/pets/petMenu.ts`
  - `src/main.ts`: nghe `trigger-event`, `busy-changed`; hitbox
  - `src/pets/mood.ts`
  - `src/pets/phrases.ts`, `src/pets/speech.ts`: topic mới
  - `src/config.ts`
  - `src/settings/*` (UI công tắc)
  - `src-tauri/src/lib.rs`: submenu khay, `trigger-event`, `SHQueryUserNotificationState` trong platform tracker
  - `src-tauri/Cargo.toml`: feature `Win32_UI_Shell` nếu chưa bật

Tiêu chí kiểm thử:
- [ ] Không có sự kiện: Performance panel 60 s cho thấy không có cấp phát hay lệnh vẽ nào từ `src/events/`. CPU chênh ≤ 0,1% so với bản trước.
- [ ] Khay → Gọi sự kiện → "Xe tuần lộc" → xe bay qua trong ≤ 14 s, thả (số pet đang hiện, tối đa 4) + 1 hộp. Mỗi pet chạy tới 1 hộp và mở được; hộp thừa có con nhặt hoặc mờ sau 60 s.
- [ ] Click hộp quà trên sàn → hộp mở, con gần nhất tới nhận. Click vào chỗ trống cạnh hộp → click xuyên xuống app bên dưới.
- [ ] Click xe đang bay → thêm đúng 1 hộp; click lần 2 không thêm.
- [ ] Tuyết: đếm hạt sống không bao giờ > 80. Kết thúc thì mọi hạt biến mất, cache được giải phóng (heap snapshot trước/sau chênh < 50 KB).
- [ ] UFO: pet bị bắt biến mất rồi trở về trên sàn trong ≤ 20 s. Click UFO lúc chiếu tia → pet rơi xuống ngay, có ♥. Mở Cài đặt và đổi màu pet lúc pet đang `away` → pet trở lại bình thường, không kẹt.
- [ ] Đặt ngày máy 24/12 19:00 → trong 3–5 phút sau khi mở có xe tuần lộc; chỉ 1 lần bảo đảm trong ngày.
- [ ] Liveliness "Nhiều" + giảm hằng số thời gian (cờ test) → 2 sự kiện không bao giờ chạy cùng lúc; cùng sự kiện không lặp trong 3 giờ (tính theo đồng hồ giả lập).
- [ ] Mở video YouTube toàn màn hình hoặc PowerPoint trình chiếu → không có sự kiện tự động. Sự kiện đang chạy thì kết thúc ≤ 1 s.
- [ ] Không động chuột 10 phút → không có sự kiện tự động. Động chuột lại → lịch tiếp tục.
- [ ] Tắt "Sự kiện bất ngờ" → sự kiện đang chạy kết thúc. Gọi tay từ khay vẫn chạy.
- [ ] Với 12 pet, scale 4: không có frame > 33 ms trong lúc L1 + tuyết (Performance panel).

### GĐ2: Tết + năm mới (mục tiêu trước 25/12/2026 cho pháo hoa 31/12; Tết trước 29/01/2027)

- L2b Pháo hoa (giao thừa dương và âm), L2a Múa lân + lì xì, L2c Cành mai/đào, L5 Valentine 14/2 (bóng tim).
- Kiểm lại bảng âm lịch với nguồn lịch Việt.
- File: `src/events/scenes/fireworks.ts`, `lion.ts`, `blossom.ts`, `balloons.ts`; `art.ts`; `phrases.ts`.
- Kiểm thử:
  - [ ] Ngày máy 05/02/2027 23:58 → pháo hoa bắt đầu trong phút 00:00 ngày 06/02.
  - [ ] Trần 84 tia luôn đúng.
  - [ ] Ngày 31/01/2027 → sự kiện Tết chiếm khoảng 60% số lượt (đo 50 lượt bằng đồng hồ giả lập).
  - [ ] Cành mai sau khi nở: 0 lệnh vẽ cho vùng cành.

### GĐ3: thời tiết + vui rẻ

- W1 Mưa + W2 Cầu vồng, W4 Lá rơi, W5 Sao băng, W6 Đom đóm, V4 Đàn chim, V6 Bong bóng xà phòng, V7 Thú lạc ghé thăm.
- Bật công tắc `weather` thật sự (GĐ1 chỉ có tuyết).
- Kiểm thử:
  - [ ] Mưa chỉ làm bẩn vùng dưới mây.
  - [ ] Duck/buffalo chạy vào mưa, cat chạy ra.
  - [ ] Pet ngủ không thức.
  - [ ] Thú lạc không bao giờ là loài đã nuôi và không lưu vào config.

### GĐ4: lễ còn lại + vui lớn

- L3 Trung Thu (trước 08/09/2027), L4 Halloween, L5 8/3 và 20/10, L6 Sinh nhật (+ ô ngày sinh), V2 Khinh khí cầu, V3 Máy bay băng rôn, V5 Xe kem, W7 Gió.

## 8. Câu hỏi mở

1. **Mặc định bật "Sự kiện bất ngờ"?** PM chọn **BẬT** ở mức Vừa (20–40 phút/lần), vì đây là điểm vui chính. Nếu người dùng hay họp hoặc chia sẻ màn hình, cổng toàn màn hình chỉ bắt được trình chiếu, không bắt được chia sẻ cửa sổ. Cần người dùng chốt.
2. **Xe tuần lộc có vẽ ông già Noel không?** Đề xuất: người lái **chung chung** (áo và mũ đỏ, râu trắng). Hình tượng này là văn hóa dân gian, không thuộc bản quyền ai, nhưng tránh mọi chi tiết giống quảng cáo thương hiệu. Nếu muốn hoàn toàn trung tính: xe chỉ có tuần lộc, không người lái.
3. **UFO bắt cóc có làm người dùng lo** (pet "biến mất" 5–8 s)? Đề xuất giữ, vì có thể cứu bằng click và pet luôn quay về. Có thể thêm tùy chọn loại trừ, nhưng PM đề xuất **không** thêm công tắc riêng (đơn giản).
4. **Thú lạc V7 có nút "Nhận nuôi"?** Đề xuất **không** ở GĐ3: tránh thêm pet ngoài ý muốn và đụng giới hạn 12. Nếu thích, GĐ sau thêm mục trong menu chuột phải của khách.
5. **Bảng âm lịch**: Trung Thu 2032 có nguồn ghi 21/09 thay vì 19/09. Lịch Việt và lịch Trung có thể lệch ở vài năm. Dev cần đối chiếu toàn bảng với lịch âm Việt Nam trước GĐ2. Muốn chạy sau 2035 thì cập nhật bảng (1 dòng/năm) hoặc khi đó mới thêm thư viện.
6. **Sinh nhật pet** (ngày tạo pet) cũng là dịp hay, nhưng config chưa lưu ngày tạo. Đề xuất để sau. Nếu làm thì thêm `createdAt` vào `PetConfig`; plan cài đặt cần đồng ý.
7. **Âm thanh**: app hiện không có âm thanh, nên plan này không đề xuất (leng keng, trống lân chỉ thể hiện bằng chữ). Muốn thêm thì phải có công tắc riêng, mặc định tắt.
8. **Phụ thuộc plan khác**:
   - Quà, lì xì, bánh nên dùng lớp `GroundItem` của `pm-play-actions-plan.md` nếu nó xong trước. Ngược lại, plan đó nên dùng lại pool hạt và cache của `src/events/scene.ts`. Hai bên cần chốt ai xây trước.
   - L3 cần B6 "đi theo đầu đàn", L5 cần B3 "chia đồ ăn" (`pm-pet-actions-plan.md`). Nếu chưa có thì L3 cho pet đi theo đèn bằng `walkTo` đơn giản.
9. **F4 tự ẩn khi toàn màn hình** chưa có trong code. Đề xuất GĐ1 của plan này làm phần tín hiệu `busy-changed` (Rust), F4 dùng lại. Cần người dùng đồng ý gộp thứ tự.
10. **Trâu, bò, lợn to hơn** (câu hỏi 5 của play plan): ảnh hưởng `fxScale` của vật thể sự kiện. Đề xuất tính `fxScale` theo scale người dùng chọn, không theo hệ số loài.

### Chốt (điều phối, người dùng cho phép tự quyết)
1. BẬT, mức theo liveliness. 2. Người lái chung chung (áo/mũ đỏ, râu trắng). 3. Giữ UFO, không công tắc riêng. 4. Không. 5. Đối chiếu bảng âm lịch khi làm GĐ4 (Trung Thu). 6. Để sau. 7. Không âm thanh. 8. Lớp vật thể sàn do dev play-actions GĐ1 xây trước (đang làm); sự kiện dùng lại. 9. Đồng ý: GĐ1 sự kiện làm tín hiệu toàn màn hình. 10. fxScale theo scale người dùng.
