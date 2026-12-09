# Sky Guardian – Bảo vệ bầu trời

Game không chiến 3D chạy trên trình duyệt điện thoại. Cầm ngang máy như tay cầm chơi game, nghiêng để lái 9 tiêm kích có thật, từ MiG-21, F-5E đến F-22, Su-57 và bảo vệ bầu trời trước các đợt tấn công của **Liên minh Thép**, một phe hư cấu không gắn với quốc gia nào.

Không cần cài đặt: HTML, CSS, JavaScript thuần và Three.js để sẵn trong `vendor/`.

## Chơi thử

```bash
npm run dev     # http://localhost:5190, in thêm địa chỉ LAN để mở trên điện thoại
npm test        # test logic bằng node --test
```

Cảm biến nghiêng chỉ chạy trên HTTPS (hoặc localhost). Khi thử trên điện thoại qua mạng LAN, dùng chế độ cần lái ảo, hoặc đăng lên GitHub Pages (xem bên dưới).

## Cách chơi

| Thao tác | Nghiêng máy | Cần lái ảo | Bàn phím |
|---|---|---|---|
| Lượn trái / phải | Xoay máy như vô lăng | Kéo nửa trái màn hình sang trái / phải | ← → hoặc A D |
| Ngóc lên / chúi xuống | Kéo mép trên màn hình về phía mình / đẩy ra | Kéo lên / xuống | ↑ ↓ hoặc W S |
| Tăng tốc | Giữ nút TĂNG TỐC | Giữ nút TĂNG TỐC | Shift |
| Phóng tên lửa | Nút TÊN LỬA | Nút TÊN LỬA | Space |
| Thả mồi nhiệt | Nút MỒI NHIỆT | Nút MỒI NHIỆT | F |
| Tạm dừng | Nút ❚❚ | Nút ❚❚ | Esc hoặc P |

- **Pháo tự bắn** khi máy bay địch lọt vào vòng ngắm, vì trên điện thoại không đủ tay để vừa lái vừa giữ cò.
- **Tên lửa** chỉ dẫn đường khi đã **KHOÁ**: giữ địch trong tầm nhìn phía trước khoảng 1 giây. Phóng khi chưa khoá thì tên lửa bay thẳng.
- **Mồi nhiệt** đánh lừa tên lửa địch đang bám (còi báo kêu dồn dập, màn hình hiện "TÊN LỬA ĐANG BÁM"). Rẽ gắt cũng giúp né.
- Thả cần thì mũi máy bay tự về ngang. Bay ra ngoài vùng tác chiến thì máy bay tự vòng về.
- **Các đợt** lặp theo vòng 5 đợt, mỗi vòng đông và khó hơn:
  - *Không chiến* (đợt 1, 2, 4): UAV và tiêm kích địch.
  - *Đánh chặn* (đợt 3, 8, 13…): oanh tạc cơ hư cấu của Liên minh Thép, có tiêm kích hộ tống, bay về đảo căn cứ. Mỗi chiếc lọt tới nơi làm căn cứ mất 34% máu; căn cứ hết máu là thua. Oanh tạc cơ có xạ thủ đuôi: đừng bám thẳng sau lưng ở cự ly gần.
  - *Át chủ bài* (đợt 5, 10…): một phi công trùm có biệt danh (Bão Thép, Diều Hâu Đen, Sói Xám, Rắn Lục, Sấm Sét), máu dày gấp 2,5 lần, né gắt, thả mồi nhiệt giỏi, bắn tên lửa thường xuyên.
  - Hết một đợt được thưởng điểm, hồi 30% máu, nạp lại tên lửa và mồi nhiệt.
- **Liên hoàn:** hạ địch tiếp trong 7 giây thì điểm nhân x2, x3… tới x5.
- **Né tên lửa:** tên lửa địch bám bạn mà hụt thì được cộng 150 điểm.
- **Địa hình thật:** đâm vào núi là rơi. Có cảnh báo "KÉO LÊN" trước 2,5 giây. Tên lửa cũng nổ khi chạm núi, nên lượn sát sườn đồi là một cách cắt đuôi tên lửa.
- **Cảm giác bắn:** dấu X ở tâm ngắm khi đạn trúng, chữ "HẠ GỤC" (kèm hệ số liên hoàn), chậm thời gian một nhịp khi hạ bằng tên lửa, hạ át chủ bài hoặc hạ chiếc cuối đợt, rung màn hình khi trúng đạn hay có vụ nổ gần.

Có thể đổi độ nhạy, đảo chiều lên/xuống và bật/tắt âm thanh ở màn hình chính hoặc màn tạm dừng.

## Máy bay

| Máy bay | Nước | Bay lần đầu | Ghi chú trong game |
|---|---|---|---|
| F-5E Tiger II | Mỹ | 1972 | Nhẹ, rẽ gắt, ít tên lửa |
| MiG-21bis | Liên Xô | 1955 | Nhanh, cơ động vừa |
| F-16C Fighting Falcon | Mỹ | 1974 | Cân bằng, rẽ rất gắt |
| Su-30MK2 | Nga | 1989 | Bền nhất, nhiều tên lửa |
| Rafale | Pháp | 1986 | Linh hoạt, nhiều tên lửa |
| Su-35S | Nga | 2008 | Nhanh, bền, rẽ gắt |
| F-35A Lightning II | Mỹ | 2006 | Tàng hình |
| F-35B Lightning II | Mỹ | 2008 | Tàng hình, cất cánh và hạ cánh thẳng đứng |
| Su-57 | Nga | 2010 | Tàng hình, nhanh, rẽ gắt |
| F-22A Raptor | Mỹ | 1997 | Tàng hình, nhanh nhất |

**F-35B:** ván chơi mở đầu bằng cảnh cất cánh thẳng đứng từ sân đỗ của đảo căn cứ. Cửa quạt nâng sau buồng lái và hai cửa bụng mở ra, miệng phụt xoay ba khớp gập xuống khoảng 95°, máy bay bốc thẳng lên, bay treo, rồi tăng tốc chuyển sang bay bằng, thu càng, đóng cửa. Sau mỗi nhiệm vụ đánh chặn hoặc hạ át chủ bài, F-35B về căn cứ hạ cánh thẳng đứng để tiếp đạn và hồi đầy máu, rồi cất cánh lại. Chạm màn hình để bỏ qua cảnh.

**Tàng hình:** lái máy bay tàng hình thì tiêm kích địch chỉ phóng tên lửa được ở cự ly gần hơn (1,5 km thay vì 2,6 km). Ngược lại, khoá tiêm kích tàng hình của địch mất khoảng 1,7 giây thay vì 1 giây. Phe địch dùng cùng các kiểu máy bay nhưng sơn xám đen, mép đuôi đỏ.

## Đồ hoạ

- Bầu trời và mặt biển viết bằng shader riêng. Biển có sóng chuyển động, phản chiếu trời theo góc nhìn, mặt trời lấp lánh, nước nông màu ngọc quanh đảo.
- Mỗi ván ngẫu nhiên một thời điểm: bình minh, giữa trưa hoặc hoàng hôn, có mây ti trên cao. Vỏ máy bay phản chiếu màu trời tương ứng. Nhìn về phía mặt trời có loá ống kính (tắt khi mặt trời bị mây, đảo che).
- Đảo là địa hình sinh từ nhiễu: đồi núi, bãi cát, vách đá ở sườn dốc, khoảng 6.000 cây. Đảo căn cứ có đường băng kẻ vạch, đường lăn, sân đỗ, nhà chứa, tháp chỉ huy.
- Máy bay dựng theo kích thước thật: thân theo mặt cắt, cánh và đuôi có biên dạng, cửa hút gió có lòng tối, miệng phụt có cánh điều chỉnh và màu nhiệt, kính trong thấy phi công, tên lửa trên giá treo (máy bay tàng hình chứa trong khoang). Sơn có đường ghép tấm và ngụy trang riêng từng loại, đèn hàng hải đầu cánh, lửa đốt sau có vệt sốc, vệt hơi nước đầu cánh khi lượn gắt.
- Mây tích, khói, lửa, nổ, mảnh vỡ là các hệ hạt vẽ hàng loạt. Máy bay bị trúng đạn thì bốc khói.
- Hậu kỳ gồm bloom, tone mapping ACES, chỉnh bão hoà, vignette, khử răng cưa (nhiều mẫu trên máy tính, FXAA trên điện thoại).
- Game tự giữ khoảng 60 FPS: khi máy chậm, game giảm độ phân giải trước rồi mới tắt bớt hiệu ứng. Thêm `?fps` vào đường dẫn để xem FPS; `?quality=0`, `1` hoặc `2` để khoá mức chất lượng.

## Về máy bay có thật

Tên, nước sản xuất, hãng, năm bay lần đầu và tốc độ tối đa lấy theo số liệu công khai, làm tròn ([src/aircraft.js](src/aircraft.js)). Mô hình 3D dựng bằng code, giữ đặc điểm nhận dạng nhưng đơn giản hoá. Chỉ số trong game (tốc độ, độ cơ động, độ bền) đã nén lại cho lối chơi arcade, không phải mô phỏng.

Game không dùng logo, phù hiệu quốc gia hay thương hiệu của hãng chế tạo. Tên và hình dáng máy bay có thật ổn cho bản miễn phí và học tập; **nếu bán game hoặc gắn quảng cáo lớn, nên xin phép hãng chế tạo hoặc đổi sang tên hư cấu**, vì một số hãng từng kiện các hãng game về việc này.

## Cấu trúc

```
index.html, style.css   Khung trang và các màn hình (nhà chứa máy bay, hiệu chỉnh, tạm dừng, kết thúc)
src/game.js             Logic: mô hình bay, pháo, khoá mục tiêu, tên lửa, mồi nhiệt, AI địch, nhiệm vụ theo đợt, liên hoàn (không đụng DOM)
src/islands.js          Hàm độ cao địa hình dùng chung cho va chạm và đồ hoạ
src/vtol.js             Đường bay cảnh cất / hạ cánh thẳng đứng của F-35B (hàm thuần theo thời gian)
src/math.js             Vector 3D, góc, số ngẫu nhiên có seed
src/aircraft.js         Thông tin và chỉ số các máy bay, tên phe địch
src/models.js           Mô hình 3D dựng bằng code theo kích thước thật: thân theo mặt cắt, cánh có biên dạng, buồng lái có phi công
src/world.js            Dựng cảnh 3D từ trạng thái game, camera bám đuôi, hiệu ứng, chất lượng tự điều chỉnh
src/gfx/                Trời, biển, mây, hệ hạt, hậu kỳ bloom, hoạ tiết sinh bằng code, thư viện dựng hình (shapes.js)
src/hud.js              Tâm ngắm, khung đánh dấu địch, radar, cảnh báo (canvas 2D)
src/input.js            Nghiêng máy khi cầm ngang, cần lái ảo, bàn phím
src/audio.js            Âm thanh tổng hợp bằng WebAudio
src/main.js             Vòng lặp, màn hình, lưu điểm cao
test/                   Test logic và phép tính nghiêng máy
```

## Phát hành

Mỗi lần push lên `main`, GitHub Actions chạy test rồi đăng game lên GitHub Pages. Bật một lần: **Settings → Pages → Source: GitHub Actions**.

## Hướng phát triển

- Nhiệm vụ thêm: hộ tống máy bay vận tải, đánh chặn tên lửa hành trình.
- Mở khoá máy bay theo tiến độ (hiện cả 10 chiếc đều chọn được ngay), thêm MiG-29, Su-27, F-15, Eurofighter Typhoon, J-20.
- Chế độ huấn luyện: bay qua vòng, cất hạ cánh trên đường băng của đảo căn cứ.
- Thời tiết: ban đêm, mây dày, mưa.
