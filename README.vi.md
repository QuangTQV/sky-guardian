<p align="center"><b>Tiếng Việt</b> · <a href="README.md">English</a></p>

# Sky Guardian – Bảo vệ bầu trời

<p align="center"><img src="docs/screenshots/su57-sunset.jpg" alt="Su-57 bay trên biển lúc hoàng hôn" width="100%"></p>

<p align="center"><a href="https://quangtqv.github.io/sky-guardian/"><b>▶ Chơi ngay trên trình duyệt</b></a></p>

Game không chiến 3D chạy trên trình duyệt điện thoại. Bấm **BAY** là vào trận ngay: lái bằng cần lái ảo, hoặc bật con quay hồi chuyển để nghiêng máy, chọn trong 26 máy bay có thật từ MiG-21, F-5E đến F-22, Su-57, và bảo vệ bầu trời trước các đợt tấn công của **Liên minh Thép**, một phe hư cấu không gắn với quốc gia nào.

Không cần cài đặt: HTML, CSS, JavaScript thuần và Three.js để sẵn trong `vendor/`.

## Ảnh trong game

| | |
|---|---|
| ![Su-57 bay giữa quần đảo Lam Hải](docs/screenshots/su57-islands.jpg) | ![Su-57 lúc rạng sáng](docs/screenshots/su57-dawn.jpg) |
| ![Không chiến, góc bám đuôi có HUD](docs/screenshots/combat-hud.jpg) | ![Trong buồng lái Su-57](docs/screenshots/cockpit.jpg) |

<p align="center"><img src="docs/screenshots/su57-closeup.jpg" alt="Cận cảnh Su-57: rằn ri ô vuông số, đường ghép tấm, buồng lái có phi công" width="75%"></p>

## Chơi thử

```bash
npm run dev     # http://localhost:5190, in thêm địa chỉ LAN để mở trên điện thoại
npm test        # test logic bằng node --test
```

Cảm biến nghiêng chỉ chạy trên HTTPS (hoặc localhost). Khi thử trên điện thoại qua mạng LAN, để tắt con quay (cần lái ảo vẫn chạy), hoặc đăng lên GitHub Pages (xem bên dưới).

## Cách chơi

### Chiến dịch "Bầu trời Lam Hải" và "Cát đỏ, băng trắng"

Có 31 nhiệm vụ cốt truyện chia ba chương và một phụ lục, chống phe Liên minh Thép (hư cấu). Chương 1 (11 nhiệm vụ) ở quần đảo hư cấu Lam Hải, phản diện xuyên suốt là át chủ bài "Bão Thép". Chương 2 (9 nhiệm vụ) chuyển sang vịnh sa mạc Xích Sa và núi tuyết Băng Nguyên, đối đầu hai át chủ bài mới: "Bọ Cạp Đỏ" lái Su-30 và "Sói Tuyết" lái Su-47, rồi Su-57. Chương 3 (8 nhiệm vụ) là lúc lệnh ngừng bắn gãy đổ: phe ly khai do phi công trinh sát "Bóng Ma" cầm đầu, đánh bằng sáu kiểu nhiệm vụ mới không có ở đâu khác trong game. Phụ lục có ba màn tác chiến đô thị: chế áp radar, đánh kho quân sự và không chiến giữa các cao ốc Lam Hải. Vào bằng nút **🎖️ Chiến dịch** ở màn hình đầu. Mọi nhiệm vụ đều mở sẵn, nhiệm vụ nên chơi tiếp được viền vàng.

| # | Nhiệm vụ | Loại | Sao thử thách |
|---|---|---|---|
| 1 | Vị khách không mời | Đuổi UAV trinh sát (2 đợt) | ≤ 150 giây · còn ≥ 80% máu |
| 2 | Phép thử | Tiêm kích thăm dò (2 đợt) | bắn trúng ≥ 30% · né ≥ 1 tên lửa |
| 3 | Lá chắn | Đánh chặn oanh tạc cơ, rồi dọn tiêm kích | căn cứ ≥ 80% · ≥ 2 hạ bằng pháo |
| 4 | Con mắt trên trời | Săn máy bay cảnh báo sớm | ≤ 180 giây · còn ≥ 60% máu |
| 5 | Mở cửa | Chế áp phòng không | còn ≥ 70% máu · ≥ 3 hạ bằng tên lửa |
| 6 | Cánh đồng hành | Hộ tống oanh tạc cơ | không mất oanh tạc cơ · còn ≥ 50% máu |
| 7 | Giữ đầu cầu | Yểm trợ mặt đất | đầu cầu ≥ 60% · phá ≥ 6 mục tiêu |
| 8 | Bão Thép | Đấu át chủ bài (2 đợt) | né ≥ 3 tên lửa · còn ≥ 50% máu |
| 9 | Hạm đội thép | Đánh chìm cụm tàu sân bay | ≥ 2 hạ khi bay dưới 200 m · ≤ 300 giây |
| 10 | Mặt trời thứ hai | Hộ tống 2 B-2 Spirit mang bom hạt nhân tới thành phố cảng của địch | không mất B-2 · còn ≥ 50% máu |
| 11 | Bình minh Lam Hải | Tấn công mặt đất, đánh chặn, át chủ bài (3 đợt) | còn ≥ 40% máu · bắn trúng ≥ 35% |
| 12 | Gió cát | Xích Sa: bầy UAV cảm tử, rồi oanh tạc cơ | ≥ 5 hạ bằng pháo · căn cứ ≥ 80% |
| 13 | Mắt bão cát | Xích Sa: máy bay cảnh báo sớm có 3 hộ tống, rồi viện binh | ≥ 4 hạ bằng tên lửa · còn ≥ 60% máu |
| 14 | Hẻm núi đỏ | Xích Sa: 4 bệ tên lửa phòng không giấu trong hẻm núi | ≥ 3 hạ khi bay dưới 200 m · còn ≥ 60% máu |
| 15 | Đoàn xe sa mạc | Xích Sa: đoàn thiết giáp, rồi tiêm kích trả đũa | đầu cầu ≥ 70% · phá ≥ 9 mục tiêu |
| 16 | Bọ Cạp Đỏ | Xích Sa, nhiều mây: át chủ bài lái Su-30 | né ≥ 3 tên lửa · bắn trúng ≥ 35% |
| 17 | Biển băng | Băng Nguyên: tàu sân bay với 3 khu trục hạm | ≥ 3 hạ khi bay dưới 200 m · ≤ 360 giây |
| 18 | Đường bay phương bắc | Băng Nguyên: hộ tống B-1B qua núi tuyết | không mất oanh tạc cơ · ≥ 3 hạ bằng pháo |
| 19 | Sói Tuyết | Băng Nguyên: át chủ bài lái Su-47 cánh xuôi ngược | né ≥ 3 tên lửa · còn ≥ 50% máu |
| 20 | Pháo đài băng | Băng Nguyên: tấn công, đánh chặn, át chủ bài cuối lái Su-57 (3 đợt) | còn ≥ 40% máu · ≥ 6 hạ bằng tên lửa |
| 21 | Bóng ma tầng cao | Chặn 2 MiG-31 trinh sát nhanh hơn mọi tiêm kích: phải bay chặn đầu (được lọt 1 chiếc) | ≥ 2 hạ bằng tên lửa · còn ≥ 90% máu |
| 22 | Mưa thép | Từng loạt tên lửa hành trình từ mọi hướng, bay sát mặt sóng (2 đợt) | căn cứ ≥ 70% · ≥ 8 hạ bằng pháo |
| 23 | Đường dầu đỏ | Xích Sa: chặn đoàn 7 xe trước khi tới cảng (được lọt 1 xe) | phá ≥ 8 mục tiêu · ≤ 210 giây |
| 24 | Một trăm giây | Giông bão: giữ trời 100 giây trước dòng địch không ngớt và oanh tạc cơ | căn cứ ≥ 60% · còn ≥ 50% máu |
| 25 | Bóng trong tuyết | Băng Nguyên: săn 3 bệ phóng tên lửa đạn đạo di động đang ẩn nấp | căn cứ ≥ 70% · ≥ 2 hạ khi bay dưới 200 m |
| 26 | Dao găm | Xích Sa: đấu tay đôi chỉ bằng pháo với át chủ bài "Cắt Đen" lái MiG-29 | còn ≥ 60% máu · bắn trúng ≥ 30% |
| 27 | Gọng kìm | Săn bệ phóng, chặn trinh sát, mưa tên lửa hành trình (3 đợt) | căn cứ ≥ 60% · ≤ 420 giây |
| 28 | Hồi kết của Bóng Ma | Trụ vững, loạt tên lửa cuối, đấu pháo với "Bóng Ma" lái Su-47 (3 đợt) | căn cứ ≥ 50% · còn ≥ 40% máu |

- **Sáu kiểu nhiệm vụ của chương 3** (src/ops.js):
  - *Mưa tên lửa:* mỗi 15–20 giây một loạt 4–6 tên lửa hành trình phóng từ một hướng ngẫu nhiên ở rìa vùng tác chiến, bay cách mặt nước khoảng 35 m về căn cứ. Thông báo ghi hướng theo mặt đồng hồ của từng loạt. Mỗi quả lọt qua làm căn cứ mất 12%.
  - *Bóng ma tầng cao:* MiG-31 trinh sát (MiG-31 thật đạt khoảng Mach 2,8) bay ngang vùng trời ở độ cao 3 km, thẳng qua căn cứ, nhanh hơn mọi máy bay bạn lái được. Đuổi theo là vô ích: phải bay ra đón trước mặt và phóng trực diện, một quả là đủ. Bảng nhiệm vụ đếm ngược tới lúc nó thoát.
  - *Trụ vững:* sống sót tới hết giờ trong lúc tiêm kích và UAV đổ vào liên tục, càng về cuối càng dày, cứ 34 giây có một oanh tạc cơ. Hết giờ thì địch rút lui.
  - *Đấu dao găm:* cả bạn lẫn át chủ bài đều không có tên lửa. Tiếp tế tên lửa tắt, HUD ghi "Chỉ dùng pháo". Máy bay không có pháo (F-117, J-20) thì vẫn được dùng tên lửa.
  - *Chặn đoàn xe:* xe tải và xe tăng chạy theo tuyến đường xuyên qua một đảo địch về cảng, pháo phòng không canh dọc đường, tên lửa phòng không ở cảng. Mỗi xe tới được cảng bị tính; lọt quá số cho phép là thất bại.
  - *Săn bệ phóng:* bệ phóng tên lửa đạn đạo di động ẩn dưới lưới nguỵ trang. Không khoá được, không hiện trên radar cho tới khi nó dựng tên lửa (báo trước 7 giây rồi phóng), hoặc khi bạn bay trong vòng 650 m ở độ cao dưới 600 m. Phóng xong nó đứng lộ một lúc, rồi chạy sang chỗ khác và ẩn tiếp. Tên lửa không chặn được, trúng căn cứ sau 24 giây, có vệt lửa và cột khói bốc thẳng lên trời.

- **Nhiệm vụ "Mặt trời thứ hai":**
  - Hộ tống tới thành phố cảng thì B-2 dẫn đầu thả bom. Camera bám theo quả bom có dù hãm đang rơi (B-2 có thể mang bom hạt nhân rơi tự do B61 / B83).
  - Bom nổ trên không, kèm chớp sáng trắng xoá màn hình, cầu lửa trắng chuyển cam rồi đỏ, vỏ mây ngưng tụ và vòng sóng xung kích chạy trên mặt đất, mặt biển.
  - Các toà nhà sụp đổ theo vòng sóng lan ra rồi cháy âm ỉ. Lớp bụi cuộn sát mặt đất, đám mây hình nấm (thân, mũ cuộn hắt lửa đỏ) bốc lên và nguội dần trong khoảng một phút rưỡi.
  - Camera đặt ở xa, rung khi sóng xung kích tới nơi. Tiếng nổ tới trễ theo khoảng cách rồi rền vọng lại, nhạc tắt hẳn rồi chuyển sang hợp âm trầm.
  - Địch trong bán kính 4 km bị xoá sổ. Nhiệm vụ còn phải đưa B-2 về căn cứ.
  - Thành phố (hư cấu) nằm trên một hòn đảo phía nam, có ở mọi chế độ chơi, cửa sổ sáng đèn khi trời tối.
- **Màn giao nhiệm vụ:** bối cảnh, mục tiêu, ba điều kiện sao.
- **Mở màn kiểu điện ảnh:** viền đen trên dưới, camera lượn từ trước mũi ra sau đuôi, thẻ tên nhiệm vụ. Bầu trời theo thời điểm của nhiệm vụ.
- **Bộ đàm theo cốt truyện**, có lời thách đấu của Bão Thép.
- **Ba sao:** hoàn thành, cộng hai thử thách. Game giữ số sao cao nhất của mỗi nhiệm vụ. Hộ tống hay giữ đầu cầu thất bại là thua nhiệm vụ.
- **Màn tổng kết** có các sao bật ra lần lượt, từng điều kiện đạt hay trượt, và nút "Nhiệm vụ tiếp". Xong nhiệm vụ cuối có lời kết.
- Nút **BAY** vẫn là chế độ đánh vô tận có thẻ nâng cấp và xếp hạng S–D.


- **Màn hình đầu** chỉ có tên game, quân hàm (kèm thanh tiến độ), thẻ máy bay, một nút **BAY** to, thử thách hôm nay, luyện hạ cánh và nhiệm vụ hôm nay. Mọi cài đặt nằm trong nút ⚙.
- **Con quay hồi chuyển** (⚙ hoặc màn tạm dừng) hoạt động như trong game bắn súng trên điện thoại: bật lên thì độ nghiêng máy được **cộng** vào cần lái ảo, cần lái ảo và các nút vẫn dùng như thường. Khi vào trận, game đợi tay cầm máy yên rồi lấy tư thế đó làm giữa, không cần đếm ngược. Nghiêng lên xuống đặt **góc mũi** máy bay: đưa máy về tư thế giữa là bay ngang, giữ nghiêng bao lâu thì máy bay giữ góc bấy lâu. Đang nghiêng cánh thì ngả máy về phía mình giống kéo cần thật: vòng rẽ siết gắt hơn, đưa về giữa là rẽ đều. Lệch tư thế thì bấm "Đặt lại tư thế giữa". iPhone sẽ hỏi quyền cảm biến khi bật.
- **Lần chơi đầu có hướng dẫn từng bước** ngay trong đợt 1: lái thử, đưa địch vào vòng ngắm (pháo tự bắn), giữ tới khi KHOÁ rồi phóng tên lửa. Bước sau chỉ hiện khi đã làm được bước trước. Bước mồi nhiệt chen vào lúc tên lửa địch bám lần đầu. Có thể xem lại bằng ⚙ → "Xem lại hướng dẫn ở ván sau".

| Thao tác | Con quay (bật thêm) | Cần lái ảo | Bàn phím |
|---|---|---|---|
| Lượn trái / phải | Xoay máy như vô lăng | Kéo nửa trái màn hình sang trái / phải | ← → hoặc A D |
| Ngóc lên / chúi xuống | Kéo mép trên màn hình về phía mình / đẩy ra | Kéo lên / xuống | ↑ ↓ hoặc W S |
| Tăng tốc | Giữ nút TĂNG TỐC | Giữ nút TĂNG TỐC | Shift |
| Phóng tên lửa | Nút TÊN LỬA | Nút TÊN LỬA | Space |
| Thả mồi nhiệt | Nút MỒI NHIỆT | Nút MỒI NHIỆT | F |
| Tạm dừng | Nút ❚❚ | Nút ❚❚ | Esc hoặc P |

- **Bảng nhiệm vụ** (góc trên trái) luôn ghi việc cần làm (⚔), thứ cần bảo vệ (🛡), mẹo cho đợt đó (💡) và mục tiêu chính kèm hướng đồng hồ, khoảng cách (➤ "hướng 9 giờ · 3.9 km" nghĩa là ở bên trái).
- **Mục tiêu chính** có vòng vàng nhấp nháy và chữ "▼ MỤC TIÊU". Khi nó ra ngoài màn hình thì có mũi tên vàng lớn ở mép kèm khoảng cách, còn trên radar thì là chấm vàng nhấp nháy. Thứ cần bảo vệ (căn cứ, máy bay hộ tống, AWACS, bãi đổ bộ) có hình thoi xanh kèm thanh máu.
- **Pháo tự bắn** khi máy bay địch lọt vào vòng ngắm, vì trên điện thoại không đủ tay để vừa lái vừa giữ cò.
- **Tên lửa** chỉ dẫn đường khi đã **KHOÁ**: giữ địch trong tầm nhìn phía trước khoảng 1 giây. Phóng khi chưa khoá thì tên lửa bay thẳng.
- **Tiếp tế tên lửa:** còn 1 quả hoặc hết, bảng nhiệm vụ đếm ngược và khoảng 6 giây sau chỉ huy thả một kiện tiếp tế cách khoảng 900 m trên đường bay phía trước. Bay xuyên qua để nhận +4 tên lửa; trong khoảng 300 m kiện hàng tự hút về phía bạn. Cứ sắp hết là được thả tiếp, tối đa 20 giây một lần, mỗi kiện nằm đó 60 giây.
  - Kiện hàng treo dưới dù chở hàng màu cam rộng 30 m, có cột khói hiệu màu cam và cột sáng vàng từ mặt đất lên cao, nhìn thấy từ vài km.
  - HUD đóng khung vàng bốn góc kèm khoảng cách. Khi ở ngoài màn hình thì có mũi tên vàng lớn ở mép màn hình (kèm khoảng cách) chỉ hướng cần quay, bảng nhiệm vụ ghi hướng theo mặt đồng hồ và khoảng cách, radar hiện chấm lớn nhấp nháy.
- **Mồi nhiệt** không giới hạn số lượng (nghỉ 0,8 giây giữa hai lần thả), đánh lừa tên lửa địch đang bám (còi báo kêu dồn dập, màn hình hiện "TÊN LỬA ĐANG BÁM"). Rẽ gắt cũng giúp né.
- Thả cần thì mũi máy bay tự về ngang. Bay ra ngoài vùng tác chiến thì máy bay tự vòng về.
- **Mô hình bay có quán tính và năng lượng:** máy bay lăn và ngóc tăng tốc dần như có khối lượng thật. Kéo cần là xoay mũi về phía bụng phi công: cánh ngang thì ngóc mũi, đang nghiêng cánh thì siết vòng rẽ, đúng cách lái tiêm kích thật (nghiêng rồi kéo). Rẽ gắt nhất ở quanh tốc độ góc (khoảng 1,1 lần tốc độ hành trình): chậm hơn thì cánh thiếu lực nâng, nhanh hơn thì vòng rẽ rộng ra vì giới hạn G. Giữ vòng rẽ gắt thì tốc độ tụt dần (khoảng 15%), bật tăng tốc để giữ năng lượng; leo lên đổi tốc độ lấy độ cao, chúi xuống thì lấy lại tốc độ.
- **Các đợt** lặp theo vòng 9 màn, mỗi vòng đông và khó hơn:
  1. *Không chiến* (đợt 1, 2): UAV và tiêm kích địch.
  2. *Đánh chặn tổ bay* (đợt 3, 12…): oanh tạc cơ hư cấu của Liên minh Thép bay đội hình, tiêm kích hộ tống kèm hai bên và phía trên. Hộ tống giữ đội hình cho tới khi bạn tới gần (khoảng 2,6 km) hoặc nổ súng, rồi tách ra lao vào bạn. Mỗi oanh tạc cơ lọt tới căn cứ làm căn cứ mất 34% máu; căn cứ hết máu là thua. Oanh tạc cơ có xạ thủ đuôi.
  3. *Hộ tống oanh tạc cơ* (đợt 4, 13…): hai oanh tạc cơ phe ta (vòng đầu B-1B Lancer, vòng sau B-2 Spirit tàng hình) bay từ cạnh bạn tới đảo địch, thả bom rồi về căn cứ. Tiêm kích địch chờ sẵn và cứ khoảng 24 giây lại có tốp mới lao vào oanh tạc cơ; địch ưu tiên đánh oanh tạc cơ hơn đánh bạn. Oanh tạc cơ tự thả mồi nhiệt khi bị tên lửa bám. Trên HUD có thanh máu từng chiếc và mũi tên chỉ hướng. Về được càng nhiều chiếc càng nhiều điểm; mất cả hai là nhiệm vụ thất bại (không có thưởng hết đợt).
  4. *Chế áp phòng không* (đợt 5, 14…): trên một đảo địch có radar cảnh giới, các bệ tên lửa phòng không và pháo phòng không. Bệ tên lửa chỉ phóng khi radar thấy bạn đủ 2,6 giây: bay thấp dưới 70 m hoặc nấp sau núi là radar mất dấu, tên lửa đang bay cũng thành bay mù. Radar cảnh giới còn sống thì tên lửa phóng xa hơn và khoá nhanh hơn, nên phá radar trước. Tên lửa phòng không nhanh hơn tên lửa không đối không nhưng rẽ kém, mồi nhiễu ít tác dụng hơn. Pháo phòng không thì ngược lại: bắn chính xác khi bạn bay thấp gần nó. Phải cân nhắc độ cao giữa hai mối đe doạ.
  5. *Săn máy bay cảnh báo sớm* (đợt 6, 15…): máy bay radar hư cấu có đĩa radar trên lưng, bay vòng tuần tra xa căn cứ cùng tiêm kích hộ tống. Khi còn sống, nó dẫn đường cho địch (tên lửa địch phóng xa hơn 35%) và cứ 22 giây gọi thêm tiêm kích. Thấy bạn trong 3,6 km là nó tháo chạy hết tốc lực; ra khỏi vùng tác chiến là thoát.
  6. *Tấn công mặt đất* (đợt 7, 25…, các vòng chẵn) / *Yểm trợ mặt đất* (đợt 16, 34…, các vòng lẻ). Yểm trợ mặt đất: quân ta giữ đầu cầu đổ bộ trên đảo địch (thoi xanh "QUÂN TA" có vạch trụ vững), đoàn xe tăng địch tiến vào, tới tầm thì bắn vào trận địa, pháo tự hành đứng xa nã đạn. Bộ binh thả khói đỏ đánh dấu xe tăng dẫn đầu. Khoảng 40 giây sau địch tung thêm một tốp xe tăng. Diệt hết thiết giáp thì giữ được đầu cầu (thưởng theo phần trăm còn trụ); quân ta hết sức trụ là thất bại. Tấn công mặt đất: phá sở chỉ huy (mục tiêu chính, có thanh máu), kho nhiên liệu và nhà chứa máy bay kiên cố trên đảo địch, có pháo và tên lửa phòng không bảo vệ. Khoá mục tiêu mặt đất (hiện "KHOÁ · KHÔNG ĐỐI ĐẤT") rồi phóng: tên lửa đóng vai tên lửa không đối đất. Pháo vẫn bắn được nhưng chỉ còn 60% sát thương với bê tông. Mục tiêu bị phá để lại xác cháy và cột khói đen.
  7. *Át chủ bài* (đợt 8, 17…): phi công trùm có biệt danh (Bão Thép, Diều Hâu Đen, Sói Xám, Rắn Lục, Sấm Sét), máu dày gấp 2,5 lần, né gắt, thả mồi nhiệt giỏi.
  8. *Săn tàu sân bay* (đợt 9, 18…): cụm tàu hư cấu gồm một tàu sân bay và hai khu trục hạm đi trên biển. Tàu sân bay phóng tiêm kích từ sàn bay. Khu trục hạm có pháo phòng không, tên lửa phòng không, và phóng tên lửa hành trình bay bám địa hình vào căn cứ (bắn hạ được). Pháo gần như không xuyên vỏ tàu (40% sát thương), tên lửa gây sát thương gấp ba. Bay sát mặt biển (dưới 120 m) thì pháo phòng không bắn tản mát và tàu không phóng được tên lửa. Tàu trúng đủ đòn thì cháy, nổ dây chuyền và chìm.
  - Hết một đợt được thưởng điểm, hồi 30% máu, nạp lại tên lửa.
- **Chơi tiếp sau khi thua:** ở màn kết thúc, bấm **▶ Chơi tiếp** để hồi sinh trên căn cứ (đầy máu, đầy tên lửa) và đánh lại đúng đợt vừa thua. Điểm quay về mốc đầu đợt đó; căn cứ bị phá thì được sửa lại 50%. Trong nhiệm vụ chiến dịch, chỉ đánh lại đợt thua chứ không phải cả nhiệm vụ.
- **Thu phóng máy bay:** khi bay, hai nút **＋ / −** cạnh nút 👁 kéo camera lại gần hoặc ra xa. Ở màn chọn máy bay, bấm ＋ / − góc trái dưới, chụm hai ngón hoặc lăn chuột. Game nhớ mức đã chọn.
- **Mặt trận nền:** ở mọi đợt, các đảo xa đang giao tranh có cột khói đen bốc cao, chớp pháo binh nổ (tiếng ùng tới trễ theo khoảng cách), bộ đàm của các phi đội và đơn vị khác thỉnh thoảng vang lên.
- **Không chiến có thao diễn:** tiêm kích địch lăn thùng hay lật Split-S để né tên lửa, thả "lá vàng rơi" (mất tốc độ, chao như chiếc lá) để kẻ bám đuôi vượt lên, lộn Immelmann để quay đầu tấn công lại; át chủ bài còn làm "rắn hổ mang" (mũi dựng quá phương thẳng đứng). Tên thao diễn hiện trên khung mục tiêu, đồng đội hoặc chỉ huy nhắc qua bộ đàm.
- **Bị radar khoá:** địch phải giữ bạn trong vòng ngắm 1,6 giây (át chủ bài 1,1 giây) mới phóng tên lửa; trong lúc đó có cảnh báo "BỊ RADAR KHOÁ" và bíp đôi, rẽ gắt ra khỏi vòng ngắm là thoát khoá.
- **Thao diễn né của bạn:** thả mồi nhiệt khi tên lửa địch ở gần thì máy bay tự lăn thùng (Su-35, Su-57 có động cơ đổi hướng phụt thì làm rắn hổ mang), tên lửa ở gần dễ mất dấu. Máy tính: phím Q. Nghỉ 5 giây giữa hai lần.
- **Phân cảnh điện ảnh:** né tên lửa sát nút (camera bên cạnh nhìn tên lửa lướt qua), tên lửa của bạn sắp trúng tiêm kích (camera bám sau tên lửa), giao đầu ở cự ly gần (camera nhìn ngang lúc hai máy bay lướt qua nhau). Thời gian chậm lại trong chốc lát, có viền đen kiểu phim.
- **Bảng phím trên máy tính:** hiện ở góc phải dưới khi đang bay (phím H để ẩn/hiện) và trong màn tạm dừng.
- **Góc nhìn:** nút 👁 (phím V) đổi giữa bám đuôi và trong buồng lái. Buồng lái có bảng đồng hồ, hai màn hình chạy thật (radar quét, chân trời nhân tạo, máu, tên lửa, số G), khung kính, kính HUD với thang độ cao mũi; đầu phi công ngoảnh theo hướng lượn và bị ép xuống khi kéo G.
- **Lực G:** từ khoảng 5 G khung máy bay rung lắc (luồng khí xoáy trên cánh), có tiếng rung khung.
- **HUD riêng cho từng máy bay:** máy bay Mỹ, châu Âu thuộc NATO, Hàn Quốc, Pakistan hiện tốc độ theo knot và độ cao theo feet trong khung số; máy bay Nga, Trung Quốc và Gripen (Thuỵ Điển) hiện km/h và mét. Có số Mach, thước hướng bay trong buồng lái. F-5E và MiG-21 dùng kính ngắm quang học kiểu cũ (vòng chấm sáng màu hổ phách).
- **Máy thu cảnh báo radar (RWR):** trên viền radar hiện ký hiệu từng radar địch đang nhắm vào bạn, đúng hướng (số hiệu máy bay như "35" cho Su-35, "S" cho tên lửa phòng không). Bị khoá thì có khung thoi đỏ nhấp nháy, tên lửa lao tới thì có chữ "M". Radar mới quét trúng kêu "tít tít", tên lửa lao tới thì còi réo hai tông.
- **Giọng cảnh báo bằng tiếng Anh** như trên tiêm kích thật (giọng tổng hợp của trình duyệt): "Pull up" khi sắp đâm đất, biển; "Missile" khi có tên lửa mới lao tới; "Warning" khi máy bay hỏng nặng.
- **Thời tiết:** chơi tự do gặp ngẫu nhiên trời quang, nhiều mây, mưa hoặc giông bão, vào rạng sáng, giữa trưa hoặc hoàng hôn (không có cảnh đêm, vì tối quá thì khó nhìn máy bay). Trời u ám thì mây dày, trời và biển xám lại, đèn trên máy bay to và chớp rõ hơn. Mưa có vệt nước lao vào mặt và giọt nước tạt trên kính buồng lái. Giông có sét đánh xuống biển, sấm tới trễ theo khoảng cách. Gió giật xô cánh, hất mũi máy bay, người chơi phải giữ cần. Chiến dịch có nhiệm vụ mưa, giông và nhiều mây.
- **Giới thiệu mục tiêu nhiệm vụ:** mỗi khi bắt đầu đợt mới, một cảnh quay chậm 6 giây giới thiệu mục tiêu theo phong cách game AAA: ống kính tele chính diện phi đội ném bom, máy bay cảnh báo sớm hay át chủ bài, rồi máy quay bay song song; tàu được quay sát mặt sóng, mục tiêu mặt đất được drone hạ dần rồi cẩu vòng (camera tự chọn hướng không bị đồi che). Hậu cảnh mờ theo chiều sâu, khung đỏ đánh dấu mục tiêu địch (xanh cho máy bay ta cần hộ tống, như B-2 Spirit), tiêu đề hiện dần như máy chữ. Chạm để bỏ qua.
- **Cảnh quay cận:** hạ át chủ bài, máy bay cảnh báo sớm hay tàu thì camera quay chậm quanh vụ nổ (bỏ qua nếu đang bị tên lửa bám).
- **Thử thách phụ:** từ đợt 2, mỗi đợt có một thử thách (hạ bằng pháo, liên hoàn, hạ khi bay thấp, không trúng đòn, không dùng tên lửa, hết đợt trong thời hạn). Hoàn thành được thưởng điểm và thêm một thẻ nâng cấp (chọn 1 trong 4).
- **Thử thách hôm nay:** bật ở nhà chứa máy bay. Mọi người chơi cùng một trận trong ngày với một biến thể (Vỏ mỏng, Bầy đàn, Tinh nhuệ), có điểm cao riêng của ngày.
- **Nâng cấp sau mỗi đợt:** trận dừng lại, chọn 1 trong 3 thẻ ngẫu nhiên (phím số). Có 11 loại, nhiều loại lên được nhiều cấp: khoang tên lửa mở rộng, radar khoá nhanh, đạn xuyên giáp, giáp gia cường, mồi nhiệt cải tiến (đánh lừa chắc hơn, thả nhanh hơn), loạt kép (thêm một quả miễn phí vào mục tiêu thứ hai), đồng đội yểm trợ, tự sửa chữa, động cơ cải tiến, chiến lợi phẩm (hạ địch hồi máu), thu hồi tầm xa. Mỗi ván ra một bộ khác nhau.
- **Đồng đội:** tiêm kích phe ta bay ngang cánh khi vắng địch, tự chọn mục tiêu, bắn pháo và tên lửa. Địch đôi khi quay sang đánh đồng đội; đồng đội bị hạ được bổ sung ở đợt sau.
- **Vật phẩm:** địch bị hạ có thể rơi quả cầu sáng: xanh lá sửa chữa, vàng +2 tên lửa, xanh dương pháo quá tải 10 giây (bắn nhanh, sát thương gấp đôi). Bay qua để nhặt, vật phẩm tự hút về khi tới gần.
- **Bộ đàm:** chỉ huy giao nhiệm vụ, khen liên hoàn, cảnh báo khi hư hại; đồng đội và át chủ bài cũng lên tiếng (phụ đề góc dưới bên trái).
- **Âm thanh:** tổng hợp hoàn toàn bằng code. Động cơ nhiều lớp (gầm, hú tua-bin, buồng đốt tăng lực lách tách), vòng tua có quán tính; gió và rung khung theo tốc độ, lực G; trong buồng lái tiếng ngoài nghẹt lại, nghe tiếng thở đều qua mặt nạ. Tiếng nổ to nhỏ, trái phải theo vị trí và tới trễ theo tốc độ âm thanh, có tiếng vang ngoài trời; máy bay vụt qua và tên lửa lao tới có hiệu ứng Doppler.
- **Nhạc nền thích ứng:** bản nhạc gốc cung Rê thứ, 132 nhịp/phút, tạo hoàn toàn bằng code. Có bốn lớp nhạc tự bật tắt theo độ căng của trận: nền (pad) luôn có, thêm bass khi có địch trên trời, thêm trống (kèm trống taiko đầu vòng) khi giao chiến, thêm arpeggio có tiếng vọng lúc gay cấn nhất (tên lửa bám, át chủ bài). Có câu nhạc kèn đồng khi bắt đầu đợt, dọn sạch đợt (chuyển từ thứ sang trưởng), hạ át chủ bài và kết thúc ván. Ở nhà chứa máy bay nhạc êm và chậm một nửa. Bật tắt nhạc riêng trong ⚙.
- **Xếp hạng sau trận S / A / B / C / D** từ số đợt, độ chính xác, số tên lửa né được, liên hoàn và thử thách phụ. Game nhớ hạng tốt nhất và cho biết còn thiếu bao nhiêu điểm để lên hạng trên.
- **Quân hàm:** điểm mọi ván cộng dồn thành kinh nghiệm, thăng từ Học viên tới Đại tá, hiện ở nhà chứa máy bay và màn kết thúc (kèm thanh tiến độ tới quân hàm kế tiếp). Cả 26 máy bay đều chọn được ngay từ đầu.
- **Nhiệm vụ hôm nay:** mỗi ngày 3 nhiệm vụ (dễ, vừa, khó) giống nhau cho mọi người, ví dụ hạ 12 mục tiêu, né 6 tên lửa, hạ một át chủ bài, đạt liên hoàn x5. Tiến độ cộng dồn qua các ván trong ngày; xong được thưởng 1.000 / 2.000 / 3.500 điểm kinh nghiệm.
- **Liên hoàn:** hạ địch tiếp trong 7 giây thì điểm nhân x2, x3… tới x5.
- **Né tên lửa:** tên lửa địch bám bạn mà hụt thì được cộng 150 điểm.
- **Địa hình thật:** đâm vào núi là rơi. Có cảnh báo "KÉO LÊN" trước 2,5 giây. Tên lửa cũng nổ khi chạm núi, nên lượn sát sườn đồi là một cách cắt đuôi tên lửa.
- **Hạ cánh như phi công thật:** cứ 3 đợt (đợt 3, 6, 9…) phải tự bay về hạ cánh để tiếp đạn và hồi đầy máu. Máy bay được đặt lên đường tiếp cận cách điểm chạm khoảng 4,2 km, càng đang thu, hơi lệch hướng. Hạ cánh hỏng là thua ván. Xem mục *Hạ cánh* bên dưới.
- **Cảm giác bắn:** dấu X ở tâm ngắm khi đạn trúng, chữ "HẠ GỤC" (kèm hệ số liên hoàn) cùng các **chiến công** trượt vào bên dưới, mỗi cái kèm điểm thưởng và một tiếng chuông: ĐỐI ĐẦU (hạ bằng pháo khi hai mũi hướng vào nhau, +250), ÁP SÁT (hạ bằng pháo trong 160 m, +150), TẦM XA (hạ bằng tên lửa ngoài 2,6 km, +200), TẦM THẤP (bay dưới 120 m so với đất hoặc mặt biển, +150), THOÁT HIỂM (máu dưới 25%, +200), MỞ MÀN (hạ đầu tiên của trận, +100); chậm thời gian một nhịp khi hạ bằng tên lửa, hạ át chủ bài hoặc hạ chiếc cuối đợt, rung màn hình khi trúng đạn hay có vụ nổ gần.

Có thể đổi độ nhạy, đảo chiều lên/xuống, bật/tắt âm thanh, mức đồ hoạ và **ngôn ngữ (Tiếng Việt / English)** ở màn hình chính hoặc màn tạm dừng. Lần đầu mở, game chọn ngôn ngữ theo trình duyệt (trình duyệt tiếng Việt thì tiếng Việt, còn lại tiếng Anh).

## Hạ cánh

Có ở chiến dịch (cứ 3 đợt một lần) và ở chế độ **🛬 Luyện hạ cánh** (nút ở màn hình chính) gồm 4 màn khó dần: đường băng trời quang; đường băng gió ngang có giật cơn và nhiễu động; tàu sân bay đang chạy; tàu sân bay lúc hoàng hôn, biển động (boong nhấp nhô), gió mạnh hơn. Xong một màn thì sang màn kế; điểm luyện tập tính riêng, không vào kỷ lục chiến dịch.

| Thao tác | Điện thoại | Bàn phím |
|---|---|---|
| Tăng ga | Giữ nút GA + (vị trí nút TĂNG TỐC) | Giữ Shift |
| Giảm ga | Giữ nút GA − (vị trí nút MỒI NHIỆT) | Giữ F hoặc Ctrl |
| Thả / thu càng (kèm móc hãm) | Nút CÀNG (vị trí nút TÊN LỬA) | G hoặc Space |

Mô hình bay lúc hạ cánh khác lúc không chiến: thả cần thì máy bay **giữ nguyên góc ngóc** (không tự về ngang), nghiêng tối đa 35° và rẽ theo vòng liệng chuẩn (tốc độ đổi hướng = g·tan(góc nghiêng)/tốc độ), ga quyết định tốc độ, góc ngóc quyết định độ cao. Tốc độ tiếp cận bằng khoảng 42% tốc độ hành trình của từng máy bay (khoảng 250–270 km/h); chậm hơn 78% tốc độ đó là thất tốc, rơi nhanh và chúi mũi. Thả càng làm máy bay chậm lại.

Đồng hồ hạ cánh trên HUD: vạch đường bay, điểm chạm mục tiêu, thang lệch góc trượt (dọc) và lệch tâm (ngang) như ILS, tốc độ (xanh khi đúng tốc độ tiếp cận), độ cao trên mặt hạ cánh, tốc độ chìm, mức ga, trạng thái càng, khoảng cách, lượt tiếp cận.

- **Đường băng:** góc trượt 3°, điểm chạm 300 m sau ngưỡng. Bốn đèn **PAPI** (có thật cạnh đường băng và trên HUD): 2 trắng 2 đỏ là đúng góc trượt, nhiều trắng là cao, nhiều đỏ là thấp. Ngay trước khi chạm phải nâng mũi nhẹ (flare) để tốc độ chìm dưới khoảng 2,5 m/s; chạm xong giảm ga hết để phanh và giữ máy bay trên tâm.
- **Tàu sân bay:** chỉ máy bay hải quân hạ được trên tàu (càng và khung gia cường, móc hãm chịu lực bắt cáp); trong danh sách có F/A-18E. Nhiều tiêm kích trên bộ (F-16, F-15, F-35A…) cũng có móc hãm nhưng chỉ để dừng khẩn cấp trên đường băng; bản hải quân Rafale M, MiG-29K không có trong game. Chọn máy bay khác thì màn tàu sân bay tự đổi sang F/A-18E. Góc trượt 3,5° xuống boong chéo; đèn quang học "quả cầu" trên HUD: quả cầu cam ngang hai dải đèn xanh là đúng, dưới nhiều thì chuyển đỏ. Không flare: cứ giữ góc trượt tới boong để móc hãm bắt một trong bốn sợi cáp (nhắm sợi số 3), máy bay dừng hẳn trong khoảng 2 giây. Chạm sau sợi cáp cuối là **trượt cáp**: phải tăng ga hết, hết boong mà chưa đủ tốc độ là rơi xuống biển.
- **Rơi khi:** chưa thả càng, chạm quá mạnh (đường băng trên 5 m/s, tàu trên 7 m/s), nghiêng quá 12°, lệch hướng quá 15°, quá nhanh, chạm đất trước đường băng hay đâm vào đuôi tàu, lao khỏi đường băng hoặc ra khỏi cuối đường băng khi chưa phanh kịp. Chạm mạnh trên 3,5 m/s mà chưa gãy càng thì mất 25% máu.
- **Bay vòng lại:** bay qua hết đường băng mà chưa chạm, lệch xa khỏi đường tiếp cận hay trượt cáp thì được đặt lại lên đường tiếp cận (bị trừ điểm). Nhiên liệu chỉ đủ 3 lượt; hết lượt thì phi công phải nhảy dù.
- **Chấm điểm** kiểu sĩ quan hướng dẫn hạ cánh: XUẤT SẮC, TỐT, ĐẠT, NGUY HIỂM theo điểm chạm (hoặc sợi cáp), tốc độ chìm, lệch tâm, góc nghiêng, sai lệch tốc độ tiếp cận.

## Máy bay

| Máy bay | Nước | Bay lần đầu | Ghi chú trong game |
|---|---|---|---|
| F-5E Tiger II | Mỹ | 1972 | Nhẹ, rẽ gắt, ít tên lửa |
| MiG-21bis | Liên Xô | 1955 | Nhanh, cơ động vừa |
| JF-17 Thunder | Pakistan, Trung Quốc | 2003 | Nhẹ, rẻ, cơ động vừa |
| F-16C Fighting Falcon | Mỹ | 1974 | Cân bằng, rẽ rất gắt |
| JAS 39C Gripen | Thuỵ Điển | 1988 | Nhỏ, lăn nhanh, rẽ gắt |
| J-10C | Trung Quốc | 1998 (dòng J-10) | Cân bằng, rẽ gắt |
| MiG-29 | Liên Xô | 1977 | Nhanh, rẽ gắt |
| Mirage 2000-5 | Pháp | 1978 | Cánh tam giác không đuôi ngang, lăn nhanh, rẽ gắt |
| F/A-18E Super Hornet | Mỹ | 1995 | Bền, nhiều tên lửa |
| F-14D Tomcat | Mỹ | 1970 | **Cánh cụp xoè** tự đổi góc theo tốc độ, bền, 8 tên lửa, rẽ chậm |
| F-15C Eagle | Mỹ | 1972 | Rất nhanh, bền, nhiều tên lửa, rẽ kém hơn |
| Su-27 | Liên Xô | 1977 | Nhanh, bền, né bằng rắn hổ mang |
| Su-30MK2 | Nga | 1989 | Bền nhất, nhiều tên lửa |
| MiG-31BM Foxhound | Liên Xô | 1975 | Nhanh nhất game, bền, rẽ rất kém |
| Su-34 | Nga | 1990 | Hai ghế ngồi cạnh nhau, bọc giáp nên bền nhất, 10 tên lửa, chậm |
| Eurofighter Typhoon | Anh, Đức, Ý, Tây Ban Nha | 1994 | Rẽ gắt nhất nhóm tiêm kích thường, nhiều tên lửa |
| Rafale | Pháp | 1986 | Linh hoạt, nhiều tên lửa |
| KF-21 Boramae | Hàn Quốc | 2022 | Hình dáng giảm phản xạ radar (tàng hình hạn chế) |
| Su-35S | Nga | 2008 | Nhanh, bền, rẽ gắt |
| F-117A Nighthawk | Mỹ | 1981 | Tàng hình tốt, chậm (dưới tốc độ âm thanh), **không có pháo** |
| F-35A Lightning II | Mỹ | 2006 | Tàng hình tốt |
| F-35B Lightning II | Mỹ | 2008 | Tàng hình tốt, cất cánh và hạ cánh thẳng đứng |
| J-20 | Trung Quốc | 2011 | Tàng hình khá, **không có pháo** (đúng như thật), 8 tên lửa |
| Su-57 | Nga | 2010 | Tàng hình hạn chế, nhanh, rẽ gắt |
| Su-47 Berkut | Nga | 1997 | Mẫu thử nghiệm cánh xuôi ngược, rẽ gắt nhất |
| F-22A Raptor | Mỹ | 1997 | Tàng hình rất tốt, nhanh nhất |

**J-20:** không có pháo nên pháo không tự bắn; thay vào đó mang 10 tên lửa, vật phẩm pháo quá tải đổi thành tên lửa, không có nâng cấp hay thử thách phụ dính tới pháo. Át chủ bài địch lái J-20 cũng chỉ bắn tên lửa.

**F-35B:** ván chơi mở đầu bằng cảnh cất cánh thẳng đứng từ sân đỗ của đảo căn cứ. Cửa quạt nâng sau buồng lái và hai cửa bụng mở ra, miệng phụt xoay ba khớp gập xuống khoảng 95°, máy bay bốc thẳng lên, bay treo, rồi tăng tốc chuyển sang bay bằng, thu càng, đóng cửa. Sau mỗi nhiệm vụ đánh chặn hoặc hạ át chủ bài, F-35B về căn cứ hạ cánh thẳng đứng để tiếp đạn và hồi đầy máu, rồi cất cánh lại. Chạm màn hình để bỏ qua cảnh.

**Tàng hình theo mức**, xếp theo diện tích phản xạ radar (RCS) ước tính công khai (số chính thức được giữ bí mật): F-22 khoảng 0,0001 m², F-35 khoảng 0,001–0,005 m², Su-57 khoảng 0,1–1 m². Radar thấy mục tiêu xa tỉ lệ với căn bậc bốn của RCS nên chênh lệch rất lớn; game nén lại cho vẫn chơi được:

| Lái | Địch phóng tên lửa từ | Địch cần khoá | Máy bay cảnh báo sớm thấy bạn từ |
|---|---|---|---|
| Máy bay thường | 2,6 km | 1,6 giây | 3,6 km |
| Su-57 | 2,05 km | 2,3 giây | 2,9 km |
| F-35A/B | 1,43 km | 3 giây | 2,1 km |
| F-22 | 1,04 km | 3,5 giây | 1,6 km |

Phóng tên lửa phải mở khoang vũ khí nên máy bay tàng hình lộ trên radar địch 1,5 giây (HUD báo "MỞ KHOANG · LỘ RADAR"). Ngược lại, tiêm kích tàng hình của địch chỉ hiện trên radar và khoá được khi tới gần (F-22 địch: hiện ở 2,25 km, khoá trong 1,44 km, mất 2 giây; máy bay thường: 5 km, 3,2 km, 1 giây). Phe địch dùng cùng các kiểu máy bay nhưng sơn xám đen, mép đuôi đỏ.

## Đồ hoạ

- Sơn máy bay theo kiểu sơn thật của từng loại (màu xấp xỉ chuẩn công khai): F-16 xám có sống lưng sẫm, Su-30/Su-35 rằn ri xanh xám mảng lớn, Su-57 rằn ri ô vuông số, F-35 xám sẫm một màu, MiG-21 nhôm trần. Bụng sơn sáng hơn lưng, có đường ghép tấm, đinh tán, vệt bẩn theo luồng gió, muội khói quanh miệng phụt; sơn mờ không phủ bóng, phong hoá theo từng tấm (tấm sơn dặm, vệt bẩn theo luồng gió, độ nhám loang lổ), máy bay tàng hình có lớp phủ hấp thụ radar loang mảng. Chân cánh, cửa hút gió, quanh buồng lái tối đi nhờ bóng khuất tính sẵn.
- Bầu trời và mặt biển viết bằng shader riêng. Biển có bốn lớp sóng chuyển động, mỗi lớp tự mờ dần theo khoảng cách để không lộ sọc khi nhìn xa hay nhìn là là; phản chiếu trời theo góc nhìn, vệt nắng trên mặt nước, nước nông màu ngọc quanh đảo, sóng vỗ bờ để lại bọt trắng và cát ướt dọc đúng đường bờ.
- **Sóng lừng thật:** bốn con sóng Gerstner dài 39–180 m làm mặt biển nhô lên hạ xuống tới khoảng 2 m, chạy theo tốc độ sóng nước sâu (sóng dài 180 m đi khoảng 17 m/s). Mặt biển là lưới tròn quanh máy quay, gần thì dày, xa thì thưa; con sóng nào quá ngắn so với ô lưới chỉ còn vẽ bằng ánh sáng nên không bị rung giật. Đỉnh sóng ánh màu ngọc, bạc đầu ở vùng gió mạnh, sát bờ thì lặng dần. Tàu chiến nhấp nhô theo đúng con sóng đó: độ nhô, góc chúi và góc lắc tính từ mặt nước ở mũi, đuôi và hai mạn, nên khu trục hạm chồm lên hạ xuống rõ còn tàu sân bay gần như đứng yên; xác tàu đang chìm cũng bị sóng xô.
- Mỗi ván ngẫu nhiên một thời điểm: bình minh, giữa trưa hoặc hoàng hôn, có mây ti trên cao. Vỏ máy bay phản chiếu màu trời tương ứng. Nhìn về phía mặt trời có loá ống kính (tắt khi mặt trời bị mây, đảo che).
- Đảo là địa hình sinh từ nhiễu: đồi núi, bãi cát, vách đá ở sườn dốc, khoảng 6.000 cây. Rừng chia theo ô 700 m: ô ngoài khung nhìn không vẽ, ô xa hơn 1,1 km dùng mẫu cây ít đa giác và vẽ thưa bớt. Nhờ vậy số tam giác mỗi khung giảm khoảng 6 lần (từ 1,37 triệu xuống khoảng 0,2 triệu). Đảo căn cứ có đường băng kẻ vạch, đường lăn, sân đỗ, nhà chứa, tháp chỉ huy.
- Bóng mây trôi trên biển và đảo (chiếu theo hướng mặt trời), mặt biển có vùng gió mạnh yếu và phổ sóng nhiều hướng (không lộ sọc lặp), cỏ ba tầng chi tiết có gồ ghề nhỏ, sân đỗ bê tông chia tấm, nhà chứa mái tôn sóng.
- Máy bay dựng theo kích thước thật: thân theo mặt cắt, cánh và đuôi có biên dạng, cửa hút gió có lòng tối, miệng phụt có cánh điều chỉnh, màu nhiệt, vòng giữ lửa và nón tua-bin bên trong, cánh chia tấm điều khiển (khe bản lề cánh liệng, cánh tà, bánh lái) với cần xả tĩnh điện ở đầu cánh, gờ khung kính buồng lái, cảm biến đúng vị trí từng loại (ổ hồng ngoại trước kính của Su-35/Su-57/J-10C/MiG-29, PIRATE bên trái của Typhoon, cửa sổ quang điện tử dưới cằm F-35/J-20, ống tiếp dầu cố định của Rafale), kính trong thấy phi công, tên lửa trên giá treo (máy bay tàng hình chứa trong khoang). Sơn có đường ghép tấm và ngụy trang riêng từng loại, đèn hàng hải đầu cánh, dải đèn đội hình phát sáng hai bên thân và trên đuôi, ăng-ten phiến trên lưng và dưới bụng, ký hiệu chuẩn trên vỏ (mũi tên cứu hộ cạnh buồng lái, tam giác nguy hiểm ở cửa hút gió, viền khu bước chân trên cánh, dòng chữ chỉ dẫn; không phù hiệu hay số hiệu thật), kính HUD trong buồng lái, lửa đốt sau có vệt sốc, vệt hơi nước đầu cánh khi lượn gắt.
- Mây tích có đáy phẳng ở độ cao ngưng tụ, đỉnh cuộn súp lơ, mép bị bào thành tua xơ, đáy xám và đỉnh trắng; nhìn ngược nắng thì viền mây sáng bạc. Khói, lửa, nổ, mảnh vỡ là các hệ hạt vẽ hàng loạt. Máy bay bị trúng đạn thì bốc khói. Máy bay bị hạ không biến mất: xác giữ quán tính, mất lực nâng nên rơi theo trọng lực, lực cản khung vỡ hãm tốc độ (rơi nhanh nhất khoảng 70 m/s), lăn xoáy ốc (tiêm kích xoáy nhanh, máy bay ném bom lăn chậm), động cơ tắt, kéo lửa và vệt khói đen dày. Rơi xuống biển thì tung cột nước trắng và vòng bọt, rơi xuống đất thì nổ bùng.
- Sóng nhiệt sau ống phụt: cảnh phía sau luồng khí nóng rung rinh (mạnh hơn khi bật tăng tốc).
- Hậu kỳ gồm bloom, tia nắng xuyên mây, tone mapping ACES, chỉnh màu kiểu phim theo thời điểm, làm nét thích ứng, nhoè tốc độ ở mép màn hình khi tăng tốc, lệch màu ống kính rất nhẹ ở góc, vignette, khử răng cưa (nhiều mẫu trên máy tính, FXAA trên điện thoại). Mọi hoạ tiết dùng lọc dị hướng tối đa.
- Cài đặt **Đồ hoạ**: *Tự động* (máy tính bắt đầu ở Siêu nét rồi tự hạ nếu chậm, điện thoại bắt đầu ở mức nhẹ), *Siêu nét* (vẽ ở độ phân giải gấp 1,5 lần màn hình rồi thu nhỏ, bóng đổ 4096, tia nắng), *Cao*, *Tiết kiệm*.
- **Bản đồ** (chọn ở nhà chứa máy bay, áp dụng cho chơi tự do và luyện hạ cánh; chiến dịch ở Lam Hải, thử thách ngày đổi bản đồ theo ngày):
  - 🏝️ **Quần đảo Lam Hải**: đảo đồi nhiệt đới, rừng dừa, nước xanh ngọc.
  - 🏜️ **Vịnh Xích Sa**: cao nguyên sa thạch đỏ mặt bằng vách dựng có vân tầng đá, dốc đá vụn chân vách, cây bụi và chà là thưa, nước vịnh ngọc sáng, chân trời mờ bụi; hầu như trời quang.
  - ❄️ **Băng Nguyên**: khối núi tuyết nhiều sống núi (tuyết phủ mặt thoải, vách dốc lộ đá), rừng thông có tuyết đọng trên tán ở đồng bằng ven biển, biển lạnh xám xanh; trời quang hoặc nhiều mây, không mưa.
- Mục **🖥️ Đồ hoạ** trong ⚙ Cài đặt: chọn **Mức** (Tự động / Tiết kiệm / Cao / Siêu nét, có mô tả từng mức), **Độ phân giải** (Tự động hoặc cố định 60–150%: chọn tay thì game giữ nguyên, chỉ tự hạ mức hiệu ứng khi quá chậm), **FPS**, và **Hiện FPS** (ô nhỏ góc trái dưới: FPS, mức đang chạy, độ phân giải). Trong màn tạm dừng vẫn có nút đổi nhanh mức đồ hoạ và FPS.
- Cài đặt **FPS**: *Tự động* (máy tính chạy theo tần số quét màn hình, chỉ hạ đồ hoạ khi dưới 60 FPS; điện thoại và máy tính bảng giữ 60 FPS cho đỡ nóng máy, đồ hoạ ổn định), hoặc *60 / 90 / 120 / 144 / 165 / 185*: game giới hạn ở mức đó, và khi Đồ hoạ để Tự động thì game tự hạ đồ hoạ cho tới khi đạt mức đã chọn. Trình duyệt không vẽ nhanh hơn tần số quét màn hình, nên muốn 185 FPS cần màn hình 185 Hz trở lên. Trên iPhone, Safari mặc định giữ 60 FPS. Thêm `?fps` vào địa chỉ để xem FPS thực tế và tần số quét đo được.
- **Cài như ứng dụng, chơi offline:** mở trang một lần là game được lưu để chơi khi mất mạng. Chrome / Edge (Android, Windows, macOS) hiện nút **📲 Cài lên máy** ở nhà chứa máy bay: cài xong có biểu tượng trong danh sách ứng dụng, mở toàn màn hình. iPhone / iPad: nút chỉ cách thêm vào màn hình chính bằng Safari. Có mạng thì game luôn tải bản mới nhất.
- Điện thoại Android và iPad: bấm BAY là vào toàn màn hình và khoá xoay ngang. iPhone: cài lên màn hình chính (Chia sẻ → Thêm vào MH chính) để chơi toàn màn hình; biểu tượng (tiêm kích dáng Flanker rằn ri xanh xám bay trên nền trời hoàng hôn) vẽ bằng SVG trong `icon.svg`; các bản PNG `icon-180.png` (vuông tràn viền cho iPhone), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (máy bay thu vào vùng an toàn cho Android cắt hình tròn) được chụp từ đó.
- Trình duyệt thu hồi GPU (điện thoại thiếu bộ nhớ, chuyển ứng dụng lâu): trận tự tạm dừng, đồ hoạ tự dựng lại khi GPU được trả; quá 5 giây chưa trả thì hiện nút tải lại.
- Ở chế độ Tự động, game giữ khoảng 60 FPS: khi máy chậm, game giảm siêu lấy mẫu và độ phân giải trước rồi mới tắt bớt hiệu ứng. Thêm `?fps` vào đường dẫn để xem FPS; `?quality=0` tới `3` để khoá mức chất lượng.

## Về máy bay có thật

Tên, nước sản xuất, hãng, năm bay lần đầu và tốc độ tối đa lấy theo số liệu công khai, làm tròn ([src/aircraft.js](src/aircraft.js)). Mô hình 3D dựng bằng code, giữ đặc điểm nhận dạng nhưng đơn giản hoá. Chỉ số trong game (tốc độ, độ cơ động, độ bền) đã nén lại cho lối chơi arcade, không phải mô phỏng.

Game không dùng logo, phù hiệu quốc gia hay thương hiệu của hãng chế tạo. Tên và hình dáng máy bay có thật ổn cho bản miễn phí và học tập; **nếu bán game hoặc gắn quảng cáo lớn, nên xin phép hãng chế tạo hoặc đổi sang tên hư cấu**, vì một số hãng từng kiện các hãng game về việc này.

## Cấu trúc

```
index.html, style.css   Khung trang và các màn hình (nhà chứa máy bay, hiệu chỉnh, tạm dừng, kết thúc)
src/game.js             Logic: mô hình bay, pháo, khoá mục tiêu, tên lửa, mồi nhiệt, AI địch, nhiệm vụ theo đợt, liên hoàn (không đụng DOM)
src/maps.js             Bản đồ: dáng đảo, màu đất / cây / trời nước, thời tiết
src/islands.js          Hàm độ cao địa hình dùng chung cho va chạm và đồ hoạ, đổi bản đồ (setMap)
src/career.js           Quân hàm phi công từ điểm tích luỹ (hàm thuần)
src/contracts.js        Nhiệm vụ hằng ngày: chọn theo ngày, cộng tiến độ, thưởng kinh nghiệm (hàm thuần)
src/vtol.js             Đường bay cảnh cất / hạ cánh thẳng đứng của F-35B (hàm thuần theo thời gian)
src/war.js              Hộ tống oanh tạc cơ, chế áp phòng không, tấn công và yểm trợ mặt đất, mặt trận nền: mục tiêu mặt đất, xe tăng, tên lửa và pháo phòng không (thuần logic)
src/landing.js          Màn hạ cánh: mô hình bay tiếp cận, chạm đất, móc cáp, trượt cáp, chấm điểm (thuần logic)
src/math.js             Vector 3D, góc, số ngẫu nhiên có seed
src/aircraft.js         Thông tin và chỉ số các máy bay, tên phe địch
src/models.js           Mô hình 3D dựng bằng code theo kích thước thật: thân theo mặt cắt, cánh có biên dạng, buồng lái có phi công
src/world.js            Dựng cảnh 3D từ trạng thái game, camera bám đuôi, hiệu ứng, chất lượng tự điều chỉnh
src/gfx/                Trời, biển, mây, hệ hạt, hậu kỳ bloom, hoạ tiết sinh bằng code, thư viện dựng hình (shapes.js)
src/hud.js              Tâm ngắm, khung đánh dấu địch, radar, cảnh báo (canvas 2D)
src/input.js            Cần lái ảo, bàn phím, con quay hồi chuyển cộng thêm
src/tutorial.js         Hướng dẫn từng bước lần chơi đầu
src/campaign.js         Chiến dịch 11 nhiệm vụ: cốt truyện, đợt, điều kiện sao
src/gfx/city.js         Thành phố cảng của địch, sụp đổ theo sóng xung kích
src/gfx/nuke.js         Vụ nổ hạt nhân: cầu lửa, mây hình nấm, sóng xung kích
src/gfx/rain.js         Mưa quanh camera (vệt nước theo vận tốc tương đối)
src/weather.js          Thời điểm trong ngày, thời tiết, gió giật, lịch sét (thuần logic)
src/hudstyle.js         Kiểu HUD theo máy bay: đơn vị knot/feet hay km/h/mét, kính ngắm, số Mach
src/callouts.js         Giọng cảnh báo "Pull up", "Missile", "Warning": nói câu nào, lúc nào
src/pacing.js           Đo tần số quét, giới hạn FPS
src/audio.js            Âm thanh tổng hợp bằng WebAudio
src/music.js            Nhạc nền thích ứng theo độ căng của trận
src/main.js             Vòng lặp, màn hình, lưu điểm cao
src/i18n.js             Hàm t() dịch chữ hiển thị; bản tiếng Anh ở src/lang/en.js
test/                   Test logic và phép tính nghiêng máy
```

## Phát hành

Mỗi lần push lên `main`, GitHub Actions chạy test rồi đăng game lên GitHub Pages. Bật một lần: **Settings → Pages → Source: GitHub Actions**.

## Hướng phát triển

- Nhiệm vụ thêm: hộ tống máy bay vận tải, phá trận địa tên lửa trên đảo.
- Thêm Tejas, KAAN.
- Huân chương thành tích, sơn riêng mở theo số giờ bay từng máy bay.
- Huấn luyện thêm: bay qua vòng, cất cánh bằng máy phóng trên tàu sân bay.
