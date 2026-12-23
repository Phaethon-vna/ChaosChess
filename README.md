# Cờ Tỷ Phú Đại Chiến

Bàn cờ tỷ phú 3D cho 2–4 người, hết mỗi vòng cả nhóm vào một mini game để giành tiền.

**Mới chơi? Đọc [Luật chơi và cách thắng](LUAT-CHOI.md)** (5 phút).

## Cài và chơi với bạn bè
**Chỉ một người (chủ phòng) phải cài.** Những người còn lại chỉ cần máy tính có trình duyệt và bàn phím. Điện thoại mở được trang nhưng không chơi được mini game vì chưa có nút cảm ứng.

### Chủ phòng
1. Cài [Python](https://www.python.org/downloads/) 3.11 trở lên, nhớ tick **Add python.exe to PATH** ở màn hình đầu.
2. [Tải game (ZIP)](https://github.com/Phaethon-vna/ChaosChess/archive/refs/heads/demo-1.7.zip), bấm chuột phải chọn **Extract All** để giải nén. Chạy ngay trong file ZIP sẽ không được.
3. Mở thư mục vừa giải nén, bấm đúp `start.bat`. Trình duyệt tự mở; nếu báo chưa kết nối được thì đợi vài giây rồi tải lại trang.
4. Windows hỏi tường lửa thì tick **Private networks** rồi bấm **Allow access**.
5. Vào phòng, gửi cho bạn bè địa chỉ ở dòng **Mời bạn bè**. Đừng đóng cửa sổ đen trong lúc chơi, đóng là cả phòng mất kết nối.

### Bạn bè
- **Chung Wi-Fi:** mở địa chỉ chủ phòng gửi, dạng `http://192.168.x.x:8000`.
- **Khác nhà:** mọi người, kể cả chủ phòng, cài [Radmin VPN](https://www.radmin-vpn.com/) và vào chung một mạng. Sau đó mở `http://<IP Radmin của chủ phòng>:8000`, IP dạng `26.x.x.x` hiện cạnh tên chủ phòng trong Radmin.

### Không vào được?
- Thử trên máy chủ phòng trước: `http://localhost:8000`. Không lên thì `start.bat` chưa chạy.
- Máy chủ phòng vào được mà bạn bè không vào được: thường do tường lửa. Mở *Windows Security → Firewall → Allow an app through firewall* và cho phép Python ở cả Private lẫn Public (mạng Radmin hay bị coi là Public).
- Địa chỉ phải bắt đầu bằng `http://`, không phải `https://`.
- Phòng không có mật khẩu: ai có địa chỉ và chung mạng đều vào được, nên chỉ gửi cho người quen.

## Điều khiển
Cần internet để tải three.js và font. Điều khiển: WASD/mũi tên để chạy, Space để nhảy hoặc lao, Shift để lao trong các game có địa hình. Enter để bấm nút chính (đổ xúc xắc, mua, sẵn sàng); cũng có thể giữ chuột vào xúc xắc để lắc rồi thả ra. Nút ⚙ (phím O) mở Cài đặt: âm lượng, toàn màn hình, giới hạn khung hình, đồ họa nhẹ máy và đổi phím. Lăn chuột để phóng to, thu nhỏ bàn cờ.

## Luật
- Chat nhanh: phím T hoặc nút mặt cười ở góc trái, rồi bấm số hoặc chọn một trong 12 emoji và 8 câu có sẵn. Emoji là chính nhân vật của bạn, đúng màu lông, mũ và đồ đeo. Hiện trên đầu nhân vật và cạnh bảng tên; mỗi người cách nhau 1,2 giây mới gửi tiếp được. Tắt trong Cài đặt nếu không muốn thấy.
- Tiện ích: chủ phòng tạm dừng (P); Enter để qua thẻ nhanh; máy quay tự theo người tới lượt, kéo chuột để xem chỗ khác, V đổi giữa gần, cả đảo và cả bàn; C tạm ẩn thẻ để nhìn bàn; L mở nhật ký; vạch màu dưới tên là đất đang có (viền vàng: đủ bộ), rê chuột hoặc chạm vào tên để xem tiền, đất, nghề, gia đình bằng hình. Ở phòng chờ đổi lại nhân vật được. Lỡ đóng tab thì mở lại và nhập đúng tên cũ để chơi tiếp.
- Vào ván và vào từng mini game đều có nhịp chuẩn bị rồi đếm ngược 3, 2, 1; mũi tên vàng chỉ nhân vật của bạn.
- Trong game: nút "?" hoặc phím H mở bảng luật ngắn. Trước mỗi mini game, máy diễn mẫu trên sân thật và phím cần bấm sáng lên. Ở phòng chờ, chủ phòng có thể tập riêng từng mini game; thiếu người thì máy vào thế.
- Bàn Trung Cổ (`make_castle`): cờ tỷ phú quanh lâu đài, một vòng 52 ô với 28 ô đất chia mười bộ màu, 4 bến xe, 2 công xưởng, đủ bộ mới xây nhà (`HOTEL`, `CASTLE_RENT`, `BAIL`); không giới hạn vòng, thắng bằng ba bộ màu có nhà (`SETS_WIN`) hoặc Gia đình hạnh phúc (`KIDS_WIN`, `CASTLE_SAVINGS`, `FATE_PUSH`, `FATE_SURE`). Chi tiết ở [Luật chơi](LUAT-CHOI.md).
- Bàn 3 tầng, 144 ô (48 + 48 + 48, 12 ô đầu không có ô xấu), là ba đường uốn lượn trải dài từ trái sang phải, thêm 3-9 lối tắt; mỗi ván vẽ lại hình mới và trộn lại ô. Đi theo mũi tên trong tầng đang đứng; 🚠 cáp treo đưa lên, 🛝 cầu trượt đưa xuống.
- Ngã rẽ: còn bước mà tới ngã rẽ thì dừng lại chọn, có báo trước ô sẽ dừng (phím 1-2 hoặc bấm vào ô). Lối tắt ngắn hơn, không phải trả tiền thuê, nhưng toàn ô may rủi. Quá 10 giây thì đi đường chính. Đất tầng cao đắt hơn.
- Nghề: đầu ván cả bàn cùng chọn, mỗi người một trong bốn nghề không trùng ai. Có 19 nghề, mỗi nghề một tài riêng (Luật sư trả ít tiền thuê, Phi công đi cáp treo được thưởng, Công an không ngồi tù, Ăn bám đi xin tiền...), lương càng thấp tài càng mạnh; bảng `JOBS` trong `game.py`.
- Cuộc đời: lĩnh lương cuối mỗi vòng. Tiền trong mọi chuyện Cuộc đời lớn dần theo ván (đầu ván x1,5, cuối ván x4); bàn có khoảng 20 ô 🎡, lựa chọn lớn (cưới, mở quán, mua đất, đầu tư, học, sinh con) ra thường hơn chuyện vặt. Có hệ quả kéo dài: cưới thì vợ/chồng mang lương về mỗi vòng, con thỉnh thoảng nhặt đồ chơi về, quán cà phê lời mỗi vòng nhưng có thể ế phải đóng cửa, người quen bán đất ở bất kỳ đâu. Ô 🎡 có 41 chuyện: được chọn (cưới, sinh con, học thêm, đầu tư, nhảy việc, đánh bài, vé số, kiện tụng, bảo hiểm) hoặc tự đến (thăng chức, mất việc, thưởng, ly hôn, sinh nhật, họp lớp, thừa kế, hỏng xe...). Ô 💼 Chọn nghề bắt buộc lấy một trong ba nghề ngẫu nhiên, một nghề úp mặt; hết 15 giây thì máy bốc đại. Gia đình cộng $500, mỗi con cộng $400 vào tài sản nhưng tốn $40 mỗi vòng.
- Phần lớn sân mini game có địa hình bậc thang (đồi, lòng chảo, sống núi, hai đồi, gợn sóng), mỗi trận bốc một kiểu; đi bộ lên xuống được.
- Sinh tử: ở 3 màn né tránh (Tận thế, Bò tót, Bão trên băng), từ 60% thời gian vòng lửa khép dần về giữa sân, đứng ngoài tổng cộng 2 giây là bị loại nên không câu giờ được. Các màn loại người khác tự có cách loại riêng.
- Mini game khó dần trong trận và qua từng vòng. Hộp bí ẩn rơi xuống sân: có thể được điểm, khiên, chạy nhanh, đóng băng hay tráo chỗ người khác, hoặc xui thì dính keo, nổ hộp.
- 24 con thú để chọn (bộ Cube Pets của [Kenney](https://kenney.nl/assets/cube-pets), giấy phép CC0), hoặc tự tạo từ ảnh PNG. Mỗi con có 4 kiểu lông, 17 mũ và 10 đồ đeo; 6 màu đội không trùng nhau. Thân con nào cũng rộng bằng nhau, đúng bằng vùng va chạm (vòng màu dưới chân). Ba đảo là ba vùng: rừng rậm có lá bay, biển có sóng vỗ bờ và núi tuyết có gió tuyết. Cảnh vật trên bàn lấy từ [Platformer Kit](https://kenney.nl/assets/platformer-kit) của cùng tác giả, cũng CC0.
- 40 mini game (nấu ăn, vũ điệu phím, mưa phím theo nhịp, nhại điệu nhảy, sàn trí nhớ, lật thẻ tìm cặp, đếm ma, kéo co bốn phía, đèn pha nhà tù, né đòn, săn điểm, canh nhịp bổ củi, tinh mắt úp ly, lăn cầu tuyết, trộm báu vật lâu đài, say xe về nhà, giành toilet, sàn dung nham, cầu kính, cao bồi rút súng, ăn mì cay...), 7 trên 10 trận có biến tấu ngẫu nhiên (siêu tốc, mặt trăng, ngược phím, trơn, nảy, khổng lồ, tí hon, say xỉn, mưa bom, mưa hộp bí ẩn, gió lùa).
- Chạm mặt: đi ngang người khác, hoặc dừng cách họ không quá 3 ô, thì 3/4 khả năng có một trong 41 chuyện vui giữa hai người: cá cược, đền cà phê, đổi đồ, trúng số chung... Chỉ chuyển tiền đang có nên không ai vỡ nợ vì chuyện này.
- Thuế nhập cảnh: đi ngang đất người khác thì đóng 10% tiền thuê (`TOLL`), có bao nhiêu đóng bấy nhiêu.
- Dừng ở đất người khác thì chọn trả thuê hoặc đòi mua cả đất lẫn nhà. Giá sàn gấp đôi giá trị đất, gấp ba nếu thuộc bộ đủ màu, ít nhất gấp rưỡi tiền thuê phải trả (`BUYOUT`). Chủ đất cộng thêm 0–100% (`MARKUPS`), rồi cả bàn đấu giá công khai, tiền đưa chủ cũ. Không ai mua thì chủ nộp 1/4 phần cộng thêm (`KEEP_FEE`) và ô đó được yên 2 vòng (`CALM`).
- Sàn nhà đất: mỗi thành phố có giá riêng, lên xuống sau mỗi vòng (`VOLATILITY`), khoảng 1/8 số ô tăng sốc hoặc sập; giá chạy từ 40% tới 250% giá gốc. Tiền mua, tiền thuê, nâng cấp, mua lại, thu nhập và tài sản đều theo giá hiện tại. Đầu vòng có bảng tin chạy những nơi đổi giá mạnh nhất; góc trên bên phải luôn có bảng kinh tế (chỉ số giá đất qua các vòng, nơi tăng giảm mạnh nhất, luật đang áp dụng, phần tài sản của mỗi người), bấm để thu gọn.
- Đồ rơi trên bàn: mỗi vòng rơi thêm 2 cọc tiền (đi ngang nhặt $150) và 2 vỏ chuối (dừng trúng thì trượt thêm 2-6 ô).
- Đất sinh tiền: cuối mỗi vòng, mỗi ô đất mang về 25% giá đất, mỗi căn nhà thêm 25% nữa (`INCOME`). Chi phí cuối vòng: thuế nhà đất 5% giá trị đất và nhà đang có, có 2 ô cùng màu thì 10%, đủ bộ thì 25% (`PROPERTY_TAX`, Kế toán được miễn) và tiêu xài 15% số tiền mặt vượt $2000 (`SPENDING`); chỉ lấy tiền mặt đang có nên không ai vỡ nợ vì khoản này, và tài sản thật sự có vòng giảm (khoảng 1/3 số vòng).
- Giảm chênh lệch: nghèo hơn chủ đất thì tiền thuê giảm theo tỉ lệ tài sản hai bên, nhiều nhất một nửa. Cuối mỗi vòng, ai có tài sản vượt 1,2 lần mức trung bình thì góp 1/4 phần vượt bằng tiền mặt vào quỹ chung, chia đều cho những người còn lại. Thuế người giàu (`RICH_TAX`): đầu mỗi vòng, người giàu nhất nộp 5% tiền mặt cho người nghèo nhất. Vặt lông đại gia (`AID`): ở mini game cuối vòng, người nghèo nhất xếp hạng cao hơn người giàu nhất thì ẵm 10% tiền mặt của người đó; bàn đủ 4 người thì người giàu thứ ba vặt người giàu thứ hai, mức 5%. Ván từ 30 vòng (`LONG`) thì cả hai luật chỉ tính trên phần tiền mặt chênh lệch giữa hai người.
- Chống dồn đòn: ai vừa dính một vật phẩm (kể cả khi đỡ được bằng khiên) thì được miễn đòn cho tới khi tự đổ xúc xắc; lượt bị mất không tính. Ai cố đánh người đang được miễn thì mất trắng món đồ.
- Vật phẩm: túi 5 ô, đầu ván có sẵn 2 món, mỗi lần đổ xúc xắc được dùng một món trước đó (phím 1 tới 5); tới lượt mà còn đồ thì túi sáng lên nhắc. Khiên ra ít hơn các món khác. Lấy bằng cách dẫm ô 🎁, về nhất mini game, hoặc là người nghèo nhất bàn lúc lĩnh lương cuối vòng. Túi đầy thì đổi thành $100.
  - 🚀 mất $400 và lùi 5 ô. 🥊 rơi một tầng hoặc vào tù. 🧲 hút ít nhất $500, hoặc 20% tiền mặt của người đó. 🧊 mất lượt. 🔨 đập nhà hoặc đất. 💣 mìn $400. 🎲 đi gấp đôi. 🛡️ tự đỡ một đòn.
- Ô sự kiện (nền tím):
  - 🌀 Hố đen: văng tới ô bất kỳ. ⏪ Đi lùi: 2-6 ô. 🔀 Tráo chỗ: đổi vị trí với một người ngẫu nhiên.
  - 🦹 Trộm: lấy ít nhất $400, hoặc 20% tiền mặt của người nhiều tiền mặt nhất. 💰 Thuế nhà giàu: mất 10% tổng tài sản.
  - 🧊 Đóng băng: mất lượt sau. ☄️ Thiên thạch: một ô đất bất kỳ mất một căn nhà, chưa có nhà thì mất luôn đất.
  - 📜 Tráo đất: đổi ngẫu nhiên một ô đất với người khác. ✊ Cách mạng (tầng đỉnh): chia đều tiền mặt cả bàn.
- Sự kiện từng đảo: khoảng 1/3 số vòng, tình huống cả bàn nhường chỗ cho chuyện riêng của một đảo đang có người đứng. Đảo rừng: khỉ cướp đồ, mùa trái chín. Đảo biển: sóng thần, kho báu dạt bờ. Đảo tuyết: bão tuyết, cực quang.
- Tình huống: đầu mỗi vòng (vòng 1 chỉ loại nhẹ) rút một tình huống cho cả bàn (82 loại, hết bộ mới lặp). Giữa ván 15%, cuối ván 35% số vòng có hai tình huống liền nhau (`TWICE`). Loại ném cả bàn sang chỗ khác (`TOSS`) không có ở đầu ván, sau đó cách nhau ít nhất 3 vòng; đầu ván cũng chưa rút được Tên lửa và Găng đấm:
  - Kéo dài cả vòng: đi gấp đôi, đi lùi, tiền thuê x2, miễn tiền thuê, truy nã người giàu nhất (ai đi ngang qua cướp $700), tiệc khu phố (đi đâu cũng đụng mặt), hải quan nổi nóng (thuế nhập cảnh x5), xúc xắc say xỉn (50% đi giật lùi), sương mù London (đi lạc), chẵn lẻ với ma cà rồng, sáu bảy, chế độ NPC.
  - Xảy ra ngay: bão cuốn mọi người tới ô bất kỳ, động đất phá mỗi người một ô đất, chứng khoán đổi 20-40% tiền mặt, đổi túi đồ vòng tròn, rải 10 quả mìn, quản gia ma phát đồ, người nhiều tiền nhất khao cả bàn, đổi nghề, cầm nhầm ví, ghế âm nhạc, hắt xì văng tứ tung, thợ xây nhầm địa chỉ, sổ đỏ bay, loa phường bóc phốt, xổ số khu phố, bong bóng nhà đất, vỡ trận nhà đất, tin đồn thất thiệt, mưa tiền, xe chuối lật, nam châm khổng lồ, vịt khổng lồ dẫm nhà, UFO bắt cóc, siêu trộm London, trà chiều hoàng gia, gọi hồn, Big Ben điểm 13 tiếng, kỵ sĩ không đầu, lời nguyền bảo tàng, vũ hội hóa trang, tàu ma, sét đánh loạn xạ, yêu tinh bê nhà, đua kho báu, đảo chính, chấm điểm hào quang, trúng điện thoại xịn, mèo hất đồ, quay gacha, lỗi 404 mất chủ đất, donate cho streamer, đảo chiều, lật kèo cuối phim.
- Ô Cơ hội có 67 thẻ, nhiều thẻ tếu: phóng nhầm bạn mình sang đảo khác, ru bạn ngủ mất lượt, kẹt toilet mất lượt, bấm đường dẫn lạ được ăn cả ngã về không, gộp ví chia đôi...
- Không khí ma Anh Quốc quanh năm: trời chiều đầy sương, đèn khí, bia mộ, cây khô, bốt điện thoại đỏ, Big Ben, ma và dơi bay quanh bàn.
- Vốn $3000, qua ô đầu tầng 1/2/3 được $200/$250/$300. Đủ bộ màu: tiền thuê x2. Tiền thuê tăng dần tới gấp 3 lần ở vòng cuối, ván ngắn hay dài cũng vậy, nên đất mua sớm càng về sau càng đáng sợ. Về lại đất của mình thì nâng cấp được (tối đa 3).
- Hỏi mua mảnh cuối (`LAST`, `LAST_WAIT`): đang có 2 trong 3 ô của một bộ màu mà ô còn lại có chủ thì tới lượt mình được hỏi mua ô đó, không cần dừng ở đấy. Giá ít nhất gấp 8 lần giá trị đất. Chủ đất bán hoặc giữ, giữ thì không mất gì. Bị từ chối thì chờ 5 vòng mới được hỏi tiếp. Mỗi người chỉ mua được một lần trong ván.
- Không đủ tiền trả mà còn đất thì phải bán tháo trước. Cả bàn đấu giá trọn gói, giá khởi điểm 150% giá trị đất, tiền về người bán. Không ai mua thì ngân hàng lấy từng ô với 30% giá trị, tới khi đủ trả. (`FIRE`, `SCRAP`). Vẫn thiếu là vỡ nợ: được cứu trợ $1000 để chơi tiếp, khoản này tính là nợ và trừ vào tổng tài sản. Tới lượt mình thì bấm nút trả nợ; trả từng ít cũng được; cứ 4 vòng chưa trả hết thì nợ tăng thêm $200, mang nợ quá 1/3 ván thì phải bán tháo đất để trả, vẫn thiếu thì bị loại. Trong 1/3 cuối ván (nhiều nhất 6 vòng), vỡ nợ là phá sản luôn. Người phá sản chỉ xem mini game chứ không chơi, nghỉ 2 vòng rồi được hồi sinh với $1000 tiền nợ, mỗi người một lần cả ván. Khi chỉ còn hai người thì không cứu trợ, không hồi sinh, ai vỡ nợ trước là thua.
- Đầu ván ai cũng đổ xúc xắc, tổng cao nhất đi trước.
- Mini game thưởng $300 / $200 / $100 / $0, giữa ván gấp rưỡi, cuối ván gấp đôi (`PRIZE`). Người nhất khỏi trả tiền thuê và thuế nhập cảnh ở lượt đi ngay sau đó. Thứ tự đi ngay sau đó theo đúng xếp hạng. Người về bét bị khóa túi đồ tới mini game sau (khiên vẫn tự đỡ). Mini game mở giữa vòng: người nhất đi ngay, đã đi rồi thì thêm một lượt. Hết số vòng, ai nhiều tài sản nhất thắng (còn một người chưa phá sản thì thắng luôn).
- Kho báu: rương vàng ở ô ngẫu nhiên, đi ngang qua hoặc dừng ở đó là lấy được, mỗi vòng chưa ai lấy lại to thêm.
- Lễ trao giải: hết số vòng thì trao 3 danh hiệu bí mật cho vui (vào tù nhiều nhất, bị phá nhiều nhất...), không kèm tiền, rồi lên bục theo tài sản, kèm thanh màu cho biết tài sản của mỗi người từ đâu ra.

## Sửa game
- `game.py`: bàn cờ, giá đất, thẻ Cơ hội, tiền thưởng. `minigames.py`: các mini game và biến tấu.
- `sound.js`: tiếng môi trường, hiệu ứng và nhạc mini game tổng hợp bằng WebAudio; nhạc bàn cờ là file CC0 trong `music/`. Người chơi tự chọn nhạc trên máy mình trong Cài đặt: file cất ở trình duyệt, không qua máy chủ. Nhạc chung cho cả phòng: chủ phòng dán link SoundCloud trong Cài đặt (phát bằng thanh của SoundCloud, link cất ở `nhac/soundcloud.txt`), hoặc thả file (mp3, ogg, m4a, wav, flac) vào `nhac/ban-co`, `nhac/mini-game` và `nhac/chu-de` (phòng chờ, vòng cuối, màn kết thúc) rồi tải lại trang; thư mục này không lên GitHub, chỉ nên bỏ nhạc bạn có quyền chia sẻ. `stickers.js`: emoji và câu chat nhanh. `client.js`: phần vẽ 3D. `server.py`: mạng. Kiểm tra: `python test_game.py`
