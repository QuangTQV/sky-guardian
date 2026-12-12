// Chiến dịch ba chương, mỗi nhiệm vụ 1–3 đợt thiết kế sẵn. Chương 1 "Bầu trời Lam Hải" (11 nhiệm vụ),
// chương 2 "Cát đỏ, băng trắng" (9 nhiệm vụ trên bản đồ Xích Sa và Băng Nguyên, hai át chủ bài mới),
// chương 3 "Ngừng bắn gãy đổ" (8 nhiệm vụ, sáu lối chơi mới trong ops.js: mưa tên lửa, trinh sát tốc độ cao,
// trụ vững, đấu dao găm chỉ dùng pháo, chặn đoàn xe, săn bệ phóng đạn đạo).
// Bối cảnh hư cấu: quần đảo Lam Hải (không có thật) bị phe Liên minh Thép (hư cấu) tấn công. Phản diện xuyên suốt là
// át chủ bài "Bão Thép". Mỗi nhiệm vụ có 3 sao: sao 1 là hoàn thành, sao 2 và 3 là thử thách riêng.
// Đợt dùng cùng khung với chế độ đánh vô tận (waveSpec trong game.js); trường nào không ghi thì bằng 0.

export const STORY_KEY = 'sky-guardian:story';
export const NEMESIS = 'Bão Thép';
/** Át chủ bài chương 2: Bọ Cạp Đỏ (sa mạc Xích Sa) và Sói Tuyết (Băng Nguyên, phản diện cuối). */
export const SCORPION = 'Bọ Cạp Đỏ';
export const WOLF = 'Sói Tuyết';
/** Phản diện chương 3: phi công trinh sát trở thành chỉ huy phe ly khai, biệt danh "Bóng Ma" (hư cấu). */
export const PHANTOM = 'Bóng Ma';
/** Át chủ bài đấu dao găm chương 3 (hư cấu): chỉ tin vào khẩu pháo. */
export const KESTREL = 'Cắt Đen';
/** Thời lượng cảnh mở màn nhiệm vụ (giây game): camera lượn quanh máy bay, thẻ tên nhiệm vụ. */
export const INTRO_S = 4.5;

const CMD = 'Chỉ huy';

/**
 * Mỗi nhiệm vụ: name, place (thời điểm, nơi chốn), preset (bầu trời: dawn | noon | sunset),
 * weather (thời tiết, weather.js: clear | cloudy | rain | storm; bỏ trống là trời quang), brief (cốt truyện),
 * goals (mục tiêu ngắn), waves (đợt; radio = các câu bộ đàm [người nói, câu, giây trễ]), stars (2 thử thách thêm).
 * map (bản đồ, maps.js; bỏ trống là Lam Hải), chapter (tên chương, ghi ở nhiệm vụ đầu chương), epilogue (lời kết khi thắng).
 */
export const MISSIONS = [
  {
    id: 'm1',
    chapter: 'Chương 1 · Bầu trời Lam Hải',
    name: 'Vị khách không mời',
    place: 'Rạng sáng · vùng trời phía bắc Lam Hải',
    preset: 'dawn',
    brief: 'Radar ven biển bắt được những chấm nhỏ bay thấp từ hướng bắc: UAV trinh sát của Liên minh Thép. Chúng đang vẽ bản đồ phòng thủ của quần đảo. Cất cánh và đuổi chúng đi trước khi trời sáng hẳn.',
    goals: ['Bắn hạ toàn bộ UAV trinh sát'],
    waves: [
      { drones: 3, radio: [[CMD, 'Phi đội Hộ Không, ba UAV lạ đang bay về phía đảo. Bắn hạ chúng.', 0.5]] },
      { drones: 4, radio: [[CMD, 'Thêm một tốp nữa. Chúng muốn biết ta có bao nhiêu máy bay.', 0.5]] },
    ],
    stars: [{ kind: 'time', n: 150 }, { kind: 'hp', n: 80 }],
  },
  {
    id: 'm2',
    name: 'Phép thử',
    place: 'Giữa trưa · eo biển Lam Hải',
    preset: 'noon',
    brief: 'Mất UAV, Liên minh Thép gửi tiêm kích tới thăm dò. Chúng muốn xem phi công Lam Hải phản ứng nhanh tới đâu. Cho chúng thấy câu trả lời.',
    goals: ['Đánh đuổi tiêm kích thăm dò của địch'],
    waves: [
      { drones: 2, fighters: 1, radio: [[CMD, 'Có tiêm kích đi cùng UAV. Lần này chúng mang tên lửa thật.', 0.5]] },
      { fighters: 3, radio: [[CMD, 'Ba tiêm kích nữa từ hướng đông bắc. Giữ bình tĩnh, nhớ thả mồi nhiệt.', 0.5]] },
    ],
    stars: [{ kind: 'acc', n: 30 }, { kind: 'dodges', n: 1 }],
  },
  {
    id: 'm3',
    name: 'Lá chắn',
    place: 'Chiều · căn cứ không quân Lam Hải',
    preset: 'noon',
    brief: 'Thăm dò xong, địch ra đòn thật: một tổ oanh tạc cơ có hộ tống đang nhắm vào căn cứ. Nếu căn cứ mất, cả quần đảo không còn lá chắn trên trời. Chặn chúng ngoài khơi.',
    goals: ['Bắn hạ oanh tạc cơ trước khi tới căn cứ', 'Đánh lui tiêm kích còn lại'],
    waves: [
      { type: 'intercept', bombers: 2, escorts: 2, radio: [[CMD, 'Oanh tạc cơ đang tới căn cứ! Ưu tiên oanh tạc cơ, mặc kệ hộ tống.', 0.5]] },
      { fighters: 2, radio: [[CMD, 'Căn cứ còn đứng vững. Dọn nốt tiêm kích lảng vảng.', 0.5]] },
    ],
    stars: [{ kind: 'base', n: 80 }, { kind: 'gun', n: 2 }],
  },
  {
    id: 'm4',
    name: 'Con mắt trên trời',
    place: 'Hoàng hôn · ngoài khơi phía đông',
    preset: 'sunset',
    brief: 'Đòn đánh căn cứ được chỉ đường bởi một máy bay cảnh báo sớm bay vòng ngoài khơi. Còn nó thì địch còn nhìn thấy mọi thứ ta làm. Bay ra, xuyên qua hộ tống và hạ nó trước khi nó tháo chạy.',
    goals: ['Hạ máy bay cảnh báo sớm trước khi nó tháo chạy'],
    waves: [
      { type: 'awacs', awacs: 1, escorts: 2, drones: 1, radio: [[CMD, 'Máy bay radar đã bật tín hiệu. Nó sẽ chạy khi thấy bạn, đừng chần chừ.', 0.5]] },
    ],
    stars: [{ kind: 'time', n: 180 }, { kind: 'hp', n: 60 }],
  },
  {
    id: 'm5',
    name: 'Mở cửa',
    place: 'Sáng · đảo tiền tiêu do địch chiếm',
    preset: 'dawn',
    brief: 'Liên minh Thép dựng bệ tên lửa phòng không trên một hòn đảo tiền tiêu. Chừng nào chúng còn, không máy bay nào của ta bay qua được. Phá radar và các bệ phóng để mở đường cho đợt phản công.',
    goals: ['Phá radar và các bệ tên lửa phòng không'],
    waves: [
      { type: 'sead', sams: 3, fighters: 1, radio: [[CMD, 'Bay thấp, nấp sau núi. Radar chết thì bệ phóng thành mù.', 0.5]] },
    ],
    stars: [{ kind: 'hp', n: 70 }, { kind: 'missile', n: 3 }],
  },
  {
    id: 'm6',
    name: 'Cánh đồng hành',
    place: 'Trưa · hành lang bay tới đảo địch',
    preset: 'noon',
    brief: 'Cửa đã mở. Hai oanh tạc cơ của ta sẽ đánh vào kho tàng của địch trên đảo tiền tiêu. Chúng chậm và không tự vệ được: bạn là lá chắn duy nhất của chúng, cả lúc đi lẫn lúc về.',
    goals: ['Hộ tống oanh tạc cơ tới mục tiêu và về căn cứ'],
    waves: [
      { type: 'escort', escort: 'b1b', fighters: 3, radio: [[CMD, 'Oanh tạc cơ đã cất cánh. Đừng để tiêm kích nào lọt tới gần chúng.', 0.5]] },
    ],
    stars: [{ kind: 'noLoss' }, { kind: 'hp', n: 50 }],
  },
  {
    id: 'm7',
    name: 'Giữ đầu cầu',
    place: 'Chiều mưa · bãi đổ bộ trên đảo tiền tiêu',
    preset: 'sunset',
    weather: 'rain',
    brief: 'Bộ binh Lam Hải đã đổ bộ lên đảo, nhưng thiết giáp địch đang tràn xuống bãi biển. Không có yểm trợ trên không, đầu cầu sẽ mất trước khi trời tối.',
    goals: ['Diệt xe tăng và pháo địch', 'Giữ đầu cầu quân ta'],
    waves: [
      { type: 'cas', tanks: 5, arty: 2, sams: 1, radio: [['Bộ binh', 'Xe tăng ở sườn đồi phía bắc! Chúng tôi cần yểm trợ ngay!', 0.5]] },
    ],
    stars: [{ kind: 'hold', n: 60 }, { kind: 'ground', n: 6 }],
  },
  {
    id: 'm8',
    name: 'Bão Thép',
    place: 'Hoàng hôn giông bão · trên đảo tiền tiêu',
    preset: 'sunset',
    weather: 'storm',
    brief: 'Mất đảo tiền tiêu, Liên minh Thép tung ra át chủ bài của chúng: phi công mang biệt danh "Bão Thép", chưa từng thua một trận không chiến. Hắn vừa gửi lời thách đấu qua tần số mở.',
    goals: ['Hạ át chủ bài "Bão Thép"'],
    waves: [
      { drones: 3, radio: [[CMD, 'Có tín hiệu lạ phía sau đám UAV kia. Cẩn thận.', 0.5]] },
      {
        type: 'ace', ace: 1, aceType: 'su35', callsign: NEMESIS, drones: 1,
        radio: [[NEMESIS, 'Vậy ra đây là phi công đã làm mất mặt chúng ta. Để xem ngươi trụ được bao lâu.', 0.5], [CMD, 'Hắn rất nhanh. Đừng bay thẳng quá ba giây!', 5]],
      },
    ],
    stars: [{ kind: 'dodges', n: 3 }, { kind: 'hp', n: 50 }],
  },
  {
    id: 'm9',
    name: 'Hạm đội thép',
    place: 'Rạng sáng nhiều mây · vùng biển phía bắc',
    preset: 'dawn',
    weather: 'cloudy',
    brief: 'Bão Thép đã bỏ chạy. Liên minh Thép điều cả một cụm tàu sân bay áp sát quần đảo. Nếu nó tới được tầm phóng, máy bay địch sẽ phủ kín bầu trời. Đánh chìm nó khi còn ngoài khơi.',
    goals: ['Đánh chìm cụm tàu sân bay địch'],
    waves: [
      { type: 'carrier', carrier: 1, destroyers: 2, fighters: 2, radio: [[CMD, 'Pháo trên tàu rất dày. Bay sát mặt biển, phóng từ xa rồi vòng ra.', 0.5]] },
    ],
    stars: [{ kind: 'low', n: 2 }, { kind: 'time', n: 300 }],
  },
  {
    id: 'nuke',
    name: 'Mặt trời thứ hai',
    place: 'Rạng sáng · thành phố cảng của Liên minh Thép',
    preset: 'dawn',
    brief: 'Mất hạm đội, Liên minh Thép vẫn không rút quân và tập kết lực lượng cuối cùng ở thành phố cảng phía nam. Bộ chỉ huy ra quyết định nặng nề nhất của cuộc chiến: hai B-2 Spirit sẽ mang một quả bom hạt nhân tới đó. Đưa chúng tới nơi, rồi đưa chúng về.',
    goals: ['Hộ tống hai B-2 Spirit tới thành phố cảng', 'Bom thả rồi thì rời xa thành phố', 'Đưa B-2 về căn cứ'],
    waves: [
      {
        type: 'escort', escort: 'b2', nuke: true, fighters: 3,
        radio: [[CMD, 'Hai B-2 đã cất cánh. Chúng tàng hình, nhưng tiêm kích địch vẫn sẽ tìm ra. Đừng để chúng tới gần.', 0.5]],
      },
    ],
    stars: [{ kind: 'noLoss' }, { kind: 'hp', n: 50 }],
  },
  {
    id: 'm10',
    name: 'Bình minh Lam Hải',
    place: 'Rạng sáng · sở chỉ huy của địch',
    preset: 'dawn',
    brief: 'Trận cuối. Phá sở chỉ huy của Liên minh Thép trên đảo, chặn đợt oanh tạc trả đũa, rồi kết thúc Bão Thép một lần cho mãi mãi. Cả quần đảo đang dõi theo bạn.',
    goals: ['Phá sở chỉ huy và kho tàng địch', 'Chặn oanh tạc trả đũa', 'Hạ "Bão Thép"'],
    waves: [
      { type: 'strike', targets: 5, sams: 2, fighters: 1, radio: [[CMD, 'Đây là trận cuối. Phá sở chỉ huy trước, các kho tàng sau.', 0.5]] },
      { type: 'intercept', bombers: 3, escorts: 2, radio: [[CMD, 'Chúng trả đũa! Oanh tạc cơ đang quay về phía căn cứ!', 0.5]] },
      {
        type: 'ace', ace: 1, aceType: 'su57', callsign: NEMESIS, fighters: 2,
        radio: [[NEMESIS, 'Lần này ta không bỏ chạy nữa.', 0.5], [CMD, 'Kết thúc hắn đi. Bình minh đang tới.', 4]],
      },
    ],
    stars: [{ kind: 'hp', n: 40 }, { kind: 'acc', n: 35 }],
    epilogue: 'Bão Thép đã rơi. Liên minh Thép rút khỏi vùng biển Lam Hải. Nhưng ở phía nam, trên vịnh sa mạc Xích Sa, chúng đang tập hợp lại...',
  },
  // ---------- Chương 2: Cát đỏ, băng trắng ----------
  {
    id: 'm11',
    chapter: 'Chương 2 · Cát đỏ, băng trắng',
    name: 'Gió cát',
    place: 'Giữa trưa · cảng dầu vịnh Xích Sa',
    preset: 'noon',
    map: 'xichsa',
    brief: 'Rút khỏi Lam Hải, Liên minh Thép quay sang vịnh Xích Sa, nơi có cảng dầu tiếp nhiên liệu cho cả hạm đội của ta. Một bầy UAV cảm tử bay thấp sát cồn cát đang lao tới, oanh tạc cơ theo ngay sau.',
    goals: ['Diệt bầy UAV cảm tử', 'Chặn oanh tạc cơ trước khi tới cảng'],
    waves: [
      { drones: 6, radio: [[CMD, 'Chào mừng tới Xích Sa. Sáu UAV đang bay sát mặt cát, pháo là đủ, giữ tên lửa lại.', 0.5]] },
      { type: 'intercept', bombers: 2, escorts: 2, radio: [[CMD, 'Đám UAV chỉ là mồi. Oanh tạc cơ đang vòng qua cao nguyên đỏ!', 0.5]] },
    ],
    stars: [{ kind: 'gun', n: 5 }, { kind: 'base', n: 80 }],
  },
  {
    id: 'm12',
    name: 'Mắt bão cát',
    place: 'Hoàng hôn · trên vịnh Xích Sa',
    preset: 'sunset',
    map: 'xichsa',
    brief: 'Đòn đánh cảng dầu được dẫn đường bởi một máy bay cảnh báo sớm nấp sau vách núi đỏ. Lần này nó có ba tiêm kích kèm sát. Xuyên qua lớp hộ tống, hạ nó trước khi nó kịp gọi viện binh.',
    goals: ['Hạ máy bay cảnh báo sớm', 'Đánh lui viện binh'],
    waves: [
      { type: 'awacs', awacs: 1, escorts: 3, radio: [[CMD, 'Ba tiêm kích kèm sát máy bay radar. Đánh nhanh, nó sẽ chạy ngay khi thấy bạn.', 0.5]] },
      { fighters: 3, drones: 2, radio: [[CMD, 'Nó kịp gọi viện binh trước khi rơi. Thêm năm chiếc đang tới!', 0.5]] },
    ],
    stars: [{ kind: 'missile', n: 4 }, { kind: 'hp', n: 60 }],
  },
  {
    id: 'm13',
    name: 'Hẻm núi đỏ',
    place: 'Sáng · cao nguyên đá đỏ',
    preset: 'dawn',
    map: 'xichsa',
    brief: 'Địch giấu bốn bệ tên lửa phòng không giữa các hẻm núi của cao nguyên đỏ. Radar của chúng phủ kín cả vịnh, nhưng vách đá dựng đứng là chỗ nấp hoàn hảo cho ai dám bay thấp.',
    goals: ['Phá radar và bốn bệ tên lửa phòng không'],
    waves: [
      { type: 'sead', sams: 4, fighters: 2, radio: [[CMD, 'Lượn theo hẻm núi, thấp dưới vách đá. Radar không nhìn xuyên được đá.', 0.5], [CMD, 'Có hai tiêm kích tuần tra trên cao. Đừng leo lên chỗ chúng.', 8]] },
    ],
    stars: [{ kind: 'low', n: 3 }, { kind: 'hp', n: 60 }],
  },
  {
    id: 'm14',
    name: 'Đoàn xe sa mạc',
    place: 'Rạng sáng · bãi đổ bộ Xích Sa',
    preset: 'dawn',
    map: 'xichsa',
    brief: 'Bộ binh ta đổ bộ lên bờ vịnh để chiếm lại cảng. Một đoàn thiết giáp lớn của địch đang băng qua sa mạc, pháo tự hành nã đạn từ cồn cát. Khi xe tăng bị diệt, không quân địch sẽ tới trả đũa.',
    goals: ['Diệt đoàn thiết giáp và pháo địch', 'Giữ đầu cầu', 'Đánh lui tiêm kích trả đũa'],
    waves: [
      { type: 'cas', tanks: 7, arty: 3, sams: 1, radio: [['Bộ binh', 'Bụi mù phía chân trời! Xe tăng, nhiều lắm! Cần không quân ngay!', 0.5]] },
      { fighters: 3, radio: [[CMD, 'Đoàn xe tan rồi. Ba tiêm kích đang lao tới trả thù, cho chúng về tay không.', 0.5]] },
    ],
    stars: [{ kind: 'hold', n: 70 }, { kind: 'ground', n: 9 }],
  },
  {
    id: 'm15',
    name: 'Bọ Cạp Đỏ',
    place: 'Hoàng hôn nhiều mây · trên cao nguyên đỏ',
    preset: 'sunset',
    map: 'xichsa',
    weather: 'cloudy',
    brief: 'Phi công giỏi nhất còn lại của Liên minh Thép tự xưng là "Bọ Cạp Đỏ": lái Su-30 hai chỗ, rình trong mây rồi đâm xuống từ phía sau. Hắn đã hạ ba phi công của ta tuần này. Đến lượt hắn.',
    goals: ['Hạ át chủ bài "Bọ Cạp Đỏ"'],
    waves: [
      { fighters: 2, radio: [[CMD, 'Hai tiêm kích làm mồi phía trước. Mắt dõi lên mây, hắn ở đâu đó trên đó.', 0.5]] },
      {
        type: 'ace', ace: 1, aceType: 'su30', callsign: SCORPION, drones: 2,
        radio: [[SCORPION, 'Ngươi là kẻ đã hạ Bão Thép? Hắn quá tự tin. Ta thì kiên nhẫn hơn.', 0.5], [CMD, 'Hắn lao từ trong mây! Thả mồi nhiệt và rẽ gắt!', 4]],
      },
    ],
    stars: [{ kind: 'dodges', n: 3 }, { kind: 'acc', n: 35 }],
  },
  {
    id: 'm16',
    name: 'Biển băng',
    place: 'Rạng sáng nhiều mây · biển lạnh Băng Nguyên',
    preset: 'dawn',
    map: 'bangnguyen',
    weather: 'cloudy',
    brief: 'Mất Xích Sa, tàn quân Liên minh Thép rút lên phương bắc, về căn cứ cuối cùng ở Băng Nguyên. Một cụm tàu sân bay với ba khu trục hạm đang chắn ngang biển lạnh. Đánh chìm nó, mở đường lên phía bắc.',
    goals: ['Đánh chìm cụm tàu sân bay và khu trục hạm'],
    waves: [
      { type: 'carrier', carrier: 1, destroyers: 3, fighters: 3, radio: [[CMD, 'Ba khu trục hạm, pháo dày gấp rưỡi lần trước. Bay sát mặt biển, nấp sau núi băng.', 0.5]] },
    ],
    stars: [{ kind: 'low', n: 3 }, { kind: 'time', n: 360 }],
  },
  {
    id: 'm17',
    name: 'Đường bay phương bắc',
    place: 'Giữa trưa · hành lang núi tuyết',
    preset: 'noon',
    map: 'bangnguyen',
    brief: 'Hai B-1B Lancer phải xuyên qua dãy núi tuyết để đánh vào kho nhiên liệu của căn cứ phương bắc. Tiêm kích địch phục sẵn sau các đỉnh núi, UAV bám đuôi báo vị trí. Đưa cả hai chiếc về nhà.',
    goals: ['Hộ tống B-1B tới mục tiêu và về căn cứ'],
    waves: [
      { type: 'escort', escort: 'b1b', fighters: 4, drones: 2, radio: [[CMD, 'Lancer đã cất cánh. Bốn tiêm kích phục sau núi, mắt dõi hai bên sườn.', 0.5]] },
    ],
    stars: [{ kind: 'noLoss' }, { kind: 'gun', n: 3 }],
  },
  {
    id: 'm18',
    name: 'Sói Tuyết',
    place: 'Hoàng hôn · trên các đỉnh núi tuyết',
    preset: 'sunset',
    map: 'bangnguyen',
    brief: 'Người chỉ huy không quân của Liên minh Thép là phi công thử nghiệm "Sói Tuyết", bay chiếc Su-47 cánh xuôi ngược, xoay mũi nhanh hơn bất cứ máy bay nào bạn từng gặp. Hắn sẽ không để ta tới gần căn cứ cuối cùng.',
    goals: ['Hạ đàn UAV mở đường', 'Đánh bại át chủ bài "Sói Tuyết"'],
    waves: [
      { drones: 4, fighters: 1, radio: [[CMD, 'UAV và một tiêm kích dẫn đường. Hạ chúng, hắn sẽ phải tự ra mặt.', 0.5]] },
      {
        type: 'ace', ace: 1, aceType: 'su47', callsign: WOLF, fighters: 2,
        radio: [[WOLF, 'Bão Thép, Bọ Cạp... đều là những kẻ nóng vội. Trên núi tuyết này, ta là kẻ đi săn.', 0.5], [CMD, 'Cánh xuôi ngược, hắn quay đầu rất gắt. Đừng đấu vòng tròn chậm với hắn!', 5]],
      },
    ],
    stars: [{ kind: 'dodges', n: 3 }, { kind: 'hp', n: 50 }],
  },
  {
    id: 'm19',
    name: 'Pháo đài băng',
    place: 'Rạng sáng · căn cứ cuối cùng của Liên minh Thép',
    preset: 'dawn',
    map: 'bangnguyen',
    brief: 'Trận cuối của cuộc chiến. Phá sở chỉ huy của Liên minh Thép giữa băng tuyết, chặn đợt oanh tạc tuyệt vọng của chúng, rồi đối mặt với Sói Tuyết: hắn đã nhảy dù thoát khỏi chiếc Su-47 và giờ lái Su-57 mới nhất. Kết thúc tất cả.',
    goals: ['Phá sở chỉ huy và kho tàng', 'Chặn đợt oanh tạc cuối', 'Hạ "Sói Tuyết"'],
    waves: [
      { type: 'strike', targets: 6, sams: 3, fighters: 2, radio: [[CMD, 'Pháo đài nằm giữa ba đỉnh núi. Lượn thấp theo thung lũng, phá sở chỉ huy trước.', 0.5]] },
      { type: 'intercept', bombers: 3, escorts: 3, radio: [[CMD, 'Chúng tung hết oanh tạc cơ còn lại về phía căn cứ ta! Chặn lại!', 0.5]] },
      {
        type: 'ace', ace: 1, aceType: 'su57', callsign: WOLF, fighters: 2, drones: 2,
        radio: [[WOLF, 'Ngươi đã lấy đi tất cả. Vậy thì kết thúc ở đây, giữa trời tuyết.', 0.5], [CMD, 'Đây là trận cuối cùng. Cả hai bờ biển đang chờ tin bạn.', 5]],
      },
    ],
    stars: [{ kind: 'hp', n: 40 }, { kind: 'missile', n: 6 }],
    epilogue: 'Sói Tuyết đã rơi giữa trời tuyết. Liên minh Thép ký lệnh ngừng bắn. Từ Lam Hải tới Xích Sa và Băng Nguyên, bầu trời lại yên bình... ít nhất là trong lúc này.',
  },
  // ---------- Chương 3: Ngừng bắn gãy đổ ----------
  {
    id: 'm20',
    chapter: 'Chương 3 · Ngừng bắn gãy đổ',
    name: 'Bóng ma tầng cao',
    place: 'Giữa trưa · trên căn cứ Lam Hải, độ cao 3.000 m',
    preset: 'noon',
    brief: 'Ba tuần sau ngừng bắn. Radar bắt được một vệt sáng lao ngang quần đảo nhanh gấp rưỡi tiêm kích của ta: MiG-31 trinh sát, không cờ hiệu. Một nhóm ly khai trong Liên minh Thép không chấp nhận ngừng bắn, và chúng đang chụp ảnh từng hầm chứa của ta. Đuổi theo là vô ích. Phải chặn đầu.',
    goals: ['Hạ máy bay trinh sát trước khi chúng thoát (để lọt tối đa 1 chiếc)'],
    waves: [
      { type: 'dash', dash: 2, allow: 1, radio: [[CMD, 'Nó bay Mach 2,8. Đừng đuổi theo đuôi, hãy bay ra đón trước mặt và phóng trực diện.', 0.5], [CMD, 'Một quả tên lửa trúng là đủ. Nó không vòng lại đâu.', 7]] },
    ],
    stars: [{ kind: 'missile', n: 2 }, { kind: 'hp', n: 90 }],
  },
  {
    id: 'm21',
    name: 'Mưa thép',
    place: 'Hoàng hôn · bờ biển phía tây Lam Hải',
    preset: 'sunset',
    brief: 'Ảnh trinh sát đã tới tay chúng. Đêm nay phe ly khai trả lời bằng tên lửa hành trình: từng loạt bay sát mặt sóng từ nhiều hướng, dưới tầm radar mặt đất. Bạn là lá chắn duy nhất còn trên trời.',
    goals: ['Bắn rơi mọi loạt tên lửa hành trình', 'Giữ căn cứ đứng vững'],
    waves: [
      { type: 'salvo', salvos: 3, per: 4, every: 16, radio: [[CMD, 'Loạt đầu tiên đang tới. Chúng bay chỉ ba chục mét trên mặt nước.', 0.5]] },
      { type: 'salvo', salvos: 2, per: 6, every: 20, fighters: 2, radio: [[CMD, 'Lần này có tiêm kích dọn đường. Bỏ mặc chúng, tên lửa là ưu tiên số một!', 0.5]] },
    ],
    stars: [{ kind: 'base', n: 70 }, { kind: 'gun', n: 8 }],
  },
  {
    id: 'm22',
    name: 'Đường dầu đỏ',
    place: 'Giữa trưa · cao nguyên đỏ, vịnh Xích Sa',
    preset: 'noon',
    map: 'xichsa',
    brief: 'Phe ly khai không có nhiên liệu để kéo dài cuộc chơi. Một đoàn xe bồn và xe hàng đang băng qua cao nguyên đỏ về cảng, nơi tàu chở dầu của chúng đang chờ. Nếu quá một xe lọt được tới cảng, chúng có đủ nhiên liệu cho cả tháng.',
    goals: ['Diệt đoàn xe trước khi tới cảng (lọt tối đa 1 xe)'],
    waves: [
      { type: 'convoy', trucks: 5, tanks: 2, aaa: 2, sams: 1, allow: 1, radio: [[CMD, 'Đoàn xe đang chạy dọc đảo. Xe tăng đi đầu, pháo phòng không canh giữa đường.', 0.5], [CMD, 'Xe tải chỉ cần vài loạt pháo. Đừng phí tên lửa.', 9]] },
    ],
    stars: [{ kind: 'ground', n: 8 }, { kind: 'time', n: 210 }],
  },
  {
    id: 'm23',
    name: 'Một trăm giây',
    place: 'Hoàng hôn giông bão · cảng Lam Hải',
    preset: 'sunset',
    weather: 'storm',
    brief: 'Thành phố cảng đang sơ tán trong giông bão. Đoàn tàu cần một trăm giây để ra khỏi vịnh, và phe ly khai biết điều đó. Chúng sẽ ném vào mọi thứ chúng có. Bạn không cần thắng, chỉ cần không để bầu trời thất thủ.',
    goals: ['Trụ vững 100 giây', 'Không để oanh tạc cơ phá căn cứ'],
    waves: [
      { type: 'holdout', hold: 100, bombers: 1, radio: [[CMD, 'Đồng hồ bắt đầu chạy. Một trăm giây, Hộ Không. Giữ lấy bầu trời.', 0.5], [CMD, 'Oanh tạc cơ sẽ tới. Thấy là hạ ngay.', 12]] },
    ],
    stars: [{ kind: 'base', n: 60 }, { kind: 'hp', n: 50 }],
  },
  {
    id: 'm24',
    name: 'Bóng trong tuyết',
    place: 'Rạng sáng nhiều mây · thung lũng Băng Nguyên',
    preset: 'dawn',
    weather: 'cloudy',
    map: 'bangnguyen',
    brief: 'Phe ly khai giấu ba bệ phóng tên lửa đạn đạo trong thung lũng tuyết. Chúng ẩn dưới lưới nguỵ trang, chỉ lộ diện vài giây để dựng tên lửa, phóng, rồi chạy đi chỗ khác. Mỗi quả đánh trúng căn cứ là một vết thương. Đi săn.',
    goals: ['Tìm và diệt 3 bệ phóng tên lửa đạn đạo'],
    waves: [
      { type: 'hunt', launchers: 3, sams: 2, radio: [[CMD, 'Bay thấp quét từng đảo. Ở dưới 600 mét, mắt thường thấy được bệ phóng dưới lưới nguỵ trang.', 0.5], [CMD, 'Bệ dựng tên lửa là lộ diện. Lúc đó lao vào ngay, bạn có bảy giây.', 10]] },
    ],
    stars: [{ kind: 'base', n: 70 }, { kind: 'low', n: 2 }],
  },
  {
    id: 'm25',
    name: 'Dao găm',
    place: 'Hoàng hôn · trên vịnh Xích Sa',
    preset: 'sunset',
    map: 'xichsa',
    brief: '"Cắt Đen", át chủ bài của phe ly khai, gửi lời thách qua tần số mở: một chọi một, không tên lửa, chỉ pháo, như những phi công thời xưa. Hắn bay MiG-29, cỗ máy sinh ra để cận chiến. Chỉ huy không ra lệnh. Quyết định là của bạn.',
    goals: ['Dọn tiêm kích canh trận', 'Hạ "Cắt Đen" chỉ bằng pháo'],
    waves: [
      { fighters: 2, radio: [[CMD, 'Hai tiêm kích đang dọn sân cho trận đấu. Hạ chúng trước đã.', 0.5]] },
      {
        type: 'duel', ace: 1, aceType: 'mig29', callsign: KESTREL,
        radio: [[KESTREL, 'Tắt radar tên lửa đi. Ta muốn thấy ngươi bay, không phải thấy máy tính của ngươi bắn.', 0.5], [CMD, 'Đừng chạy thẳng quá lâu. Rẽ gắt, giữ năng lượng, chờ hắn quá đà.', 6]],
      },
    ],
    stars: [{ kind: 'hp', n: 60 }, { kind: 'acc', n: 30 }],
  },
  {
    id: 'm26',
    name: 'Gọng kìm',
    place: 'Giữa trưa nhiều mây · khắp quần đảo Lam Hải',
    preset: 'noon',
    weather: 'cloudy',
    brief: 'Phe ly khai tung đòn gọng kìm: bệ phóng di động trên các đảo phía bắc, máy bay trinh sát dẫn đường, rồi một trận mưa tên lửa hành trình phủ lên căn cứ. Mỗi mũi một lối đánh. Bạn phải bẻ gãy cả ba.',
    goals: ['Diệt bệ phóng đạn đạo', 'Hạ máy bay trinh sát dẫn đường', 'Chặn mưa tên lửa hành trình'],
    waves: [
      { type: 'hunt', launchers: 2, sams: 1, radio: [[CMD, 'Mũi thứ nhất: hai bệ phóng trên các đảo phía bắc. Tìm chúng trước khi chúng tìm ra căn cứ.', 0.5]] },
      { type: 'dash', dash: 1, radio: [[CMD, 'Mũi thứ hai: trinh sát đang dẫn toạ độ cho loạt tên lửa sắp tới. Hạ nó!', 0.5]] },
      { type: 'salvo', salvos: 2, per: 5, every: 18, radio: [[CMD, 'Mũi cuối cùng. Mười tên lửa hành trình. Không quả nào được lọt.', 0.5]] },
    ],
    stars: [{ kind: 'base', n: 60 }, { kind: 'time', n: 420 }],
  },
  {
    id: 'm27',
    name: 'Hồi kết của Bóng Ma',
    place: 'Rạng sáng · bầu trời quê nhà Lam Hải',
    preset: 'dawn',
    brief: 'Bóng Ma, kẻ cầm đầu phe ly khai, chính là phi công MiG-31 trinh sát trong những ngày đầu. Hắn dồn toàn bộ lực lượng cuối cùng vào một đợt tấn công tổng lực lên Lam Hải, rồi tự mình lên trời. Hắn đã bắn hết tên lửa. Bạn cũng thế. Kết thúc ở khoảng cách súng pháo.',
    goals: ['Trụ vững trước đợt tấn công tổng lực', 'Chặn loạt tên lửa cuối', 'Hạ "Bóng Ma" chỉ bằng pháo'],
    waves: [
      { type: 'holdout', hold: 75, bombers: 1, radio: [[PHANTOM, 'Các ngươi ký ngừng bắn. Ta thì không. Hôm nay Lam Hải sẽ nhớ tên ta.', 0.5], [CMD, 'Bảy mươi lăm giây. Giữ trời!', 5]] },
      { type: 'salvo', salvos: 2, per: 5, every: 15, radio: [[CMD, 'Hắn phóng hết số tên lửa hành trình còn lại! Chặn lại!', 0.5]] },
      {
        type: 'duel', ace: 1, aceType: 'su47', callsign: PHANTOM,
        radio: [[PHANTOM, 'Hết tên lửa rồi. Chỉ còn ngươi, ta, và khẩu pháo. Công bằng chứ?', 0.5], [CMD, 'Đây là trận cuối cùng của cuộc chiến này. Mang hắn xuống.', 6]],
      },
    ],
    stars: [{ kind: 'base', n: 50 }, { kind: 'hp', n: 40 }],
    epilogue: 'Bóng Ma rơi xuống biển lúc mặt trời vừa lên. Phe ly khai tan rã trong một tuần. Lần này, lệnh ngừng bắn được giữ trọn. Và trên bầu trời Lam Hải, người ta vẫn kể về phi công đã giữ trời trong một trăm giây giông bão.',
  },
  {
    id: 'm28',
    chapter: 'Phụ lục · Tác chiến đô thị',
    name: 'Tắt mắt thần',
    place: 'Hoàng hôn · khu công nghiệp ven thành phố Lam Hải',
    preset: 'sunset',
    weather: 'cloudy',
    map: 'lamhai',
    city: true,
    brief: 'Tàn quân Liên minh Thép dựng radar và các bệ phòng không ở khu công nghiệp ven thành phố. Tiếp cận thấp giữa những toà nhà, phá radar trước rồi dọn các bệ phóng. Tiêm kích địch đang tuần tra ngay trên đầu.',
    goals: ['Phá radar và hai bệ tên lửa trong thành phố', 'Đánh lui tiêm kích tuần tra'],
    waves: [
      { type: 'sead', city: true, sams: 2, fighters: 2, radio: [[CMD, 'Radar địch ở ngay trước mặt, giữa khu công nghiệp. Bay thấp, phá radar trước!', 0.5], [CMD, 'Hai tiêm kích đang vòng trên thành phố. Coi chừng chúng bổ xuống.', 7]] },
    ],
    stars: [{ kind: 'low', n: 2 }, { kind: 'hp', n: 60 }],
  },
  {
    id: 'm29',
    name: 'Kho hàng im lặng',
    place: 'Chạng vạng · cảng hàng hoá Lam Hải',
    preset: 'sunset',
    weather: 'rain',
    map: 'lamhai',
    city: true,
    brief: 'Một cụm kho quân sự trong khu cảng đã được sơ tán dân thường. Tàn quân dùng nhà cao tầng che radar và phòng không. Phá sở chỉ huy cùng các kho tiếp tế rồi thoát khỏi lưới lửa.',
    goals: ['Phá sở chỉ huy và các kho quân sự', 'Rời khu vực còn phòng không'],
    waves: [
      { type: 'strike', city: true, targets: 5, sams: 2, fighters: 2, radio: [[CMD, 'Khu mục tiêu nằm trong cảng đã sơ tán. Khoá sở chỉ huy trước, rồi đánh các kho.', 0.5]] },
      { type: 'ace', ace: 1, aceType: 'su30', callsign: 'Mãnh Ưng', fighters: 2, radio: [['Mãnh Ưng', 'Đừng nghĩ có thể bay qua thành phố của chúng ta rồi thoát.', 0.5], [CMD, 'Át chủ bài đang áp sát giữa các toà nhà. Giữ mắt trên mục tiêu!', 5]] },
    ],
    stars: [{ kind: 'ground', n: 4 }, { kind: 'hp', n: 55 }],
  },
  {
    id: 'm30',
    name: 'Giao chiến trên mái nhà',
    place: 'Rạng sáng · trung tâm thành phố Lam Hải',
    preset: 'dawn',
    weather: 'cloudy',
    map: 'lamhai',
    city: true,
    brief: 'Mãnh Ưng dụ phi đội ta vào giữa những cao ốc rồi bất ngờ xuất hiện. Đây là trận không chiến cự ly gần: giữ tốc độ, tránh lao xuống các mái nhà và đừng để hắn khuất sau đường chân trời.',
    goals: ['Dọn tiêm kích hộ tống', 'Hạ át chủ bài Mãnh Ưng'],
    waves: [
      { fighters: 3, radio: [[CMD, 'Ba tiêm kích đang chặn đường qua trung tâm. Dọn chúng để kéo át chủ bài ra.', 0.5]] },
      { type: 'duel', ace: 1, aceType: 'su30', callsign: 'Mãnh Ưng', radio: [['Mãnh Ưng', 'Giữa những toà nhà này, không có chỗ để chạy.', 0.5], [CMD, 'Chỉ còn hai người trên trời. Hạ hắn!', 5]] },
    ],
    stars: [{ kind: 'dodges', n: 2 }, { kind: 'hp', n: 50 }],
    epilogue: 'Mãnh Ưng bị đánh bại trên bầu trời thành phố. Những bệ phòng không cuối cùng im tiếng, và hành lang sơ tán đã thông suốt.',
  },
];


/** Chữ mô tả một điều kiện sao (khoá dịch và tham số cho t()). */
export function starText(s) {
  switch (s.kind) {
    case 'time': return ['Hoàn thành trong {n} giây', { n: s.n }];
    case 'hp': return ['Còn ít nhất {n}% máu khi xong', { n: s.n }];
    case 'acc': return ['Bắn trúng ít nhất {n}%', { n: s.n }];
    case 'dodges': return ['Né ít nhất {n} tên lửa', { n: s.n }];
    case 'base': return ['Căn cứ còn ít nhất {n}%', { n: s.n }];
    case 'gun': return ['Hạ ít nhất {n} mục tiêu bằng pháo', { n: s.n }];
    case 'missile': return ['Hạ ít nhất {n} mục tiêu bằng tên lửa', { n: s.n }];
    case 'low': return ['Hạ {n} mục tiêu khi bay dưới 200 m', { n: s.n }];
    case 'ground': return ['Phá ít nhất {n} mục tiêu mặt đất hoặc tàu', { n: s.n }];
    case 'noLoss': return ['Không mất oanh tạc cơ nào', {}];
    case 'hold': return ['Đầu cầu còn ít nhất {n}%', { n: s.n }];
    default: return ['Hoàn thành nhiệm vụ', {}];
  }
}

/** Một điều kiện sao có đạt không, từ kết quả trận r: { time, hp, acc, dodges, base, gun, missile, low, ground, lost, hold }. */
export function starMet(s, r) {
  switch (s.kind) {
    case 'time': return r.time <= s.n;
    case 'hp': return r.hp >= s.n;
    case 'acc': return r.acc >= s.n;
    case 'dodges': return r.dodges >= s.n;
    case 'base': return r.base >= s.n;
    case 'gun': return r.gun >= s.n;
    case 'missile': return r.missile >= s.n;
    case 'low': return r.low >= s.n;
    case 'ground': return r.ground >= s.n;
    case 'noLoss': return !r.lost;
    case 'hold': return r.hold >= s.n;
    default: return false;
  }
}

/** Kết quả sao của một trận: [hoàn thành, sao 2, sao 3] (sao 2, 3 chỉ tính khi đã hoàn thành). */
export function starsFor(m, r, won) {
  return [won, ...m.stars.map((s) => won && starMet(s, r))];
}

/** Gộp kết quả mới vào tiến độ đã lưu: giữ số sao cao nhất của mỗi nhiệm vụ. */
export function saveStars(progress, id, stars) {
  const n = stars.filter(Boolean).length;
  const old = progress.stars?.[id] ?? 0;
  return { ...progress, stars: { ...progress.stars, [id]: Math.max(old, n) } };
}

export const totalStars = (progress) => Object.values(progress.stars ?? {}).reduce((a, b) => a + b, 0);
/** Nhiệm vụ nên chơi tiếp: nhiệm vụ đầu tiên chưa hoàn thành (không khoá nhiệm vụ nào). */
export const nextMission = (progress) => Math.max(0, MISSIONS.findIndex((m) => !progress.stars?.[m.id]));
