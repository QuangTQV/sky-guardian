// Dữ liệu các tiêm kích có thật. Phần "thật" (nước, hãng, năm, tốc độ tối đa, kích thước) lấy theo
// số liệu công khai, làm tròn. Phần "stats" là chỉ số trong game, đã nén lại cho lối chơi arcade:
// tốc độ bay trong game thấp hơn thật để người chơi kịp nhìn và ngắm bắn trên điện thoại.

export const AIRCRAFT = {
  f5e: {
    id: 'f5e',
    name: 'F-5E Tiger II',
    origin: 'Mỹ',
    maker: 'Northrop',
    firstFlight: 1972,
    role: 'Tiêm kích hạng nhẹ',
    topSpeed: 'Mach 1,6',
    length: 14.5,
    facts: [
      'Nhỏ, nhẹ, giá rẻ và dễ bảo dưỡng nên được rất nhiều không quân trên thế giới sử dụng.',
      'Hai động cơ nhỏ đặt sát nhau ở đuôi, thân dài và mũi nhọn.',
    ],
    stats: { cruise: 150, max: 230, turn: 52, roll: 210, hp: 80, missiles: 2, gun: 9 },
    color: '#8d99a6',
  },
  mig21: {
    id: 'mig21',
    name: 'MiG-21bis',
    origin: 'Liên Xô',
    maker: 'Mikoyan-Gurevich',
    firstFlight: 1955,
    role: 'Tiêm kích đánh chặn hạng nhẹ',
    topSpeed: 'Mach 2,05',
    length: 14.5,
    facts: [
      'Tiêm kích phản lực siêu âm được sản xuất nhiều nhất lịch sử, hơn 11.000 chiếc.',
      'Dễ nhận ra nhờ cánh tam giác và cửa hút gió ở mũi có nón chống sốc.',
    ],
    stats: { cruise: 170, max: 275, turn: 42, roll: 180, hp: 80, missiles: 2, gun: 10 },
    color: '#b3b9bd',
  },
  f16: {
    id: 'f16',
    name: 'F-16C Fighting Falcon',
    origin: 'Mỹ',
    maker: 'General Dynamics, nay là Lockheed Martin',
    firstFlight: 1974,
    role: 'Tiêm kích đa năng hạng nhẹ',
    topSpeed: 'Mach 2',
    length: 15,
    facts: [
      'Một trong những tiêm kích đầu tiên dùng điều khiển bay điện tử (fly-by-wire), chịu được quá tải 9G.',
      'Cửa hút gió nằm dưới bụng, buồng lái kính liền một khối cho tầm nhìn rất rộng.',
    ],
    stats: { cruise: 175, max: 270, turn: 50, roll: 240, hp: 100, missiles: 4, gun: 10 },
    color: '#9aa5ae',
  },
  su30: {
    id: 'su30',
    name: 'Su-30MK2',
    origin: 'Nga',
    maker: 'Sukhoi',
    firstFlight: 1989,
    role: 'Tiêm kích đa năng hạng nặng, hai chỗ ngồi',
    topSpeed: 'Mach 2',
    length: 21.9,
    facts: [
      'Thuộc họ Su-27 (dòng Su-30 bay lần đầu năm 1989), tầm bay khoảng 3.000 km không cần tiếp dầu.',
      'Hai động cơ cách xa nhau, hai đuôi đứng và thân nâng rất rộng.',
    ],
    stats: { cruise: 165, max: 260, turn: 44, roll: 170, hp: 140, missiles: 6, gun: 12 },
    color: '#7f97ad',
  },
};

export const AIRCRAFT_ORDER = ['f5e', 'mig21', 'f16', 'su30'];

/** Phe địch hư cấu, không gắn với quốc gia có thật. */
export const ENEMY_FACTION = 'Liên minh Thép';
