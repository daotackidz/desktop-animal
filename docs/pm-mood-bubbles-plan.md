# Kế hoạch: tâm trạng và bong bóng lời thoại

Tác giả: Agent PM. Trạng thái: **chờ người dùng duyệt**. Nối tiếp `docs/pm-pet-actions-plan.md` (E0 bong bóng ký hiệu, E1 khung tương tác đã làm).

Ký hiệu: **Độ khó** S ≤ 1 ngày, M 2–3 ngày, L ≥ 1 tuần. **CPU** S không đổi, M tăng nhẹ (< 0,3% một nhân), L cần đo trước. **Ưu tiên** P0 làm ngay, P1 nên làm, P2 để sau.

## 1. Hiện trạng liên quan (đọc từ code)

- `effects.bubble(owner, x, y, text, size, life)` vẽ hộp góc cắt, viền `#3a2340`, nền trắng, `fillText` font `bold (9 + 2×size)px sans-serif`. Mỗi pet một bong bóng; mờ ở 25% cuối đời.
- `Pet.say(effects, text, life = 1.2)` đặt bong bóng trên đỉnh `visibleBounds`. Đang dùng cho `? ! ♥ ♪` và tiếng kêu `CALLS` (`Gâu!`, `Meo~`…) trong `petManager.ts`.
- **Ba điểm phải sửa trước khi cho bong bóng chứa câu dài:**
  1. `bounds()` lấy hình vuông bán kính `font × (số ký tự × 0,5 + 2)`. Với câu 20 ký tự ở size 1, vùng xóa khoảng 264×264 px, kéo theo vẽ lại cả các pet đứng gần. Cần tính đúng hình chữ nhật của hộp.
  2. `drawBubble` gọi `measureText` ở mỗi lần vẽ. Nên đo một lần lúc tạo rồi lưu bề rộng.
  3. Bong bóng đứng yên tại chỗ tạo. Câu dài 3–4 giây mà pet đi 40 px/s thì bong bóng bị bỏ lại.
- Đã có: `liveliness` 0/1/2 (`LIVELINESS` gồm gap, max, rest, butterfly), `cooldowns` theo khóa, `restUntil`, `scan()` mỗi 1 giây, `render()` chỉ vẽ vùng bẩn. CSP `default-src 'self'`, không tải font ngoài, nên dùng font hệ thống (Segoe UI có đủ dấu tiếng Việt).

## 2. Mô hình tâm trạng

**Chỉ số** (mỗi pet, số thực 0–100):

| Chỉ số | Mặc định | Trôi tự nhiên (mỗi tick 5 giây) | Ngưỡng tâm trạng |
|---|---|---|---|
| Vui | 60 | trôi dần về 50 | ≥ 75: **Vui** |
| Năng lượng | 80 | thức −0,1; chạy, leo, chơi −0,25; ngủ, nằm +0,6 | < 25: **Mệt** |
| No | 80 | −0,05 (từ 100 xuống 30 mất khoảng 2 giờ) | < 30: **Đói** |
| Chán | 20 | +0,2 nếu 60 giây qua không có sự kiện nào | ≥ 60: **Chán**; nếu chỉ có 1 pet hoặc 10 phút chưa gặp con nào thì thành **Cô đơn** |
| Bực | 0 | −1 | ≥ 50: **Khó chịu** |

- **Phấn khích** không có chỉ số riêng. Đó là cờ `excitedUntil`, bật 15 giây sau một sự kiện vui lớn.
- **Chóng mặt** gắn với state `dizzy`, không cần chỉ số.
- **Tâm trạng trội** chọn theo thứ tự ưu tiên: Chóng mặt > Khó chịu > Đói > Mệt > Phấn khích > Chán/Cô đơn > Vui > Bình thường.

**Sự kiện** (cộng hoặc trừ ngay khi xảy ra, hook vào hàm sẵn có):

| Sự kiện (hàm) | Vui | NL | No | Chán | Bực | Phấn khích |
|---|---|---|---|---|---|---|
| Được vuốt `pat()` | +8 | | | −20 | −10 | |
| Vuốt ≥ 5 lần trong 10 giây | | | | | +15 | |
| Ăn bánh `eat()` qua `feed`/`feedPet` | +15 | +5 | +45 | −30 | −20 | có |
| Thua tranh bánh, `forgetFood()` khi đang seek | −5 | | | | +10 | |
| Tự gặm, state `eat` từ NEXT | | | +5 | | | |
| Bị ném mạnh, `endDrag` > `TUMBLE_SPEED` | −5 | | | −20 | +20 | có |
| Chóng mặt, vào `dizzy` | −5 | −5 | | | +10 | |
| Bị kéo `startDrag` khi đang ngủ | | | | | +25 | |
| Bị đánh thức `toggleSleep` | | | | | +15 | |
| Gọi về `dropAt`/`summon` | +3 | | | −15 | | |
| Chào nhau, nhảy cóc, chải lông, cõng (kết thúc êm) | +10 | −3 | | −40 | −10 | có |
| Bướm bay qua (bắt đầu) | +5 | | | −30 | | có |
| Bướm bay mất (kết thúc) | −3 | −5 | | | +5 | |
| Leo tường `climb` | +3 | −5 | | −10 | | |
| Chạy theo chuột `toggleChase` (bật) | +10 | −5 | | −40 | | có |
| Con trỏ đứng yên ≤ 3 × chiều cao pet, ≥ 3 giây (xét ở tick) | +2 | | | −5 | | |
| Giờ khuya 23h–5h | | trôi ×2 | | | | |

**Chi phí CPU:** 5 số cho mỗi pet. Tick mỗi 5 giây, gộp vào `scan()` bằng một bộ đếm. Sự kiện chỉ cộng trừ số. Không đáng kể.

**Lưu giữa các lần mở app (đề xuất: có lưu, gọn):**
- Khóa riêng `desktop-animal.mood.v1`, tách khỏi config để không bắn `config-changed`. Lưu `{id: {vui, nl, no, chan, t}}`.
- Chỉ overlay ghi, 60 giây một lần và lúc `beforeunload`. Pet đã xóa thì bỏ mục của nó lúc nạp.
- Khi mở lại:
  - **Bực** về 0, **Năng lượng** = 80 (coi như đã ngủ lúc app tắt);
  - **No** giảm theo nửa tốc độ thời gian vắng nhưng không thấp hơn 35, để mở app ra không đói ngay;
  - **Chán** = 30;
  - vắng ≥ 8 giờ thì một pet nói câu "Lâu quá mới gặp!".

## 3. Khi nào nói

**Ba nguồn câu**, đều đi qua một bộ điều phối `SpeechDirector` trong `PetManager`:

1. **Câu sự kiện:** nói ngay khi có sự kiện ở bảng trên, với xác suất `p_event`. Ưu tiên cao nhất.
2. **Câu tâm trạng:** mỗi 10 giây, với mỗi pet hết cooldown, roll `p_mood` và nói theo tâm trạng trội. Tâm trạng "Bình thường" thì 50% nói câu theo loài, 50% im.
3. **Câu theo giờ, nhắc nhở, hội thoại:** xem các mục 4.3, 4.4, 4.5.

**Tần suất theo "Mức sôi động"** (dùng lại thanh có sẵn), cộng thêm công tắc riêng "Cho pet nói chuyện":

| | Ít | Vừa | Nhiều |
|---|---|---|---|
| Cooldown mỗi pet (câu tâm trạng) | 180 s | 90 s | 45 s |
| Giãn cách toàn màn hình giữa 2 câu bắt đầu | 30 s | 15 s | 8 s |
| Số bong bóng chữ cùng lúc tối đa (từ 8 pet: +1) | 1 | 2 | 3 |
| `p_event` | 30% | 50% | 70% |
| `p_mood` mỗi lần xét | 5% | 10% | 20% |
| Hội thoại 2 con, cooldown cặp | 10 phút | 5 phút | 3 phút |

- Câu sự kiện không bị giãn cách toàn màn hình chặn, nhưng vẫn theo giới hạn số bong bóng cùng lúc và cooldown ngắn 8 giây mỗi pet.
- Bong bóng ký hiệu một ký tự (`? ! ♥ ♪`) giữ nguyên như cũ, không tính vào hạn mức.
- **Không nói khi:** pet đang `drag` (trừ câu sự kiện "bị kéo"), `fall`, `climb` lúc đang leo, `ride` lúc đang nhảy lên, overlay tạm dừng, pet bị "Im lặng". Ngủ thì chỉ nói mớ, 1 lần mỗi giấc, xác suất 20%.
- **Câu tâm trạng chỉ phát khi pet đứng yên** (idle, sit, lie, eat, groom). Pet đang walk thì 50% dừng lại ngồi rồi mới nói. Cách này rẻ hơn kéo bong bóng chạy theo.
- **Thời gian hiển thị:** `life = clamp(1,6 + 0,09 × số ký tự, 2, 4,5)` giây. "Hứ!" hiện 2 giây, câu 24 ký tự hiện khoảng 3,8 giây. Câu nhắc nhở cộng thêm 1,5 giây.

**Chống che nhau:**
- Trước khi hiện, tính hộp của bong bóng mới. Nếu chạm hộp bong bóng chữ đang sống:
  1. nâng bong bóng mới lên trên bong bóng kia, tối đa 1 tầng, đuôi kéo dài thành vạch;
  2. vẫn chạm, hoặc chạm mép trên, thì xếp hàng chờ ≤ 2 giây;
  3. quá 2 giây thì bỏ câu đó (câu tâm trạng) hoặc rút thành ký hiệu `!` (câu sự kiện).
- Trong hội thoại 2 con, mỗi lúc chỉ có một bong bóng. Lượt sau bắt đầu khi lượt trước tắt, cách 0,25 giây.

## 4. Thư viện câu thoại

Quy ước:
- Mỗi câu ≤ 24 ký tự. Chỉ dùng ký hiệu có trong font hệ thống: `♪ ♥ ~ … ! ?`. Không dùng emoji màu (xem mục 6).
- `{lửa}`, `{hạt}` là icon pixel, làm ở P2. Khi chưa có thì bỏ token đi.
- Câu loài trộn vào nhóm tâm trạng với tỉ lệ 30%. `{kêu}` là tiếng kêu trong `CALLS`.

### 4.1 Theo tâm trạng

- **Vui**
  - VI: Hôm nay vui ghê! · Đời đẹp quá ♪ · Hí hí~ · Yêu cả thế giới ♥ · Tâm trạng 10 điểm! · La la la ♪ · Nắng đẹp ghê á · Mình ổn lắm nha!
  - EN: Life is good ♪ · Happy happy! · Best day ever! · Feeling great~ · Yay! ♥
- **Phấn khích**
  - VI: Ối ối ối! · Chơi nữa đi!!! · Vui quá trời! · Tới luôn bạn ơi! · Hú hú hú! · Không ngồi yên nổi!
  - EN: Again! Again! · Wheee~! · So much fun!! · Let's gooo! · Zoomies time!
- **Chán**
  - VI: Chán quá à… · Có ai không ta? · Đếm pixel chơi… · Hôm nay dài ghê · Kiếm gì làm đi · Ai chơi với mình? · Ngồi đếm mây…
  - EN: So bored… · Nothing to do… · Entertain me! · Hello? Anyone? · Is it Friday yet?
- **Cô đơn**
  - VI: Một mình buồn ghê · Bạn mình đâu rồi? · Nhớ bạn quá… · Ước có bạn chơi · Ai ôm mình cái… · Thêm bạn cho em đi!
  - EN: Kinda lonely… · Miss my friends · Need a buddy · Hug please?
- **Mệt**
  - VI: Buồn ngủ quá… · Mí mắt nặng trĩu · Cho ngủ 5 phút… · Hết pin rồi… · Oáp… · Mệt xỉu luôn
  - EN: So sleepy… · Low battery… · Nap time? · Five more minutes · Yaaawn…
- **Đói**
  - VI: Đói bụng quá… · Bụng kêu ọc ọc · Có gì ăn không? · Cho miếng bánh đi · Nhớ đồ ăn ghê · Ăn xong mới chơi!
  - EN: I'm hungry! · Snack please? · Tummy rumbles… · Feed me~ · Is it lunch yet?
- **Khó chịu**
  - VI: Hứ! · Giận rồi đó nha · Đừng có chọc! · Bực mình ghê · Để yên coi! · Không chơi nữa!
  - EN: Hmph! · Not cool! · Leave me alone · Grr… · I'm upset!

### 4.2 Theo sự kiện

- **Được vuốt**
  - VI: Sướng quá à~ · Gãi chỗ này nữa · Thương ghê ♥ · Hì hì nhột! · Thêm cái nữa!
  - EN: Purr-fect ♥ · More pets pls · That tickles! · Love you ♥
  - Vuốt quá nhiều: Đủ rồi mà! · Rụng lông mất! · Okay, enough!
- **Được ăn**
  - VI: Ngon tuyệt cú mèo! · Măm măm ♪ · No căng bụng · Cảm ơn nha ♥ · Ăn nữa được hông?
  - EN: Yummy! · Nom nom nom · Thank you ♥ · Best snack ever
  - Thua tranh ăn: Hụt mất rồi… · Phần em đâu? · Too slow…
- **Bị ném, chóng mặt**
  - VI: Á á á! · Chóng mặt quá… · Sao bay vòng vòng · Ai ném em vậy? · Bay cao quá trời! · Đầu quay mòng mòng
  - EN: Wheeeee! · Whoa, dizzy… · Ouch! · Stars everywhere
- **Bị kéo**
  - VI: Thả em xuống! · Đi đâu đây ta? · Cao quá à! · Ê ê từ từ!
  - EN: Put me down! · Where to? · Whoa, so high!
- **Bị gọi về**
  - VI: Có mặt! · Dạ em đây! · Gọi gì đó? · Tới liền!
  - EN: Here I am! · You called? · On my way!
- **Bị đánh thức**
  - VI: Đang ngủ mà… · Ơ… sáng rồi à? · Cho ngủ tiếp đi · Mơ đẹp dang dở!
  - EN: Huh? Wha…? · I was dreaming! · Five more mins…
- **Tự dậy:** Ngủ ngon ghê! · Khỏe re rồi! · Feeling fresh!
- **Nói mớ** (chữ nghiêng, nền mờ 70%): …bánh… ngon… · Zz… cá… · zz… treats…
- **Leo tường**
  - VI: Mình là ninja! · Leo cao nữa nè · Đừng nhìn xuống… · Nhìn xa ghê!
  - EN: Spider-pet! · Look at me! · Don't look down
- **Bướm hụt**
  - VI: Hụt rồi! Tiếc ghê · Bướm ơi chờ với! · Lần sau nhé bướm · Suýt nữa thôi!
  - EN: So close! · Come back, bug! · Next time!
- **Chạy theo chuột**
  - VI: Đợi em với! · Chuột chạy đâu đó? · Đuổi theo nè! · Sắp bắt được rồi!
  - EN: Wait for me! · Catch you! · Almost got it!
- **Con trỏ ở gần**
  - VI: Ủa, chuột hả? · Muốn chơi hả? · Nhìn gì đó? · Gãi đầu em đi!
  - EN: Hi there! · Pet me? · Watcha doing?
- **Mở lại sau ≥ 8 giờ:** Lâu quá mới gặp! · Nhớ bạn ghê ♥ · Long time no see!

### 4.3 Theo loài

- **Mèo**
  - VI: Meo~ đói rồi · Meo meo ♪ · Cá đâu rồi ta? · Ghét thứ Hai ghê · Hộp giấy đâu? · Đẩy ly xuống chơi? · Ngủ 16 tiếng thôi
  - EN: Meow~ · Got tuna? · I knock things over
- **Chó**
  - VI: Woof! Chơi đi! · Gâu gâu ♪ · Ném bóng đi mà! · Vẫy đuôi nè! · Đi dạo không? · Ai là bé ngoan?
  - EN: Woof! · Walkies?! · Good boy? Me!
- **Chim**
  - VI: Chíp chíp ♪ · Hót cho nghe nè · Hạt kê đâu rồi? · Bay cao lắm đó! · Cánh mỏi quá…
  - EN: Tweet tweet ♪ · Birb mode on · Seeds please!
- **Thỏ**
  - VI: Cà rốt đâu ta? · Tai em dài nè! · Nhảy tưng tưng! · Hí hí~ · Gặm gặm gặm…
  - EN: Carrot time? · Hop hop hop! · Binky!
- **Hamster**
  - VI: Hạt hướng dương! {hạt} · Má phồng xíu nè · Giấu hạt kĩ rồi · Chạy bánh xe nào · Đừng lấy hạt em! · Chít chít!
  - EN: Sunflower seeds! · Cheeks full~ · Wheel time!
- **Rồng**
  - VI: Grr… lửa nè {lửa} · Grào! · Rồng con nè! · Canh kho báu nè · Hắt xì… ra khói · Đừng sợ, em hiền
  - EN: Rawr! · Tiny but mighty · Smoke… oops {lửa}

### 4.4 Theo giờ (mỗi khung giờ một lần mỗi ngày, một pet ngẫu nhiên nói)

- **Sáng 5h–10h**, lần đầu trong ngày: Chào buổi sáng! · Dậy rồi nè ♪ · Cà phê chưa? · Ngày mới vui nha! · Good morning! · Rise and shine!
- **Trưa 11h30–13h30:** Trưa rồi, ăn đi! · Nghỉ trưa xíu nha · Ăn cơm chưa đó? · Lunch time! · Take a break~
- **Chiều 17h–18h:** Sắp hết giờ rồi! · Về nhà thôi nào · Almost done!
- **Khuya 23h–4h** (nhắc lại mỗi 30 phút, tối đa 3 lần): Khuya rồi, ngủ thôi · Mắt thâm bây giờ! · Mai làm tiếp nha · Đi ngủ đi mà… · It's late! · Sleep, human!
- **Thứ Bảy, Chủ Nhật**, một lần: Cuối tuần rồi! ♪ · Weekend vibes~

### 4.5 Nhắc nhở người dùng (đề xuất **tắt mặc định**)

- Chỉ nhắc khi con trỏ có di chuyển trong 2 phút gần nhất (người dùng đang ngồi máy) và overlay không tạm dừng.
- Lịch: nghỉ mắt 60 phút một lần, uống nước 90 phút, vận động 120 phút. Không nhắc trong 22h–7h.
- Pet nói là con gần con trỏ nhất. Không lặp lại nếu người dùng đang bật "Im lặng".
- Câu:
  - VI: Uống nước đi nè! · Nghỉ mắt xíu nha · Nhìn xa 20 giây · Đứng dậy vươn vai · Thẳng lưng lên nào! · Chớp mắt đi nè · Hít thở sâu nào
  - EN: Drink water! · Rest your eyes · Stretch time! · Sit up straight~ · Deep breath~

### 4.6 Hội thoại 2 con (A mở lời, B đáp)

Kích hoạt:
- sau `greet()` 40%, thay cho tim;
- khi B4 "thì thầm" (nếu làm) hoặc hai con cùng sit/idle, cách ≤ 1,5 × bề rộng;
- khi bắt đầu chải lông hoặc nhảy cóc: dùng kịch bản tương ứng, lời thoại chèn đúng giai đoạn.

Cả cuộc hội thoại dùng chung một ngôn ngữ.

| # | Tình huống | Lượt |
|---|---|---|
| D1 | Gặp nhau | A: Chào bạn! · B: Hế lô! ♥ |
| D2 | Hỏi thăm | A: Khỏe không? · B: Khỏe re! Còn bạn? · A: Hơi đói… · B: Mình cũng vậy |
| D3 | Rủ chơi | A: Đuổi bắt không? · B: Chơi luôn! · A: Bắt được rồi! |
| D4 | Cùng đói | A: Bạn ăn chưa? · B: Chưa, đói xỉu · A: Xin bánh đi! · B: {kêu} người ơi~ |
| D5 | Chải lông | A: Đứng yên nha · B: Nhột quá! · A: Sắp xong rồi · B: Cảm ơn nha ♥ |
| D6 | Cùng chán | A: Chán ghê… · B: Đi dạo không? · A: Ok luôn! |
| D7 | Khuya | A: Khuya rồi đó · B: Ngủ chung nha? · A: Zzz… |
| D8 | Chó – mèo | A (chó): Chơi không?! · B (mèo): Hứ, không! · A: Đi mà~ · B: …thôi được |
| D9 | Rồng – bất kỳ | A (rồng): Grào! · B: Ối, hết hồn! · A: Đùa thôi mà ♥ |
| D10 | Ai đó – hamster | A: Cho miếng hạt? · B (hamster): Không! Của em! · A: Keo ghê… |
| D11 | Nhảy cóc | A: Nhảy nè! · B: Tới lượt mình! |
| D12 | Cõng | Con cưỡi: Đi nào ngựa ơi! · Con cõng: Nặng quá à… |
| D13 | EN | A: Hi friend! · B: Hey! ♥ — A: Wanna play? · B: Yes! Tag! — A: Nice fur! · B: Thanks ♥ |

## 5. Ngôn ngữ

- Mỗi câu gắn nhãn `vi` hoặc `en` trong `src/pets/lines.ts`. Đây là file dữ liệu tĩnh; app chỉ gọi mạng ở nguồn dự phòng tại mục 10.
- Cài đặt có ô chọn **"Ngôn ngữ lời thoại"**: Tiếng Việt (mặc định, khớp giao diện) / English / Trộn.
  - Trộn: mỗi câu roll 70% tiếng Việt, 30% tiếng Anh.
  - Hội thoại thì roll một lần cho cả cuộc.
- Tiếng kêu (`CALLS`) và ký hiệu dùng chung cho mọi ngôn ngữ.

## 6. Hiển thị

**Kiểu bong bóng**
- Giữ kiểu hiện có (hộp góc cắt 1 ô pixel, viền `#3a2340`, đuôi nhọn ở đáy) để đồng bộ với bong bóng ký hiệu.
- Nền nhạt theo tâm trạng, chữ luôn màu viền để dễ đọc trên mọi hình nền:
  - Vui: trắng;
  - Phấn khích: `#fff4c2`;
  - Chán, Cô đơn: `#ece8f6`;
  - Mệt: `#e4eefc`;
  - Đói: `#ffe9d6`;
  - Khó chịu: `#ffdada`;
  - Nhắc nhở: `#e3f7e6` cộng 1 ô vạch xanh bên trái để người dùng phân biệt.
- Không tô màu theo pet, vì dễ trùng với màu lông và khó đọc.

**Kích thước:** đã theo `fxSize` (= chiều cao / 30). Font chữ = 9 + 2 × size, nên pet scale 1 dùng 11 px, scale 4 dùng khoảng 15–17 px. Bề rộng tối đa 24 ký tự, không xuống dòng.

**Xuất hiện, biến mất**
- "Pop" 2 bậc: 0,1 giây ở 70% kích thước, sau đó 100%. Mờ dần giữ như cũ.
- Tổng khoảng 10 lần vẽ lại cho mỗi bong bóng.
- **Không gõ từng chữ:** gõ từng chữ cần khoảng 20 lần vẽ lại cho mỗi câu. Nếu muốn có thì làm bản gõ theo từ (≤ 5 lần vẽ), ở P2.

**Emoji:** không dùng emoji màu trong `fillText`. Emoji trên canvas lệch phong cách pixel, bề rộng đo không ổn định, lại vẽ chậm hơn. Dùng ký hiệu chữ `♪ ♥ ~ …` và, ở P2, 2 icon pixel 5×5 vẽ bằng `drawPixels` có sẵn: `{lửa}`, `{hạt}`.

**Vị trí**
- **Bám theo pet:** thêm `effects.moveBubble(owner, x, y)`, gọi trong `Pet.update` khi tâm pet lệch ≥ 1 ô pixel. `renderKey` đã lượng tử hóa theo ô, nên không vẽ thừa.
- **Sát mép trên:** nếu `y0 < 2` thì đặt bong bóng xuống dưới chân, đuôi chỉ lên. Pet ở trên cùng thì dưới chân luôn còn chỗ.
- **Sát mép trái, phải:** kẹp hộp trong màn hình. Đuôi vẫn ở trên đầu pet, kẹp trong hộp cách mép 2 ô.
- **Đang leo tường:** chỉ nói câu sự kiện "leo tường" khi đã bám yên. Bong bóng đặt lệch vào phía trong màn hình, đuôi chéo.
- **Bị kéo:** câu "bị kéo" bám theo pet. Ném ra thì tắt bong bóng ngay, tiếp đất mới nói câu chóng mặt.

**CPU (bắt buộc)**
- Sửa `bounds()` để trả về đúng hộp của bong bóng (mục 1). Lưu bề rộng đo được vào particle.
- Chỉ vẽ lại khi pop, khi bám theo pet sang ô mới và khi mờ theo 8 bậc.
- Ở mức Vừa, trung bình khoảng 1 câu mỗi 15–30 giây, tức dưới 1 lần vẽ thêm mỗi giây.
- Mục tiêu: tăng ≤ 0,3% một nhân với 4 pet. Đo 5 phút, so với mốc hiện tại (2 pet ≈ 9–11%).

**Biểu tượng tâm trạng:** **không** hiện icon thường trực trên đầu, vì vừa rối mắt vừa phải vẽ thêm. Tâm trạng thể hiện qua câu nói, màu nền bong bóng, và dòng "Tâm trạng: …" trong menu chuột phải.

## 7. Tương tác người dùng

- **Click vào bong bóng:** đề xuất **không bắt click** ở GĐ 1. Bong bóng nằm ngoài hitbox nên chuột vẫn xuyên qua, không cản người dùng bấm vào ứng dụng bên dưới.
  - P2 (tùy chọn): đưa hộp bong bóng vào `getHitboxes`. Click thì bong bóng tắt sớm, pet đáp "Hì!", Vui +3.
- **Menu chuột phải** (`petMenu.ts`):
  - dòng xám không bấm được: "Tâm trạng: Vui ♥" (hoặc Mệt…, Đói…);
  - "Im lặng 10 phút" / "Cho nói lại", áp dụng cho con này;
  - "Nói gì đi!": nói một câu theo tâm trạng ngay, bỏ qua cooldown.
- **Cài đặt, mục Chung** (`renderGeneral`):
  - công tắc **"Cho pet nói chuyện"**, bật mặc định;
  - ô chọn **"Ngôn ngữ lời thoại"**;
  - công tắc **"Nhắc nghỉ ngơi, uống nước"**, tắt mặc định.
  - Thêm 3 trường vào `AppConfig` là `talk`, `talkLang`, `reminders`, kiểm tra trong `sanitizeConfig`.
  - Tắt "Cho pet nói chuyện" thì vẫn giữ bong bóng ký hiệu và vẫn tính tâm trạng.

## 8. Hành động đi kèm tâm trạng

- Nhân trọng số bảng `NEXT` lúc `pickWeighted`. Hệ số kẹp trong 0,5–2 nên mọi state cũ vẫn còn cơ hội. Dùng animation sẵn có, **0 khung vẽ mới**.

| Tâm trạng | Điều chỉnh |
|---|---|
| Chán | walk ×1,5, dig ×1,5, spin ×1,5, sit ×0,7 |
| Cô đơn | 20% mỗi lần chọn walk thì `walkTo` về con gần nhất cùng mặt đỡ (dùng `approach`) |
| Mệt | sleep ×2, lie ×2, run ×0,5, fly ×0,5; xác suất ngáp ×2 |
| Đói | eat ×1,5; khi có bánh thì chạy nhanh hơn ×1,15 |
| Vui | play ×1,5, run ×1,3; sau `happy` thì 30% nhảy cẫng (`leap(0, -300)` 2 lần, dùng `fall`) |
| Phấn khích | run ×1,5, spin ×1,5; vào `happy` thì 50% nhảy cẫng |
| Khó chịu | groom ×1,5; xác suất chào nhau ×0,5; bị vuốt thì 30% quay lưng (lật `facing`) thay vì `happy` |

- Nhảy cẫng không chạy khi đứng trên mép cửa sổ hẹp (cùng quy tắc A3 trong plan trước).

## 9. Bảng tổng quan

| # | Hạng mục | Độ khó | CPU | Ưu tiên |
|---|---|---|---|---|
| M1 | Sửa bong bóng: đúng `bounds`, lưu bề rộng, bám pet, kẹp mép, pop | S | S (giảm vùng vẽ) | P0 |
| M2 | Mô hình tâm trạng + hook sự kiện + tick 5 giây | M | S | P0 |
| M3 | `SpeechDirector`: cooldown, giới hạn toàn màn hình, theo Mức sôi động, chống che | M | S | P0 |
| M4 | Thư viện câu `lines.ts` (mục 4.1–4.3) + ngôn ngữ | S | S | P0 |
| M5 | Cài đặt: "Cho pet nói chuyện", "Ngôn ngữ lời thoại" | S | S | P0 |
| M6 | Màu nền theo tâm trạng | S | S | P1 |
| M7 | Hội thoại 2 con (D1–D13) | M | S | P1 |
| M8 | Câu theo giờ (4.4) | S | S | P1 |
| M9 | Menu chuột phải: tâm trạng, Im lặng 10 phút, Nói gì đi | S | S | P1 |
| M10 | Hành động theo tâm trạng (mục 8) | M | S | P1 |
| M11 | Lưu tâm trạng giữa các lần mở | S | S | P1 |
| M12 | Nhắc nhở người dùng + công tắc | S | S | P2 |
| M13 | Click bong bóng (vào hitbox) | S | S | P2 |
| M14 | Icon pixel `{lửa}` `{hạt}`, gõ theo từ, nói mớ chữ nghiêng | S | M (gõ chữ) | P2 |
| M15 | Xoay vòng không lặp (túi câu) cho thư viện có sẵn | S | S | P0 (gộp vào M3) |
| M16 | Nguồn câu online dự phòng: lệnh Rust, lọc, cache, công tắc, bong bóng 2 dòng | M | S (1 lần mỗi ngày) | P2 |

**Giai đoạn**

| GĐ | Nội dung | Lý do |
|---|---|---|
| 1 | M1–M5 | Pet nói theo tâm trạng và sự kiện, có công tắc tắt. Sửa `bounds` trước để không tăng CPU |
| 2 | M6–M11 | Cá tính rõ hơn: trò chuyện với nhau, theo giờ, hành vi đổi theo tâm trạng |
| 3 | M12–M14 | Phần thêm, có rủi ro gây phiền (nhắc nhở) hoặc chiếm click |
| 4 | M16 | Cần quyết định về quyền riêng tư và nguồn. Phải chạy thật vài tuần trước để biết thư viện có sẵn có thực sự "hết" không |

- Mỗi GĐ đo CPU (4 pet, 5 phút, tăng ≤ 0,3% một nhân).
- Có test đơn vị cho:
  - mô hình tâm trạng (sự kiện → chỉ số → tâm trạng trội);
  - điều phối (cooldown, hạn mức);
  - mọi câu trong `lines.ts` ≤ 24 ký tự.

## 10. Nguồn câu online (chỉ dự phòng)

**Khi nào dùng**
- Mỗi nhóm (tâm trạng hoặc sự kiện × ngôn ngữ) có một "túi" câu đã xáo trộn. Nói lần lượt, không lặp cho tới khi túi rỗng (M15). Túi rỗng thì xáo lại.
- "Hết danh sách" nghĩa là túi của nhóm đó đã rỗng ít nhất 1 lần **trong ngày**. Từ lúc đó tới hết ngày, cứ 3 câu thì có 1 câu lấy từ cache online của nhóm (nếu còn); 2 câu kia vẫn từ túi đã xáo lại.
- Câu online đã nói thì đánh dấu, không nói lại trong 7 ngày.
- Chỉ áp dụng cho câu tâm trạng (4.1). Câu sự kiện, loài, giờ, nhắc nhở và hội thoại luôn dùng thư viện có sẵn.

**Nguồn đề xuất** (miễn phí, không cần key, chỉ có tiếng Anh). Chưa tìm được API tiếng Việt nào ổn định. Giới hạn gọi và giấy phép dưới đây ghi theo hiểu biết hiện có, **phải kiểm tra lại trên trang chính thức trước khi làm**.

| Nguồn | URL (GET) | Loại câu | Giới hạn | Giấy phép |
|---|---|---|---|---|
| JokeAPI v2 | `https://v2.jokeapi.dev/joke/Any?safe-mode&type=single&amount=10&lang=en&blacklistFlags=nsfw,religious,political,racist,sexist,explicit` | câu đùa một dòng | 120 lần/phút; 10 câu mỗi lần | code MIT; nội dung chưa rõ |
| Advice Slip | `https://api.adviceslip.com/advice/search/{từ khóa}`, từ khóa cố định: sleep, friend, food, smile | lời khuyên ngắn | trả kết quả cache khoảng 2 giây | chưa ghi rõ |
| ZenQuotes | `https://zenquotes.io/api/quotes` | trích dẫn, 50 câu mỗi lần | khoảng 5 lần / 30 giây | bản miễn phí yêu cầu ghi nguồn |

Đề xuất: JokeAPI (có sẵn safe-mode) + Advice Slip. ZenQuotes để dự bị vì bắt buộc ghi nguồn; nếu dùng thì ghi nguồn trong Cài đặt.

**Lọc nội dung** (chạy trên máy, trước khi lưu cache)
- Độ dài ≤ 40 ký tự, quá thì bỏ. Câu > 24 ký tự xuống 2 dòng (bong bóng 2 dòng chỉ dùng cho câu online), thời gian hiển thị tối đa 5 giây.
- Bỏ câu có xuống dòng, URL, `@`, `#`, chữ số dài, hoặc ký tự ngoài Latin và tiếng Việt. Bỏ tên tác giả của trích dẫn.
- Danh sách từ chặn đặt trong code: khoảng 150 từ tiếng Anh thô tục, kỳ thị, chính trị, tôn giáo, bạo lực, chết chóc. So khớp theo cả từ và chữ thường.
- JokeAPI: luôn bật `safe-mode` và `blacklistFlags`. Chỉ lấy `type=single`, vì câu đùa hai vế không vừa bong bóng.
- **Ánh xạ sang tâm trạng:**
  - trước hết theo từ khóa: sleep, tired, rest, nap → Mệt; food, eat, pizza, hungry, lunch → Đói; friend, together, alone, miss → Cô đơn;
  - nếu không có từ khóa thì theo loại: câu đùa → Vui, Phấn khích hoặc Chán; lời khuyên và trích dẫn → Chán hoặc Bình thường;
  - không bao giờ dùng câu online cho Khó chịu.

**Tần suất gọi và cache**
- Tối đa 1 đợt tải mỗi ngày, 5 phút sau khi mở app.
- Chỉ tải khi cache còn dưới 50 câu chưa dùng. Mỗi đợt ≤ 6 request: JokeAPI 3 lần × 10 câu, Advice Slip 3 từ khóa. Các request cách nhau 3 giây, timeout 5 giây.
- Cache ở localStorage khóa `desktop-animal.online-lines.v1`: tối đa 300 câu, kèm `source`, `mood`, `usedAt`. Câu cũ nhất bị bỏ trước.
- Mất mạng, lỗi HTTP hoặc JSON hỏng thì im lặng bỏ qua và mai thử lại. Vẫn xoay vòng thư viện có sẵn, không báo lỗi.

**Bảo mật, quyền riêng tư**
- Đề xuất **gọi mạng trong Rust**: thêm lệnh Tauri `fetch_online_lines()` dùng `reqwest` (rustls), danh sách URL cố định trong code, JS không truyền URL vào.
  - **Ưu điểm:**
    - CSP giữ nguyên, webview vẫn không có quyền ra mạng;
    - không vướng CORS;
    - kiểm soát được timeout, kích thước phản hồi (≤ 64 KB) và User-Agent chung chung (`desktop-pet`).
  - **Nhược điểm:** thêm dependency, file cài đặt nặng thêm khoảng 1–2 MB; phải viết thêm một lệnh Rust.
- **Cách khác:** `fetch` trong webview, mở `connect-src` đúng 2–3 domain trên. Viết nhanh hơn, nhưng nới CSP, có thể vướng CORS, và mọi đoạn script trong webview đều ra mạng được tới các domain đó.
- **Dù chọn cách nào:**
  - chỉ GET thuần, không cookie, không header nhận dạng;
  - không gửi tên pet, cấu hình hay bất kỳ dữ liệu người dùng nào;
  - chỉ lưu văn bản đã lọc, không lưu HTML hay JSON thô.
- **Rủi ro còn lại:** địa chỉ IP và giờ gọi lộ cho bên thứ ba; nội dung bên thứ ba có thể đổi, bộ lọc không bắt hết mọi câu.

**Cài đặt:** công tắc "Lấy thêm câu nói từ Internet", đề xuất **tắt mặc định**.
- Lý do:
  - app vốn chạy offline hoàn toàn, nên bật mạng phải là lựa chọn của người dùng;
  - nội dung bên ngoài không kiểm soát được 100%;
  - nguồn chỉ có tiếng Anh, nên với ngôn ngữ mặc định Tiếng Việt thì gần như không có ích.
- Dòng mô tả dưới công tắc: "Mỗi ngày tải tối đa một lần câu đùa và lời khuyên tiếng Anh từ jokeapi.dev và adviceslip.com. Không gửi dữ liệu của bạn."
- Khi "Ngôn ngữ lời thoại" là Tiếng Việt: công tắc bị làm mờ, kèm gợi ý chọn English hoặc Trộn.

**Dịch sang tiếng Việt:** đề xuất **không dịch**.
- Dịch cần dịch vụ ngoài (Google Translate không chính thức, LibreTranslate công khai, DeepL cần key). Như vậy là gửi thêm dữ liệu cho bên thứ ba và phụ thuộc thêm một dịch vụ.
- Câu đùa chơi chữ dịch ra thường mất nghĩa, và câu dịch có thể sinh từ không phù hợp mà bộ lọc tiếng Việt chưa bắt được.

## 11. Cần người dùng duyệt

- [ ] Mô hình 5 chỉ số + Phấn khích tức thời (mục 2)
- [ ] Lưu tâm trạng giữa các lần mở (mục 2, cuối)
- [ ] Bảng tần suất theo Mức sôi động + công tắc "Cho pet nói chuyện" bật mặc định
- [ ] Thư viện câu mục 4 (sửa, xóa hoặc thêm câu tùy ý)
- [ ] Ngôn ngữ mặc định Tiếng Việt, có tùy chọn English / Trộn
- [ ] Không emoji màu, không gõ từng chữ, không icon tâm trạng thường trực
- [ ] Click xuyên qua bong bóng ở GĐ 1
- [ ] Menu chuột phải thêm 3 mục (mục 7)
- [ ] Hành động theo tâm trạng (mục 8)
- [ ] Nhắc nhở người dùng, tắt mặc định
- [ ] Xoay vòng câu không lặp (túi câu)
- [ ] Nguồn câu online dự phòng (mục 10): nguồn JokeAPI + Advice Slip, gọi qua Rust, tắt mặc định, không dịch
- [ ] Chia giai đoạn 1 → 2 → 3 → 4

**Câu hỏi mở**
- **Q1. Tần suất:** dùng chung thanh "Mức sôi động", hay cần thanh riêng "Mức hay nói" (Tắt / Ít / Vừa / Nhiều)? Đề xuất: dùng chung, cộng công tắc bật/tắt.
- **Q2. Nhắc nhở:** tắt mặc định có hợp không? Lịch 60/90/120 phút có ổn không?
- **Q3. Giọng văn:** cho phép đùa nhẹ về người dùng ("Sleep, human!", "Ghét thứ Hai") hay chỉ để pet nói về bản thân?
- **Q4. Lưu tâm trạng:** có muốn pet "đói" theo thời gian thực khi app tắt không? Đề xuất: giảm nửa tốc độ, sàn 35.
- **Q5. Khó chịu:** có nên để pet giận ("Hứ!", quay lưng) khi bị ném hoặc vuốt quá nhiều, hay giữ pet luôn hiền?
- **Q6. Tên pet:** có muốn chèn tên vào câu ("Mèo 2 ơi, chơi đi!") không? Tên dài sẽ phá giới hạn 24 ký tự.
- **Q7. Nguồn online:** chọn JokeAPI + Advice Slip, hay thêm ZenQuotes (phải ghi nguồn)? Có chấp nhận chỉ có tiếng Anh không?
- **Q8. Online mặc định:** bật hay tắt? Đề xuất: tắt, vì quyền riêng tư và vì app vốn offline.
- **Q9. Dịch:** có cần dịch câu online sang tiếng Việt không? Đề xuất: không, vì phải gửi văn bản cho dịch vụ thứ ba và câu đùa dịch ra thường mất nghĩa.
