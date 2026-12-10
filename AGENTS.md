# AGENTS.md

Hướng dẫn cho AI agent và người mới khi sửa code dự án này. Mô tả game xem [README.md](README.md).

## Nguyên tắc

- **Đơn giản trước tiên.** HTML, CSS, JavaScript thuần (ES modules), không framework, không bước build. Thư viện duy nhất là Three.js trong `vendor/three/`.
- **Arcade, dễ chơi trên điện thoại.** Cầm ngang máy; một tay có thể chỉ lái. Mọi tính năng mới phải chơi được bằng nghiêng máy + 3 nút bên phải.
- **Máy bay có thật, phe địch hư cấu.** Số liệu thật (năm, hãng, tốc độ) phải đúng và lấy từ nguồn công khai; không chắc thì bỏ. Không dùng logo, phù hiệu quốc gia, thương hiệu hãng chế tạo. Phe địch là "Liên minh Thép" hư cấu, không gắn với nước có thật, không tái hiện trận đánh có thật.
- **Không có yếu tố cờ bạc** (quay thưởng, hộp ngẫu nhiên trả tiền).
- **Tự làm 100% mô hình, hoạ tiết, âm thanh** bằng code. Không sao chép hình ảnh, giao diện hay màn chơi của game có sẵn.
- Chữ hiển thị và chú thích code viết tiếng Việt có dấu.
- Song ngữ: câu tiếng Việt gốc là khoá dịch. Mọi chữ hiển thị đi qua `t()` (src/i18n.js), tham số viết `{tên}` thay vì ghép chuỗi (`t('Hạ {label} +{pts}', { label, pts })`), và thêm bản tiếng Anh vào `src/lang/en.js`. Logic game (game.js) chỉ lưu khoá + tham số (`toast(g, text, kind, params)`, `{ k, p }` cho chữ lồng), HUD và main.js dịch lúc hiển thị. Chữ tĩnh trong index.html được `applyHtml()` dịch tự động; phần tử JS tự điền chữ thì gắn `data-dyn`. `test/i18n.test.js` báo thiếu bản dịch.

## Kiến trúc

| File | Vai trò | Quy tắc |
|---|---|---|
| `src/game.js` | Logic và trạng thái | Không dùng `window`, `document`, Three.js. Ngẫu nhiên đi qua `g.rng` (có seed). Hiệu ứng một lần đẩy vào `g.events`. |
| `src/islands.js` | Địa hình | Hàm thuần: `ISLANDS` và `groundHeight(x, z)`. Logic va chạm và `gfx/terrain.js` cùng đọc từ đây, nên đổi đảo ở một chỗ là cả hai khớp. |
| `src/vtol.js` | Cảnh F-35B | `vtolPose(kind, t)` trả tư thế và ba hệ số `stovl` (cửa, miệng phụt), `gear`, `fan` (bụi, lửa). game.js chép vào `g.player` khi `g.cine` đang chạy; khi đó step bỏ qua điều khiển, vũ khí, địch. Phần động của mô hình ở `stovlRig()` trong models.js (`userData.stovl(k, t)`, `userData.gear`; lửa gắn vào khớp cuối qua `nozzles[].parent`). |
| `src/landing.js` | Màn hạ cánh | Thuần logic như game.js. `startLanding(g, kind, { level, campaign })` gắn `g.landing`; khi đó `step()` chỉ gọi `updateLanding()` (bỏ qua vũ khí, địch, đợt). Ngưỡng đường băng `RUNWAY` khớp đường băng world.js dựng (x 0, z -700…700, cao 19,1 m, hạ cánh về +z); boong chéo `DECK` khớp `carrierModel()` trong models.js. Đổi đảo, đường băng hay mô hình tàu thì sửa hằng số và chạy `test/landing.test.js` (có phi công tự động và kiểm tra đường trượt không vướng núi). Máy bay hạ được trên tàu đánh dấu `carrier: true` trong aircraft.js. Càng đáp chung dựng ở `gearRig()` trong models.js (bánh ở y = -`GEAR_H`). |
| `src/maneuvers.js` | Thao diễn | Hàm thuần: `MANEUVERS` (roll, split, immel, leaf, cobra), `startManeuver(o, id, side)`, `stepManeuver(o, dt)`. Kịch bản tính theo véc-tơ hướng (đi được qua phương thẳng đứng), `poseFrom(f, u)` đổi sang yaw/pitch/bank. Khi đang thao diễn, `o.man` có giá trị, logic bay thường bỏ qua; `o.pose` là tư thế để vẽ (world.js dùng `a.pose ?? a`). |
| `src/math.js` | Vector 3D thuần | Hệ trục như Three.js: y lên, máy bay hướng -z; yaw tăng = rẽ phải, pitch dương = ngóc lên. |
| `src/aircraft.js` | Dữ liệu máy bay | `stats` là chỉ số game (m/s, độ/giây), không phải số liệu thật. |
| `src/models.js` | Mô hình 3D | Mũi máy bay về -z, đơn vị mét. Mỗi máy bay là một bảng thông số cho `jet()`: `body` (trạm mặt cắt `[z, nửa rộng, cao trên, sâu dưới, y, n]`), `pods` (cửa hút gió, khoang động cơ), `canopy`, `wings` (`[x, z mép trước, z mép sau, y, tỉ lệ dày]`), `fins` (h âm = chân cắm vào thân), `nozzles`, `missiles`. Hình được gom theo vật liệu; sơn chiếu triplanar nên không cần UV. Máy bay tàng hình không mang tên lửa ngoài. Bóng khuất (AO) tính sẵn theo đỉnh trong `bakeAO()` (lưới khối + tia nửa cầu, lưu theo loại máy bay) và nhân vào màu theo đỉnh: vật liệu mới gắn vào máy bay phải chịu `vertexColors`. | Chi tiết nhỏ (ăng-ten, đèn đội hình) tự đặt trong `details()`; khe bản lề cánh lái, cánh tà và cần xả tĩnh điện tự đặt theo cánh chính (sải dài nhất) và đuôi đứng trong `surfaces()`; cảm biến riêng từng loại khai trong `sensors: [{ kind: 'ball' | 'chin' | 'probe' }]` (chỉ thêm khi ảnh công khai cho thấy vị trí); vị trí ký hiệu trên vỏ tính ở `marksOf()` rồi vẽ trong shader sơn (`lvMarks` ở gfx/livery.js).
| `src/world.js` | Dựng cảnh | Chỉ đọc trạng thái. Đối tượng gắn theo chính object entity (Map). `project()` cho HUD. |
| `src/gfx/*.js` | Đồ hoạ | `sky.js`: trời và 3 thời điểm (`PRESETS`), bản đồ môi trường. `ocean.js`, `clouds.js`, `particles.js` (billboard instanced, một lượt vẽ mỗi hệ), `post.js` (bloom + ACES), `textures.js` (hoạ tiết sinh bằng code: chi tiết tấm vỏ `panelDetail`, rãnh `panelNormal`), `livery.js` (sơn từng máy bay: bảng `LIVERY` theo kiểu sơn thật, tính trong shader theo toạ độ máy bay: rằn ri mảng lớn, bụng sáng, muội khói; MeshPhysical có clearcoat), `terrain.js` (đảo, rừng cây instanced, đảo căn cứ), `shapes.js` (loft, cánh airfoil, miệng phụt), `cockpit.js` (buồng lái chung cho mọi máy bay, gốc ở mắt phi công; hai màn hình canvas vẽ lại 10 lần/giây). Buồng lái vẽ ở lớp riêng sau cảnh chính (`drawOverlay`: xoá độ sâu rồi vẽ đè, vẫn qua bloom) nên vỏ máy bay hay mây không cắt xuyên. Vị trí mắt lấy từ ghế trước (`userData.eye` trong models.js); khi ở buồng lái, mũ và kính phi công của chính mình bị ẩn. Shader tự viết phải kết thúc bằng `#include <tonemapping_fragment>` và `#include <colorspace_fragment>`; giá trị màu > 1 sẽ được bloom. |
| `src/hud.js` | HUD 2D | Vẽ theo px CSS, tỉ lệ chữ `k = min(w, h) / 400`. |
| `src/input.js` | Điều khiển | Nghiêng máy tính qua vector trọng lực trong hệ màn hình (`screenGravity`) để đúng cả khi cầm ngang. |

Sự kiện trong `g.events` (world, audio, main cùng đọc): `gun`, `enemyGun`, `missile`, `explode`, `hit`, `enemyHit`, `kill` (`mult`, `ace`, `slow` để main chậm thời gian), `dodge`, `flare`, `locked`, `wave` (`mission`), `wave_clear`, `baseWarn`, `baseHit`, `over`. Thêm `pickup` (kind), `perk` (id), `radio` (câu mới trong `g.radio`), `bonus` (hoàn thành thử thách phụ). `kill` có `pos`, `size`, `boss` (trùm hoặc tàu: main.js gọi `world.killCam`). Thử thách phụ ở `BONUS` / `g.bonus` (`bonusStart`, `bonusCount`, `bonusFail`); hoàn thành thì `rollPerks(g, 4)`. Biến thể thử thách hằng ngày: `createGame({ mod })` với `MODS`, seed theo ngày tính ở main.js. Lực G hiển thị: `player.gl`. Không chiến: địch khoá radar qua `e.lockT` (`ENEMY_LOCK`), `g.warn.locked` + sự kiện `lockWarn`; thao diễn sinh `maneuver` (`id`, `player`); phân cảnh camera: `nearMiss` (missile), `missileCam` (missile, target), `merge` (enemy) — main.js gọi `world.scene(kind, ref, target)` và làm chậm thời gian, HUD vẽ viền phim theo `world.sceneKind`. Người chơi thao diễn né qua `input.evade` (phím Q) hoặc thả mồi nhiệt khi tên lửa địch trong `EVADE.range`; máy bay có `supermaneuver: true` (aircraft.js) làm rắn hổ mang. Khi hết đợt, game đặt `g.choice = { options }` và `step` không chạy cho tới khi main.js gọi `choosePerk(g, id)` (test cần trận tự chạy qua đợt thì tạo game với `perks: false`). Nâng cấp ở `PERKS`, cấp hiện tại `g.perks[id]`; chỉ số bay đã nâng ở `g.pstats`, giới hạn đạn ở `player.maxMissiles` / `maxFlares`. Đồng đội ở `g.allies` (`updateAlly`), địch chọn mục tiêu qua `e.target`; sát thương do đồng đội gắn `by` bắt đầu bằng `ally` (không tính liên hoàn). Hồ sơ phi công: `career.js` + localStorage `sky-guardian:career`. Thêm `flak` (pos) và `launch` (tàu sân bay phóng tiêm kích). Nhịp đợt nằm ở `waveSpec(n)`: vòng `MISSION_CYCLE` = 6 (không chiến ×2, đánh chặn, cảnh báo sớm, át chủ bài, tàu sân bay). Địch trong `g.enemies` phân theo `kind`: `drone`, `fighter`, `bomber`, `awacs`, `carrier`, `destroyer`, `cruise`; `ship: true` cho tàu (vỏ giáp `ARMOR`), `boss: true` hiện thanh máu trên HUD. Đội hình: `lead` + `slot` (`slotPos()`), tiêm kích hộ tống có `state: 'escort'`. Tàu bị đánh chìm sinh `g.wrecks` (chỉ hiển thị). Oanh tạc cơ, máy bay cảnh báo sớm, tàu và biệt danh át chủ bài đều hư cấu, không phù hiệu.

Góc quay mô hình từ trạng thái: `rotation.set(pitch, -yaw, -bank, 'YXZ')`.

Thêm một máy bay:
1. Thêm vào `AIRCRAFT` và `AIRCRAFT_ORDER` trong `aircraft.js` (số liệu thật + chỉ số game; `noGun: true` (và `stats.gun: 0`) nếu máy bay thật không có pháo như J-20; `stealth` là mức 0..1 xếp theo RCS ước tính, kèm `rcs` là chuỗi hiển thị; hệ số ảnh hưởng nằm ở `STEALTH` và `stealthOf()` trong game.js, radar HUD dùng `radarRange()`).
2. Viết bảng thông số `jet({...})` trong `models.js` (lấy kích thước dài, sải cánh công khai), thêm vào `BUILDERS` và `PAINT`.
3. Chạy `npm test` (test kiểm tra dữ liệu đủ trường), rồi xem máy bay từ nhiều góc (ngang, trên, trước, sau) chứ không chỉ một góc: lỗi đuôi ngược hay hở khe chỉ lộ ra ở góc khác.

## Lệnh

```bash
npm test          # bắt buộc qua trước khi commit
npm run dev       # http://localhost:5190
```

Sau khi sửa phần hiển thị hoặc điều khiển, mở game trên trình duyệt (giả lập điện thoại cầm ngang), chơi ít nhất hết đợt 1 và xem console không có lỗi. `?debug` gắn `window.__sg.game` và `window.__sg.world` (`stats()`, `setPreset()`) để script kiểm thử đọc trạng thái.

## Lưu ý

- Cảm biến nghiêng cần HTTPS; iPhone phải gọi `DeviceOrientationEvent.requestPermission()` ngay trong sự kiện bấm nút.
- Không tạo hình học hay vật liệu mới mỗi khung hình. Hiệu ứng mới thì đi qua `smoke.emit` / `fire.emit` thay vì tạo mesh.
- Chất lượng: `main.js` đo mỗi giây; nếu khung hình > 19 ms thì giảm độ phân giải (tối thiểu 60%), hết mức mới hạ tier (3: như 2 + bóng 4096 + làm nét mạnh, vẽ ở 1,25–1,5 lần độ phân giải; 2: khử răng cưa + bloom + bóng 2048 + tia nắng; 1: bloom + bóng; 0: vẽ thẳng). Cài đặt người chơi `sky-guardian:gfx` (`auto`, `ultra`, `high`, `low`, xem `applyGfx` trong main.js); khoá mức thì không tự điều chỉnh. Hoạ tiết mới gắn vào cảnh sau khi khởi tạo nên đi qua `sharpenTextures()` (lọc dị hướng). `?fps` hiện FPS, số lượt vẽ, số tam giác; `?quality=0|1|2|3` khoá mức để so sánh hoặc chụp ảnh kiểm thử. Ngân sách hiện tại khoảng 45–60 lượt vẽ, 500–700 nghìn tam giác (phần lớn là cây; giảm `count` trong `forest()` nếu cần nhẹ hơn). Mặt phẳng nằm sát mặt đất (đường băng) phải dùng `polygonOffset` để khỏi nhấp nháy.
- localStorage: `sky-guardian:best`, `:career`, `:plane`, `:sensitivity`, `:invert`, `:muted`, `:view` (góc nhìn), `:daily` (điểm cao thử thách hôm nay), `:keys` (ẩn/hiện bảng phím trên máy tính), `:gfx` (mức đồ hoạ), `:lang` (`vi` / `en`).
