import type { PetKind } from "../sprites/types";

/** Thư viện câu thoại tĩnh (docs/pm-mood-bubbles-plan.md mục 4). Mỗi câu ≤ 24 ký tự. */

export type Lang = "vi" | "en";
export type Lines = Record<Lang, readonly string[]>;

export type MoodName = "dizzy" | "annoyed" | "hungry" | "tired" | "excited" | "bored" | "lonely" | "happy" | "normal";

export const CALLS: Record<PetKind, string> = { dog: "Gâu!", cat: "Meo~", bird: "Chíp!", rabbit: "Hí!", hamster: "Chít!", dragon: "Grào!", penguin: "Quác quác!", duck: "Cạp cạp!", rooster: "Ò ó o!", pig: "Ụt ịt!", buffalo: "Nghé ọ!", cow: "Ụm bò!" };

/** Gà trống gáy (L5). */
export const CROW_LINES: Lines = { vi: ["Ò ó o o!", "Ò ó o… o!"], en: ["Cock-a-doodle-doo!"] };

export const MOOD_LABELS: Record<MoodName, string> = {
  dizzy: "Chóng mặt",
  annoyed: "Khó chịu",
  hungry: "Đói…",
  tired: "Mệt…",
  excited: "Phấn khích!",
  bored: "Chán",
  lonely: "Cô đơn",
  happy: "Vui ♥",
  normal: "Bình thường",
};

export const MOOD_LINES: Record<Exclude<MoodName, "normal" | "dizzy">, Lines> = {
  happy: {
    vi: ["Hôm nay vui ghê!", "Đời đẹp quá ♪", "Hí hí~", "Yêu cả thế giới ♥", "Tâm trạng 10 điểm!", "La la la ♪", "Nắng đẹp ghê á", "Mình ổn lắm nha!"],
    en: ["Life is good ♪", "Happy happy!", "Best day ever!", "Feeling great~", "Yay! ♥"],
  },
  excited: {
    vi: ["Ối ối ối!", "Chơi nữa đi!!!", "Vui quá trời!", "Tới luôn bạn ơi!", "Hú hú hú!", "Không ngồi yên nổi!"],
    en: ["Again! Again!", "Wheee~!", "So much fun!!", "Let's gooo!", "Zoomies time!"],
  },
  bored: {
    vi: ["Chán quá à…", "Có ai không ta?", "Đếm pixel chơi…", "Hôm nay dài ghê", "Kiếm gì làm đi", "Ai chơi với mình?", "Ngồi đếm mây…"],
    en: ["So bored…", "Nothing to do…", "Entertain me!", "Hello? Anyone?", "Is it Friday yet?"],
  },
  lonely: {
    vi: ["Một mình buồn ghê", "Bạn mình đâu rồi?", "Nhớ bạn quá…", "Ước có bạn chơi", "Ai ôm mình cái…", "Thêm bạn cho em đi!"],
    en: ["Kinda lonely…", "Miss my friends", "Need a buddy", "Hug please?"],
  },
  tired: {
    vi: ["Buồn ngủ quá…", "Mí mắt nặng trĩu", "Cho ngủ 5 phút…", "Hết pin rồi…", "Oáp…", "Mệt xỉu luôn"],
    en: ["So sleepy…", "Low battery…", "Nap time?", "Five more minutes", "Yaaawn…"],
  },
  hungry: {
    vi: ["Đói bụng quá…", "Bụng kêu ọc ọc", "Có gì ăn không?", "Cho miếng bánh đi", "Nhớ đồ ăn ghê", "Ăn xong mới chơi!"],
    en: ["I'm hungry!", "Snack please?", "Tummy rumbles…", "Feed me~", "Is it lunch yet?"],
  },
  annoyed: {
    vi: ["Hứ!", "Giận rồi đó nha", "Đừng có chọc!", "Bực mình ghê", "Để yên coi!", "Không chơi nữa!"],
    en: ["Hmph!", "Not cool!", "Leave me alone", "Grr…", "I'm upset!"],
  },
};

export type EventTopic =
  | "pat" | "patTooMuch" | "eat" | "lostFood" | "thrown" | "drag" | "summon" | "woken" | "wakeUp"
  | "sleepTalk" | "climb" | "butterflyMiss" | "chase" | "cursorNear" | "welcome" | "bubbleClick"
  | "relieved" | "cleaned" | "disgust" | "zoomies" | "shake"
  | "toy" | "scratch" | "roll" | "drink" | "sneeze" | "dustbath" | "perch"
  | "slide" | "wallow" | "swim" | "ruminate" | "worm"
  | "sleighSeen" | "sleighClick" | "giftOpen" | "snowLove" | "snowHate"
  | "ufoTaken" | "ufoBack" | "ufoRescued" | "ufoWatch" | "ufoScared" | "ufoGreet"
  | "fireworksSeen" | "newYear" | "lionSeen" | "lionScared" | "lixiOpen" | "blossomSeen" | "balloonSeen" | "balloonPop"
  | "rainLove" | "rainHate" | "rainbowSeen" | "leafSeen" | "starSeen" | "wishMade" | "fireflySeen" | "flockSeen" | "bubbleSeen" | "bubblePop" | "guestSeen" | "guestHi"
  | "lanternSeen" | "lanternSpin" | "mooncake" | "ghostSeen" | "ghostChase" | "ghostPop" | "candy"
  | "bouquetSeen" | "bouquetGive" | "bouquetThanks" | "birthdayWish" | "birthdayBlow"
  | "hotairSeen" | "hotairDrop" | "icecartSeen" | "icecreamEat" | "windGust" | "windSeen"
  | "shareGive" | "followLead" | "bouquetSniff" | "windBrace";

export const EVENT_LINES: Record<EventTopic, Lines> = {
  pat: { vi: ["Sướng quá à~", "Gãi chỗ này nữa", "Thương ghê ♥", "Hì hì nhột!", "Thêm cái nữa!"], en: ["Purr-fect ♥", "More pets pls", "That tickles!", "Love you ♥"] },
  patTooMuch: { vi: ["Đủ rồi mà!", "Rụng lông mất!"], en: ["Okay, enough!"] },
  eat: { vi: ["Ngon tuyệt cú mèo!", "Măm măm ♪", "No căng bụng", "Cảm ơn nha ♥", "Ăn nữa được hông?"], en: ["Yummy!", "Nom nom nom", "Thank you ♥", "Best snack ever"] },
  lostFood: { vi: ["Hụt mất rồi…", "Phần em đâu?"], en: ["Too slow…"] },
  thrown: {
    vi: ["Á á á!", "Chóng mặt quá…", "Sao bay vòng vòng", "Ai ném em vậy?", "Bay cao quá trời!", "Đầu quay mòng mòng"],
    en: ["Wheeeee!", "Whoa, dizzy…", "Ouch!", "Stars everywhere"],
  },
  drag: { vi: ["Thả em xuống!", "Đi đâu đây ta?", "Cao quá à!", "Ê ê từ từ!"], en: ["Put me down!", "Where to?", "Whoa, so high!"] },
  summon: { vi: ["Có mặt!", "Dạ em đây!", "Gọi gì đó?", "Tới liền!"], en: ["Here I am!", "You called?", "On my way!"] },
  woken: { vi: ["Đang ngủ mà…", "Ơ… sáng rồi à?", "Cho ngủ tiếp đi", "Mơ đẹp dang dở!"], en: ["Huh? Wha…?", "I was dreaming!", "Five more mins…"] },
  wakeUp: { vi: ["Ngủ ngon ghê!", "Khỏe re rồi!"], en: ["Feeling fresh!"] },
  sleepTalk: { vi: ["…bánh… ngon…", "Zz… cá…"], en: ["zz… treats…"] },
  climb: { vi: ["Mình là ninja!", "Leo cao nữa nè", "Đừng nhìn xuống…", "Nhìn xa ghê!"], en: ["Spider-pet!", "Look at me!", "Don't look down"] },
  butterflyMiss: { vi: ["Hụt rồi! Tiếc ghê", "Bướm ơi chờ với!", "Lần sau nhé bướm", "Suýt nữa thôi!"], en: ["So close!", "Come back, bug!", "Next time!"] },
  chase: { vi: ["Đợi em với!", "Chuột chạy đâu đó?", "Đuổi theo nè!", "Sắp bắt được rồi!"], en: ["Wait for me!", "Catch you!", "Almost got it!"] },
  cursorNear: { vi: ["Ủa, chuột hả?", "Muốn chơi hả?", "Nhìn gì đó?", "Gãi đầu em đi!"], en: ["Hi there!", "Pet me?", "Watcha doing?"] },
  welcome: { vi: ["Lâu quá mới gặp!", "Nhớ bạn ghê ♥"], en: ["Long time no see!"] },
  bubbleClick: { vi: ["Hì!"], en: ["Hehe!"] },
  relieved: { vi: ["Nhẹ cả người~", "Xong rồi nha!", "Phù… nhẹ bụng ghê", "Hông ai thấy đâu ha"], en: ["Ahh, much better~", "All done!", "Nobody saw that"] },
  cleaned: { vi: ["Cảm ơn nha!", "Sạch bong rồi ♥", "Hì, ngại ghê…", "Người tốt quá ♥"], en: ["Thank you!", "Squeaky clean ♥", "Oops, thanks!"] },
  disgust: { vi: ["Ai làm đây…", "Eo ơi!", "Né ra né ra…", "Hông phải em nha!"], en: ["Ew, who did this?", "Yuck!", "Not mine!"] },
  zoomies: { vi: ["Vèo vèo vèo!", "Không ai cản nổi!", "Chạy nè chạy nè!", "Tăng tốc nào!"], en: ["Zoom zoom!", "Can't stop me!", "Wheee!"] },
  shake: { vi: ["Rũ rũ rũ~", "Giũ lông xíu nè", "Phủi bụi cái đã", "Bông xù rồi nè!"], en: ["Shake shake~", "Fluff mode!", "Brrr~"] },
  toy: { vi: ["Bắt được rồi nè!", "Lăn đi, lăn đi!", "Của em hết!"], en: ["Got it!", "Roll, roll, roll!", "Mine, all mine!"] },
  scratch: { vi: ["Mài móng cái đã~", "Móng sắc chưa nè?"], en: ["Sharpening claws~", "Scratch scratch!"] },
  roll: { vi: ["Lăn một vòng nè!", "Sướng cái bụng~"], en: ["Belly time~", "Roll roll roll!"] },
  drink: { vi: ["Ực ực ực~", "Mát quá đi!"], en: ["Glug glug~", "So refreshing!"] },
  sneeze: { vi: ["Hắt xì!"], en: ["Achoo!"] },
  dustbath: { vi: ["Tắm bụi sướng ghê!", "Bụi bay mù mịt~"], en: ["Dust bath time!", "Dusty and happy~"] },
  perch: { vi: ["Chỗ cao mát ghê~", "Ngủ trên cao nha"], en: ["Nap spot found~", "Sleeping up high"] },
  slide: { vi: ["Trượt bụng nè!", "Vèo~ mát ghê!"], en: ["Belly slide!", "Wheee, ice!"] },
  wallow: { vi: ["Bùn mát ghê~", "Sình lầy sướng quá!"], en: ["Mud spa time~", "Mud is life!"] },
  swim: { vi: ["Bơi thôi nào!", "Nước mát ghê ♪"], en: ["Splish splash!", "Pond time ♪"] },
  ruminate: { vi: ["Nhai nhai nhai…", "Ợ… nhai lại tí"], en: ["Chew chew chew…", "Second helping~"] },
  worm: { vi: ["Có giun kìa!", "Bới bới… hết rồi"], en: ["Found a worm!", "Dig dig dig…"] },
  sleighSeen: { vi: ["Xe tuần lộc kìa!", "Ông già tuyết ơi!", "Quà từ trời rơi~"], en: ["Reindeer! Look!", "Santa, over here!", "Gifts from above!"] },
  sleighClick: { vi: ["Thêm quà kìa!"], en: ["More gifts!"] },
  giftOpen: { vi: ["Quà! Quà của tớ!", "Hộp này kêu leng keng…", "Ôi bất ngờ quá ♥", "Cảm ơn ông già Noel!"], en: ["Presents!", "Is that one mine?", "Best gift ever ♥", "Thanks, Santa!"] },
  snowLove: { vi: ["Tuyết rơi kìa!", "Lạnh mà vui ghê!", "Bông tuyết ơi ♥"], en: ["Snow day!", "Wheee, snow!", "Catch a flake!"] },
  snowHate: { vi: ["Lạnh run người…", "Ướt lông mất rồi", "Brr… vào nhà thôi"], en: ["Brrr, so cold…", "My feathers!", "Too chilly…"] },
  ufoTaken: { vi: ["Á á á! Thả em ra!", "Cứu với! Bay rồi!", "Ai nhấc em đó?!"], en: ["Aaah! Put me down!", "Help! I'm flying!"] },
  ufoBack: { vi: ["Phù… về tới rồi!", "Đĩa bay đó nha!", "Có quà vũ trụ nè!"], en: ["I'm back! Whoa…", "Aliens exist!", "Brought a souvenir!"] },
  ufoRescued: { vi: ["Cảm ơn đã cứu em!", "Hú hồn luôn!"], en: ["You saved me!", "Phew, thanks!"] },
  ufoWatch: { vi: ["Thả bạn tao ra!", "Đĩa bay đáng ghét!"], en: ["Hey, let go!", "Bad saucer!"] },
  ufoScared: { vi: ["Ối! Chạy thôi!", "Người ngoài hành tinh!"], en: ["Run away!", "Aliens! Hide!"] },
  ufoGreet: { vi: ["Bạn về rồi!", "Kể nghe nào!"], en: ["Welcome back!", "Tell us all!"] },
  fireworksSeen: { vi: ["Pháo hoa kìa!", "Đẹp quá trời ♥", "Bùm! Sáng rực!"], en: ["Fireworks!", "So pretty ♥", "Boom! Look up!"] },
  newYear: { vi: ["Chúc mừng năm mới!", "Năm mới vui nha ♥"], en: ["Happy New Year!", "Cheers to the year!"] },
  lionSeen: { vi: ["Lân tới rồi!", "Múa lân kìa!", "Tùng tùng tùng!"], en: ["Lion dance!", "Here comes the lion!"] },
  lionScared: { vi: ["Ối, lân to quá!", "Lùi lại, lùi lại…"], en: ["Whoa, so big!", "Back up, back up…"] },
  lixiOpen: { vi: ["Chúc mừng năm mới!", "Lì xì của em!", "Phát tài phát lộc!"], en: ["Happy Lunar New Year!", "Lucky money!", "Good fortune!"] },
  blossomSeen: { vi: ["Hoa nở rồi kìa!", "Xuân sang rồi ♥", "Thơm ghê~"], en: ["Blossoms! Spring!", "Smells so nice~"] },
  balloonSeen: { vi: ["Bóng bay tim kìa!", "Yêu thương bay lên~", "Valentine vui nha ♥"], en: ["Heart balloons!", "Love is in the air", "Happy Valentine's ♥"] },
  balloonPop: { vi: ["Bụp! Mưa tim ♥", "Tim bay tứ tung!"], en: ["Pop! Hearts!", "Love rain ♥"] },
  rainLove: { vi: ["Mưa mát quá đi!", "Tắm mưa nè ♪", "Nhảy vũng nước thôi!"], en: ["Splish, splash!", "Love the rain!", "Puddle time ♪"] },
  rainHate: { vi: ["Ướt hết lông rồi!", "Chạy vào trú mau!", "Mưa gì mà ướt thế…"], en: ["Rain! My fur!", "Run for cover!", "I'm all wet…"] },
  rainbowSeen: { vi: ["Đẹp quá…", "Cầu vồng kìa!", "Bảy sắc luôn ♥"], en: ["So pretty…", "A rainbow!", "Seven colors ♥"] },
  leafSeen: { vi: ["Lá rơi kìa!", "Thu sang rồi~", "Lá vàng bay bay"], en: ["Falling leaves!", "Autumn is here~", "Leaves, leaves!"] },
  starSeen: { vi: ["Ước gì…", "Mau ước đi!", "Sao băng kìa!"], en: ["Make a wish!", "Shooting star!", "Wish quick!"] },
  wishMade: { vi: ["Điều ước được ghi nhận!"], en: ["Wish received!"] },
  fireflySeen: { vi: ["Đom đóm kìa!", "Lấp lánh quá ♥", "Đèn nhỏ biết bay!"], en: ["Fireflies!", "Tiny glowing lights", "So sparkly ♥"] },
  flockSeen: { vi: ["Chim bay kìa!", "Đàn chim ơi!", "Bay xa thế~"], en: ["Look, birds!", "Flying south?", "Bye, birdies!"] },
  bubbleSeen: { vi: ["Bong bóng kìa!", "Bay lên nè~", "Bóng xà phòng ♪"], en: ["Bubbles!", "Pop them all!", "So floaty~"] },
  bubblePop: { vi: ["Bụp!", "Vỡ rồi nè!", "Chọc trúng rồi!"], en: ["Pop!", "Got one!", "Splat!"] },
  guestSeen: { vi: ["Có khách kìa!", "Bạn mới hả?"], en: ["A visitor!", "Who's that?"] },
  guestHi: { vi: ["Chào! Tớ đi ngang qua!"], en: ["Hi! Just passing by!"] },
  lanternSeen: { vi: ["Đèn ông sao kìa!", "Rước đèn thôi nào!", "Trung Thu vui ghê ♪"], en: ["Star lantern!", "Lantern parade!", "Mid-Autumn fun ♪"] },
  lanternSpin: { vi: ["Đèn xoay vòng nè!", "Lấp lánh quá ♥"], en: ["Spin, lantern!", "So sparkly ♥"] },
  mooncake: { vi: ["Bánh trung thu ngon!", "Bánh dẻo nè ♥", "Ăn bánh ngắm trăng~"], en: ["Mooncake time!", "So yummy ♥", "Cake and moon~"] },
  ghostSeen: { vi: ["Ma kìa! Ối!", "Hú hồn! Có ma!", "Chạy mau chạy mau!"], en: ["A ghost! Eek!", "Boo! Run away!", "Hide, hide!"] },
  ghostChase: { vi: ["Đuổi theo nó!", "Ma đâu, ra đây!"], en: ["Get that ghost!", "Come back here!"] },
  ghostPop: { vi: ["Bụp! Hết ma rồi", "Phù, ma tan rồi ♥"], en: ["Poof! It's gone", "Phew, no more ghost"] },
  candy: { vi: ["Kẹo ngọt quá ♥", "Cho kẹo hay bị ghẹo!", "Kẹo của em nè!"], en: ["Sweet candy ♥", "Trick or treat!", "My candy!"] },
  bouquetSeen: { vi: ["Hoa rơi kìa!", "Thơm quá đi~", "Hoa đẹp ghê ♥"], en: ["Flowers!", "Smells lovely~", "So pretty ♥"] },
  bouquetGive: { vi: ["Tặng bạn nè ♥", "Hoa này của bạn!"], en: ["For you ♥", "These are yours!"] },
  bouquetThanks: { vi: ["Cảm ơn nha ♥", "Thơm quá đi~"], en: ["Thank you ♥", "Aww, lovely!"] },
  birthdayWish: { vi: ["Chúc mừng sinh nhật!", "Sinh nhật vui vẻ nha!", "Tuổi mới thật vui ♥", "Bánh kem kìa!"], en: ["Happy birthday!", "Make a wish!", "Hip hip hooray!"] },
  birthdayBlow: { vi: ["Phù~ tắt nến rồi!", "Thổi nến nào!"], en: ["Blow it out!", "Hooray! ♥"] },
  hotairSeen: { vi: ["Khinh khí cầu kìa!", "Bay cao quá~", "Cho em đi với!"], en: ["Hot air balloon!", "So high up~", "Take me along!"] },
  hotairDrop: { vi: ["Rơi đồ kìa!", "Quà từ trời rơi~"], en: ["Something fell!", "A gift from above!"] },
  icecartSeen: { vi: ["Xe kem tới rồi!", "Kem! Kem! Kem!", "Ting ting~ có kem!"], en: ["Ice cream cart!", "Ice cream! ♪", "I scream for ice cream"] },
  icecreamEat: { vi: ["Kem mát ghê ♥", "Ngọt lịm luôn!", "Liếm liếm~"], en: ["So cold, so good", "Yum, yum ♥", "Lick lick~"] },
  windGust: { vi: ["Ui gió!", "Gió thổi bay em!", "Ối, bay mất!"], en: ["Whoa, wind!", "Blown away!", "Oof, gusty!"] },
  windSeen: { vi: ["Gió mạnh ghê!", "Mát mà lạnh~"], en: ["Big gusts!", "Breezy~"] },
  shareGive: { vi: ["Chia bạn nè ♥", "Ăn chung nha!"], en: ["Let's share ♥", "Have some!"] },
  followLead: { vi: ["Theo mình nè ♪", "Đi dạo thôi!"], en: ["Follow me ♪", "Let's go!"] },
  bouquetSniff: { vi: ["Thơm quá đi ♥", "Hoa gì thơm thế?"], en: ["Smells lovely ♥", "Ooh, flowers!"] },
  windBrace: { vi: ["Gió to quá!", "Bám chặt nào!", "Ngồi xuống thôi…"], en: ["So windy!", "Hold on tight!", "Staying low…"] },
};

export const KIND_LINES: Record<PetKind, Lines> = {
  cat: {
    vi: ["Meo~ đói rồi", "Meo meo ♪", "Cá đâu rồi ta?", "Ghét thứ Hai ghê", "Hộp giấy đâu?", "Đẩy ly xuống chơi?", "Ngủ 16 tiếng thôi"],
    en: ["Meow~", "Got tuna?", "I knock things over"],
  },
  dog: {
    vi: ["Woof! Chơi đi!", "Gâu gâu ♪", "Ném bóng đi mà!", "Vẫy đuôi nè!", "Đi dạo không?", "Ai là bé ngoan?"],
    en: ["Woof!", "Walkies?!", "Good boy? Me!"],
  },
  bird: {
    vi: ["Chíp chíp ♪", "Hót cho nghe nè", "Hạt kê đâu rồi?", "Bay cao lắm đó!", "Cánh mỏi quá…"],
    en: ["Tweet tweet ♪", "Birb mode on", "Seeds please!"],
  },
  rabbit: {
    vi: ["Cà rốt đâu ta?", "Tai em dài nè!", "Nhảy tưng tưng!", "Hí hí~", "Gặm gặm gặm…"],
    en: ["Carrot time?", "Hop hop hop!", "Binky!"],
  },
  hamster: {
    vi: ["Hạt hướng dương! {hạt}", "Má phồng xíu nè", "Giấu hạt kĩ rồi", "Chạy bánh xe nào", "Đừng lấy hạt em!", "Chít chít!"],
    en: ["Sunflower seeds!", "Cheeks full~", "Wheel time!"],
  },
  dragon: {
    vi: ["Grr… lửa nè {lửa}", "Grào!", "Rồng con nè!", "Canh kho báu nè", "Hắt xì… ra khói", "Đừng sợ, em hiền"],
    en: ["Rawr!", "Tiny but mighty", "Smoke… oops {lửa}"],
  },
  penguin: {
    vi: ["Lạnh mới sướng!", "Trượt bụng nào!", "Cá đâu rồi ta?", "Mặc vest sẵn nè", "Lạch bạch ♪"],
    en: ["Waddle waddle", "Fish please!", "Slide time!"],
  },
  duck: {
    vi: ["Cạp cạp ♪", "Đi bơi không?", "Bèo ngon ghê", "Lạch bạch lạch bạch", "Vịt con nè!"],
    en: ["Quack!", "Pond time?", "Got bread?"],
  },
  rooster: {
    vi: ["Ò ó o! Dậy đi!", "Thóc đâu rồi?", "Gà trống oai ghê", "Bới bới bới…", "Ai gáy hay hơn?"],
    en: ["Cock-a-doodle!", "Rise and shine!", "Corn please!"],
  },
  pig: {
    vi: ["Ụt ịt ♪", "Ăn no rồi ngủ", "Bùn đâu ta?", "Mũi em xinh không?", "Thêm cám nha"],
    en: ["Oink oink!", "Mud spa time", "More snacks?"],
  },
  buffalo: {
    vi: ["Nghé ọ…", "Ra đồng thôi!", "Cỏ non ngon ghê", "Sừng em đẹp không?", "Tắm bùn mát quá"],
    en: ["Moo… ish", "Mud bath time", "Big but gentle"],
  },
  cow: {
    vi: ["Ụm bò~", "Cỏ ngon quá!", "Nhai nhai nhai…", "Leng keng ♪", "Sữa tươi nè!"],
    en: ["Moo!", "Grass is great", "Chew chew…"],
  },
};

export type TimeSlot = "morning" | "noon" | "evening" | "night" | "weekend";

export const TIME_LINES: Record<TimeSlot, Lines> = {
  morning: { vi: ["Chào buổi sáng!", "Dậy rồi nè ♪", "Cà phê chưa?", "Ngày mới vui nha!"], en: ["Good morning!", "Rise and shine!"] },
  noon: { vi: ["Trưa rồi, ăn đi!", "Nghỉ trưa xíu nha", "Ăn cơm chưa đó?"], en: ["Lunch time!", "Take a break~"] },
  evening: { vi: ["Sắp hết giờ rồi!", "Về nhà thôi nào"], en: ["Almost done!"] },
  night: { vi: ["Khuya rồi, ngủ thôi", "Mắt thâm bây giờ!", "Mai làm tiếp nha", "Đi ngủ đi mà…"], en: ["It's late!", "Sleep, human!"] },
  weekend: { vi: ["Cuối tuần rồi! ♪"], en: ["Weekend vibes~"] },
};

export type ReminderTopic = "eyes" | "water" | "move";

export const REMINDER_LINES: Record<ReminderTopic, Lines> = {
  eyes: { vi: ["Nghỉ mắt xíu nha", "Nhìn xa 20 giây", "Chớp mắt đi nè"], en: ["Rest your eyes"] },
  water: { vi: ["Uống nước đi nè!"], en: ["Drink water!"] },
  move: { vi: ["Đứng dậy vươn vai", "Thẳng lưng lên nào!", "Hít thở sâu nào"], en: ["Stretch time!", "Sit up straight~", "Deep breath~"] },
};

export type DialogueTag = "groom" | "leapfrog" | "ride" | "hungry" | "bored" | "night";

/** Lượt chẵn do A nói, lượt lẻ do B nói. `{kêu}` là tiếng kêu của người nói. */
export interface Dialogue {
  lang: Lang;
  turns: readonly string[];
  tag?: DialogueTag;
  a?: PetKind;
  b?: PetKind;
}

export const DIALOGUES: readonly Dialogue[] = [
  { lang: "vi", turns: ["Chào bạn!", "Hế lô! ♥"] },
  { lang: "vi", turns: ["Khỏe không?", "Khỏe re! Còn bạn?", "Hơi đói…", "Mình cũng vậy"] },
  { lang: "vi", turns: ["Đuổi bắt không?", "Chơi luôn!", "Bắt được rồi!"] },
  { lang: "vi", tag: "hungry", turns: ["Bạn ăn chưa?", "Chưa, đói xỉu", "Xin bánh đi!", "{kêu} người ơi~"] },
  { lang: "vi", tag: "groom", turns: ["Đứng yên nha", "Nhột quá!", "Sắp xong rồi", "Cảm ơn nha ♥"] },
  { lang: "vi", tag: "bored", turns: ["Chán ghê…", "Đi dạo không?", "Ok luôn!"] },
  { lang: "vi", tag: "night", turns: ["Khuya rồi đó", "Ngủ chung nha?", "Zzz…"] },
  { lang: "vi", a: "dog", b: "cat", turns: ["Chơi không?!", "Hứ, không!", "Đi mà~", "…thôi được"] },
  { lang: "vi", a: "dragon", turns: ["Grào!", "Ối, hết hồn!", "Đùa thôi mà ♥"] },
  { lang: "vi", b: "hamster", turns: ["Cho miếng hạt?", "Không! Của em!", "Keo ghê…"] },
  { lang: "vi", tag: "leapfrog", turns: ["Nhảy nè!", "Tới lượt mình!"] },
  { lang: "vi", tag: "ride", turns: ["Đi nào ngựa ơi!", "Nặng quá à…"] },
  { lang: "en", turns: ["Hi friend!", "Hey! ♥"] },
  { lang: "en", turns: ["Wanna play?", "Yes! Tag!"] },
  { lang: "en", turns: ["Nice fur!", "Thanks ♥"] },
  { lang: "en", tag: "groom", turns: ["Nice fur!", "Thanks ♥"] },
];
