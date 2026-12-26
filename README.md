# Chaos Chess

**Tiếng Việt** · [English](README.en.md)

Cờ tỷ phú 3D cho 1–4 người, chơi ngay trên trình duyệt. Thiếu người thì thêm máy.

| Chế độ | Chơi thế nào |
|---|---|
| **Ba đảo** | Bàn 144 ô trải trên ba đảo, vòng nào cũng có mini game. Hết 30 tới 100 vòng, ai giàu nhất thì thắng. |
| **Trung Cổ** | Một vòng 52 ô quanh lâu đài nước Anh xưa, ba vòng một mini game. Thắng bằng hai bộ màu hoặc Gia đình hạnh phúc. |
| **Trung Cổ thong thả** | Như Trung Cổ nhưng không có mini game và túi đồ. Chơi được bằng điện thoại. |

Luật và mẹo: **[LUAT-CHOI.md](LUAT-CHOI.md)**. Trong game bấm **?** để xem bản ngắn.

## Mở phòng
Chỉ chủ phòng phải cài:

1. Cài [Python](https://www.python.org/downloads/) 3.11 trở lên, nhớ tick **Add python.exe to PATH**.
2. [Tải game (ZIP)](https://github.com/Phaethon-vna/ChaosChess/archive/refs/heads/demo-2.1.zip) rồi bấm chuột phải, chọn **Extract All**.
3. Bấm đúp `start.bat` trong thư mục vừa giải nén. Windows hỏi tường lửa thì tick **Private networks** và **Allow access**.
4. Gửi cho bạn bè địa chỉ ở dòng **Mời bạn bè**. Đừng đóng cửa sổ đen khi đang chơi.

## Vào phòng
Bạn bè chỉ cần trình duyệt và internet (để tải thư viện 3D và font).

- **Chung Wi-Fi:** mở địa chỉ chủ phòng gửi, dạng `http://192.168.x.x:8000`.
- **Khác nhà:** mọi người cài [Radmin VPN](https://www.radmin-vpn.com/), vào chung một mạng rồi mở `http://<IP Radmin của chủ phòng>:8000`. Radmin chỉ có bản Windows nên điện thoại phải chung Wi-Fi với chủ phòng.

**Không vào được?** Thử `http://localhost:8000` trên máy chủ phòng. Máy đó vào được mà bạn bè thì không, thường là do tường lửa: mở *Windows Security → Firewall → Allow an app through firewall* rồi cho phép Python ở cả Private lẫn Public.

Ai có địa chỉ và chung mạng đều vào được, nên chỉ gửi cho người quen.

## Chat và nói chuyện
Bấm nút mặt cười (phím T) để gõ chữ, thả emoji hoặc vào kênh nói. Trong kênh nói chọn **Luôn mở mic** hoặc **Giữ để nói** (phím G), tắt mic bằng nút mic hoặc phím N.

Trình duyệt chỉ cho dùng micro ở trang `https`. Vào bằng `http` thì nghe được; muốn nói thì bấm **Muốn nói bằng micro?** để sang trang `https://<địa chỉ cũ>:8443`. Chứng chỉ do máy chủ phòng tự tạo nên trình duyệt sẽ cảnh báo một lần, bấm **Nâng cao → Tiếp tục**. Chủ phòng mở bằng `localhost` thì nói được luôn. Tiếng đi thẳng giữa các máy, không qua dịch vụ nào bên ngoài.

## Hình ảnh và ngôn ngữ
Bấm ⚙, mục **Hình ảnh**:

- **Ngôn ngữ:** Tiếng Việt hoặc English. Mỗi người chọn riêng, cùng một phòng vẫn chơi chung được. Trang đăng nhập cũng có nút đổi.
- **Màu nền:** Sáng, Tối hoặc Theo máy.
- **Bầu trời và thời tiết:** mỗi vòng trời đổi dần từ sáng tới đêm, có mưa, giông, tuyết, sương và gió. Chỉ để ngắm, không đổi luật.
- **Chất lượng:** Nhẹ máy tắt bóng đổ, ngày đêm và thời tiết. Đẹp là mức thường. Rực rỡ thêm ánh sáng tỏa, bóng mềm và phản chiếu cho máy có card rời.
- **Ảnh nền hồ sơ:** bảy ảnh mở dần theo thành tích, chọn trong thẻ hồ sơ.

Chế độ Tối cần Chrome, Edge hoặc Brave bản 123 trở lên, Safari 17.5 trở lên.

## Hồ sơ
Đăng ký tên và mật mã để giữ nhân vật, xúc xắc, danh hiệu và thành tích, hoặc bấm **Chơi khách**.

- Hồ sơ nằm trong `ho-so.db` trên máy chủ phòng, mật mã chỉ lưu bản băm. Mỗi ngày game chép một bản sang thư mục `ChessChaos-sao-luu` cạnh thư mục game, giữ 7 ngày.
- Trang `http` không mã hóa đường truyền: đừng dùng lại mật mã của tài khoản khác.
- Quên mật mã: tắt máy chủ, chạy `python hoso.py` để đặt lại.

## Sửa game
Python và JavaScript thuần, không cần cài thêm gì. Kiểm tra bằng `python test_game.py`.

| File | Nội dung |
|---|---|
| `game.py`, `anhquoc.py` | Luật, giá cả, tình huống; tên gọi của bàn Trung Cổ |
| `minigames.py`, `castlegames.py`, `bots.py` | Mini game của từng bàn và máy chơi |
| `server.py`, `hoso.py`, `chungchi.py` | Mạng, hồ sơ, chứng chỉ `https` |
| `client.js`, `props.js`, `chars.js`, `dice.js`, `boo.js`, `frames.js`, `stickers.js` | Phần 3D và giao diện |
| `sky.js` | Ngày đêm và thời tiết |
| `film.js` | Hiệu ứng ánh sáng của mức Rực rỡ |
| `nen/` | Ảnh nền hồ sơ, vẽ riêng cho game |
| `sound.js`, `voice.js` | Âm thanh và kênh nói |
| `lang.js`, `en.js` | Bản tiếng Anh: thêm hay sửa câu tiếng Việt thì thêm câu tiếng Anh vào `en.js` |

Nhạc riêng cho cả phòng: thả file vào `nhac/ban-co`, `nhac/trung-co`, `nhac/mini-game` hoặc `nhac/chu-de`. Thư mục này không lên GitHub, chỉ bỏ nhạc bạn có quyền dùng.

## Nguồn hình và nhạc
- **Thú và cảnh Ba đảo:** [Cube Pets](https://kenney.nl/assets/cube-pets) và [Platformer Kit](https://kenney.nl/assets/platformer-kit) của Kenney, CC0.
- **Bàn Trung Cổ:** [Dungeon](https://kaylousberg.itch.io/kaykit-dungeon-pack), [Medieval Hexagon](https://kaylousberg.itch.io/kaykit-medieval-hexagon), [Adventurers](https://kaylousberg.itch.io/kaykit-adventurers), [Skeletons](https://kaylousberg.itch.io/kaykit-skeletons) của Kay Lousberg và rồng của [Quaternius](https://quaternius.itch.io/lowpoly-animated-monsters); búa, khiên, sách phép cũng của Quaternius ([1](https://opengameart.org/content/lowpoly-medieval-weapons), [2](https://opengameart.org/content/low-poly-rpg-pack)), CC0.
- **Nhạc bàn cờ:** từ OpenGameArt, CC0, tên từng bài và tác giả ở [music/NGUON.txt](music/NGUON.txt).
- **Bangboo:** [Eous](https://sketchfab.com/3d-models/bangboo-01-eous-a3dbb1c10b4c4f1b97a47fa798239af9) của OSad, [Mafiboo](https://sketchfab.com/3d-models/bangboo-d4098d84abfe4829a4b44eba3ad0eb6c) của Freen3i, [Luckyboo](https://sketchfab.com/3d-models/luckyboo-fanart-ea0956048ce341268de33163d211c2e7) của lollidrops, [Eggmanboo](https://sketchfab.com/3d-models/bangboo-eggman-91e047d198f24a7aa2ee9c18f86f8eaa) của Huses, [Maidboo](https://sketchfab.com/3d-models/bangboo-zzz-maid-a36a4558f2774799816c30a2cc0bc2e8) của SHO4K, [Depressedboo](https://sketchfab.com/3d-models/depressedboo-zenless-zone-zero-58f5c1cf1b224b168901a35da95cee84) của identitp; giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), game có chỉnh cỡ, chất liệu và cử động. [Sharkboo](https://sketchfab.com/3d-models/zenless-zone-zero-bangboo-sharkboo-e152f14c33a145f39fbed38f206e2143) của junxuan không thuộc giấy phép này: file riêng của chủ máy, đã giảm số tam giác, không phát lại. Bangboo là thiết kế của HoYoverse (Zenless Zone Zero), đây là đồ fan làm, không bán. File không nằm trong kho mã: tải bản GLB về rồi đặt vào `bangboo/` với tên `eous.glb`, `mafia.glb`, `lucky.glb`, `eggman.glb`, `maid.glb`, `gloom.glb`, `shark.glb`; thiếu con nào thì con đó không hiện.
