# AGENTS.md

Hướng dẫn cho AI agent và người mới khi sửa code dự án này. Mô tả game xem [README.md](README.md).

## Nguyên tắc

- **Đơn giản trước tiên.** HTML, CSS, JavaScript thuần (ES modules), không framework, không bước build. Thư viện duy nhất là Three.js trong `vendor/three/`.
- **Arcade, dễ chơi trên điện thoại.** Cầm ngang máy; một tay có thể chỉ lái. Mọi tính năng mới phải chơi được bằng nghiêng máy + 3 nút bên phải.
- **Máy bay có thật, phe địch hư cấu.** Số liệu thật (năm, hãng, tốc độ) phải đúng và lấy từ nguồn công khai; không chắc thì bỏ. Không dùng logo, phù hiệu quốc gia, thương hiệu hãng chế tạo. Phe địch là "Liên minh Thép" hư cấu, không gắn với nước có thật, không tái hiện trận đánh có thật.
- **Không có yếu tố cờ bạc** (quay thưởng, hộp ngẫu nhiên trả tiền).
- **Tự làm 100% mô hình, hoạ tiết, âm thanh** bằng code. Không sao chép hình ảnh, giao diện hay màn chơi của game có sẵn.
- Chữ hiển thị và chú thích code viết tiếng Việt có dấu.

## Kiến trúc

| File | Vai trò | Quy tắc |
|---|---|---|
| `src/game.js` | Logic và trạng thái | Không dùng `window`, `document`, Three.js. Ngẫu nhiên đi qua `g.rng` (có seed). Hiệu ứng một lần đẩy vào `g.events`. |
| `src/math.js` | Vector 3D thuần | Hệ trục như Three.js: y lên, máy bay hướng -z; yaw tăng = rẽ phải, pitch dương = ngóc lên. |
| `src/aircraft.js` | Dữ liệu máy bay | `stats` là chỉ số game (m/s, độ/giây), không phải số liệu thật. |
| `src/models.js` | Mô hình 3D | Mũi máy bay về -z, đơn vị mét. `userData.nozzles` cho vị trí lửa đốt sau. |
| `src/world.js` | Dựng cảnh | Chỉ đọc trạng thái. Đối tượng gắn theo chính object entity (Map). `project()` cho HUD. |
| `src/hud.js` | HUD 2D | Vẽ theo px CSS, tỉ lệ chữ `k = min(w, h) / 400`. |
| `src/input.js` | Điều khiển | Nghiêng máy tính qua vector trọng lực trong hệ màn hình (`screenGravity`) để đúng cả khi cầm ngang. |

Góc quay mô hình từ trạng thái: `rotation.set(pitch, -yaw, -bank, 'YXZ')`.

Thêm một máy bay:
1. Thêm vào `AIRCRAFT` và `AIRCRAFT_ORDER` trong `aircraft.js` (số liệu thật + chỉ số game; `stealth: true` nếu là máy bay tàng hình).
2. Viết hàm dựng trong `models.js` và thêm vào `BUILDERS`.
3. Chạy `npm test` (test kiểm tra dữ liệu đủ trường) và xem trong nhà chứa máy bay.

## Lệnh

```bash
npm test          # bắt buộc qua trước khi commit
npm run dev       # http://localhost:5190
```

Sau khi sửa phần hiển thị hoặc điều khiển, mở game trên trình duyệt (giả lập điện thoại cầm ngang), chơi ít nhất hết đợt 1 và xem console không có lỗi. `?debug` gắn `window.__sg.game` để script kiểm thử đọc trạng thái.

## Lưu ý

- Cảm biến nghiêng cần HTTPS; iPhone phải gọi `DeviceOrientationEvent.requestPermission()` ngay trong sự kiện bấm nút.
- Không tạo hình học hay vật liệu mới mỗi khung hình. `main.js` tự gọi `world.lowerQuality()` khi máy chậm.
- localStorage: `sky-guardian:best`, `:plane`, `:sensitivity`, `:invert`, `:muted`.
