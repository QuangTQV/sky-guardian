// Bản đồ (vùng tác chiến): thuần dữ liệu, không Three.js. Mỗi bản đồ đổi bố cục và dáng đảo (islands.js),
// màu đất, cây, nước (gfx/terrain.js, world.js) và thời tiết hay gặp (weather.js). Đảo căn cứ (đường băng,
// bãi đáp F-35B) luôn ở gốc toạ độ, cùng kích thước, nên phần cất hạ cánh dùng chung cho mọi bản đồ.
// Tên vùng đều hư cấu.

export const MAPS = {
  lamhai: {
    name: 'Quần đảo Lam Hải',
    short: 'Lam Hải',
    icon: '🏝️',
    desc: 'Đảo đồi nhiệt đới, rừng dừa ven bờ, nước biển xanh ngọc.',
    style: 'hills',
    biome: 'tropical',
    phase: 0,
    seed: 0,
    weather: null,
  },
  xichsa: {
    name: 'Vịnh Xích Sa',
    short: 'Xích Sa',
    icon: '🏜️',
    desc: 'Bờ biển sa mạc: cao nguyên đá đỏ vách dựng, cồn cát, nắng gắt, ít mưa.',
    style: 'mesa',
    biome: 'desert',
    phase: 4.4,
    seed: 40,
    // sa mạc: hầu như trời quang, đôi khi có mây
    weather: [['clear', 0.8], ['cloudy', 0.2]],
  },
  bangnguyen: {
    name: 'Băng Nguyên',
    short: 'Băng Nguyên',
    icon: '❄️',
    desc: 'Đảo núi tuyết sống dao, rừng thông ven bờ, biển lạnh xám xanh.',
    style: 'peaks',
    biome: 'arctic',
    phase: 3.6,
    seed: 80,
    // xứ lạnh không có mưa rào (không có tuyết rơi), trời hay nhiều mây
    weather: [['clear', 0.5], ['cloudy', 0.5]],
  },
};
export const MAP_ORDER = ['lamhai', 'xichsa', 'bangnguyen'];
export const mapOf = (id) => MAPS[id] ?? MAPS.lamhai;
