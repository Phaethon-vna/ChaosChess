# Cờ Tỷ Phú Đại Chiến

Bàn cờ tỷ phú 3D cho 2–4 người, hết mỗi vòng cả nhóm vào một mini game để giành tiền.

## Chơi
1. Một người làm chủ: cài Python 3.11 trở lên, bấm đúp `start.bat`. Windows hỏi tường lửa thì chọn cho phép mạng riêng.
2. Cùng Wi-Fi/LAN: bạn bè mở địa chỉ `http://192.168...:8000` in trong cửa sổ server.
3. Khác mạng: cả nhóm vào chung một mạng ảo (Radmin VPN, Tailscale...) rồi mở `http://<IP ảo của chủ>:8000`.

Cần internet để tải three.js và font. Điều khiển: WASD/mũi tên để chạy, Space để nhảy hoặc lao, Shift để lao trong các game có địa hình. Enter để bấm nút chính (đổ xúc xắc, mua, sẵn sàng); cũng có thể giữ chuột vào xúc xắc để lắc rồi thả ra. Nút ⚙ (phím O) mở Cài đặt: âm lượng, toàn màn hình, giới hạn khung hình, đồ họa nhẹ máy và đổi phím. Lăn chuột để phóng to, thu nhỏ bàn cờ.

## Luật
- Tiện ích: chủ phòng tạm dừng (P); Enter để qua thẻ nhanh; V xem toàn bản đồ; L mở nhật ký; rê chuột vào bảng tên để xem đất và nghề của người đó. Lỡ đóng tab thì mở lại và nhập đúng tên cũ để chơi tiếp.
- Vào ván và vào từng mini game đều có nhịp chuẩn bị rồi đếm ngược 3, 2, 1; mũi tên vàng chỉ nhân vật của bạn.
- Trong game: nút "?" hoặc phím H mở bảng luật ngắn. Trước mỗi mini game, máy diễn mẫu trên sân thật và phím cần bấm sáng lên. Ở phòng chờ, chủ phòng có thể tập riêng từng mini game; thiếu người thì máy vào thế.
- Bàn 3 tầng, 156 ô (72 + 52 + 32), là ba đường uốn lượn trải dài từ trái sang phải, thêm 3-9 lối tắt; mỗi ván vẽ lại hình mới và trộn lại ô. Đi theo mũi tên trong tầng đang đứng; 🚠 cáp treo đưa lên, 🛝 cầu trượt đưa xuống.
- Ngã rẽ: còn bước mà tới ngã rẽ thì dừng lại chọn, có báo trước ô sẽ dừng (phím 1-2 hoặc bấm vào ô). Lối tắt ngắn hơn, không phải trả tiền thuê, nhưng toàn ô may rủi. Quá 10 giây thì đi đường chính. Đất tầng cao đắt hơn.
- Cuộc đời: mỗi người có một nghề và lĩnh lương cuối mỗi vòng. Ô 🎡 cho chọn cưới, sinh con, học thêm, đầu tư, nhảy việc, hoặc gặp chuyện: thăng chức, mất việc, ly hôn, nhập viện, thừa kế. Gia đình cộng $500, mỗi con cộng $400 vào tài sản nhưng tốn $40 mỗi vòng.
- Phần lớn sân mini game có địa hình bậc thang (đồi, lòng chảo, sống núi, hai đồi, gợn sóng), mỗi trận bốc một kiểu; đi bộ lên xuống được.
- Mini game khó dần trong trận và qua từng vòng. Hộp bí ẩn rơi xuống sân: có thể được điểm, khiên, chạy nhanh, đóng băng hay tráo chỗ người khác, hoặc xui thì dính keo, nổ hộp.
- 24 con thú để chọn (bộ Cube Pets của [Kenney](https://kenney.nl/assets/cube-pets), giấy phép CC0), hoặc tự tạo từ ảnh PNG. Mỗi con có 4 kiểu lông, 9 mũ và 4 đồ đeo; 6 màu đội không trùng nhau. Thân con nào cũng rộng bằng nhau, đúng bằng vùng va chạm (vòng màu dưới chân). Ba đảo là ba vùng: rừng rậm có lá bay, biển có sóng vỗ bờ và núi tuyết có gió tuyết. Cảnh vật trên bàn lấy từ [Platformer Kit](https://kenney.nl/assets/platformer-kit) của cùng tác giả, cũng CC0.
- 21 mini game (né đòn, săn điểm, ném tuyết, giữ khung thành, lùa gà, phản xạ...), một nửa số lần có biến tấu ngẫu nhiên (siêu tốc, mặt trăng, ngược phím, trơn, nảy, khổng lồ).
- Vật phẩm: túi 3 ô, mỗi lần đổ xúc xắc được dùng một món trước đó (phím 1-2-3). Lấy bằng cách dẫm ô 🎁, về nhất mini game, hoặc là người nghèo nhất bàn lúc lĩnh lương cuối vòng. Túi đầy thì đổi thành $100.
  - 🚀 mất $400 và lùi 5 ô. 🥊 rơi một tầng hoặc vào tù. 🧲 hút $300. 🧊 mất lượt. 🔨 đập nhà hoặc đất. 💣 mìn $400. 🎲 đi gấp đôi. 🛡️ tự đỡ một đòn.
- Ô sự kiện (nền tím):
  - 🌀 Hố đen: văng tới ô bất kỳ. ⏪ Đi lùi: 2-6 ô. 🔀 Tráo chỗ: đổi vị trí với một người ngẫu nhiên.
  - 🦹 Trộm: lấy tới $200 của người nhiều tiền mặt nhất. 💰 Thuế nhà giàu: mất 10% tổng tài sản.
  - 🧊 Đóng băng: mất lượt sau. ☄️ Thiên thạch: một ô đất bất kỳ mất một căn nhà, chưa có nhà thì mất luôn đất.
  - 📜 Tráo đất: đổi ngẫu nhiên một ô đất với người khác. ✊ Cách mạng (tầng đỉnh): chia đều tiền mặt cả bàn.
- Tình huống: từ vòng 2, đầu mỗi vòng rút một tình huống cho cả bàn (10 loại, hết bộ mới lặp):
  - Kéo dài cả vòng: đi gấp đôi, đi lùi, tiền thuê x2, miễn tiền thuê, truy nã người giàu nhất (ai đi ngang qua cướp $400).
  - Xảy ra ngay: bão cuốn mọi người tới ô bất kỳ, động đất phá mỗi người một ô đất, chứng khoán đổi 20-40% tiền mặt, đổi túi đồ vòng tròn, rải 15 quả mìn.
- Vốn $3000, qua ô đầu tầng 1/2/3 được $200/$250/$150. Đủ bộ màu: tiền thuê x2. Tiền thuê rất gắt và tăng 50% mỗi vòng, nên đất mua sớm càng về sau càng đáng sợ. Về lại đất của mình thì nâng cấp được (tối đa 3).
- Thiếu tiền thì tự bán đất rẻ nhất với nửa giá; vẫn thiếu là phá sản (vẫn được chơi mini game).
- Mini game thưởng $300 / $200 / $100 / $0, và thứ tự đi ngay sau đó theo đúng xếp hạng. Người về bét bị khóa túi đồ tới mini game sau (khiên vẫn tự đỡ). Mini game mở giữa vòng: người nhất đi ngay, đã đi rồi thì thêm một lượt. Hết số vòng, ai nhiều tài sản nhất thắng (còn một người chưa phá sản thì thắng luôn).
- Kho báu: rương vàng ở ô ngẫu nhiên, đi ngang qua hoặc dừng ở đó là lấy được, mỗi vòng chưa ai lấy lại to thêm.
- Lễ trao giải: hết số vòng thì bốc 3 giải bí mật (vào tù nhiều nhất, bị phá nhiều nhất...), tiền thưởng cộng vào rồi mới chốt thứ hạng.

## Sửa game
- `game.py`: bàn cờ, giá đất, thẻ Cơ hội, tiền thưởng. `minigames.py`: 13 mini game và biến tấu.
- `sound.js`: 9 bài nhạc nền, tiếng môi trường và hiệu ứng, tổng hợp bằng WebAudio nên không có file nhạc nào. `client.js`: phần vẽ 3D. `server.py`: mạng. Kiểm tra: `python test_game.py`
