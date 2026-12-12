// Chơi offline và cài như ứng dụng (PWA). Lần đầu mở trang: lưu sẵn mọi file của game vào bộ nhớ đệm.
// Mỗi lần tải: lấy từ mạng trước (luôn là bản mới nhất, không lẫn file cũ với file mới), lưu lại bản vừa tải;
// mất mạng thì dùng bản đã lưu. Thêm file mới vào game thì thêm vào FILES (test/sw.test.js sẽ báo nếu quên).
const CACHE = 'sky-guardian';
const FILES = [
  "./",
  "index.html",
  "style.css",
  "manifest.webmanifest",
  "icon.svg",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "vendor/three/three.module.js",
  "vendor/three/three.core.js",
  "src/aircraft.js",
  "src/audio.js",
  "src/callouts.js",
  "src/campaign.js",
  "src/career.js",
  "src/contracts.js",
  "src/game.js",
  "src/gfx/city.js",
  "src/gfx/clouds.js",
  "src/gfx/cockpit.js",
  "src/gfx/livery.js",
  "src/gfx/nuke.js",
  "src/gfx/ocean.js",
  "src/gfx/particles.js",
  "src/gfx/post.js",
  "src/gfx/rain.js",
  "src/gfx/shapes.js",
  "src/gfx/sky.js",
  "src/gfx/terrain.js",
  "src/gfx/textures.js",
  "src/hud.js",
  "src/hudstyle.js",
  "src/i18n.js",
  "src/input.js",
  "src/islands.js",
  "src/landing.js",
  "src/lang/en.js",
  "src/main.js",
  "src/maps.js",
  "src/maneuvers.js",
  "src/pilot.js",
  "src/math.js",
  "src/models.js",
  "src/music.js",
  "src/objectives.js",
  "src/pacing.js",
  "src/tutorial.js",
  "src/vtol.js",
  "src/war.js",
  "src/ops.js",
  "src/weather.js",
  "src/world.js",
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Khoá lưu: bỏ tham số địa chỉ (?fbclid, ?debug...) để một file chỉ có một bản; mở trang thì lưu dưới index.html. */
function keyOf(req) {
  if (req.mode === 'navigate') return new URL('index.html', self.registration.scope).href;
  const u = new URL(req.url);
  u.search = '';
  return u.href;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const key = keyOf(req);
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)));
        }
        return res;
      })
      .catch(() => caches.match(key).then((hit) => hit ?? Response.error())),
  );
});
