// Chiến dịch "Bầu trời Lam Hải": 11 nhiệm vụ có cốt truyện, mỗi nhiệm vụ 1–3 đợt thiết kế sẵn.
// Bối cảnh hư cấu: quần đảo Lam Hải (không có thật) bị phe Liên minh Thép (hư cấu) tấn công. Phản diện xuyên suốt là
// át chủ bài "Bão Thép". Mỗi nhiệm vụ có 3 sao: sao 1 là hoàn thành, sao 2 và 3 là thử thách riêng.
// Đợt dùng cùng khung với chế độ đánh vô tận (waveSpec trong game.js); trường nào không ghi thì bằng 0.

export const STORY_KEY = 'sky-guardian:story';
export const NEMESIS = 'Bão Thép';
/** Thời lượng cảnh mở màn nhiệm vụ (giây game): camera lượn quanh máy bay, thẻ tên nhiệm vụ. */
export const INTRO_S = 4.5;

const CMD = 'Chỉ huy';

/**
 * Mỗi nhiệm vụ: name, place (thời điểm, nơi chốn), preset (bầu trời: dawn | noon | sunset | night),
 * weather (thời tiết, weather.js: clear | cloudy | rain | storm; bỏ trống là trời quang), brief (cốt truyện),
 * goals (mục tiêu ngắn), waves (đợt; radio = các câu bộ đàm [người nói, câu, giây trễ]), stars (2 thử thách thêm).
 */
export const MISSIONS = [
  {
    id: 'm1',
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
    place: 'Nửa đêm · ngoài khơi phía đông',
    preset: 'night',
    brief: 'Đòn đánh căn cứ được chỉ đường bởi một máy bay cảnh báo sớm bay vòng ngoài khơi. Còn nó thì địch còn nhìn thấy mọi thứ ta làm. Bay ra, xuyên qua hộ tống và hạ nó trước khi nó tháo chạy.',
    goals: ['Hạ máy bay cảnh báo sớm trước khi nó tháo chạy'],
    waves: [
      { type: 'awacs', awacs: 1, escorts: 2, drones: 1, radio: [[CMD, 'Máy bay radar đã bật tín hiệu. Nó sẽ chạy khi thấy bạn, đừng chần chừ.', 0.5], [CMD, 'Trời tối đen. Bật kính nhìn đêm nếu cần.', 6]] },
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
  },
];

/** Lời kết khi xong nhiệm vụ cuối. */
export const EPILOGUE = 'Bão Thép đã rơi. Liên minh Thép rút khỏi vùng biển Lam Hải. Bầu trời quần đảo lại yên bình, nhờ có bạn.';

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
