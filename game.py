"""Luật bàn cờ. Không biết gì về mạng: server gọi tick(now) và các hành động của người chơi."""
import math
import random
from copy import deepcopy

import anhquoc
import bots
from castlegames import CASTLE_GAMES
from minigames import MINIGAMES, MUTATORS

START_MONEY, MAX_LEVEL = 3000, 3
RENT = [4.5, 7.5, 11, 18]  # tiền thuê = giá đất x hệ số theo cấp nhà 0..3
PEAK = 2.0  # tới vòng cuối tiền thuê tăng thêm 200% mức gốc, chia đều cho các vòng nên ván dài tăng chậm
SHOW = 1.5  # thẻ và thông báo hiện lâu hơn chừng này lần so với số giây ghi ở từng chỗ; người tới lượt bấm Enter để qua nhanh
QUICK = 2 / 3  # riêng thẻ thường ngày (mua đất, trả thuê, dùng đồ, lãnh lương) chỉ hiện chừng này phần thời gian đó, vì bảng Vừa xong còn ghi lại
RESCUE = 1000  # vỡ nợ trước 1/3 cuối ván thì được cứu trợ để chơi tiếp, khoản này tính là nợ
REST = 2  # phá sản thì nghỉ chừng này vòng rồi được quay lại, mỗi người một lần cả ván
HORIZON = 30  # chế độ Vô hạn: nhịp ván, giá thuê và tiền Cuộc đời tăng dần tới vòng này rồi giữ nguyên; ván chỉ hết khi có người thắng
LIFE_PUSH = 0.5  # chế độ Vô hạn: khả năng ô Cuộc đời đưa ra đúng mốc còn thiếu
SAVINGS = 5000  # mốc "Dư dả" của Cuộc đời viên mãn: tiền mặt
LIFE_GOALS = ["Kết hôn", "Có con", "Từng mở quán", "Có nhà", f"Dư dả ${SAVINGS}"]  # đủ cả năm cùng lúc là thắng ở chế độ Vô hạn
FINALE = 6  # 1/3 cuối ván vỡ nợ là phá sản luôn, nhưng không dài quá chừng này vòng để ván dài không ai phải ngồi chờ lâu
TERM, FINE = 4, 200  # hạn trả nợ tính bằng vòng; quá hạn thì nợ tăng thêm chừng này và gia hạn một kỳ nữa
SPENDING, SPEND_FLOOR = 0.15, 2000  # cuối vòng mỗi người tiêu chừng này phần tiền mặt vượt mức sàn: giàu thì tiêu nhiều, nghèo thì không mất gì
PROPERTY_TAX = 0.05, 0.1, 0.25  # cuối mỗi vòng chủ đất nộp chừng này giá trị đất và nhà, theo số ô cùng màu đang giữ: 1 ô, 2 ô, đủ bộ; chỉ lấy tiền mặt đang có, không làm ai vỡ nợ
INCOME = 0.25  # mỗi vòng một ô đất tự sinh chừng này phần giá đất, mỗi căn nhà thêm một phần nữa: không ai đạp vào thì vẫn có tiền
MEET = 0.75  # đi ngang, dừng cùng ô hoặc dừng cách người khác không quá 3 ô thì khả năng có chuyện xảy ra giữa hai người
RELIEF = 0.5  # nghèo hơn chủ đất thì tiền thuê giảm theo tỉ lệ tài sản hai bên, giảm nhiều nhất tới mức này
LEVY, LEVY_FROM = 0.25, 1.2  # quỹ chung cuối vòng: phần tài sản vượt LEVY_FROM lần mức trung bình bị thu LEVY, chia đều cho những người còn lại
BUYOUT = 2, 1.5, 3  # giá sàn khi đòi mua đất người khác: gấp chừng này giá trị đất, ít nhất chừng này lần tiền thuê phải trả; ô trong bộ đã đủ màu thì gấp chừng này
MARKUPS = 0, 25, 50, 100  # chủ đất được cộng thêm chừng này phần trăm vào giá sàn
HOLD = 0.5  # Trung Cổ: chủ đất nộp chừng này lần giá trị đất vào rương thì giữ được đất khi bị đòi chiếm
KEEP_FEE, CALM = 0.25, 2  # không ai mua: chủ đất nộp chừng này phần tiền đã cộng thêm, và ô đó được yên chừng này vòng
TOLL = 0.1  # thuế nhập cảnh: đi ngang đất người khác thì đóng chừng này tiền thuê; có bao nhiêu đóng bấy nhiêu, không ai vỡ nợ vì thuế này
VOLATILITY = 0.16  # giá đất mỗi vòng lên xuống cỡ này, như cổ phiếu; 0 là giá đứng yên
MARKET = 0.4, 2.5  # giá thấp nhất và cao nhất so với giá gốc
PEELS, SPILL, CATNIP = 4, 10, 3  # vỏ chuối: sang vòng mới chỉ giữ lại chừng này miếng mới nhất; xe chuối lật và mèo hất đồ rải ra bao nhiêu
LITTER, LOOSE = 2, 150  # mỗi vòng rơi thêm chừng này cọc tiền và vỏ chuối ra bàn; tiền mỗi cọc
WIN_FROM = 3  # Cuộc đời viên mãn chỉ tính từ vòng này
LAST, LAST_WAIT = 8, 5  # trả giá mảnh cuối của một bộ màu: ít nhất chừng này lần giá trị đất; bị từ chối thì chờ chừng này vòng mới được hỏi tiếp
FIRE, SCRAP = 1.5, 0.3  # bán tháo khi vỡ nợ: giá khởi điểm đấu giá, và giá ngân hàng mua nếu không ai trả, so với giá trị đất
AID = 0.1  # Vặt lông đại gia: mini game cuối vòng, người nghèo nhất xếp trên người giàu nhất thì lấy chừng này tiền mặt của họ; đủ 4 người thì hạng 3 vặt hạng 2 một nửa mức đó
RICH_TAX = 0.05  # Thuế người giàu: đầu mỗi vòng, người giàu nhất đưa người nghèo nhất chừng này tiền mặt, không cần thắng gì. Ba đảo: khoản này và AID chỉ tính trên phần tiền mặt chênh lệch
REMOTE = 2  # Ba đảo: đầu lượt mình được xây một căn nhà ở bất kỳ ô đất nào của mình, tới cấp này, giá gấp đôi lúc dừng ở đó; cấp cao hơn thì phải dừng ở đó
THIEF, STEAL = 400, 0.2  # ô Trộm lấy ít nhất chừng này, hoặc STEAL số tiền mặt của nạn nhân nếu nhiều hơn
MAGNET, PULL = 400, 0.12  # Nam châm cũng vậy nhưng nhẹ hơn, vì ném vào ai cũng được chứ không tùy vận may
REWARDS = [300, 200, 100, 0]
PRIZE = 1, 1.5, 2  # thưởng mini game nhân chừng này theo nhịp ván, để về nhất cuối ván còn bù nổi tiền thuê
RINGS = [(0, 48), (48, 48), (96, 48)]  # (ô đầu, số ô) của từng tầng, từ dưới lên
GO_PAY = [200, 250, 300]  # tiền qua ô đầu mỗi tầng, càng lên cao càng nhiều
FORKS = [3, 3, 3]  # số ngã rẽ nhiều nhất ở mỗi tầng
JAIL, ARENA, GOJAIL = 10, 20, 30  # ba ô cố định của tầng 1
RIDE = {"ladder": 100, "slide": 50}  # phí đi cáp treo, cầu trượt; tiền vào rương kho báu chung
LINKS = [(6, 2), (5, 2)]  # số cáp treo lên, cầu trượt xuống giữa tầng 1-2 và 2-3; lên nhiều hơn xuống để không ai kẹt ở tầng thấp
RULES = {  # chủ phòng tự chỉnh ở phòng chờ: khóa -> (mặc định Ba đảo, mặc định Trung Cổ, các mức chọn được); mặc định None là bàn đó không có
    "rounds": (30, 0, (30, 40, 50, 60, 70, 80, 100, 0)),  # 0 là không giới hạn vòng
    "money": (START_MONEY, START_MONEY, (1000, 1500, 2000, 3000, 4000, 5000, 7000, 10000)),
    "time": (25, 25, (10, 15, 25, 40, 60, 90)),  # số giây để đổ xúc xắc; các lúc chờ người khác quyết định co giãn theo
    "mini": (1, 3, (0, 1, 2, 3, 4, 5)),  # chừng này vòng một mini game, 0 là không có; các vòng khác giữ thứ tự đi cũ
    "sets": (None, 2, (1, 2, 3, 4)),  # đủ chừng này bộ màu là thắng ngay, không cần nhà
    "eras": (None, 1, (0, 1)),  # có thời loạn hay không
    "quests": (None, 1, (0, 1)),  # có Mật lệnh hay không
    "items": (1, 1, (0, 1)),  # có túi đồ hay không; không có thì chỗ nào phát đồ sẽ phát tiền
    "tax": (1, 1, (0, 1)),  # có Thuế người giàu đầu mỗi vòng hay không
}
GENTLE = "mini", "items", "tax"  # Trung Cổ thong thả: tắt hết mấy luật này
THINK = {"jobs", "order", "roll", "buy", "fork", "ask", "price", "bid", "rose", "vote"}  # những lúc chờ người chơi quyết định
CITIES = [6, 5, 7]  # số bộ màu ở mỗi tầng, mỗi bộ ba thành phố

# Cuộc đời: nghề -> (lương mỗi vòng, tài riêng). Tài càng mạnh thì lương càng thấp
JOBS = {
    "Lập trình viên": (500, "Lương cao nhất, không có tài lẻ"),
    "Bán kem": (80, "Quen lạnh nên không mất lượt vì đóng băng"),
    "Công an": (160, "Không mất lượt vì ngồi tù, trộm chừa mặt"),
    "Kế toán": (120, "Miễn mọi loại thuế, kể cả thuế nhập cảnh và thuế nhà đất"),
    "Phi công": (340, "Cáp treo, cầu trượt miễn phí, còn được thưởng $200"),
    "Luật sư": (340, "Trả tiền thuê ít hơn 25%"),
    "Thợ xây": (300, "Nâng cấp nhà chỉ tốn nửa giá"),
    "Thầy bói": (300, "Rút thẻ Cơ hội nào cũng được thêm $200"),
    "Môi giới nhà đất": (280, "Mua đất rẻ hơn 25%"),
    "Nông dân": (280, "Đất sinh tiền gấp rưỡi"),
    "Shipper": (280, "Qua ô đầu tầng được thêm $300"),
    "Ca sĩ phòng trà": (260, "Tiền thưởng mini game nhân {n}"),
    "Ảo thuật gia": (180, "Mỗi vòng 50% biến ra một món đồ"),
    "Bán trà đá": (280, "Chạm mặt ai cũng bán được trà, thu $150"),
    "Giáo viên": (240, "Thâm niên: mỗi vòng lương tăng thêm $15"),
    "Bán vé số": (220, "Mỗi vòng có 1/8 cơ hội tự trúng $1500"),
    "Thợ săn kho báu": (220, "Nhặt kho báu được gấp đôi"),
    "Streamer": (270, "Mỗi vòng nhận donate hên xui $0 tới $400"),
    "Ăn bám": (0, "Không có lương, mỗi vòng xin mỗi người $100"),
}
VOTE_GAP = 3  # Trung Cổ không mini game: cứ chừng này vòng thì Nghị viện họp một lần, cho cả bàn có việc làm chung
TRICK = 200  # ván không có đồ thì Ảo thuật gia biến ra chừng này tiền
PICKS = 4  # đầu ván mỗi người được chia chừng này nghề để chọn, không ai trùng ai
JOBLESS = "Thất nghiệp"
KID_COST, KID_BONUS, WEDDING_BONUS = 40, 400, 500
SPOUSE, SHOP, SHOP_RISK, KID_GIFT = 100, 120, 0.15, 0.2  # vợ/chồng đi làm mỗi vòng; quán lời mỗi vòng, khả năng ế phải đóng cửa; khả năng mỗi đứa con mang đồ về
# lựa chọn ở ô Cuộc đời: giá gốc, câu hỏi, giải thích, chữ trên nút. Tiền trong ngoặc nhọn lớn dần theo ván (life_k)
CHOICES = {
    "marry": (200, "Làm đám cưới?", "Mỗi người mừng ${gift}. Vợ/chồng đi làm, mỗi vòng mang về ${spouse} và càng về sau càng nhiều", "Cưới"),
    "child": (0, "Sinh con?", f"Tốn ${KID_COST} mỗi vòng, cộng ${KID_BONUS} tài sản. Thỉnh thoảng con nhặt được đồ chơi mang về cho bạn", "Sinh con"),
    "study": (300, "Đi học thêm?", "70% đỗ: lương +$200 mỗi vòng", "Đi học"),
    "invest": (400, "Bạn thân rủ đầu tư?", "45% nhận ${win}, 55% mất trắng", "Đầu tư"),
    "hop": (0, "Nhảy việc?", "Đổi sang một nghề ngẫu nhiên", "Nhảy việc"),
    "poker": (150, "Rủ cả bàn đánh bài?", "Mỗi người góp ${cost}, một người ăn hết", "Chia bài"),
    "lottery": (50, "Mua vé số?", "10% trúng ${win}", "Mua vé"),
    "sue": (100, "Kiện người nhiều tiền nhất?", "50% đòi được ${win}", "Kiện"),
    "insure": (150, "Mua bảo hiểm?", "Nhận một tấm Khiên vào túi đồ", "Mua"),
    "shop": (500, "Mở quán cà phê?", "Mỗi vòng quán lời ${shop}, nhưng mỗi vòng có 15% ế phải đóng cửa", "Mở quán"),
    "house": (0, "Người quen bán đất?", "Mua ngay {land} giá ${cost}, không cần dừng ở đó", "Mua đất"),
}
FATES = {
    "inherit": (400, "được ông chú để lại thừa kế $400"),
    "viral": (250, "quay video lên xu hướng, kiếm $250"),
    "hospital": (-200, "nhập viện vì ăn lẩu quá cay, viện phí $200"),
    "car": (-150, "hỏng xe giữa đường, tiền sửa $150"),
    "scholar": (300, "có con đoạt học bổng $300"),
    "vase": (-180, "có con làm vỡ bình cổ nhà hàng xóm, đền $180"),
    "catkey": (-170, "để mèo ngồi lên bàn phím, nó chuyển khoản nhầm $170"),
    "gym": (-220, "đăng ký gym cả năm, đi đúng một hôm, mất $220"),
    "exwed": (-100, "được người yêu cũ mời cưới, mừng $100 trong nước mắt"),
    "nap": (200, "ngủ gật lúc họp, sếp tưởng đang suy nghĩ sâu sắc, thưởng $200"),
    "oldcoat": (130, "giặt áo khoác cũ, thấy $130 bỏ quên từ năm ngoái"),
    "diet": (-140, "ăn kiêng được nửa ngày rồi gọi lẩu, gà rán, trà sữa, hết $140"),
    "ghost": (180, "bán căn phòng trọ có ma, con ma trả giá cao nhất, lời $180"),
    "haircut": (-110, "bảo thợ \"cắt ngắn một chút\", giờ phải mua mũ $110"),
    "parrot": (-160, "nuôi vẹt, nó học được mật khẩu ngân hàng, mất $160"),
    "sleepsing": (220, "ngủ ngáy đúng nhịp, được mời thu âm, kiếm $220"),
    "bargain": (-130, "trả giá một tiếng rưỡi, cuối cùng mua đắt hơn $130"),
    "wrongbus": (-90, "lên nhầm xe, ngại quá ngồi luôn tới bến cuối, mất $90"),
    "lookalike": (260, "giống người nổi tiếng, ký tặng cả buổi được $260"),
    "plant": (-120, "chăm cây ba tháng mới biết là cây nhựa, mất $120"),
    "grandma": (240, "về thăm bà, bà dúi cho $240 và mười hai ký gạo"),
    "selfie": (-190, "chụp ảnh sống ảo rơi điện thoại của người khác, đền $190"),
    "karaoke": (-120, "hát karaoke quá hay, hàng xóm báo công an, nộp phạt $120"),
    "shipper": (170, "được shipper giao nhầm thùng mì, gọi mãi không ai nhận, bán lại được $170"),
    "coin": (-250, "nghe bạn rủ mua đồng coin hình con chó, mất $250"),
    "dance": (210, "nhảy TikTok trượt chân, clip lên xu hướng, kiếm $210"),
    "weddings": (-150, "một tuần đi năm đám cưới, mừng tổng cộng $150"),
    "pen": (90, "trả lại cây bút mượn từ lớp 6, được khen thật thà và thưởng $90"),
    "goldfish": (-80, "cá vàng nhảy khỏi bể, gọi cấp cứu thú y hết $80"),
    "auntie": (230, "đi ăn cỗ, được bà dì giới thiệu việc làm thêm $230"),
    "queue": (150, "xếp hàng hai tiếng không biết bán gì, hóa ra phát tiền, được $150"),
    "football": (-130, "cá độ đội nhà thắng, đội nhà thua 0-7, mất $130"),
    "marathon": (190, "chạy marathon lạc đường mà vẫn về nhất vì đi tắt, thưởng $190"),
    "update": (-160, "bấm \"cập nhật\" lúc nộp bài, máy chạy 3 tiếng, đền deadline $160"),
    "ai": (240, "nhờ AI viết đơn xin tăng lương, sếp đọc xong khóc và duyệt $240"),
    "exam": (160, "đi thi đoán bừa cả bài, trúng hết, được thưởng $160"),
    "teacher": (-100, "bị cô giáo gọi phụ huynh, phải mời cả nhà đi ăn chuộc lỗi $100"),
    "dentist": (-200, "nhổ một cái răng khôn, nha sĩ nhổ luôn $200"),
    "jam": (-120, "kẹt xe ba tiếng, gọi đồ ăn giao tới tận xe hết $120"),
    "cook": (180, "nấu ăn cháy khét, quay video \"món mới\" lại được nhãn hàng trả $180"),
    "fashion": (-170, "mua áo hàng hiệu, về nhà thấy chữ in sai chính tả, mất $170"),
    "travel": (-210, "đặt khách sạn \"view biển\", tới nơi thấy biển quảng cáo, mất $210"),
    "office": (200, "lỡ bấm \"trả lời tất cả\", cả công ty khen ý tưởng hay, thưởng $200"),
    "science": (150, "trồng cây bằng nhạc bolero, cây lớn nhanh, bán được $150"),
    "pet": (-140, "chó cưng ăn mất dép, cái dép giá $140"),
    "rain": (110, "trời mưa bán áo mưa trước cổng trường, lời $110"),
    "stock": (-230, "nghe hội nhóm bảo cổ phiếu \"chắc chắn lên\", nó chắc chắn xuống, mất $230"),
}

EVENTS = {
    "hole": "Hố đen", "thief": "Trộm", "swap": "Tráo chỗ", "freeze": "Đóng băng", "meteor": "Thiên thạch",
    "back": "Đi lùi", "landswap": "Tráo đất", "rich": "Thuế nhà giàu", "revolution": "Cách mạng",
    "casino": "Sòng bài", "tunnel": "Đường hầm", "police": "Cảnh sát", "wallet": "Đổi ví", "fiesta": "Tiệc nhà",
}

# Tình huống đầu mỗi vòng, tác động cả bàn: khóa -> (hình, tên, lời giải thích, có kéo dài cả vòng không)
TWISTS = {
    "speed": ("boost", "Cơn sốt tốc độ", "Cả vòng này ai cũng đi gấp đôi số ô", True),
    "reverse": ("back", "Thế giới ngược", "Cả vòng này ai cũng đi lùi", True),
    "boom": ("rich", "Sốt đất", "Cả vòng này tiền thuê nhân đôi", True),
    "strike": ("revolution", "Đình công thuê", "Cả vòng này không ai phải trả tiền thuê", True),
    "chase": ("thief", "Truy nã", "Cả bàn đuổi theo người giàu nhất, đi ngang qua là cướp $700", True),
    "storm": ("hole", "Bão cuốn", "Tất cả bị thổi bay tới ô ngẫu nhiên, kể cả khác đảo", False),
    "quake": ("meteor", "Động đất", "Mỗi người hỏng một ô đất: sập một căn nhà, chưa có nhà thì mất đất", False),
    "stock": ("tax", "Chứng khoán điên loạn", "Tiền mặt của từng người tăng hoặc giảm bất ngờ", False),
    "bags": ("gift", "Lộn túi đồ", "Túi đồ của mỗi người chuyển sang người kế bên", False),
    "butler": ("ghost", "Quản gia ma gõ cửa", "Hồn ma quản gia bưng khay đồ tới, mỗi người một món, túi đầy thì nhận $100", False),
    "karma": ("salary", "Luật hoa quả", "Người nhiều tiền mặt nhất phải khao mỗi người $150", False),
    "mines": ("mine", "Bãi mìn", "10 quả mìn vừa rải khắp bàn, đạp trúng mất $400 trở lên", False),
    "party": ("party", "Tiệc khu phố", "Cả vòng này đi đâu cũng đụng mặt nhau, đứng xa cũng chạy lại hóng chuyện", True),
    "customs": ("tax", "Hải quan nổi nóng", "Cả vòng này thuế nhập cảnh gấp 5", True),
    "jobswap": ("job", "Đi nhầm chỗ làm", "Nghề và lương của mỗi người chuyển sang người kế bên", False),
    "wallets": ("bag", "Cầm nhầm ví", "Hai người vừa cầm nhầm ví của nhau, và không ai chịu trả", False),
    "chairs": ("headset", "Ghế âm nhạc", "Nhạc dừng! Mỗi người nhảy vào chỗ của người kế bên", False),
    "sneeze": ("toilet", "Hắt xì dây chuyền", "Một người hắt xì, cả bàn văng mỗi người một hướng", False),
    "builders": ("hut", "Thợ xây nhầm địa chỉ", "Mỗi người có đất tự nhiên được thêm một căn nhà", False),
    "deeds": ("landswap", "Sổ đỏ bay tứ tung", "Gió thổi bay hết sổ đỏ, nhặt được tờ nào thì đất đó là của mình", False),
    "gossip": ("headset", "Loa phường bóc phốt", "Loa phường vừa kể xấu một người", False),
    "bubble": ("hut", "Bong bóng nhà đất", "Đất của một đảo bỗng tăng giá gấp rưỡi", False),
    "crash": ("meteor", "Vỡ trận nhà đất", "Tin xấu lan ra, đất cả bàn rớt giá còn 60%", False),
    "rumor": ("headset", "Tin đồn thất thiệt", "Một nơi được đồn sắp có metro, một nơi bị đồn có ma", False),
    "coins": ("salary", "Mưa tiền", "Tiền rơi đầy đường, đi ngang là nhặt được $150 mỗi cọc", False),
    "peels": ("banana", "Xe chở chuối lật", "Vỏ chuối đầy bàn, dừng trúng là trượt thêm 2 tới 6 ô", False),
    "gather": ("magnet", "Nam châm khổng lồ", "Cả bàn bị hút về đứng chung một ô", False),
    "drunk": ("bottle", "Xúc xắc say xỉn", "Cả vòng này mỗi lần đổ có 50% đi giật lùi", True),
    "kaiju": ("duck", "Vịt khổng lồ dạo phố", "Con vịt to bằng tòa nhà vừa đi vừa dẫm", False),
    "ufo": ("ufo", "UFO bắt cóc", "Một người bị hút lên đĩa bay rồi trả về chỗ khác", False),
    "taxman": ("tax", "Thanh tra thuế", "Người nhiều tiền mặt nhất bị truy thu 20%, tiền vào rương kho báu", False),
    "robbers": ("thief", "Băng cướp xe máy", "Mỗi người bị giật 10% tiền mặt, cướp chạy rơi tiền khắp bàn", False),
    "zoo": ("back", "Sở thú sổng chuồng", "Thú chạy rầm rầm, cả bàn bị đẩy lùi 3 tới 8 ô", False),
    "itemrain": ("gift", "Mưa vật phẩm", "Ai cũng nhặt được hai món đồ", False),
    "flash": ("hut", "Giảm giá sốc", "Cả vòng này đất trống bán nửa giá", True),
    "tailwind": ("boost", "Gió thuận", "Cả vòng này mỗi lần đổ đi thêm 3 ô", True),
    "shuffle": ("landswap", "Bàn cờ đảo lộn", "Cả bản đồ bị xáo tung: đất, ô sự kiện, Cuộc đời đổi chỗ hết. Ai đứng đâu vẫn đứng đó, chủ đất vẫn giữ đất của mình", False),
    "karaoke": ("headset", "Karaoke cả xóm", "Ai cũng phải hát một bài. Điểm cao nhất được $300, điểm thấp nhất nộp $100 tiền loa vào rương", False),
    "tiktok": ("party", "Lên xu hướng", "Người nghèo nhất bỗng nổi tiếng: nhãn hàng tặng $200, mỗi người khác góp $50 xin chụp ảnh chung", False),
    "lixi": ("gift", "Ngân hàng phát lì xì nhầm", "Ai cũng nhận một phong bao, may thì dày, xui thì mỏng", False),
    "slowmo": ("ice", "Rùa bò", "Cả vòng này mỗi lần đổ chỉ đi một nửa số ô", True),
    "elevator": ("ladder", "Thang máy điên", "Thang máy hỏng nút, mỗi người bị đưa tới đầu một tầng khác", False),
    "bill": ("tax", "Hóa đơn điện tăng vọt", "Mỗi căn nhà tốn $60 tiền điện, tiền vào rương kho báu", False),
    "ghost": ("ghost", "Ma ám khu nhà giàu", "Ma về căn nhà đắt nhất của người giàu nhất. Nhà sập một tầng, cả bàn kéo tới xem ma được $100", False),
    "lotto": ("chance", "Xổ số khu phố", "Mỗi người góp $100, một người ôm hết kèm $500 của ban tổ chức", False),
    "dice3": ("chance", "Xúc xắc ba hột", "Cả vòng này ai đổ cũng có thêm một hột thứ ba", True),
    "mirror": ("swap", "Gương thần đảo ngược", "Cả vòng này dừng ở đất người khác thì chủ đất phải trả tiền thuê cho mình", True),
    "blackout": ("freeze", "Mất điện toàn thành", "Cả vòng này không ai mua đất hay xây nhà được", True),
    "commune": ("salary", "Chia đều cả làng", "Tiền mặt cả bàn gom lại rồi chia đều mỗi người một phần", False),
    "soulswap": ("halo", "Hoán đổi linh hồn", "Người giàu nhất và người nghèo nhất tỉnh dậy trong thân xác nhau: đổi tiền mặt và chỗ đứng", False),
    "giveaway": ("hut", "Bốc thăm tặng đất", "Mỗi người được tặng một ô đất trống ngẫu nhiên", False),
    "raid": ("gojail", "Càn quét bất ngờ", "Người giàu nhất bị mời về đồn uống trà, vào tù luôn", False),
    "wedding": ("heart", "Đám cưới cả làng", "Một người cưới, cả bàn mỗi người mừng $80", False),
    "fog": ("ghost", "Sương mù London", "Cả vòng này sương dày đặc, ai đi cũng lạc: thiếu 2 ô tới dư 4 ô", True),
    "wager": ("chance", "Ma cà rồng chơi chẵn lẻ", "Cả vòng này đổ ra tổng chẵn thì được $150, tổng lẻ thì nộp $100 vào rương", True),
    "jack": ("thief", "Siêu trộm London", "Bóng đen lấy của mỗi người một món đồ, rồi vứt hết vào túi của một người", False),
    "tea": ("crown", "Trà chiều hoàng gia", "Nửa bàn giàu hơn mời nửa bàn nghèo hơn uống trà, mỗi ly $200", False),
    "seance": ("ghost", "Gọi hồn tập thể", "Cả bàn nắm tay gọi hồn, mỗi người gặp một con ma, hên xui tùy số", False),
    "bigben": ("London", "Big Ben điểm 13 tiếng", "Đồng hồ chạy loạn, ai cũng bị đẩy tới 13 ô", False),
    "headless": ("tomb", "Kỵ sĩ không đầu", "Kỵ sĩ phi ngựa qua bàn, chém sập nhà của hai người nhiều đất nhất", False),
    "curse": ("Cairo", "Lời nguyền bảo tàng Anh", "Người giàu nhất lỡ sờ vào xác ướp: đất của họ rớt còn 70% giá, đất người nghèo nhất lên gấp rưỡi", False),
    "masquerade": ("wizard", "Vũ hội hóa trang", "Đeo nhầm mặt nạ! Tiền mặt và chỗ đứng của mỗi người chuyển sang người kế bên", False),
    "ghosttrain": ("station", "Chuyến tàu ma 23:59", "Tàu ma chở mỗi người tới một ga bất kỳ, kèm $100 tiền bồi thường", False),
    "lightning": ("meteor", "Sét đánh loạn xạ", "Sét đánh trúng tám ô đất, giá mỗi ô nhảy lên gấp đôi hoặc rớt một nửa", False),
    "poltergeist": ("hut", "Yêu tinh bê nhầm nhà", "Nửa đêm, yêu tinh bê nhà của người này đặt sang đất người khác", False),
    "race": ("bag", "Cuộc đua kho báu", "Cả bàn bị ném tới gần rương kho báu, rương có thêm $500. Ai tới trước thì lấy!", False),
    "coup": ("revolution", "Đảo chính hoàng gia", "Người giàu nhất và người nghèo nhất đổi cho nhau ô đất đắt nhất", False),
    "aura": ("crown", "Chấm điểm hào quang", "Trọng tài mạng chấm hào quang từng người: cộng thì được tiền, trừ thì mất tiền", False),
    "sixseven": ("chance", "Sáu bảy, sáu bảy!", "Cả vòng này ai đổ ra tổng 6 hoặc 7 thì cả bàn phải hô lên, người đó ẵm $670", True),
    "npc": ("pixel", "Chế độ NPC", "Cả vòng này ai cũng đơ như nhân vật phụ: đổ gì thì đổ, chỉ đi đúng 7 ô", True),
    "sigma": ("shades", "Sói cô độc", "Ai đứng một mình một đảo được $500. Ai đứng chung đảo với người khác thì mất $150 vào rương", False),
    "scam": ("bag", "Bạn đã trúng điện thoại xịn!", "Ai cũng bấm vào đường dẫn lạ. Một phần ba là trúng thật $700, còn lại bay $250 vào rương", False),
    "cat": ("hammer", "Mèo hất đồ trên bàn", "Con mèo nhìn thẳng vào mắt cả bàn rồi hất: mỗi người rơi một món đồ, tiền và vỏ chuối văng khắp nơi", False),
    "gacha": ("gift", "Quay gacha đi, sắp ra rồi", "Ai cũng nạp $200 quay một phát: được một món, hai món, hoặc nổ hũ $1500", False),
    "fomo": ("award", "Sợ lỡ cơ hội", "Ai cũng nhắm mắt mua đại một ô đất trống với nửa giá. Không đủ tiền thì đứng nhìn", False),
    "grass": ("go", "Ra ngoài chạm cỏ đi", "Cả bàn ngồi máy lâu quá, bị đá hết ra đảo rừng chạm cỏ, mỗi người được $100 tiền sức khỏe", False),
    "glitch": ("hole", "Lỗi 404: không tìm thấy chủ đất", "Máy chủ sở nhà đất sập, bốn ô đất bất kỳ mất chủ, nhà trên đó cũng bay màu", False),
    "copy": ("landswap", "Chép bài, nhớ sửa lại chút", "Túi đồ của ai cũng thành y hệt túi của người nhiều đồ nhất", False),
    "donate": ("heart", "Donate cho streamer", "Người nghèo nhất mở livestream, mỗi người còn lại donate $200 kèm lời nhắn", False),
    "uturn": ("back", "Đảo chiều!", "Mỗi người đưa ô đất đắt nhất của mình cho người kế bên", False),
    "plot": ("revolution", "Cú lật kèo cuối phim", "Thứ hạng tiền mặt lộn ngược: người nhiều nhất lấy ví người ít nhất, cứ thế đổi hết", False),
    "football": ("crown", "Giải bóng đá phường", "Cả bàn chia hai đội đá một trận: đội thắng mỗi người $150, đội thua góp $60 vào rương", False),
    # chỉ có ở bàn Trung Cổ, mỗi cái đánh vào một kiểu chơi
    "enclose": ("landswap", "Luật Rào đất", "Quốc hội cho rào hết ruộng chung: ô đất chưa có nhà đắt nhất của mỗi người bị lấy lại", False),
    "partition": ("viking", "Chia đất với người Viking", "Vua Alfred và vua Guthrum kẻ một đường ngang nước Anh. Ai có hai, ba ô cùng màu thì bộ gần xong nhất bị cắt một ô, đưa cho người ít đất nhất", False),
    "recoin": ("salary", "Đại đúc lại tiền", "Tiền cũ bị xén mòn nên hết giá trị: phần tiền mặt trên $5000 của mỗi người chỉ còn một nửa", False),
    "plague": ("tomb", "Cái Chết Đen", "Người gần có Gia đình hạnh phúc nhất mất một thứ: hôn nhân, một đứa con hoặc quán", False),
    "annul": ("heart", "Vua Henry VIII bỏ vợ", "Vua bỏ được thì dân cũng phải bỏ: một cuộc hôn nhân bị hủy, muốn có lại thì cưới lại", False),
    "changeling": ("station", "Trẻ em sơ tán khỏi London", "Tàu chở các bé về quê ở nhờ: con của mỗi người chạy sang nhà người kế bên", False),
    "draft": ("banner", "Bốc thăm đi dân quân", "Con nào cũng bốc trúng! Nộp $800 mỗi đứa để thuê người đi thay, không đủ tiền thì con đi lính luôn", False),
    "jungle": ("thief", "Thời Vô chủ", "Hai người giành một ngai, chẳng ai giữ luật. Cả vòng này chiếm đất người khác chỉ tốn một nửa giá thường", True),
    "breach": ("hammer", "Bốn mươi con heo thành Rochester", "Vua John đốt mỡ heo dưới chân tháp, tháp sập. Cả vòng này bộ đã đủ màu cũng bị chiếm được", True),
    "hastings": ("crown", "Trận Hastings", "Mỗi người đổ xúc xắc, ai cao nhất lên làm vua và lấy ô đất rẻ nhất của từng người khác", False),
    "waterloo": ("arms", "Trận Waterloo", "Hai người giàu nhất đấu một trận, ai thua thì giao ô đất đắt nhất", False),
    "monasteries": ("abbey", "Vua giải tán tu viện", "Người nhiều nhà nhất bị tháo hai căn, bán gạch đá chia cho mỗi người khác $300", False),
    "blitz": ("rocket", "Trận Blitz", "Còi báo động hú suốt đêm: năm căn nhà bất kỳ trên bàn bị sập", False),
    "luddite": ("hammer", "Thợ dệt đập máy", "Phe Luddite đập máy ban đêm: Kent và Thames mất chủ", False),
    "magna": ("award", "Đại Hiến chương", "Vua cũng phải theo luật: người giàu nhất nộp $600 cho mỗi người khác", False),
    "danegeld": ("viking", "Cống nạp cho người Viking", "Trả tiền để họ khỏi đánh: mỗi ô đất đang giữ tốn $100, tiền vào Kho báu vua John", False),
    "ration": ("cheese", "Tem phiếu thời chiến", "Mỗi người chỉ được giữ một món đồ, món nào nộp lại thì được $100", False),
    "beeching": ("station", "Nhát rìu Beeching", "Tuyến nào lỗ thì đóng cửa: mọi bến xe ngựa trên bàn mất chủ", False),
    "trainrob": ("thief", "Đại cướp tàu hỏa", "Chủ bến xe mất $400 cho mỗi bến, một người nhặt được cả bao tiền", False),
    "abdicate": ("heart", "Vua Edward bỏ ngai vì tình", "Người giàu nhất còn độc thân được cưới ngay, nhưng phải bỏ lại ô đất đắt nhất", False),
    "beerflood": ("bottle", "Lũ bia London", "Thùng bia khổng lồ vỡ, bia tràn ngập phố: mỗi người tốn $200 dọn nhà, tiền vào Kho báu vua John, mọi quán đang mở phải đóng cửa", False),
    "stink": ("toilet", "Mùa hè Đại Hôi thối", "Sông Thames bốc mùi, Quốc hội cũng bịt mũi. Cả dãy đất cùng cạnh bàn với ô Thames rớt còn nửa giá", False),
    "calendar": ("clock", "Lịch mất 11 ngày", "Đi ngủ ngày 2, thức dậy đã là ngày 14: ai cũng bị đẩy tới 11 ô", False),
    "puritan": ("santa", "Quốc hội cấm Giáng sinh", "Cấm vui chơi, cấm quà cáp. Cả vòng này không ai được dùng đồ", True),
    "polltax": ("tax", "Thuế thân", "Giàu nghèo gì cũng nộp $500 vào Kho báu vua John, ai không đủ thì vào ngục", False),
}
CASTLE_ONLY = {"enclose", "partition", "recoin", "plague", "annul", "changeling", "draft", "jungle", "breach",
               "hastings", "waterloo", "monasteries", "blitz", "luddite", "magna", "danegeld", "ration", "beeching", "trainrob", "abdicate", "beerflood", "stink", "calendar", "puritan", "polltax"}
GOSSIP = [
    "ba năm chưa giặt rèm", "nói \"tới nơi rồi\" khi còn đang nằm trên giường", "lấy dép đẹp nhất lúc tan tiệc", "hát karaoke chỉ giữ mic chứ không hát",
    "ăn vụng rồi đổ cho con mèo", "nhắn \"haha\" mà mặt không hề cười", "mượn bút từ hồi lớp 6 tới giờ", "chia tiền ăn thì tự nhiên đau bụng",
    "đi tập thể dục chỉ để chụp hình", "có ba cái áo mưa, cái nào cũng của người khác",
    "đặt báo thức 7 cái, tắt cả 7", "xem phim kinh dị phải bật đèn và mở cửa", "giả vờ nghe máy để khỏi chào người quen",
    "đi chợ mua hành về quên mua thịt", "bấm thang máy liên tục cho nó nhanh", "đọc hết bình luận rồi mới đọc bài",
    "xem bóng đá thì chửi trọng tài, đá bóng thì đứng ngoài", "mua máy chạy bộ để phơi đồ", "học tiếng Anh 5 năm vẫn dừng ở bài My family",
    "đặt mật khẩu là 123456 rồi quên", "đi du lịch chỉ để ngủ khách sạn", "nấu mì gói mà vẫn khét",
    "đội mũ bảo hiểm nhưng quên cài quai", "nói \"em ăn gì cũng được\" rồi chê hết", "nhắn \"đang tới\" khi chưa tắm", "trồng xương rồng mà cây vẫn chết",
]
# Sự kiện riêng của từng đảo, chỉ ảnh hưởng người đang đứng trên đảo: như trên, thêm tầng của đảo
ISLES = {
    "monkeys": ("thief", "Khỉ cướp đồ", "Ai đang ở đảo rừng bị khỉ giật một món đồ, túi trống thì mất $150", False, 0),
    "fruit": ("sprout", "Mùa trái chín", "Ai đang ở đảo rừng hái trái cây bán được $250", False, 0),
    "wave": ("sailboat", "Sóng thần", "Ai đang ở đảo biển bị cuốn trôi về đảo rừng", False, 1),
    "chest": ("bag", "Kho báu dạt bờ", "Rương kho báu trôi vào đảo biển và có thêm $500", False, 1),
    "blizzard": ("snowman", "Bão tuyết", "Ai đang ở đảo tuyết bị vùi trong tuyết, mất lượt sau", False, 2),
    "aurora": ("crystal", "Cực quang", "Ai đang ở đảo tuyết được một điều ước: một món đồ và $200", False, 2),
}
OPENING = ["butler", "stock", "bags", "jobswap", "gossip", "lotto", "coins", "peels", "wager"]  # tình huống vòng 1: chỉ loại nhẹ, chưa ai có đất và cả bàn còn đứng chung một chỗ
ISLE_CHANCE = 0.35  # đầu vòng, khả năng sự kiện của một đảo thế chỗ tình huống cả bàn
TWICE = 0, 0.15, 0.35  # khả năng một vòng có hai tình huống liền nhau, theo nhịp ván
# Nhịp ván: đầu ván êm đềm, giữa ván nóng dần, cuối ván hỗn loạn. Tình huống chia ba mức nhẹ, vừa, mạnh
MILD = {"aura", "sixseven", "npc", "scam", "gacha", "fomo", "copy", "donate", "cat", "wedding", "football", "karaoke", "tiktok", "lixi", "butler", "tea", "wager", "bags", "gossip", "lotto", "coins", "peels", "karma", "tailwind", "flash", "itemrain", "rumor", "party", "builders"}
WILD = {"glitch", "uturn", "plot", "headless", "curse", "masquerade", "coup", "poltergeist", "mirror", "commune", "soulswap", "ghost", "shuffle", "storm", "quake", "deeds", "gather", "kaiju", "robbers", "chase", "crash"}
TOSS = {"storm", "chairs", "sneeze", "elevator", "gather", "zoo", "ghosttrain", "bigben", "race", "grass", "chase", "masquerade", "wave", "calendar"}  # ném cả bàn sang chỗ khác
TOSS_GAP = 3  # đầu ván không có, sau đó cách nhau ít nhất chừng này vòng để ai cũng còn biết mình đang ở đâu
HEAT = [  # (tên, tới đâu của ván thì sang mức sau, mức tình huống được rút, cọc tiền và vỏ chuối mỗi vòng, độ biến động giá, khả năng sự kiện đảo)
    ("Êm đềm", 0.3, ("mild",), 1, 0.5, ISLE_CHANCE),
    ("Nóng dần", 0.7, ("mild", "mid"), 2, 1.0, ISLE_CHANCE),
    ("Hỗn loạn", 2, ("mid", "wild"), 4, 1.6, 0.15),
]
strength = lambda key: "mild" if key in MILD else "wild" if key in WILD else "mid"
BOUNTY = 700

PLACES = [
    "Paris", "London", "Rome", "Venice", "Madrid", "Barcelona", "Lisbon", "Berlin", "Vienna", "Prague",
    "Amsterdam", "Athens", "Istanbul", "Moscow", "Stockholm", "Oslo", "Zurich", "Dublin", "Cairo", "Marrakesh",
    "Cape Town", "Nairobi", "Dubai", "Mumbai", "Bangkok", "Singapore", "Bali", "Hong Kong", "Seoul", "Tokyo",
    "Kyoto", "Sydney", "Auckland", "Hawaii", "New York", "Las Vegas", "Toronto", "Mexico City", "Havana", "Rio",
    "Brussels", "Budapest", "Warsaw", "Copenhagen", "Edinburgh", "Naples", "Reykjavik", "Casablanca",
    "Delhi", "Kathmandu", "Taipei", "Shanghai", "Lima", "Chicago", "Miami", "Santiago",
]


CASTLE = [  # đất của bàn Trung Cổ theo mười bộ màu, bộ nào cũng ba ô: ((tên, giá), ...), từ ngoài đồng vào tới hoàng gia
    (("Suffolk", 120), ("Somerset", 120), ("Dorset", 160)), (("Sherwood", 200), ("Newcastle", 200), ("Nottingham", 240)),
    (("Bath", 280), ("Birmingham", 280), ("Yorkshire", 320)), (("Sheffield", 360), ("Glastonbury", 360), ("Manchester", 400)),
    (("Scarborough", 440), ("Norfolk", 440), ("Lincoln", 480)), (("Canterbury", 520), ("Whitby", 520), ("Cambridge", 560)),
    (("Durham", 600), ("Hastings", 600), ("Winchester", 640)), (("Grimsby", 680), ("Dover", 680), ("Cornwall", 720)),
    (("Stratford", 760), ("Greenwich", 760), ("Hampton", 800)), (("Tower Hill", 880), ("Westminster", 880), ("Windsor", 1000)),
]
SIDE = 13  # một cạnh bàn Trung Cổ, tính cả một góc; ngục tối ở góc thứ hai
HOTEL, HOUSE_COST = 5, 100  # bốn căn nhà rồi tới khách sạn; giá một căn ở cạnh đầu, mỗi cạnh sau đắt thêm chừng này
CASTLE_RENT = [0.15, 0.7, 2, 4.8, 6.3, 7.8]  # tiền thuê so với giá đất: đất trống, một tới bốn căn nhà, khách sạn; đất trống mà đủ bộ thì gấp đôi
CASTLE_RISE = 0.05  # mỗi vòng mọi tiền thuê ở bàn Trung Cổ tăng thêm chừng này phần so với vòng đầu, để về sau dễ phá sản hơn
CASTLE_LATE = 30  # bàn Trung Cổ từ vòng này hết cứu trợ, hết hồi sinh: vỡ nợ là bị loại hẳn
COACH, COACH_RENT = 400, 75  # bến xe ngựa: giá mua; tiền thuê khi chủ có một bến, thêm mỗi bến lại gấp đôi
WORKS, WORKS_RENT = 300, (12, 30)  # Kent và Thames, cối xay và máng nước: giá mua; tiền thuê gấp mấy lần xúc xắc khi chủ có một, có cả hai
ERA_FROM, ERA_LEN, ERA_MAX = 5, 8, 4  # bàn Trung Cổ từ vòng này, cứ chừng này vòng lại đổi một thời loạn, trước đó chỉ có chuyện nhẹ; qua chừng này thời thì Loạn luật tới hết ván cho mau xong
# Mỗi thời loạn đánh vào một kiểu chơi và chỉ rút tình huống của nó, thứ tự mỗi ván một khác nên không kế hoạch nào dùng được cả ván: hình, tên, lời dặn, tình huống
STEAM, WITCH_FINE, ROSE_GAP, ROSE_BET = 0.15, 0.25, 2, 200  # thời căng: tiền thuê cộng thêm mỗi vòng; phần tiền mặt người bị tố là phù thủy mất cuối vòng; mấy vòng chọn hoa một lần, cược bao nhiêu (nhân hệ số life_k)
TENSE = ("steam", "witch", "pirates", "roses")
ERAS = {
    "war": ("arms", "Nội chiến", "Đất đai không còn an toàn, kể cả bộ đã đủ màu", ("deeds", "uturn", "coup", "enclose", "partition", "hastings", "waterloo")),
    "fire": ("meteor", "Lửa và gạch vụn", "Nhà cửa dễ sập, xây nhiều thì mất nhiều", ("glitch", "quake", "kaiju", "headless", "ghost", "bill", "curse", "lightning", "monasteries", "blitz", "luddite")),
    "broke": ("tax", "Quốc khố cạn", "Vua, cướp và người hát rong đều nhắm vào ví. Ôm tiền mặt là dại", ("taxman", "stock", "wallets", "commune", "soulswap", "plot", "masquerade", "robbers", "recoin", "magna", "danegeld", "ration", "beeching", "trainrob")),
    "plague": ("tomb", "Dịch hạch", "Hôn nhân, con cái và quán xá đều khó giữ", ("plague", "annul", "changeling", "draft", "crash", "abdicate", "beerflood", "stink")),
    "lost": ("back", "Lạc đường", "Đổ xúc xắc xong chưa chắc tới được chỗ muốn tới", ("reverse", "drunk", "slowmo", "fog", "npc", "storm", "gather", "chase", "zoo", "calendar", "speed", "chairs", "mines")),
    # bốn thời căng: ngoài tình huống còn có luật riêng chạy suốt cả thời, nên tình huống mượn của các thời khác
    "steam": ("station", "Cách mạng công nghiệp", f"Từ năm 1760, máy hơi nước chạy là giá nhảy. Mỗi vòng của thời này tiền thuê cộng thêm {STEAM:.0%}, dồn tới vòng cuối", ("luddite", "beeching", "trainrob", "stink", "beerflood", "stock", "speed", "lightning", "recoin", "strike", "gather")),
    "witch": ("cauldron", "Săn phù thủy", f"Năm 1645, một người bị tố là phù thủy. Người đang đi mà đi ngang hoặc dừng gần ai thì lời tố chuyển qua lại giữa hai người. Hết vòng ai còn bị tố thì mất {WITCH_FINE:.0%} tiền mặt vào Kho báu vua John", ("ghost", "curse", "fog", "drunk", "changeling", "soulswap", "storm", "annul", "plot", "monasteries")),
    "pirates": ("arms", "Cướp biển của Nữ hoàng", f"Từ năm 1577, Nữ hoàng cấp phép cướp người giàu nhất. Đi ngang hoặc dừng gần người đó là cướp {STEAL:.0%} tiền mặt, dừng ở đất của họ chỉ trả nửa tiền thuê", ("robbers", "taxman", "masquerade", "wallets", "mines", "chase", "ration", "danegeld", "raid", "commune")),
    "roses": ("rose", "Vườn Hồng Phản Bội", f"Từ năm 1455, hai nhà tranh ngai vàng dưới cờ hoa hồng đỏ và hoa hồng trắng, quý tộc đổi phe như thay áo. Cứ {ROSE_GAP} vòng, cả bàn cùng giấu tay chọn một đóa. Phe ít người hơn ăn tiền cược của phe đông", ("deeds", "enclose", "partition", "hastings", "jungle", "breach", "polltax", "masquerade", "strike", "gather")),
    "lawless": ("thief", "Loạn luật", "Luật trả thuê và chiếm đất đổi từng vòng", ("boom", "strike", "mirror", "blackout", "jungle", "breach", "raid", "puritan", "polltax")),
}
HEROES = 5  # số vai để chọn ở bàn Trung Cổ, phải nhiều hơn số người chơi tối đa
KIDS_WIN, CASTLE_SAVINGS = 2, 10000  # Gia đình hạnh phúc: số con và tiền mặt phải có
TALE = 0.6  # Trung Cổ: ô Số phận không ra lá tiến (xem FATE_PUSH) thì khả năng này rút một lá Cuộc đời bất kỳ, còn lại là chuyện thường
GAINS = {"match", "foundling", "twins", "pub", "elope", "nanny", "takeover", "widow"}  # lá đưa thẳng tới mốc kết hôn, con hoặc quán
# Bộ bài Cuộc đời, lá nào cũng làm đổi tiến độ Gia đình hạnh phúc. Hình, tên, lời; {a} là người rút, {b} là người bị nhắm tới, {s} và {t} là bạn đời của họ. Có thêm chữ thứ tư là lá cho chọn, đó là chữ trên nút; chữ thứ năm là nút từ chối, khi từ chối cũng có cái giá
LIFE_DECK = {
    # tiến
    "match": ("heart", "Bà mối mát tay", "{a} được bà mối dắt thẳng tới nhà thờ cưới {s}, cả bàn mừng ${n}"),
    "foundling": ("pacifier", "Cái nôi trước cửa", "{a} mở cửa thấy một em bé, nhận nuôi luôn"),
    "twins": ("pacifier", "Sinh đôi!", "{a} đón một lúc hai bé"),
    "pub": ("tavern", "Chìa khóa quán rượu", "{a} được ông cậu để lại quán rượu, mỗi vòng lời ${n}"),
    "mason": ("hammer", "Thợ nhà thờ ghé giúp", "{a} được xây miễn phí {n} tầng ở {place}"),
    "hoard": ("bag", "Hũ bạc sau vườn", "{a} đào được ${n}, bằng một phần tư số còn thiếu tới $10000"),
    # lùi
    "kin": ("chapel", "Hóa ra là họ hàng", "Cha xứ tra gia phả, hôn nhân của {a} với {s} bị hủy"),
    "school": ("shelves", "Con lớn đi xa", "Một đứa con của {a} theo tàu buôn, không ở nhà nữa"),
    "rats": ("cheese", "Chuột trong bếp", "Khách chạy hết, quán của {a} đóng cửa"),
    "beam": ("log", "Mọt ăn xà nhà", "{a} mất một tầng ở {place}"),
    "debt": ("tax", "Nợ của ông nội", "Chủ nợ cầm giấy từ ba đời trước tới, {a} trả ${n}"),
    # giành của người khác
    "elope": ("coach", "Trốn tới Gretna Green", "{s} bỏ {b}, trốn theo {a} rồi cưới luôn ở Gretna Green"),
    "nanny": ("pacifier", "Nhà bên có bánh ngon", "Một đứa con của {b} dọn sang ở với {a}"),
    "takeover": ("swap", "Ván bài đêm khuya", "{b} thua bài, giao quán cho {a}"),
    "inspector": ("hut", "Quan khám nhà", "{a} mách quan, {b} phải dỡ một tầng ở {place}"),
    "chest": ("thief", "Nhầm chìa khóa két", "{a} mở nhầm két của {b}, lấy ${n}"),
    "register": ("abbey", "Ghi nhầm sổ nhà thờ", "{a} và {b} bị ghi lộn tên: đổi cho nhau bạn đời, con cái và quán"),
    "rumor": ("party", "Lời đồn ác ý", "{a} kể xấu {b} giữa chợ: {b} {n}"),
    # chọn một mốc hay chọn tiền
    "sellpub": ("tavern", "Có người hỏi mua quán", "Bán quán lấy ${n}. Quán đóng cửa thì mất mốc quán", "Bán quán"),
    "indenture": ("cap", "Gửi con đi học việc?", "Một đứa con dọn sang nhà thợ cả, bạn nhận ${n}", "Gửi đi"),
    "widow": ("heart", "Cưới người đã có con?", "Vừa có bạn đời, vừa có thêm một đứa con", "Cưới"),
    # chuyện buồn
    "fever": ("tomb", "Đêm sốt phát ban", "Cơn sốt đi qua phố, tới sáng nhà {a} vắng đi một tiếng cười. {a} mất một đứa con"),
    "mother": ("cottage", "Người mẹ ruột trở lại", "Người phụ nữ ngoài cửa nhận ra vết bớt của đứa bé. {a} gói áo ấm cho con, đứng nhìn theo tới khi xe khuất hẳn"),
    "debtors": ("jail", "Ngục Con Nợ", "Năm 1824, {a} vào ngục vì một món nợ nhỏ. Đứa con phải dán nhãn xi đánh giày kiếm sống, không về nhà nữa"),
    "evac": ("station", "Chuyến tàu sơ tán", "Năm 1939, {a} đeo thẻ tên cho con rồi tiễn lên tàu về quê lánh bom. {n} vòng nữa con mới về"),
    "sea": ("ship", "Con tàu không về", "Hải đội báo tàu đã chìm. {s} không về nữa, {a} nhận ${n} tiền tử tuất"),
    "letter": ("shelves", "Lá thư trên bàn ăn", "{s} để lại chiếc nhẫn và một lá thư, mang theo ${n}. {a} đọc tới dòng thứ ba thì gấp lại"),
    "forget": ("abbey", "Người không nhớ tên", "{s} nhìn {a} và hỏi đây là ai. Các xơ đón {s} về tu viện chăm sóc, chủ nhật nào {a} cũng tới thăm"),
    "somme": ("rose", "Điện báo từ sông Somme", "Năm 1916, điện báo ghi {s} mất tích. {a} vẫn thắp đèn trước hiên, biết đâu {n} vòng nữa có người gõ cửa"),
    "pudding": ("meteor", "Lửa ở ngõ Pudding", "Năm 1666, lửa lan từ một lò bánh. Quán của {a} cháy rụi, chạy được ra ngoài thì mất thêm ${n}"),
    "eloped": ("coach", "Hai căn nhà cùng vắng", "{s} của {a} và {t} của {b} bỏ đi cùng nhau trong một đêm, chỉ để lại hai chiếc nhẫn"),
    # buồn mà phải chọn
    "doctor": ("potions", "Con sốt giữa đêm", "Đứa con út của bạn sốt mê man. Mời thầy thuốc thì con qua khỏi. Chờ trời sáng thì chỉ còn một nửa hy vọng", "Mời thầy thuốc", "Chờ trời sáng"),
    "ransom": ("ship", "Thư đòi chuộc từ Barbary", "Cướp biển Barbary bắt {s} giữa đường ra khơi. Không nộp tiền chuộc thì không còn gặp lại", "Nộp tiền chuộc", "Không nộp"),
    # số phận nhà {a} nằm trong tay {b}
    "physic": ("potions", "Gõ cửa lúc nửa đêm", "Con của {a} sốt nặng, cả phố chỉ nhà {b} còn thuốc. {b} đưa thuốc thì tốn ${n}, 3 vòng nữa {a} trả gấp đôi. {b} đóng cửa thì đứa bé không qua khỏi", "Đưa thuốc", "Đóng cửa"),
    "romeo": ("heart", "Hai nhà không nhìn mặt nhau", "Con của {a} thương con của {b}. {b} gật đầu thì mỗi nhà nhận ${n} tiền mừng. {b} lắc đầu thì con của {a} bỏ nhà đi, không ngoảnh lại", "Gật đầu", "Lắc đầu"),
    "solomon": ("pacifier", "Đứa trẻ hai nhà cùng nhận", "{a} tin đứa bé nhà {b} là con thất lạc của mình. {b} trả con thì được nhà thờ thưởng ${n}. {b} giữ lại thì {a} ra về một mình", "Trả con", "Giữ lại"),
    "lifeboat": ("sailboat", "Chỗ cuối cùng trên thuyền", "Năm 1912, tàu Titanic đang chìm, thuyền cứu sinh còn đúng một chỗ: {s} của {a} hoặc {t} của {b}. {b} nhường thì mất {t} nhưng được vinh danh ${n}, không nhường thì {a} mất {s}", "Nhường chỗ", "Giữ chỗ"),
}
SORROWS = {"fever", "mother", "debtors", "evac", "sea", "letter", "forget", "somme", "pudding", "eloped", "doctor", "ransom", "physic", "romeo", "lifeboat"}  # tin buồn, còn tới qua ô Cáo thị
GRIEF = 0.5  # khả năng ô Cáo thị mang tin buồn tới người đã có gia đình hoặc quán
PLEAS = {"physic", "romeo", "solomon", "lifeboat"}  # lá do người bị nhắm tới quyết định
FATE_SUM = {"sellpub": 800, "indenture": 800, "widow": 200, "doctor": 250, "ransom": 300, "physic": 200, "romeo": 200, "solomon": 700, "lifeboat": 700}  # tiền trên các lá cho chọn, nhân hệ số life_k
AWAY = {"evac": 3, "somme": 4, "physic": 3}  # bao nhiêu vòng nữa thì chuyện này có hồi kết
# Mật lệnh: việc riêng của từng người, chỉ người đó biết. Hình, nội dung, số lần phải làm, thưởng (nhân hệ số life_k); {b} là người bị nhắm tới, {t} là ô đất
QUESTS = {
    # tự tay làm với một người
    "rentfrom": ("salary", "Thu tiền thuê của {b} 2 lần", 2, 250),
    "payto": ("heart", "Trả tiền thuê cho {b} 2 lần", 2, 250),
    "hit": ("punch", "Dùng vật phẩm đánh trúng {b} 2 lần", 2, 250),
    "seize": ("banner", "Chiếm một ô đất của {b}", 1, 300),
    "beat": ("arena", "Xếp trên {b} trong 2 mini game", 2, 200),
    "meet": ("party", "Chạm mặt {b} trên đường 2 lần", 2, 250),
    "above": ("bag", "Nhiều tiền mặt hơn {b} lúc hết vòng, 4 lần", 4, 200),
    "block": ("chain", "Giữ mảnh đất cuối mà {b} đang thiếu lúc hết vòng, 2 lần", 2, 350),
    # chỉ cần xảy ra, ai gây ra cũng được
    "broke": ("tax", "{b} vỡ nợ", 1, 450),
    "cell": ("jail", "{b} vào ngục", 1, 250),
    "mate": ("tomb", "{b} mất bạn đời", 1, 350),
    "kid": ("pacifier", "{b} mất một đứa con", 1, 350),
    "pub": ("kegs", "{b} mất quán", 1, 300),
    "land": ("hut", "{b} mất một ô đất", 1, 250),
    "wall": ("hammer", "Nhà của {b} sập một tầng", 1, 250),
    # đất
    "visit": ("tower", "Dừng chân ở {t}", 1, 250),
    "own": ("castle", "{t} thuộc về bạn", 1, 300),
    "hold": ("rampart", "Giữ {t} qua 5 lần hết vòng", 5, 250),
    "build": ("cottage", "Xây 3 tầng nhà", 3, 200),
    "refuse": ("back", "Từ chối mua đất trống 2 lần", 2, 200),
    # việc lạ đời, để không ai chắc ai đang vụng về thật
    "chest": ("bag", "Nhặt được rương kho báu", 1, 250),
    "jailed": ("jail", "Tự mình vào ngục", 1, 250),
    "double": ("chance", "Đổ đôi 2 lần", 2, 200),
    "win": ("crown", "Về nhất một mini game", 1, 200),
    "last": ("tomato", "Về bét một mini game", 1, 200),
    "poorest": ("cheese", "Ít tiền mặt nhất bàn lúc hết vòng, 2 lần", 2, 250),
    "richest": ("crown", "Nhiều tiền mặt nhất bàn lúc hết vòng, 3 lần", 3, 200),
    "framed": ("cauldron", "Bị người khác tố giác sai", 1, 350),
    "snitch": ("watch", "Tố giác đúng một người", 1, 300),
}
LOSSES = ("mate", "kid", "pub", "land", "wall", "broke", "cell")  # thứ tự khớp với Game.state_of
QUEST_LIFE, HINTS, FRAME_FINE = 8, 5, 100  # sau chừng này vòng chưa xong thì đổi việc khác; số dòng nghi vấn cả bàn thấy, đúng một dòng là thật; tố sai thì đền chừng này (nhân hệ số life_k)
FATE_PUSH, FATE_SURE = 0.5, 25  # khả năng ô Số phận ra lá tiến tới mốc gia đình còn thiếu; từ vòng này thì luôn ra để ván tự về đích
CASTLE_GO, BAIL, JAIL_TURNS, CASTLE_LAST = 500, 100, 3, 2  # tiền qua Cổng thành; phí ra ngục; đổ hụt chừng này lượt thì được thả; giá hỏi mua mảnh cuối so với giá trị đất
BAGGY = {"bags", "butler", "itemrain", "jack", "cat", "gacha", "copy", "ration", "puritan"}  # tình huống xoay quanh túi đồ, ván không có đồ thì bỏ
NOT_CASTLE = {"elevator", "bubble", "sigma", "grass", "ghosttrain", "customs", "shuffle"}  # tình huống nói về đảo, tầng, ga, thuế nhập cảnh; xáo bàn thì hỏng cách xếp cổ điển


NEAR = [(a, b, 2 if abs(a) + abs(b) == 1 else 5) for a in range(-2, 3) for b in range(-2, 3) if (a, b) > (0, 0)]  # nửa số ô quanh một ô (nửa kia là cặp ngược lại) và khoảng cách tối thiểu dọc đường; sát cạnh thì phải là ô kế tiếp


def roomy(path, at):
    """Đường thoáng: quanh mỗi ô (bán kính 2) chỉ có chính đoạn đường nối liền với nó. at: ô lưới -> thứ tự trên đường."""
    n = len(path)
    for k, (x, y) in enumerate(path):
        for a, b, least in NEAR:
            j = at.get((x + a, y + b))
            if j is not None and least <= abs(j - k) <= n - least:
                return False
    return True


def make_loop(n, rng):
    """Đường khép kín n ô trên lưới, uốn lượn, các nhánh cách nhau ít nhất hai ô: kéo dần từng đoạn thẳng của một hình vuông ra ngoài hoặc vào trong."""
    best = None
    for _ in range(8):
        path = [(0, 0), (1, 0), (2, 0), (3, 0), (3, 1), (3, 2), (3, 3), (2, 3), (1, 3), (0, 3), (0, 2), (0, 1)]
        for _ in range(3000):
            if len(path) == n:
                break
            k, size = rng.randrange(len(path)), rng.randint(4, 6)
            path = path[k:] + path[:k]
            run = path[:size]
            (ax, ay), (bx, by) = run[0], run[-1]
            if abs(ax - bx) + abs(ay - by) != size - 1 or (ax != bx and ay != by):
                continue  # đoạn này không thẳng
            dx, dy = rng.choice([(0, 1), (0, -1)] if ay == by else [(1, 0), (-1, 0)])
            new = [run[0]] + [(x + dx, y + dy) for x, y in run] + path[size - 1:]
            at = {c: k for k, c in enumerate(new)}
            if len(at) == len(new) and roomy(new, at):
                path = new
        if len(path) == n:
            area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(path, path[1:] + path[:1]))
            if best is None or abs(area) < abs(best[0]):
                best = area, path  # ôm ít diện tích nhất = ngoằn ngoèo nhất
    area, path = best
    if area < 0:
        path = path[::-1]  # luôn đi theo chiều kim đồng hồ
    if max(x for x, _ in path) - min(x for x, _ in path) < max(y for _, y in path) - min(y for _, y in path):
        path = [(-y, x) for x, y in path]  # xoay cho nằm ngang
    return path


def make_layout(rng):
    """Vị trí (x, z) của mọi ô: ba vòng trải từ trái sang phải, lùi dần ra sau."""
    spots, prev = [], []
    for _, n in RINGS:
        loop = make_loop(n, rng)
        if prev:
            up = min(z for _, z in prev) - min(z for _, z in loop) - 2
            loop = [(x, z + up) for x, z in loop]
            shift = min(x for x, _ in prev) - min(x for x, _ in loop)
            while any(abs(x + shift - a) < 5 and abs(z - b) < 5 for x, z in loop for a, b in spots):
                shift += 1
            loop = [(x + shift, z) for x, z in loop]
        spots += loop
        prev = loop
    return spots


def make_links(spots, taken, rng):
    """Chọn ô đặt cáp treo và cầu trượt: {ô: ô tới}. Ưu tiên hai ô gần nhau ở hai vòng kề, ít vắt qua ô khác và không cắt chéo nhau."""
    links, used, lines = {}, set(), []
    side = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    cross = lambda p, q, r, s: side(p, q, r) * side(p, q, s) <= 0 and side(r, s, p) * side(r, s, q) <= 0

    def cost(pair):
        (x, z), (u, v) = p, q = spots[pair[0]], spots[pair[1]]
        size = ((u - x) ** 2 + (v - z) ** 2) ** 0.5
        over = sum(abs(side(p, q, c)) < 0.9 * size and 0 < (c[0] - x) * (u - x) + (c[1] - z) * (v - z) < size ** 2 for c in spots)
        return size + 3 * over

    for low, (ups, downs) in enumerate(LINKS):
        (a, n), (b, m) = RINGS[low], RINGS[low + 1]
        pairs = [(i, j) for i in range(a, a + n) for j in range(b, b + m)]
        pairs.sort(key=lambda p: abs(spots[p[0]][0] - spots[p[1]][0]) + abs(spots[p[0]][1] - spots[p[1]][1]) + 3 * rng.random())
        kinds = rng.sample([True] * ups + [False] * downs, ups + downs)
        for i, j in sorted(pairs[:600], key=cost):
            if not kinds:
                break
            start = i if kinds[-1] else j
            if i in taken or j in taken or used & {i - 1, i, i + 1, j - 1, j, j + 1} or any(cross(spots[i], spots[j], *line) for line in lines):
                continue
            links[start] = j if kinds.pop() else i
            used |= {i, j}
            lines.append((spots[i], spots[j]))
    return links


def make_branches(spots, rng):
    """Ngã rẽ trong cùng một tầng: [(ô rẽ, các ô lưới của lối tắt, ô nhập lại)]. Lối tắt không chạm đường khác và không bỏ qua ô đầu tầng."""
    out, full = [], {c: i for i, c in enumerate(spots)}  # ô lưới đã dùng -> số ô, -1 là thuộc một lối tắt
    around = lambda c: [(c[0] + 1, c[1]), (c[0] - 1, c[1]), (c[0], c[1] + 1), (c[0], c[1] - 1)]
    for (off, n), most in zip(RINGS, FORKS):
        found, ends = 0, set()
        for i in rng.sample(range(off, off + n), n):
            todo, seen = [[c] for c in around(spots[i]) if c not in full], set()
            while todo and found < most and i not in ends:
                way = todo.pop(0)
                touch = {full[c] for c in around(way[-1]) if c in full} - ({i} if len(way) == 1 else set())
                if not touch and len(way) < 5:
                    for c in around(way[-1]):
                        if c not in full and c not in seen and c not in way:
                            seen.add(c)
                            todo.append(way + [c])
                elif len(touch) == 1:
                    j = touch.pop()
                    if i + 4 <= j <= i + n // 2 and j < off + n and j - i > len(way) + 1 and j not in ends:
                        out.append((i, way, j))
                        full.update(dict.fromkeys(way, -1))
                        ends |= {i, j}
                        found += 1
    return out


def make_castle():
    """Bàn Trung Cổ: một vòng vuông khép kín 52 ô, xếp theo kiểu cờ tỷ phú cổ điển nên ván nào cũng giống nhau."""
    coach = lambda name: {"type": "land", "kind": "coach", "name": name, "price": COACH, "group": len(CASTLE)}
    works = lambda name: {"type": "land", "kind": "works", "name": name, "price": WORKS, "group": len(CASTLE) + 1, "times": WORKS_RENT}
    kinds = {"c": {"type": "chance", "name": "Cáo thị"}, "k": {"type": "life", "name": "Số phận"}, "g": {"type": "gift", "name": "Rương cổ"}, "m": {"type": "event", "name": "Mật đạo", "key": "tunnel"}}
    corners = {"type": "go", "name": "Cổng London"}, {"type": "jail", "name": "Ngục Newgate"}, {"type": "park", "name": "Southwark"}, {"type": "gojail", "name": "Sheriff Nottingham"}
    only = iter([coach("Bến York"), works("Kent"), coach("Bến Bristol"),
                 coach("Bến King's Cross"), works("Thames"), coach("Bến Carlisle")])
    lands = iter([(g, *one) for g, group in enumerate(CASTLE) for one in group])
    tiles = []
    for side, row in enumerate((".k...x..c...", ".x..kxg.c.m.", ".c..gxk.x.m.", "..k..x..c...")):  # . là đất, x lấy lần lượt trong only
        for k, what in enumerate(" " + row):
            if what == ".":
                g, name, price = next(lands)
                t = {"type": "land", "name": name, "price": price, "group": g, "build": HOUSE_COST * (side + 1)}
            else:
                t = corners[side] if what == " " else next(only) if what == "x" else kinds[what]
            x, z = [(SIDE - k, SIDE), (0, SIDE - k), (k, 0), (SIDE, k)][side]  # từ góc dưới bên phải, theo chiều kim đồng hồ
            tiles.append(dict(t, tier=0, x=x, z=z, next=[(len(tiles) + 1) % (4 * SIDE)]))
    return tiles


def make_map(rng):
    """Bàn 3 tầng, mỗi tầng một vòng kín có lối tắt, nối nhau bằng cáp treo và cầu trượt. Vài ô cố định, còn lại trộn.
    next: các ô đi tiếp được; từ ô thứ hai trong danh sách là lối tắt."""
    names = iter(rng.sample(PLACES, 3 * sum(CITIES)))
    chance, arena = {"type": "chance", "name": "Cơ hội"}, {"type": "arena", "name": "Đấu trường"}
    life = {"type": "life", "name": "Cuộc đời"}
    job = {"type": "job", "name": "Chọn nghề"}
    ev = lambda *keys: [{"type": "event", "key": k, "name": EVENTS[k]} for k in keys]
    tax, gift = {"type": "tax", "name": "Thuế", "price": 150}, {"type": "gift", "name": "Hộp quà"}
    station = {"type": "station", "name": "Ga chung"}
    groups = [range(sum(CITIES[:k]), sum(CITIES[:k + 1])) for k in range(3)]  # đất tầng cao đắt hơn
    extras = [
        [chance] * 2 + [job, tax, gift] + [life] * 7 + ev("hole", "thief", "casino", "tunnel", "police", "fiesta"),  # Cuộc đời nhiều hơn để chuyện đời có mặt trong ván
        [chance] * 2 + [job, gift, arena] + [life] * 5 + ev("landswap", "thief", "rich", "casino", "tunnel", "back", "fiesta"),
        [chance, job, gift, arena] + [life] * 5 + ev("casino", "tunnel", "freeze", "wallet", "fiesta", "hole", "thief", "revolution", "meteor", "swap"),
    ]
    corners = {0: {"type": "go", "name": "Xuất phát"}, JAIL: {"type": "jail", "name": "Nhà tù"}, ARENA: arena,
               GOJAIL: {"type": "gojail", "name": "Vào tù"}, RINGS[1][0]: {"type": "go", "name": "Trạm giữa"},
               RINGS[2][0]: {"type": "go", "name": "Đỉnh tháp"}}
    links = branches = ()
    while len(links) < sum(map(sum, LINKS)) or sum(i < RINGS[1][0] for i, *_ in branches) < 2 or not any(RINGS[1][0] <= i < RINGS[2][0] for i, *_ in branches):
        spots = make_layout(rng)  # hình quá chật để đặt cáp treo hoặc ngã rẽ thì vẽ lại
        links, branches = make_links(spots, corners, rng), make_branches(spots, rng)
    stations = set(links.values())  # đầu cáp treo, cầu trượt: ai đi cũng dừng đúng đây nên để làm khu chung, không bán
    tiles = []
    for tier, (off, n) in enumerate(RINGS):
        lands = [{"type": "land", "name": next(names), "price": 60 + 25 * g + 10 * k, "group": g}
                 for g in rng.sample(groups[tier], len(groups[tier])) for k in range(3)]  # cùng màu vẫn gần nhau
        special = rng.sample(extras[tier], len(extras[tier]))
        free = [i for i in range(off, off + n) if i not in corners and i not in links and i not in stations]
        mixed = set(rng.sample(free, len(special)))
        for i in range(off, off + n):
            if i in links:
                up = links[i] > i
                t = {"type": "ladder" if up else "slide", "name": "Cáp treo" if up else "Cầu trượt", "to": links[i]}
            elif i in stations:
                t = dict(station)
            else:
                t = dict(corners.get(i) or (special.pop() if i in mixed else lands.pop(0)))
            t.update(tier=tier, x=spots[i][0], z=spots[i][1], next=[off + (i - off + 1) % n])
            tiles.append(t)
    # cả bàn cùng xuất phát một chỗ nên lượt đầu hay dồn vào vài ô: ô xấu trong tầm đổ đầu tiên thì đổi chỗ ra xa
    kind = lambda t: {k: v for k, v in t.items() if k not in ("tier", "x", "z", "next")}
    later = [t for t in tiles[13:RINGS[1][0]] if t["type"] in ("land", "gift", "chance", "life")]
    for t, u in zip([t for t in tiles[1:13] if t["type"] in ("event", "tax")], rng.sample(later, 5)):
        a, b = kind(t), kind(u)
        for tile, old, new in ((t, a, b), (u, b, a)):
            for k in old:
                del tile[k]
            tile.update(new)
    lures = [gift, gift, chance, life, life] + ev("thief", "hole", "swap", "meteor", "rich", "freeze", "landswap", "back", "casino", "tunnel", "wallet")
    for i, way, j in branches:  # lối tắt: ngắn hơn, không có đất, toàn ô may rủi
        tiles[i]["next"].append(len(tiles))
        for k, (x, z) in enumerate(way):
            tiles.append(dict(rng.choice(lures), tier=tiles[i]["tier"], x=x, z=z, next=[j if k == len(way) - 1 else len(tiles) + 1]))
    return tiles


# Vật phẩm phá nhau: tên, công dụng, có cần chọn mục tiêu không
ROCKET, BLAST, FENCE, WALLET, MINES = 330, 270, 200, 130, 3  # tên lửa; mìn; búa đập trúng đất chưa có nhà; rơi ví vì găng đấm (đều nhân hệ số life_k nên cuối ván nặng gấp gần ba); số quả mìn mỗi lần gài
SHIELD_LIFE = 5  # khiên nằm trong túi chừng này vòng mà không đỡ đòn nào thì mục mất
ITEMS = {
    "rocket": ("Tên lửa", "Một người văng lùi 5 ô và làm rơi $500 cho bạn nhặt, càng về cuối ván càng nhiều", True),
    "punch": ("Găng đấm", "Đấm một người rơi xuống tầng dưới, ở tầng 1 thì vào tù. Họ còn rơi ví cho bạn nhặt", True),
    "magnet": ("Nam châm", f"Hút ít nhất ${MAGNET} tiền mặt của một người, càng giàu mất càng nhiều", True),
    "ice": ("Bom băng", "Một người mất lượt kế tiếp", True),
    "hammer": ("Búa tạ", "Đập hai căn nhà ở ô đắt nhất của một người, chưa có nhà thì đền tiền sửa rào", True),
    "mine": ("Mìn", f"Gài {MINES} quả ở ô đang đứng và các ô ngay phía trước, chỉ bạn thấy. Ai dừng trúng trả bạn $400, càng về cuối ván càng nhiều", False),
    "boost": ("Xúc xắc đôi", "Lượt này đi gấp đôi số ô và khỏi trả tiền thuê ở ô dừng lại", False),
    "shield": ("Khiên", f"Tự đỡ một đòn và giữ luôn món vừa ném vào bạn. Để {SHIELD_LIFE} vòng không ai đụng thì mục", False),
}
BAG, START_ITEMS, SHIELD_ODDS = 5, 2, 0.35  # số ô đồ; số món lúc đầu ván; khiên ra ít hơn các món khác chừng này lần

# Danh hiệu cuối ván: thống kê -> (tên, lý do). Mỗi ván bốc ngẫu nhiên vài cái. Ai có hồ sơ thì hoso.py đếm số lần đạt từng cái.
# Không có giải cho người thắng nhiều mini game: mô phỏng cho thấy nó chỉ giúp người vốn đã mạnh.
AWARDS = {
    "steps": ("Đôi chân vàng", "đi nhiều ô nhất"),
    "jail": ("Khách quen nhà tù", "vào tù nhiều nhất"),
    "rent": ("Nhà tài trợ", "trả tiền thuê nhiều nhất"),
    "used": ("Kẻ phá hoại", "dùng nhiều vật phẩm nhất"),
    "hits": ("Bao cát", "bị phá nhiều nhất"),
    "doubles": ("Bàn tay vàng", "đổ đôi nhiều nhất"),
    "events": ("Nam châm xui xẻo", "dẫm ô sự kiện nhiều nhất"),
    "kids": ("Gia đình đông vui", "nhiều con nhất"),
}
AWARD_COUNT = 3  # số danh hiệu thường mỗi ván; không kèm tiền để không lật kèo phút chót
SPIES, EMPIRE, NIGHT = 6, 1.5, 50  # ngưỡng của vài danh hiệu bên dưới, đo bằng máy chơi thử để mỗi cái ra khoảng một phần mười số ván
# Danh hiệu theo thành tích, đủ điều kiện là có, xem feats: (tên, lý do, loại). Loại 1: hiếm; 2: chỉ hồ sơ chủ máy đạt được.
FEATS = {
    "arena": ("Vua đấu trường", "một mình về nhất quá nửa số mini game", 1),
    "comeback": ("Lội ngược dòng", "đứng bét từ một phần ba số vòng mà vẫn thắng", 1),
    "empire": ("Đế vương", "giàu gấp rưỡi cả bàn còn lại gộp lại", 1),
    "spy": ("Bậc thầy mật lệnh", f"xong từ {SPIES} mật lệnh trong một ván", 1),
    "blitz": ("Tốc chiến tốc thắng", "thắng ngay trong 20 vòng đầu", 1),
    "bare": ("Tay không dựng nghiệp", "thắng mà cả ván không dùng món đồ nào", 1),
    "proxy": ("Phaethon tái xuất", "chủ tiệm Random Play thắng ván", 2),
    "commission": ("Ủy thác hoàn hảo", "chủ tiệm xong từ 4 mật lệnh trong một ván", 2),
    "night": ("Đêm trắng Random Play", f"chủ tiệm chơi trọn ván dài từ {NIGHT} vòng", 2),
}
MEDALS = {**{k: (*v, 0) for k, v in AWARDS.items()}, **FEATS}
POT, POT_GROW = 500, 250  # kho báu lúc mới xuất hiện, tiền cộng thêm mỗi vòng

# (nội dung, loại, giá trị)
# thẻ Cơ hội: (lời kể, loại, giá trị, hình trong props.js; bỏ trống thì là hộp dấu hỏi)
CARDS = [
    ("Trúng vé số! Nhận $200", "money", 200, "bag"),
    ("Bán trà đá vỉa hè đắt khách. Nhận $100", "money", 100, "salary"),
    ("Lì xì đầu năm. Nhận $50", "money", 50, "salary"),
    ("Vượt đèn đỏ. Phạt $100", "money", -100, "tax"),
    ("Điện thoại rơi xuống ao. Mất $150", "money", -150, "duck"),
    ("Sinh nhật bạn! Mỗi người tặng $50", "each", 50, "party"),
    ("Bạn khao cả nhóm. Trả mỗi người $40", "each", -40, "chef"),
    ("Về Xuất phát", "goto", 0, "go"),
    ("Đến thẳng Đấu trường!", "goto", ARENA, "arena"),
    ("Bị công an gọi lên phường. Vào tù!", "goto", JAIL, "gojail"),
    ("Bấm nhầm \"mua ngay\" lúc nửa đêm. Mất $120", "money", -120, "gift"),
    ("\"Mai trả nha\", và lần này nó trả thật! Nhận $150", "money", 150, "salary"),
    ("\"Để mẹ giữ tiền cho\". Mất $200, mãi mãi", "money", -200, "bag"),
    ("Hát karaoke lúc 3 giờ sáng, hàng xóm góp $160 xin dừng lại", "money", 160, "headset"),
    ("Đi \"một tí rồi về\", 2 giờ sáng mới về. Mất $90", "money", -90, "shades"),
    ("Crush trả lời \"ừ\". Buồn quá đi ăn hết $80", "money", -80, "heart"),
    ("Crush nhắn \"ngủ chưa\". Vui quá khao mỗi người $30", "each", -30, "heart"),
    ("Ảnh dìm của bạn thành meme. Mỗi người trả $40 tiền bản quyền", "each", 40, "pixel"),
    ("Thức tới 3 giờ sáng xem mèo. Ngủ quên, mất lượt sau", "freeze", 0, "freeze"),
    ("Vào toilet mới biết hết giấy. Kẹt lại, mất lượt sau", "freeze", 0, "toilet"),
    ("Con ma quý tộc Anh đi lạc vào nhà bạn, để quên một món đồ", "item", 0, "ghost"),
    ("Con vịt lạ đi theo bạn về nhà, miệng ngậm một món đồ", "item", 0, "duck"),
    ("Tin nhắn báo trúng thưởng, bấm vào đường dẫn…", "gamble", 300, "chance"),
    ("Tung đồng xu quyết định cuộc đời…", "gamble", 200, "crown"),
    ("\"Anh em mình của chung\". Gộp ví chia đôi với", "share", 0, "swap"),
    ("Bạn bấm nhầm nút phóng. Người bay không phải bạn mà là", "prank", 0, "rocket"),
    ("Bạn chỉ đường rất tự tin. Người tin theo là", "prank", 0, "shades"),
    ("Bạn đặt xe công nghệ, nhưng xe lại chở đi", "prank", 0, "sailboat"),
    ("Bạn kể chuyện từ hồi mẫu giáo. Ngủ gục, mất lượt sau là", "sleepy", 0, "headset"),
    ("Bạn gửi \"xem cái này đi, 5 phút thôi\". Ba tiếng sau, người mất lượt là", "sleepy", 0, "pixel"),
    ("Bạn nấu bữa tối. Người ôm bụng chạy vào toilet, mất lượt sau là", "sleepy", 0, "toilet"),
    ("Thợ khóa tới mở cửa, hóa ra cửa không khóa. Mất $110", "money", -110, "hammer"),
    ("Vào siêu thị mua mỗi chai nước tương, ra với hai xe đầy. Mất $170", "money", -170, "bag"),
    ("Nói \"chấp hết\" trong bàn cờ tướng ở công viên. Mất $130 cho ông cụ 80 tuổi", "money", -130, "crown"),
    ("Cá cược xem mì chín trong 3 phút hay không. Thắng $140", "money", 140, "bottle"),
    ("Giả làm ma-nơ-canh, được cửa hàng trả lương $180", "money", 180, "shades"),
    ("Nhặt được ví, trả lại, người ta cho luôn $160", "money", 160, "bag"),
    ("Bạn hắt hơi trúng lúc đấu giá. Mất $210 cho cái bình không nắp", "money", -210, "bottle"),
    ("Bạn mở tiệc, quên mời ai là bị giận. Trả mỗi người $50 tiền dỗ", "each", -50, "party"),
    ("Cả nhóm thua cược vì bạn ăn được hết tô bún khổng lồ. Mỗi người trả $60", "each", 60, "chef"),
    ("Sút phạt đền trúng cột dọc, bóng bay vào xe ông bầu. Đền $140", "money", -140, "crown"),
    ("Đăng ảnh ăn sáng lúc 11 giờ trưa, được nhãn hàng ngũ cốc trả $120", "money", 120, "pixel"),
    ("Máy tính hỏng, thợ chỉ rút điện cắm lại. Mất $100 tiền công", "money", -100, "hammer"),
    ("Thi vấn đáp, trả lời \"câu này em biết nhưng em không nói\". Thầy cho qua, khao cả nhóm $30", "each", -30, "chef"),
    ("Vào phòng gym ngồi máy massage cả buổi. Ngủ quên, mất lượt sau", "freeze", 0, "freeze"),
    ("Taxi đi vòng ba vòng hồ. Mất $90", "money", -90, "sailboat"),
    ("Nấu món \"bí truyền\" cho cả nhóm ăn thử, mỗi người trả $40 vì quá ngon", "each", 40, "chef"),
    ("Dự báo thời tiết nói nắng, trời mưa đá. Mua ô giá cắt cổ $70", "money", -70, "freeze"),
    ("Livestream bán hàng, khách duy nhất là mẹ. Mẹ mua hết $150", "money", 150, "heart"),
    ("Đi phỏng vấn mặc nhầm đồ ngủ, công ty khen sáng tạo, thưởng $170", "money", 170, "shades"),
    ("Bạn giữ bí mật của cả bàn. Mỗi người trả $45 để bạn im", "each", 45, "headset"),
    ("Đi vệ sinh giữa phim, quay lại ngồi nhầm rạp. Mất lượt sau", "freeze", 0, "toilet"),
    ("Thầy bói nói hôm nay hợp màu đỏ…", "gamble", 250, "crystal"),
    ("\"Tin anh đi, kèo này chắc ăn\"…", "gamble", 400, "chance"),
    ("Bốc nhầm hành lý ở sân bay, bên trong có", "item", 0, "gift"),
    ("Nhắn \"anh ngủ rồi\" lúc đang online. Bị phát hiện, đền $160 tiền trà sữa", "money", -160, "pixel"),
    ("Xem một video 10 giây, ngẩng lên đã 4 giờ sáng. Mất lượt sau", "freeze", 0, "pixel"),
    ("Mở 37 tab để học bài, học được 0 tab. Bán máy quạt tản nhiệt được $130", "money", 130, "freeze"),
    ("Sếp nhắn \"em rảnh không\" lúc 11 giờ đêm. Giả chết, mất lượt sau", "freeze", 0, "tomb"),
    ("Comment dạo \"hóng\" được 10 nghìn lượt thích, nhãn hàng trả $220", "money", 220, "award"),
    ("Nghe theo AI bảo \"chắc chắn đúng\". Mất $180", "money", -180, "ufo"),
    ("Đặt mật khẩu 123456. Cả bàn vào ví lấy mỗi người $50", "each", -50, "thief"),
    ("Bạn nói \"nốt ván này thôi\". Cả bàn cược là bạn xạo và thắng, bạn trả mỗi người $50", "each", -50, "crown"),
    ("Tự tin nói tiếng Anh với khách Tây, khách trả lời bằng tiếng Việt. Ngại quá mất $90", "money", -90, "phonebox"),
    ("Rút thẻ bài hiếm cấp thần thoại, ra…", "gamble", 500, "gift"),
    ("Bạn bảo \"tin tao, đường này tắt\". Người bị lạc là", "prank", 0, "ghost"),
    ("Bạn gửi voice 9 phút. Người nghe hết và mất lượt sau là", "sleepy", 0, "headset"),
]


# chạm mặt: (lời kể với {a} người đang đi, {b} người gặp; loại; số tiền; hình). Chỉ chuyển tiền mặt đang có nên không làm ai vỡ nợ.
MEETS = [
    ("{a} và {b} oẳn tù tì ăn tiền. {w} thắng ${n}!", "duel", 150, "punch"),
    ("{a} và {b} vật tay giữa đường. {w} thắng ${n}, {l} đau tay cả tuần", "duel", 200, "hammer"),
    ("{b} nhớ ra {a} còn nợ tiền trà sữa từ năm ngoái. {a} trả ${n}", "to_b", 80, "bottle"),
    ("{a} lỡ tay làm đổ cà phê lên áo {b}, đền ${n}", "to_b", 100, "tax"),
    ("{b} nhờ {a} chụp hình sống ảo 200 tấm, trả công ${n}", "to_a", 90, "pixel"),
    ("{a} kể chuyện nhạt quá, {b} đưa ${n} để được yên", "to_a", 70, "headset"),
    ("{a} và {b} chung tiền mua vé số, trúng mỗi người ${n}!", "both", 150, "bag"),
    ("{a} và {b} đứng tám chuyện quên giờ, bị phạt đậu xe mỗi người ${n}", "both", -60, "gojail"),
    ("{a} rủ {b} ăn lẩu rồi bỏ về trước. {b} ngậm ngùi trả ${n}", "lose_b", 120, "chef"),
    ("{b} dúi cho {a} một món đồ: \"Tao không biết xài, mày lấy đi\"", "gift", 0, "gift"),
    ("{a} và {b} đổi đồ cho nhau mà không ai nhìn kỹ", "swap", 0, "swap"),
    ("{a} và {b} ôm nhau thắm thiết. Chẳng được gì, nhưng ấm lòng", "hug", 0, "heart"),
    ("{a} và {b} giả vờ không quen. Ngại quá, cả hai đi đường vòng", "hug", 0, "shades"),
    ("{a} và {b} cùng né sang một bên, né hoài một hướng, rồi húc nhau văng đổi chỗ", "place", 0, "swap"),
    ("{a} và {b} tranh nhau một chỗ đậu xe, tới lúc hoàn hồn thì đã đổi chỗ", "place", 0, "go"),
    ("{a} và {b} nhận nhầm áo khoác, nhầm luôn cả thẻ nhân viên. Từ nay đổi nghề cho nhau", "job", 0, "job"),
    ("{a} và {b} thi nhịn cười. {l} phì cười trước, mất ${n} cho {w}", "duel", 130, "duck"),
    ("{a} và {b} thi xem ai nghèo hơn. {w} thắng, được {l} thương tình cho ${n}", "duel", 180, "bag"),
    ("{a} và {b} cãi nhau xem dứa có nên để lên pizza không. {w} thắng ${n}", "duel", 160, "chef"),
    ("{a} chào nhầm {b} thành người khác, ngại quá mời nước ${n}", "to_b", 90, "bottle"),
    ("{a} giẫm trúng dép {b}, đứt quai, đền ${n}", "to_b", 110, "tax"),
    ("{a} mượn sạc của {b}, trả lại cái khác. Lộ rồi, đền ${n}", "to_b", 120, "pixel"),
    ("{b} nhờ {a} giả làm người yêu đi ăn cưới, trả công ${n}", "to_a", 140, "heart"),
    ("{b} cá {a} không dám nhảy giữa đường. {a} nhảy liền, ẵm ${n}", "to_a", 130, "party"),
    ("{b} tưởng {a} là thu ngân, đưa luôn ${n}", "to_a", 100, "salary"),
    ("{a} và {b} diễn xiếc đường phố, khán giả thương tình cho mỗi người ${n}", "both", 120, "party"),
    ("{a} và {b} đóng vai hai con vịt quảng cáo, mỗi người được ${n}", "both", 170, "duck"),
    ("{a} và {b} rủ nhau giảm cân, xong rủ nhau ăn buffet, mỗi người hết ${n}", "both", -90, "chef"),
    ("{a} nói \"để đó tao trả\" rồi đi vệ sinh. {b} trả ${n}", "lose_b", 140, "toilet"),
    ("{b} cười {a} vấp té, chưa kịp dứt thì chính mình té, gãy kính mất ${n}", "lose_b", 100, "shades"),
    ("{b} lỡ khen món đồ đẹp, ngại quá tặng luôn cho {a}", "gift", 0, "gift"),
    ("{a} và {b} vẫy tay chào nhau từ xa. Lại gần mới biết cả hai chào người khác", "hug", 0, "duck"),
    ("{a} hỏi \"khỏe không\", {b} kể từ hồi sinh ra tới giờ. Trời tối mất rồi", "hug", 0, "snowman"),
    ("{a} và {b} đấu hào quang giữa đường. {l} hắt xì, mất ${n} cho {w}", "duel", 220, "crown"),
    ("{a} và {b} so xem ai nhiều tab trình duyệt hơn. {w} mở 94 tab, thắng ${n}", "duel", 190, "pixel"),
    ("{a} rep \"ok\" cho tin nhắn 3 trang của {b}. Đền ${n} tiền tổn thương", "to_b", 130, "heart"),
    ("{b} nhờ {a} bấm like giúp 500 cái, trả ${n}", "to_a", 120, "award"),
    ("{a} và {b} quay clip nhảy giữa đường, lên xu hướng, mỗi người được ${n}", "both", 200, "party"),
    ("{a} và {b} cùng tin một tờ rơi \"giàu nhanh không cần làm\", mỗi người mất ${n}", "both", -120, "bag"),
    ("{a} và {b} đứng yên như NPC, đợi người kia nói trước. Mặt trời lặn", "hug", 0, "pixel"),
    ("{a} và {b} bắt tay kiểu anh em, bắt mạnh quá văng đổi chỗ luôn", "place", 0, "punch"),
]


class Game:
    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.now = 0.0
        self.players = []
        self.dirty = True
        self.bag = []
        self.picked = [{k: r[side] for k, r in RULES.items() if r[side] is not None} for side in (0, 1)]  # luật đang chỉnh của từng bàn, giữ qua các ván
        self.reset()

    castle = False

    @property
    def rules(self):
        return self.picked[self.castle]

    def tune(self, key, value):
        """Phòng chờ: chủ phòng chỉnh một luật của bàn đang chọn; key None là về hết mặc định."""
        if self.phase != "lobby":
            return
        if key is None:
            self.rules.update({k: RULES[k][self.castle] for k in self.rules})
        elif isinstance(key, str) and key in self.rules and type(value) is int and value in RULES[key][2]:
            self.rules[key] = value
        self.dirty = True

    @property
    def limit(self):
        """Hết vòng này thì ai giàu nhất thắng, 0 là không giới hạn. Bàn Trung Cổ có giới hạn thì vẫn thắng sớm được."""
        return self.cap if self.endless else self.rounds

    def reset(self):
        """Về phòng chờ; chỉ giữ người còn kết nối."""
        self.players = [p for p in self.players if p["on"] and not p.get("extra")]  # extra: máy vào cho đủ người lúc tập mini game
        if all(p.get("bot") for p in self.players):  # không còn ai thì máy cũng về
            self.players = []
        self.scored = False  # máy chủ đã ghi thành tích của ván này vào hồ sơ chưa
        self.phase, self.turn, self.round, self.rounds, self.endless, self.cap = "lobby", 0, 1, 10, False, 0
        self.lay(self.castle)  # ván sau vẫn bàn đang chọn
        self.dice, self.thrown, self.doubles, self.msg, self.icon = [1, 1], 0, 0, "", ""  # thrown: số lần đã đổ, để máy khách biết lúc nào phải lăn xúc xắc
        self.mini, self.result, self.offer = None, None, None
        self.tales, self.tale = [], ""  # Trung Cổ: chồng bài Cuộc đời còn lại, tên lá vừa rút
        self.later = []  # Trung Cổ: chuyện nhà chờ hồi kết: [vòng, lá, người, số con hoặc tên bạn đời hoặc tiền, chủ nợ]
        self.eras = []  # Trung Cổ: thứ tự các thời loạn của ván
        self.motion = None  # Nghị viện: lần bỏ phiếu gần nhất {keys, picks, shown}
        self.rose, self.thorn = None, 1  # Vườn Hồng Phản Bội: lượt chọn hoa đang mở {bet, picks, shown}; tiền cược đang nhân mấy
        self.accused, self.judged = None, 0  # người đang bị tố là phù thủy; vòng gần nhất đã phán quyết
        self.seen, self.counted = None, 0  # Mật lệnh: mỗi người đang có gì ở lần xem trước; vòng gần nhất đã tính các việc "lúc hết vòng"
        self.calm = {}  # ô vừa giữ được sau đấu giá -> vòng cuối cùng còn được yên
        self.paused = False
        self.demo, self.drill = None, False  # trận mẫu máy tự diễn lúc giới thiệu; đang tập mini game, không phải ván thật
        self.at, self.path = -1, None  # ô vừa dừng (để hiện thẻ); đoạn đường vừa đi (để client diễn lại)
        self.tribute = None  # thuế người giàu vòng này: [người nộp, người nhận, số tiền]
        self.tossed = 0  # vòng gần nhất cả bàn bị ném đi
        self.awards, self.prize, self.again = None, None, False  # prize: khóa danh hiệu đang trao; again: đang là tình huống thứ hai trong cùng một vòng
        self.pot = POT
        self.locked = None  # người về bét: khóa túi đồ tới mini game sau
        self.bets = []  # Vặt lông đại gia: từng cặp [người vặt, người bị vặt, phần tiền mặt, số tiền vặt được]
        self.free = False  # đang đi bằng xúc xắc đôi: khỏi trả tiền thuê ở ô dừng lại
        self.first, self.vip = [], None  # xúc xắc chọn thứ tự đầu ván của từng người; người thắng mini game, lượt tới khỏi trả tiền thuê
        self.order = []  # thứ tự đi của vòng này
        self.queue, self.ranking = [], []  # những người còn lượt trong vòng; xếp hạng mini game vừa rồi
        self.mines, self.fx, self.used, self.raised = {}, None, False, False  # mìn: ô -> người đặt; raised: Ba đảo, lượt này đã xây từ xa chưa
        self.history = []  # chỉ số giá đất lúc khép mỗi vòng, cho bảng kinh tế
        self.champ, self.alerts = None, []  # [người, lý do] khi có người thắng ở chế độ Vô hạn; ai sắp thắng, tính lại sau mỗi lượt
        self.sales, self.after = [], None  # khoản trả chưa đủ, chờ bán tháo đất: [người thiếu, số thiếu, chủ nợ]; việc làm tiếp khi bán xong
        self.litter, self.spot, self.tipsy = {}, -1, False  # đồ rơi trên bàn: ô -> "cash" hoặc "peel"; ô đang có chuyện lớn; lượt này say đi lùi
        self.twist, self.deck, self.fresh, self.hunters = None, [], False, set()  # tình huống vòng này; bộ bài tình huống; vừa sang vòng mới; ai còn được săn tiền thưởng
        self.meet = None  # người vừa chạm mặt trên đường đi, sẽ có chuyện trước khi dừng ở ô đích
        self.wanted, self.art = -1, ""  # art: hình riêng của thẻ Cơ hội vừa rút
        self.deadline = self.total = self.then = None
        self.dirty = True

    def lay(self, castle):
        """Trải bàn cờ mới, mỗi ván một khác. castle: bàn Trung Cổ một vòng thay cho ba đảo."""
        self.bag, self.lap = [], []  # các mini game chưa chơi, mỗi bàn một bộ riêng; thứ tự của cả bộ trong ván này
        self.castle, self.tiles = castle, make_castle() if castle else make_map(self.rng)
        self.rings, self.jail = ([(0, len(self.tiles))], SIDE) if castle else (RINGS, JAIL)
        self.owner, self.level = [-1] * len(self.tiles), [0] * len(self.tiles)
        self.treasure = self.rng.randrange(1, len(self.tiles))
        self.market, self.before = [1.0] * len(self.tiles), None  # giá đất so với giá gốc; bảng giá vòng trước

    def where(self, i):
        """Tên ô kèm tầng, để biết chỗ vừa bị đưa tới."""
        return self.tiles[i]["name"] + ("" if self.castle else f" tầng {self.tiles[i]['tier'] + 1}")

    def story(self, key):
        """Tình huống đang diễn ra: [hình, tên, lời giải thích, có kéo dài cả vòng không]; bàn Trung Cổ có lời riêng."""
        icon, name, text, lasts = TWISTS.get(key) or ISLES[key][:4]
        if self.castle and key in anhquoc.TWISTS:
            name, text, *new = anhquoc.TWISTS[key]
            icon = new[0] if new else icon
        return [icon, name, text, lasts]

    def job(self, j):
        """Nghề như người chơi thấy: [tên, lương, tài riêng]."""
        name, perk = anhquoc.JOBS[j] if self.castle else (j, JOBS[j][1])
        if "{n}" in perk:
            perk = perk.replace("{n}", str(1 + self.rules["mini"])) if self.rules["mini"] else "Ván này không có mini game nên không có tài lẻ"
        if j == "Ảo thuật gia" and not self.rules["items"]:
            perk = perk.replace("một món đồ", f"${TRICK}")
        return [name, JOBS[j][0], perk]

    @property
    def mini_due(self):
        return self.rules["mini"] > 0 and (self.round - 1) % self.rules["mini"] == 0

    def jobs(self):
        """Các nghề của bàn này; bàn Trung Cổ không có cáp treo, đất không tự sinh tiền và ít loại thuế nên vắng ba nghề. Còn đúng 16 nghề, vừa đủ chia bốn người."""
        return [j for j in JOBS if not (self.castle and j in ("Phi công", "Nông dân", "Kế toán"))]

    def add_player(self, name, **extra):
        p = {"name": name, "on": True, "hero": next(k for k in range(HEROES) if all(q["hero"] != k for q in self.players)), **extra}
        self.players.append(p)
        self.dirty = True
        return p

    def pick_hero(self, p, k):
        """Phòng chờ bàn Trung Cổ: đổi vai, mỗi vai một người; máy đang giữ vai đó thì nhường."""
        if self.phase != "lobby" or type(k) is not int or not 0 <= k < HEROES:
            return
        held = next((q for q in self.players if q["hero"] == k and q is not p), None)
        if held is None or held.get("bot"):
            if held:
                held["hero"] = p["hero"]
            p["hero"] = k
            self.dirty = True

    def seat(self):
        deal = self.rng.sample(self.jobs(), PICKS * len(self.players))
        for k, p in enumerate(self.players):
            pick = deal[k * PICKS:][:PICKS]
            self.employ(p, pick[0])
            p.update(pick=pick, money=self.rules["money"], pos=0, skip="", fly=False, out=False, ready=False,
                     married=False, kids=0, shop=0, opened=False, debt=0, since=0, due=0, revived=False, back=0, tries=0, immune=False,  # immune: vừa dính vật phẩm, chưa bị nhắm tiếp được; since: vòng bắt đầu mang nợ; due: vòng cuối cùng chưa bị phạt; revived: đã dùng lần hồi sinh chưa
                     items=[self.draw_item() for _ in range(START_ITEMS * self.rules["items"])], boost=False, bought=False, calls=0,  # đã mua được mảnh cuối chưa; từ vòng nào được trả giá tiếp
                     quest=None, hints=[], told=0, orders=0,  # mật lệnh đang giữ; các dòng nghi vấn cả bàn thấy: [nội dung, đã bị loại]; vòng gần nhất đi tố giác; số mật lệnh đã xong
                     stats=dict.fromkeys([*AWARDS, "low"], 0), titles=[], wins=0)  # low: số vòng đứng bét; titles: khóa các danh hiệu đã nhận, xem MEDALS; wins: số mini game về nhất

    def start(self, rounds, castle=False):
        """rounds = 0 là chế độ Vô hạn: không hết vòng, chỉ thắng bằng phá sản cả bàn hoặc Cuộc đời viên mãn.
        castle: chế độ Trung Cổ, thắng bằng đủ bộ màu hoặc Gia đình hạnh phúc; rounds khác 0 thì hết chừng đó vòng ai giàu nhất thắng."""
        if castle != self.castle:
            self.lay(castle)
        self.seat()
        self.endless = castle or not rounds
        self.rounds, self.cap = HORIZON if self.endless else rounds, rounds
        self.msg = "Chọn nghề trước khi khởi hành"
        self.wait("jobs", 30, self.open)

    def first_job(self, p, k):
        """Chọn nghề đầu ván: ai cũng chọn cùng lúc, xong hết thì vào ván luôn."""
        if self.phase != "jobs" or not p["pick"] or type(k) is not int or not 0 <= k < len(p["pick"]):
            return
        self.employ(p, p["pick"][k])
        p["pick"], self.dirty = None, True
        if not any(q["pick"] and q["on"] for q in self.players):
            self.open()

    def open(self):
        for p in self.players:
            if p["pick"]:  # hết giờ chưa chọn thì bốc đại
                self.employ(p, self.rng.choice(p["pick"]))
                p["pick"] = None
        self.msg, self.first = "", [None] * len(self.players)
        self.wait("order", 12, lambda: [self.first_roll(i) for i in range(len(self.players))])  # hết giờ thì đổ giùm
        for i, p in enumerate(self.players):
            if not p["on"]:
                self.first_roll(i)

    def first_roll(self, i):
        """Đầu ván ai cũng đổ một lần, tổng cao đi trước. Trùng tổng với người khác thì tự đổ lại nên không bao giờ hòa."""
        if self.phase != "order" or self.first[i]:
            return
        taken = {sum(d) for d in self.first if d}
        while not self.first[i] or sum(self.first[i]) in taken:
            self.first[i] = [self.rng.randint(1, 6), self.rng.randint(1, 6)]
        self.dice, self.dirty = self.first[i], True
        self.thrown += 1
        if all(self.first):
            self.turn, *self.queue = sorted(range(len(self.first)), key=lambda k: -sum(self.first[k]))
            self.msg = f"{self.cur['name']} đổ {sum(self.first[self.turn])}, đi trước!"
            self.wait("order", 3.5, lambda: self.wait("count", 5, self.surprise))  # ngắm bàn cờ và đếm ngược rồi mới tới lượt đầu

    @property
    def era(self):
        """Trung Cổ: thời loạn của vòng này, None là còn thái bình."""
        return self.eras[min(len(self.eras) - 1, (self.round - ERA_FROM) // ERA_LEN)] if self.castle and self.eras and self.round >= ERA_FROM else None

    def leader(self):
        return max((k for k, p in enumerate(self.players) if not p["out"]), key=self.worth)

    def age(self):
        """Đang là vòng thứ mấy của thời loạn này, từ 1."""
        return (self.round - ERA_FROM) % ERA_LEN + 1

    def stake(self):
        """Thời căng đang nhắm vào ai và chuyện gì sắp xảy ra: [người hoặc None, lời], để bảng Kinh tế luôn hiện."""
        era = self.era
        if era not in TENSE or self.judged == self.round:  # vừa phán quyết xong thì không báo nữa
            return None
        if era == "steam":
            return [None, f"Tiền thuê đang +{round(STEAM * self.age() * 100)}%"]
        if era == "roses":
            left = (-self.age()) % ROSE_GAP
            return [None, f"{f'Còn {left} vòng' if left else 'Cuối vòng này'} chọn hoa, cược ${self.rose_bet()}"]
        k = self.accused if era == "witch" else self.leader()
        if k is None:
            return None
        name = self.players[k]["name"]
        return [k, f"{name} đang bị tố là phù thủy" if era == "witch" else f"{name} đang bị cướp biển nhắm"]

    def brush(self, near):
        """Người đang đi vừa đi ngang hoặc dừng gần những người này: lời tố phù thủy đổi chủ, người giàu nhất bị cướp."""
        p, name = self.cur, self.cur["name"]
        if self.era == "witch" and self.accused is not None and near:
            if self.accused == self.turn:
                self.accused = self.rng.choice(near)
                self.msg += f" · {name} tố {self.players[self.accused]['name']} là phù thủy!"
            elif self.accused in near:
                self.msg += f" · {self.players[self.accused]['name']} chỉ tay: {name} mới là phù thủy!"
                self.accused = self.turn
        elif self.era == "pirates" and (k := self.leader()) in near:
            got = self.steal(self.players[k], p, 200)
            self.msg += f" · {name} có giấy phép của Nữ hoàng, cướp {self.players[k]['name']} ${got}"

    def verdict(self):
        """Cuối vòng của thời căng: người bị tố nộp phạt, hoặc cả bàn chọn hoa. Trả về lời kể, rỗng là không có gì."""
        if self.era == "witch" and self.accused is not None and not self.players[self.accused]["out"]:
            p = self.players[self.accused]
            fine = int(p["money"] * WITCH_FINE)
            p["money"] -= fine
            self.pot += fine
            return f"{p['name']} vẫn bị tố khi hết vòng, bị dìm xuống ao và mất ${fine} vào rương kho báu"
        if self.era == "roses" and self.age() % ROSE_GAP == 0 and sum(not p["out"] for p in self.players) > 2:  # hai người thì không có phe ít người hơn
            self.rose = {"bet": self.rose_bet(), "picks": {}, "shown": False}
            self.at, self.icon, self.art, self.msg = -1, "", "", "Cả bàn đang giấu tay chọn hoa"
            self.wait("rose", 20 if any(p["on"] and not p["out"] for p in self.players) else 1, self.bloom)
        return ""

    def rose_bet(self):
        return self.scaled(ROSE_BET) * self.thorn

    def pluck(self, k, c):
        """Người k giấu tay chọn hoa: 0 đỏ, 1 trắng; chọn rồi không đổi được. Ai có mặt cũng chọn xong thì lật luôn."""
        if self.phase != "rose" or self.players[k]["out"] or k in self.rose["picks"] or type(c) is not int or c not in (0, 1):
            return
        self.rose["picks"][k], self.dirty = c, True
        if all(i in self.rose["picks"] for i, p in enumerate(self.players) if p["on"] and not p["out"]):
            self.bloom()

    def bloom(self):
        """Lật hoa: phe ít người hơn chia tiền cược của phe đông; bằng nhau thì lần sau cược gấp đôi; cùng một phe thì cả bàn mất cược vào rương."""
        picks = self.rose["picks"]
        for i, p in enumerate(self.players):
            if not p["out"] and i not in picks:
                picks[i] = self.rng.randrange(2)
        few, many = sorted(([i for i in picks if picks[i] == c] for c in (0, 1)), key=len)
        names = lambda ks: ", ".join(self.players[i]["name"] for i in ks)
        if len(few) == len(many):
            self.thorn = min(4, self.thorn * 2)  # nhân mãi thì một lần chọn là hết ván
            self.msg = f"Hai phe bằng nhau, chưa ai mất gì. Lần chọn hoa sau cược ${self.rose_bet()}!"
        else:
            pool = 0
            for i in many:
                lost = min(self.rose["bet"], self.players[i]["money"])
                self.players[i]["money"] -= lost
                pool += lost
            self.thorn = 1
            if few:
                for i in few:
                    self.players[i]["money"] += pool // len(few)
                self.msg = f"{names(few)} phản cả bàn và ăn trọn ${pool} của {names(many)}!"
            else:
                self.pot += pool
                self.msg = f"Cả bàn cùng một phe, chẳng có ai để phản. ${pool} tiền cược rơi vào rương kho báu"
        self.rose["shown"], self.icon = True, "verdict"
        self.wait("show", 5, self.next_turn)

    # ---- Mật lệnh ----
    def brief(self, k, key):
        """Viết một mật lệnh loại key cho người k; None nếu lúc này chưa thể làm được."""
        art, text, need, prize = QUESTS[key]
        lands = [i for i, t in enumerate(self.tiles) if t["type"] == "land"]
        near = {j for js in self.sets(k)[1].values() for j in js}
        foes = [i for i, q in enumerate(self.players) if i != k and not q["out"] and
                {"mate": q["married"], "kid": q["kids"], "pub": q["shop"], "land": i in self.owner, "seize": i in self.owner, "payto": i in self.owner, "rentfrom": k in self.owner,
                 "wall": any(self.level[j] for j in lands if self.owner[j] == i), "cell": q["skip"] != "jail",
                 "block": any(self.owner[j] == k for js in self.sets(i)[1].values() for j in js)}.get(key, True)]
        spots = [i for i in lands if {"visit": self.owner[i] != k, "own": self.owner[i] < 0 or i in near, "hold": self.owner[i] == k}.get(key)]
        ok = {"beat": self.rules["mini"], "win": self.rules["mini"], "last": self.rules["mini"], "hit": self.rules["items"], "build": any("build" in self.tiles[i] and self.level[i] < self.top(i) for i in lands if self.owner[i] == k), "refuse": -1 in [self.owner[i] for i in lands]}.get(key, True)
        if not ok or "{b}" in text and not foes or "{t}" in text and not spots:
            return None
        on = self.rng.choice(foes) if "{b}" in text else self.tiles[self.rng.choice(spots)]["name"] if "{t}" in text else None  # nhớ tên ô chứ không nhớ số, vì có tình huống đổi chỗ các ô
        return {"key": key, "on": on, "art": art, "text": text.format(b=self.players[on]["name"] if type(on) is int else "", t=on), "need": need, "have": 0, "prize": prize, "till": self.round + QUEST_LIFE - 1}

    def enlist(self):
        """Đầu vòng: ai chưa có mật lệnh, hoặc giữ một việc quá lâu, hoặc người bị nhắm tới đã bị loại, thì nhận việc mới kèm các dòng nghi vấn cho cả bàn."""
        for k, p in enumerate(self.players):
            q = p["quest"]
            if p["out"] or not self.rules.get("quests"):
                p.update(quest=None, hints=[])
            elif not q or self.round > q["till"] or type(q["on"]) is int and self.players[q["on"]]["out"]:
                deck = [b for key in self.rng.sample(list(QUESTS), len(QUESTS)) if not (q and q["key"] == key) and (b := self.brief(k, key))][:HINTS]
                p.update(quest=deck[0], hints=[[b["text"], False] for b in self.rng.sample(deck, len(deck))])

    def deed(self, key, k=None, on=None):
        """Vừa xảy ra việc key với người hoặc ô đất on. k: chỉ người này được tính; None: ai mang mật lệnh đó cũng được tính."""
        for i, p in enumerate(self.players):
            q = p["quest"]
            if q and k in (None, i) and (q["key"], q["on"]) == (key, on):
                q["have"] += 1

    def state_of(self, k):
        """Những thứ người k đang có, theo thứ tự LOSSES; số nào giảm là vừa mất thứ đó."""
        p, mine = self.players[k], [i for i, o in enumerate(self.owner) if o == k]
        return bool(p["married"]), p["kids"], bool(p["shop"]), len(mine), sum(self.level[i] for i in mine), -p["debt"] - 10 ** 9 * p["out"], p["skip"] != "jail"

    def watch(self):
        """Hết một lượt: so với lần xem trước để biết ai vừa mất gì, rồi tính các mật lệnh về đất và về tiền."""
        now = [self.state_of(k) for k in range(len(self.players))]
        for k, (old, new) in enumerate(zip(self.seen or now, now)):
            for key, a, b in zip(LOSSES, old, new):
                if b < a:
                    self.deed(key, None, k)
                    if key == "cell":
                        self.deed("jailed", k)
        self.seen = now
        for i, o in enumerate(self.owner):
            if o >= 0:
                self.deed("own", o, self.tiles[i]["name"])
        if self.queue or self.counted == self.round:
            return
        self.counted, cash = self.round, {k: p["money"] for k, p in enumerate(self.players) if not p["out"]}
        for i, o in enumerate(self.owner):
            if o >= 0:
                self.deed("hold", o, self.tiles[i]["name"])
        for k, n in cash.items():
            for key, top in (("poorest", min), ("richest", max)):
                if n == top(cash.values()):
                    self.deed(key, k)
            for j, m in cash.items():
                if n > m:
                    self.deed("above", k, j)
            for o in {self.owner[i] for js in self.sets(k)[1].values() for i in js} - {-1}:
                self.deed("block", o, k)

    def report(self):
        """Trả thưởng cho các mật lệnh vừa xong và đọc to cho cả bàn biết. Trả về lời báo, trống là chưa ai xong."""
        news = []
        for p in self.players:
            q = p["quest"]
            if q and not p["out"] and q["have"] >= q["need"]:
                gain = self.scaled(q["prize"])
                p.update(money=p["money"] + gain, quest=None, hints=[], orders=p["orders"] + 1)
                news.append(f"{p['name']} xong mật lệnh “{q['text']}”, nhận ${gain}")
        return " · ".join(news)

    @property
    def fine(self):
        return self.scaled(FRAME_FINE)

    def accuse(self, k, n):
        """Người đang tới lượt tố giác: mật lệnh của người k là dòng nghi vấn thứ n. Đúng thì lấy luôn tiền thưởng, sai thì đền tiền cho người bị tố. Mỗi vòng một lần."""
        p, me = self.cur, self.turn
        if self.phase != "roll" or p["told"] == self.round or p["money"] < self.fine or type(k) is not int or not 0 <= k < len(self.players) or k == me:
            return
        q = self.players[k]
        if not q["quest"] or type(n) is not int or not 0 <= n < len(q["hints"]) or q["hints"][n][1]:
            return
        p["told"], text = self.round, q["hints"][n][0]
        if text == q["quest"]["text"]:
            gain = self.scaled(q["quest"]["prize"])
            p["money"] += gain
            q.update(quest=None, hints=[])
            self.deed("snitch", me)
            self.msg = f"{p['name']} tố giác đúng! Mật lệnh của {q['name']} là “{text}”. {p['name']} lấy luôn ${gain} tiền thưởng"
        else:
            q["hints"][n][1] = True
            p["money"] -= self.fine
            q["money"] += self.fine
            self.deed("framed", k)
            self.msg = f"{p['name']} tố oan! {q['name']} không hề nhận lệnh “{text}”, được đền ${self.fine}"
        self.at, self.icon, self.art = -1, "quest", ""
        self.wait("show", 4, self.resume_roll)

    def secret(self, k):
        """Mật lệnh của riêng người k, chỉ gửi cho chính người đó."""
        q = self.players[k]["quest"] if 0 <= k < len(self.players) and self.phase != "lobby" else None
        return q and anhquoc.say({"art": q["art"], "text": q["text"], "have": min(q["have"], q["need"]), "need": q["need"], "prize": self.scaled(q["prize"]), "till": q["till"]})

    def surprise(self, told=False):
        """Đầu mỗi vòng có một chuyện bất ngờ, xong mới tới lượt người đi trước. Trung Cổ: vòng đổi thời loạn thì báo cho cả bàn trước."""
        news, self.order = self.msg, [self.turn, *self.queue]
        self.rose = self.motion = None
        if self.era != "witch":
            self.accused = None
        elif self.accused is None or self.players[self.accused]["out"]:
            self.accused = self.rng.choice([k for k, p in enumerate(self.players) if not p["out"]])
        if self.era and not told and (self.round - ERA_FROM) % ERA_LEN == 0 and self.round <= ERA_FROM + ERA_LEN * ERA_MAX:
            self.twist, self.icon, self.at, self.msg = None, "era", -1, f"Kéo dài tới hết {f'vòng {self.round + ERA_LEN - 1}' if self.round < ERA_FROM + ERA_LEN * ERA_MAX else 'ván'}"

            def begin():
                self.msg = news
                self.surprise(True)
            return self.wait("show", 5, begin)
        self.enlist()
        self.tribute = self.tax_rich() if self.rules["tax"] else None
        if self.tribute:
            rich, poor, paid = self.tribute
            news += f"{' · ' if news else ''}Thuế người giàu: {self.players[rich]['name']} nộp ${paid} cho {self.players[poor]['name']}"
        _, _, _, litter, _, isle = HEAT[self.heat()]
        self.drop("cash", round(LITTER * litter / 2))
        self.drop("peel", round(LITTER * litter / 2))
        for i in [i for i, kind in self.litter.items() if kind == "peel"][:-PEELS]:
            del self.litter[i]  # phải dừng trúng mới hết nên không dọn thì chuối dồn đầy bàn
        if self.round == 1:
            soon = self.rng.choice(["war", "broke", "lost"])  # chưa ai có nhà và gia đình thì hai thời kia chẳng phá được gì
            calm, (hot, peak) = self.rng.choice([k for k in ERAS if k not in (soon, "lawless", *TENSE)]), self.rng.sample(TENSE, 2)
            self.eras = [soon, hot, calm, peak, "lawless"] if self.rules.get("eras") else []  # một thời phá, một thời căng, cứ thế dồn lên
            self.stir(self.rng.choice([k for k in OPENING if self.steady(k) and (not self.castle or k in anhquoc.YEARS)]))
        else:
            if self.castle and not self.rules["mini"] and self.round % VOTE_GAP == 0 and self.era != "roses":  # Vườn Hồng đã có chọn hoa
                self.motion = {"keys": self.deal(2), "picks": {}, "shown": ""}
                self.at, self.icon, self.art, self.msg = -1, "", "", "Nghị viện đang bỏ phiếu"
                return self.wait("vote", 20 if any(p["on"] and not p["out"] for p in self.players) else 1, lambda: self.pass_law(news))
            self.isle_event() if not self.castle and self.rng.random() < isle else self.stir()
        self.unfold(news)

    def vote(self, k, c):
        """Người k bỏ phiếu kín cho tình huống thứ c; bỏ rồi không đổi được. Ai có mặt cũng bỏ xong thì đếm luôn."""
        if self.phase != "vote" or self.players[k]["out"] or k in self.motion["picks"] or type(c) is not int or c not in (0, 1):
            return
        self.motion["picks"][k], self.dirty = c, True
        if all(i in self.motion["picks"] for i, p in enumerate(self.players) if p["on"] and not p["out"]):
            self.deadline = self.now

    def pass_law(self, news):
        """Đếm phiếu rồi cho tình huống thắng xảy ra; ai không bỏ thì không tính, bằng phiếu thì bốc thăm."""
        keys, picks = self.motion["keys"], self.motion["picks"]
        sides = [[self.players[i]["name"] for i in sorted(picks) if picks[i] == c] for c in (0, 1)]
        a, b = map(len, sides)
        won = self.rng.randrange(2) if a == b else int(b > a)
        self.stir(keys[won])
        told = "\n".join(f"{', '.join(s)}: {self.story(k)[1]}" for s, k in zip(sides, keys) if s)
        self.motion["shown"] = f"{told}\nBằng phiếu nên bốc thăm" if a and a == b else told or "Không ai bỏ phiếu nên bốc thăm"
        self.unfold(news)

    def unfold(self, news):
        """Tình huống đầu vòng đã xảy ra: có khi thêm một chuyện nữa, rồi tới lượt người đi trước."""
        first, twice = self.twist, self.rng.random() < TWICE[self.heat()]

        def go():
            self.msg, self.icon, self.again, self.twist = news, "", False, first  # tình huống đầu còn hiệu lực cả vòng thì giữ lại
            self.begin_roll()

        def more():
            self.again = True
            self.stir(instant=True)
            self.wait("show", 5, go)
        self.wait("show", 5, more if twice else go)

    def lead(self, rich, poor):
        """Phần tiền mặt của người giàu bị đem ra tính AID và RICH_TAX: Trung Cổ là cả ví, Ba đảo chỉ phần hơn người nghèo."""
        a, b = self.players[rich]["money"], self.players[poor]["money"]
        return a if self.castle else max(0, a - b)

    def tax_rich(self):
        alive = [i for i, p in enumerate(self.players) if not p["out"]]
        rich, poor = max(alive, key=self.worth), min(alive, key=self.worth)
        paid = round(self.lead(rich, poor) * RICH_TAX)
        if self.worth(rich) == self.worth(poor) or paid <= 0:
            return None
        self.players[rich]["money"] -= paid
        self.players[poor]["money"] += paid
        return [rich, poor, paid]

    # ---- đồng hồ ----
    def wait(self, phase, secs, then):
        if phase == "show":
            secs *= SHOW
        elif phase in THINK and secs >= 5:  # máy và người vắng mặt chỉ được chờ một hai giây, giữ nguyên
            secs *= self.rules["time"] / RULES["time"][0]
        self.phase, self.total, self.then = phase, secs, then
        self.deadline = self.now + secs
        self.dirty = True

    def quick(self, secs, then):
        """Thẻ thường ngày: hiện nhanh hơn thẻ tình huống, cơ hội, cuộc đời."""
        self.wait("show", secs * QUICK, then)

    def pause(self):
        self.paused, self.dirty = not self.paused, True

    def skip(self):
        """Người đang đến lượt đã đọc xong thẻ thì cho qua luôn."""
        if self.phase == "show" and (self.at >= 0 or self.prize) and self.deadline is not None:
            self.deadline = min(self.deadline, self.now)

    def tick(self, now, dt=0.0, inputs=None):
        if self.paused:  # lùi hạn chờ để lúc chơi tiếp còn nguyên thời gian
            if self.deadline is not None:
                self.deadline += now - self.now
            self.now = now
            return
        self.now = now
        if self.phase == "mini":
            inputs = inputs or [(0, 0, False)] * len(self.players)
            self.mini.step(dt, [bots.play(self.mini, i) if p.get("bot") else k for i, (p, k) in enumerate(zip(self.players, inputs))])
            if self.mini.done:
                self.end_mini()
            return
        if self.phase == "intro":
            self.step_demo(dt)
        elif self.phase in THINK and self.deadline is not None:
            bots.board(self)
        if self.deadline is not None and now >= self.deadline:
            then, self.deadline = self.then, None
            then()

    # ---- lượt đi ----
    @property
    def cur(self):
        return self.players[self.turn]

    def begin_roll(self):
        if self.sales:
            return self.sell_off(lambda: self.next_turn() if self.cur["out"] or self.alone else self.begin_roll())
        if self.castle and (won := self.victor()):  # mua bán xong là thắng ngay, khỏi đợi hết lượt
            return self.win(*won)
        p, self.at = self.cur, -1
        if (p["job"], p["skip"]) in (("Công an", "jail"), ("Bán kem", "freeze")):
            self.msg = f"{p['name']} là {p['job']} nên {'được thả ngay' if p['skip'] == 'jail' else 'quen lạnh rồi, không đóng băng nổi'}"
            p["skip"] = ""
        if self.castle and p["skip"] == "jail":
            if p["money"] < BAIL:
                return self.bail(False)
            self.at, self.icon, self.art = p["pos"], "", ""
            self.offer = {"bail": True, "yes": f"Nộp ${BAIL}, đi luôn", "no": "Đổ đôi để ra", "text": f"Nộp phạt rồi đi như thường, hoặc đổ xúc xắc: ra đôi thì thoát và đi luôn, hụt thì ngồi tiếp. Hụt {JAIL_TURNS} lần thì được thả."}
            self.msg = f"{p['name']} đang ở trong ngục"
            return self.wait("buy", 20 if p["on"] else 1, lambda: self.decide(False))
        if p["skip"]:
            self.msg = f"{p['name']} {'ngồi tù' if p['skip'] == 'jail' else 'bị đóng băng'}, mất lượt này"
            self.icon, p["skip"] = p["skip"], ""
            self.quick(2.2, self.next_turn)
        else:
            self.used = self.raised = False
            self.wait("roll", 25 if p["on"] else 1.5, self.roll)

    def bail(self, paid):
        """Trung Cổ: ra ngục bằng tiền thì đổ xúc xắc như thường; không thì đổ đôi mới thoát, hụt đủ số lần thì được thả vào lượt sau."""
        p = self.cur
        if paid:
            p.update(money=p["money"] - BAIL, skip="", tries=0)
            self.pot += BAIL
            self.begin_roll()
            self.msg = f"{p['name']} nộp ${BAIL} ra ngục"
            return
        self.dice, self.meet, p["immune"] = [self.rng.randint(1, 6), self.rng.randint(1, 6)], None, False
        self.thrown += 1
        if self.dice[0] == self.dice[1]:
            p.update(skip="", tries=0)
            self.msg = f"{p['name']} đổ đôi {self.dice[0]}, thoát ngục!"
            return self.walk(sum(self.dice))
        p["tries"] += 1
        self.msg, self.icon = f"{p['name']} đổ {self.dice[0]} và {self.dice[1]}, vẫn ở trong ngục", "jail"
        if p["tries"] >= JAIL_TURNS:
            p.update(skip="", tries=0)
            self.msg = f"{p['name']} đổ hụt {JAIL_TURNS} lần, được thả. Lượt sau đi như thường"
        self.quick(2.5, self.next_turn)

    # ---- xây nhà từ xa ----
    def full(self, i):
        """Chủ ô i có đang giữ đủ cả bộ của ô đó không."""
        return self.owner[i] >= 0 and all(self.owner[j] == self.owner[i] for j, u in enumerate(self.tiles) if u.get("group") == self.tiles[i]["group"])

    def top(self, i):
        """Số nhà nhiều nhất được xây ở ô i. Trung Cổ: phải đủ bộ màu, bến xe và công xưởng thì không xây được."""
        return MAX_LEVEL if not self.castle else HOTEL if "build" in self.tiles[i] and self.full(i) else 0

    def sites(self):
        """Những ô người đang tới lượt xây được ngay: [[ô, giá]]. Trung Cổ: ô trong bộ đủ màu, xây đều tay. Ba đảo: mỗi lượt một căn, ô nào của mình cũng được."""
        if self.phase != "roll" or self.twist == "blackout":
            return []
        if not self.castle:
            half = 2 if self.cur["job"] == "Thợ xây" else 1
            mine = [[i, self.price(i) // half] for i, o in enumerate(self.owner) if o == self.turn and self.level[i] < REMOTE and not self.raised]
            return sorted(([i, c] for i, c in mine if c <= self.cur["money"]), key=lambda x: -self.price(x[0]))
        out = []
        for gr in self.sets(self.turn)[0]:
            js = [j for j, t in enumerate(self.tiles) if t.get("group") == gr and "build" in t]
            low = min((self.level[j] for j in js), default=HOTEL)
            cost = [self.tiles[j]["build"] // (2 if self.cur["job"] == "Thợ xây" else 1) for j in js]
            out += [[j, c] for j, c in zip(js, cost) if self.level[j] == low < HOTEL and c <= self.cur["money"]]
        return out

    def build(self, tile):
        cost = next((c for i, c in self.sites() if type(tile) is int and i == tile), None)
        if cost is None:
            return
        self.cur["money"] -= cost
        self.level[tile] += 1
        self.raised = True
        self.deed("build", self.turn)
        self.msg = f"{self.cur['name']} xây {'khách sạn' if self.castle and self.level[tile] == HOTEL else f'căn nhà thứ {self.level[tile]}'} ở {self.tiles[tile]['name']}"
        self.wait("roll", 25 if self.cur["on"] else 1.5, self.roll)  # xây xong thì tính giờ lại để còn xây tiếp

    # ---- trả giá mảnh cuối của một bộ màu ----
    def wishes(self):
        """Những ô người đang tới lượt được trả giá: mảnh cuối của bộ mình đang gom, đang có chủ. [[ô, giá thấp nhất]]."""
        if self.phase != "roll" or (self.cur["bought"] and not self.castle) or self.round < self.cur["calls"]:  # phòng chờ có thể chưa có ai
            return []
        p, times = self.cur, CASTLE_LAST if self.castle else LAST
        last = [i for js in self.sets(self.turn)[1].values() for i in js if self.owner[i] >= 0]
        return [[i, times * self.value(i)] for i in last if p["money"] >= times * self.value(i)]

    def ask_last(self, tile, amount):
        floor = next((cost for i, cost in self.wishes() if type(tile) is int and i == tile), None)
        if floor is None or type(amount) is not int or not floor <= amount <= self.cur["money"]:
            return
        host = self.owner[tile]
        boss = self.players[host]
        self.offer, self.at, self.icon, self.art = {"tile": tile, "host": host, "price": amount}, tile, "", ""
        self.msg = f"{self.cur['name']} trả ${amount} cho {self.tiles[tile]['name']}. {boss['name']} có bán không?"
        self.wait("ask", 15 if boss["on"] else 1, lambda: self.reply(host, False))

    def reply(self, k, yes):
        """Chủ đất bán hay giữ; giữ thì không mất gì. Xong thì người hỏi đổ xúc xắc như thường."""
        if self.phase != "ask" or k != self.offer["host"]:
            return
        if "plea" in self.offer:
            return self.answer(k, yes)
        o, self.offer = self.offer, None
        if "fee" in o:
            return self.seize(o, k, yes)
        p, boss, name = self.cur, self.players[k], self.tiles[o["tile"]]["name"]
        if yes:
            p["money"] -= o["price"]
            boss["money"] += o["price"]
            self.owner[o["tile"]], p["bought"] = self.turn, True
            self.msg = f"{boss['name']} bán {name} cho {p['name']} với giá ${o['price']}, đủ bộ màu!"
        else:
            p["calls"] = self.round + LAST_WAIT
            self.msg = f"{boss['name']} không bán {name}. {p['name']} chờ {LAST_WAIT} vòng nữa mới được hỏi tiếp"

        def back():
            self.at = -1
            self.wait("roll", 25 if p["on"] else 1.5, self.roll)
        self.wait("show", 3, back)

    # ---- vật phẩm ----
    def draw_item(self):
        calm = not self.heat()  # đầu ván chưa có món đánh văng người khác đi chỗ khác
        return self.rng.choices(list(ITEMS), [0 if calm and k in ("rocket", "punch") else SHIELD_ODDS if k == "shield" else 1 for k in ITEMS])[0]

    def steady(self, key):
        """Tình huống này lúc này có dùng được không: không ném cả bàn đi khi chưa tới lúc, không nói chuyện túi đồ khi ván không có đồ."""
        return (self.rules["items"] or key not in BAGGY) and (key not in TOSS or self.heat() > 0 and self.round - self.tossed >= TOSS_GAP)

    def give(self, pid):
        """Thêm một món ngẫu nhiên; túi đầy hoặc ván không có đồ thì đổi thành tiền. Trả về mô tả."""
        p = self.players[pid]
        if not self.rules["items"]:
            p["money"] += 100
            return "nhận $100"
        if len(p["items"]) >= BAG:
            p["money"] += 100
            return "túi đầy, đổi lấy $100"
        key = self.draw_item()
        p["items"].append(key)
        return f"nhận {ITEMS[key][0]}"

    def use_item(self, slot, target):
        """Người đang đến lượt dùng một món trước khi đổ xúc xắc, mỗi lần đổ tối đa một món."""
        me, p = self.turn, self.cur
        if self.phase != "roll" or self.used or me == self.locked or self.twist == "puritan" or type(slot) is not int or not 0 <= slot < len(p["items"]):
            return
        key = p["items"][slot]
        if key == "shield":
            return
        if ITEMS[key][2]:
            if type(target) is not int or not 0 <= target < len(self.players) or target == me or self.players[target]["out"]:
                return
        else:
            target = me
        p["items"].pop(slot)
        self.at = -1
        self.used, self.icon = True, key
        p["stats"]["used"] += 1
        q, name = self.players[target], p["name"]
        bully = target != me and q["immune"]  # cố đánh hội đồng: mất trắng món đồ, người kia không sao
        blocked = bully or target != me and "shield" in q["items"]
        self.fx = {"n": (self.fx or {"n": 0})["n"] + 1, "key": key, "from": me, "to": target, "blocked": blocked}
        q["stats"]["hits"] += target != me and not bully
        if not blocked:
            self.deed("hit", me, target)
        q["immune"] = target != me  # chống dồn đòn: miễn vật phẩm cho tới khi tự đổ xúc xắc, lượt bị mất không tính
        tier = self.tiles[q["pos"]]["tier"]
        if bully:
            self.icon, self.msg = "shield", f"{name} định đánh hội đồng {q['name']}: mất trắng {ITEMS[key][0]}!"
        elif blocked:
            q["items"][q["items"].index("shield")] = key  # đỡ xong thì giữ luôn món vừa bị ném
            q["worn"] = 0
            self.icon, self.msg = "shield", f"{q['name']} giơ khiên đỡ {ITEMS[key][0]} của {name}, giữ luôn món đó!"
        elif key == "rocket":
            q.update(pos=self.behind(q["pos"], 5), fly=True)
            self.msg = f"{name} nã tên lửa vào {q['name']}: văng 5 ô, rơi ${self.scaled(ROCKET)} cho {name} nhặt"
            self.pay(target, self.scaled(ROCKET), me)  # để tiền bay mất thì người bắn lỗ: nạn nhân nghèo đi nên góp quỹ chung (levy) ít đi
        elif key == "punch":
            got = min(q["money"], self.scaled(WALLET))
            q["money"], p["money"] = q["money"] - got, p["money"] + got
            if tier:
                (off, n), (low, m), i = RINGS[tier], RINGS[tier - 1], q["pos"]
                while i >= off + n:  # đang ở lối tắt: tính từ chỗ nó nhập lại
                    i = self.tiles[i]["next"][0]
                q.update(pos=low + round((i - off) / n * m) % m, fly=True)
                self.msg = f"{name} đấm {q['name']} rơi xuống tầng {tier}, nhặt được ${got} rơi ra"
            else:
                q.update(pos=self.jail, fly=True, skip="jail")
                q["stats"]["jail"] += 1
                self.msg = f"{name} đấm {q['name']} bay thẳng vào tù, nhặt được ${got} rơi ra"
        elif key == "magnet":
            got = self.steal(q, p, MAGNET, PULL)
            self.msg = f"{name} hút ${got} của {q['name']}"
        elif key == "ice":
            q["skip"] = q["skip"] or "freeze"
            self.msg = f"{name} đóng băng {q['name']}, mất lượt tới"
        elif key == "hammer":
            lands = [i for i, o in enumerate(self.owner) if o == target]
            if lands:
                i = max(lands, key=self.value)
                self.msg = f"{name} nện búa vào {self.tiles[i]['name']} của {q['name']}"
                if self.level[i]:
                    self.level[i] = max(0, self.level[i] - 2)
                else:  # không cướp đất: một món đồ mà phá được bộ màu thì quá mạnh
                    self.msg += f", đền ${self.scaled(FENCE)} sửa rào"
                    self.pay(target, self.scaled(FENCE))
            else:
                self.msg = f"{name} nện búa hụt, {q['name']} chưa có đất"
        elif key == "mine":
            i = p["pos"]
            for _ in range(MINES):
                self.mines[i] = me
                i = self.tiles[i]["next"][0]
            self.msg = f"{name} vừa gài mìn đâu đó…"
        else:
            p["boost"] = True
            self.msg = f"{name} lắc xúc xắc đôi, đi gấp đôi, khỏi trả tiền thuê!"
        self.quick(2.4, self.resume_roll)

    def resume_roll(self):
        if sum(not p["out"] for p in self.players) <= 1:
            return self.finish()
        self.wait("roll", 20 if self.cur["on"] else 1.5, self.roll)

    def roll(self):
        p = self.cur
        p["immune"], self.meet = False, None
        self.tipsy = self.twist == "drunk" and self.rng.random() < 0.5
        self.dice = [self.rng.randint(1, 6), self.rng.randint(1, 6)]
        self.thrown += 1
        self.doubles = self.doubles + 1 if self.dice[0] == self.dice[1] else 0
        p["stats"]["doubles"] += self.doubles > 0
        if self.doubles:
            self.deed("double", self.turn)
        self.msg = f"{p['name']} đổ được {sum(self.dice)}"
        if self.twist == "wager" and sum(self.dice) % 2:
            paid = min(100, p["money"])
            p["money"], self.pot = p["money"] - paid, self.pot + paid
            self.msg += f", số lẻ nên nộp ma ${paid}"
        elif self.twist == "wager":
            p["money"] += 150
            self.msg += ", số chẵn nên được ma cho $150"
        elif self.twist == "sixseven" and sum(self.dice) in (6, 7):
            p["money"] += 670
            self.msg += ", SÁU BẢY! Ẵm $670"
        if self.doubles == 3:
            self.msg = f"{p['name']} đổ đôi 3 lần: vào tù!"
            self.go_jail()
            self.wait("show", 3, self.next_turn)
        else:
            steps = sum(self.dice) + 3 * (self.twist == "tailwind")
            if self.twist == "npc":
                steps = 7
                self.msg += ", nhưng NPC chỉ biết đi 7 ô"
            if self.twist == "dice3":
                third = self.rng.randint(1, 6)
                steps += third
                self.msg += f" + hột thứ ba {third}"
            if self.twist == "fog":
                lost = self.rng.randint(-2, 4)
                steps = max(1, steps + lost)
                self.msg += f", lạc trong sương {lost:+} ô" if lost else ", may mà không lạc"
            if self.twist == "slowmo":
                steps = (steps + 1) // 2
            times, self.free = 1 + p["boost"] + (self.twist == "speed"), p["boost"]
            if times > 1:
                p["boost"], steps = False, steps * times
                self.msg += f" x{times} = {steps}"
            if self.tipsy:
                self.msg += ", say quá nên đi giật lùi"
            self.walk(steps)

    def behind(self, i, steps):
        for _ in range(steps):
            i = next(j for j, t in enumerate(self.tiles) if i in t["next"])
        return i

    def walk(self, steps, way=None):
        """Đi từng ô; tới ngã rẽ thì dừng lại hỏi. way: lối vừa chọn ở ngã rẽ đang đứng."""
        p, i, self.chain, path = self.cur, self.cur["pos"], 0, []
        secs = 1.4 if way is None else 0.5  # client chờ xúc xắc 0.9s rồi nhảy 0.22s mỗi ô
        back = self.twist == "reverse" or self.tipsy  # đi lùi thì không có ngã rẽ
        while steps and (back or way is not None or len(self.tiles[i]["next"]) == 1):
            i, way, steps = self.behind(i, 1) if back else self.tiles[i]["next"][way or 0], None, steps - 1
            path.append(i)
            t = self.tiles[i]
            if t["type"] == "go":
                pay = (CASTLE_GO if self.castle else GO_PAY[t["tier"]]) + 300 * (p["job"] == "Shipper")
                p["money"] += pay
                self.msg += f" · qua {t['name']} +${pay}"
        fees = sum(map(self.toll, path if steps else path[:-1]))  # ô dừng hẳn thì trả tiền thuê, không tính thuế nhập cảnh
        if fees:
            self.msg += f" · thuế nhập cảnh ${fees}"
        found = [j for j in path if self.litter.get(j) == "cash"]
        for j in found:
            del self.litter[j]
        if found:
            p["money"] += LOOSE * len(found)
            self.msg += f" · nhặt ${LOOSE * len(found)} rơi trên đường"
        p["stats"]["steps"] += len(path)
        close, j = set(path), i
        for _ in range(0 if steps else 10 if self.twist == "party" else 3):  # đứng ngay phía trước chỗ dừng cũng coi như gặp nhau
            j = self.tiles[j]["next"][0]
            close.add(j)
        seen = [j for j, q in enumerate(self.players) if j != self.turn and not q["out"] and q["pos"] in close]
        self.brush([j for j in seen if not steps])
        if seen and self.meet is None and self.rng.random() < (1 if self.twist == "party" else MEET):
            self.meet = self.rng.choice(seen)
        p.update(pos=i, fly=False)
        if self.treasure in path:
            self.loot()
        if self.turn in self.hunters and self.players[self.wanted]["pos"] in path:
            self.hunters.remove(self.turn)
            got = min(BOUNTY, self.players[self.wanted]["money"])
            self.players[self.wanted]["money"] -= got
            p["money"] += got
            self.msg += f" · tóm được {self.players[self.wanted]['name']}, cướp ${got}!"
        self.path = {"n": (self.path or {"n": 0})["n"] + 1, "who": self.turn, "tiles": path}
        self.wait("move", secs + 0.22 * len(path), (lambda: self.fork(steps)) if steps else self.land if self.meet is None else self.greet)

    def fork(self, steps):
        ways = []
        for j in self.tiles[self.cur["pos"]]["next"]:
            to, left = j, steps - 1
            while left and len(self.tiles[j]["next"]) == 1:
                j, left = self.tiles[j]["next"][0], left - 1
            ways.append({"to": to, "end": -1 if left else j})  # -1: còn gặp ngã rẽ nữa
        self.offer, self.msg = {"steps": steps, "ways": ways}, f"{self.cur['name']} chọn đường, còn {steps} ô"
        self.wait("fork", 10 if self.cur["on"] else 1, lambda: self.take(0))

    def take(self, k):
        if self.phase != "fork" or type(k) is not int or not 0 <= k < len(self.offer["ways"]):
            return
        steps, self.offer, self.msg = self.offer["steps"], None, f"{self.cur['name']} {'rẽ lối tắt' if k else 'đi đường chính'}"
        self.walk(steps, k)

    def fly(self, pos, secs=1.3):
        """Bị đưa thẳng tới ô khác, kể cả khác tầng."""
        p, self.chain = self.cur, self.chain + 1
        p.update(pos=pos, fly=True)
        if pos == 0:
            pay = (CASTLE_GO if self.castle else GO_PAY[0]) + 300 * (p["job"] == "Shipper")
            p["money"] += pay
            self.msg = f"{p['name']} về Xuất phát +${pay}"
        if pos == self.treasure:
            self.loot()
        self.wait("move", secs, self.land)

    def loot(self):
        """Người đang đi nhặt kho báu; rương mới hiện ở chỗ khác, càng về cuối ván càng to."""
        got = self.pot * (1 + (self.cur["job"] == "Thợ săn kho báu"))
        self.cur["money"] += got
        self.deed("chest", self.turn)
        self.msg += f" · nhặt KHO BÁU +${got}!"
        busy = {p["pos"] for p in self.players} | {self.treasure}
        self.treasure = self.rng.choice([i for i in range(1, len(self.tiles)) if i not in busy])
        self.pot = POT + POT_GROW * (self.round - 1) // 2

    def go_jail(self):
        self.cur.update(pos=self.jail, fly=True, skip="jail")
        self.cur["stats"]["jail"] += 1
        self.icon = "gojail"
        self.doubles = 0

    def greet(self):
        """Chuyện giữa người đang đi và người vừa chạm mặt, xong rồi mới tới ô đích."""
        a, b, rng = self.cur, self.players[self.meet], self.rng
        self.deed("meet", self.turn, self.meet)
        self.deed("meet", self.meet, self.turn)
        meets = anhquoc.MEETS if self.castle else MEETS
        text, kind, n, self.art = rng.choice(meets)
        if kind == "place" and not self.heat():
            text, kind, n, self.art = meets[0]
        won, lost = rng.sample([a, b], 2)
        if kind in ("gift", "swap") and not (b["items"] and (kind == "gift" and len(a["items"]) < BAG or kind == "swap" and a["items"])):
            text, kind, n, self.art = meets[0]  # không có đồ để đưa thì oẳn tù tì
        giver, taker = {"duel": (lost, won), "to_a": (b, a), "to_b": (a, b), "lose_b": (b, None)}.get(kind, (None, None))
        if giver:
            n = min(n, giver["money"])
            giver["money"] -= n
            if taker:
                taker["money"] += n
        elif kind == "both":
            for q in (a, b):
                q["money"] = max(0, q["money"] + n)
        elif kind == "gift":
            a["items"].append(b["items"].pop(rng.randrange(len(b["items"]))))
        elif kind == "swap":
            i, j = rng.randrange(len(a["items"])), rng.randrange(len(b["items"]))
            a["items"][i], b["items"][j] = b["items"][j], a["items"][i]
        elif kind == "job":
            for k in ("job", "salary"):
                a[k], b[k] = b[k], a[k]
        elif kind == "place":
            a["pos"], b["pos"] = b["pos"], a["pos"]
            a["fly"] = b["fly"] = True
        self.at, self.icon = a["pos"], "meet"
        self.msg = text.format(a=a["name"], b=b["name"], w=won["name"], l=lost["name"], n=abs(n))
        for q in (a, b):
            if q["job"] == "Bán trà đá":
                q["money"] += 150
                self.msg += f" · {q['name']} bán trà được $150"

        def go_on():
            self.meet = None
            self.land()
        self.wait("show", 3, go_on)

    def land(self):
        p, i = self.cur, self.cur["pos"]
        t, name, self.at, self.art, self.tale = self.tiles[i], self.cur["name"], i, "", ""
        boss = self.mines.get(i, self.turn)
        if boss != self.turn:
            del self.mines[i]
            wild = boss < 0  # mìn của tình huống "Bãi mìn", không thuộc về ai
            if wild or not self.players[boss]["out"]:
                self.icon, self.msg = "mine", f"BÙM! {name} đạp mìn{'' if wild else ' của ' + self.players[boss]['name']}, mất ${self.scaled(BLAST)}"
                self.fx = {"n": (self.fx or {"n": 0})["n"] + 1, "key": "mine", "from": self.turn, "to": self.turn, "blocked": False, "hit": True}
                self.pay(self.turn, self.scaled(BLAST), None if wild else boss)
                return self.wait("show", 2.6, self.end_turn if p["out"] else self.land)
        if self.litter.get(i) == "peel" and self.chain < 3:
            del self.litter[i]
            n = self.rng.randint(2, 6)
            for _ in range(n):
                i = self.tiles[i]["next"][0]
            self.icon, self.art, self.msg = "peel", "banana", f"{name} đạp vỏ chuối, trượt một mạch thêm {n} ô!"
            return self.wait("show", 2, lambda: self.fly(i))
        kind = t["type"]
        self.deed("visit", self.turn, t["name"])
        self.icon = "" if kind in ("land", "go", "jail", "station", "park") else t.get("key", kind)  # ô vừa giẫm, để client hiện thông báo to
        if self.chain > 2 and kind != "land":  # bị hất tới hất lui đủ rồi, dừng để lượt chơi không kéo dài mãi
            self.msg = f"{name} choáng váng dừng ở {t['name']}"
        elif kind == "land":
            o = self.owner[i]
            if (o == self.turn or o < 0) and self.twist == "blackout":
                self.msg = f"{name} tới {t['name']} nhưng mất điện, không ai làm giấy tờ, đành đi về"
            elif o == self.turn or o < 0:
                up = o == self.turn
                cost = self.price(i) // (4 if p["job"] == "Thợ xây" else 2) if up else self.price(i) * (3 if p["job"] == "Môi giới nhà đất" else 4) // (8 if self.twist == "flash" else 4)
                if p["money"] >= cost and not (up and (self.castle or self.level[i] >= MAX_LEVEL)):
                    verb = "Nâng cấp" if up else "Mua"
                    same = sum(self.owner[j] == self.turn for j, u in enumerate(self.tiles) if u.get("group") == t["group"])
                    self.offer = {"tile": i, "cost": cost, "up": up, "title": f"{verb} {t['name']}?", "yes": f"{verb} ${cost}", "rents": self.ladder(i), "step": self.level[i] + up if "kind" not in t else same,
                                  "text": self.pitch(i, same) if self.castle else f"Thu thuê ${(full := int(self.base_rent(i, self.level[i] + up)))}, nhập cảnh ${int(full * TOLL)} · Cùng màu: {same}/3"}
                    return self.wait("buy", 20 if p["on"] else 1, lambda: self.decide(False))
                self.msg = f"{name} về nhà mình ở {t['name']}" if up else f"{name} không đủ tiền mua {t['name']}"
            else:
                rent = self.owed(i)
                cost = int(max(BUYOUT[2 if t["group"] in self.sets(o)[0] else 0] * self.value(i), BUYOUT[1] * rent) * (0.75 if p["job"] == "Môi giới nhà đất" else 1))
                calm = self.round <= self.calm.get(i, 0)
                if self.castle:
                    return self.squat(i, rent, calm)
                if p["money"] >= cost and not calm:
                    owner = self.players[o]["name"]
                    self.offer = {"tile": i, "cost": cost, "up": False, "rent": rent, "rents": self.ladder(i), "step": self.level[i], "title": f"{t['name']} của {owner}", "yes": f"Đòi mua, từ ${cost}", "no": f"Được nhận ${rent}" if self.twist == "mirror" else f"Trả thuê ${rent}" if rent else "Ở miễn phí",
                                  "text": f"Đất của {owner}. Trả thuê rồi đi tiếp, hay đòi mua{' cả nhà' if self.level[i] else ''}? {owner} được cộng thêm vào giá, rồi cả bàn cùng đấu."}
                    return self.wait("buy", 24 if p["on"] else 4, lambda: self.decide(False))  # gồm cả lúc diễn cảnh ghé nhà
                self.pay_rent(i)
                if calm:
                    self.msg += " · đất vừa giữ được, chưa ai đòi mua tiếp được"
                return self.quick(4, self.end_turn)
        elif kind == "tax":
            free = p["job"] == "Kế toán"
            self.msg = f"{name} làm sổ sách khéo, khỏi nộp thuế" if free else f"{name} nộp thuế ${t['price']}"
            self.pay(self.turn, 0 if free else t["price"])
        elif kind == "gojail":
            self.msg = f"{name} bị bắt vào tù!"
            self.go_jail()
        elif kind == "arena" and not self.rules["mini"]:
            self.msg = f"{name} tới Đấu trường, nhưng ván này không có mini game"
        elif kind == "arena":
            self.msg = f"{name} mở Đấu trường! Tất cả vào mini game"
            return self.wait("show", 2.5, lambda: self.next_turn(force_mini=True))
        elif kind == "chance":
            return self.card()
        elif kind == "life":
            return self.life()
        elif kind == "job":
            return self.job_fair()
        elif kind == "gift":
            self.msg = f"{name} mở quà: {self.give(self.turn)}"
        elif kind in ("ladder", "slide", "event"):
            p["stats"]["events"] += 1
            return self.event(t.get("key", kind))
        else:
            self.msg = f"{name} {'nghỉ chân miễn phí' if kind == 'park' else 'dừng'} ở {t['name']}"
        self.quick(2.5, self.end_turn)

    def squat(self, i, rent, calm):
        """Trung Cổ: dừng ở đất người khác thì trả thuê, rồi được đòi chiếm với giá gấp đôi; chủ còn tiền thì được nộp vào rương để giữ (HOLD). Bộ đã đủ màu và ô vừa đổi chủ hoặc vừa giữ được thì không ai chiếm được."""
        t, p, owner = self.tiles[i], self.cur, self.players[self.owner[i]]["name"]
        cost = int(BUYOUT[0] * self.value(i) * (0.5 if self.twist == "jungle" else 1) * (0.75 if p["job"] == "Môi giới nhà đất" else 1))
        why = "bộ đã đủ màu" if self.twist != "breach" and t["group"] in self.sets(self.owner[i])[0] else "đất đang được yên" if calm else "đang giới nghiêm" if self.twist == "blackout" else ""
        earns, fee = self.twist == "mirror", round(HOLD * self.value(i))
        if self.players[self.owner[i]]["money"] < fee + (rent if earns else 0):
            fee = 0  # chủ không đủ tiền giữ
        if why or p["money"] < cost + (0 if earns else rent):
            self.pay_rent(i)
            self.msg += f" · {why}, không chiếm được" if why else ""
            return self.quick(4, self.end_turn)
        self.offer = {"tile": i, "cost": cost, "up": False, "rent": rent, "fee": fee, "rents": self.ladder(i), "step": self.level[i] if "kind" not in t else sum(o == self.owner[i] for o, u in zip(self.owner, self.tiles) if u.get("group") == t["group"]) - 1, "title": f"{t['name']} của {owner}", "yes": f"Chiếm đất ${cost}", "no": f"Chỉ nhận ${rent}" if earns else f"Chỉ trả thuê ${rent}" if rent else "Ở miễn phí",
                      "text": f"{f'Nhận ${rent}' if earns else f'Trả thuê ${rent}' if rent else 'Ở miễn phí'} xong, đưa thêm ${cost} cho {owner} là lấy được đất{' cả nhà' if self.level[i] else ''}. " + (f"{owner} muốn giữ thì phải nộp ${fee} vào Kho báu vua John." if fee else f"{owner} không đủ tiền để giữ.")}
        self.wait("buy", 24 if p["on"] else 4, lambda: self.decide(False))

    def ladder(self, i):
        """Tiền thuê ô i ở từng cấp nhà, bến xe ngựa thì theo số bến. Công xưởng tính theo xúc xắc nên không có.
        Đất trống thì tính như người đang tới lượt đã mua. Bỏ qua tình huống của vòng này vì nó sắp hết."""
        kind = self.tiles[i].get("kind")
        if kind == "works":
            return None
        if kind == "coach":
            return [round(COACH_RENT * 2 ** k * self.rise) for k in range(4)]
        old = self.owner[i], self.level[i], self.twist
        out, self.twist = [], None
        if old[0] < 0:
            self.owner[i] = self.turn
        for self.level[i] in range(len(CASTLE_RENT) if self.castle else MAX_LEVEL + 1):
            out.append(self.rent(i))
        self.owner[i], self.level[i], self.twist = old
        return out

    def pitch(self, i, same):
        """Trung Cổ: lời mời mua ô i, khi người đi đang có same ô cùng bộ."""
        t, size = self.tiles[i], sum(u.get("group") == self.tiles[i]["group"] for u in self.tiles)
        more = f" · Thuê tăng {CASTLE_RISE:.0%} mỗi vòng"
        if t.get("kind") == "coach":
            return f"Thuê ${round(COACH_RENT * self.rise)}, có thêm mỗi bến lại gấp đôi, đủ bốn bến ${round(COACH_RENT * 8 * self.rise)} · Đang có {same}/{size}{more}"
        if t.get("kind") == "works":
            return f"Thuê bằng {self.times[0]} lần xúc xắc, có cả hai thì {self.times[1]} lần · Đang có {same}/{size}{more}"
        rents = [round(self.price(i) * k * self.rise) for k in CASTLE_RENT]
        return f"Thuê ${rents[0]}, đủ bộ ${2 * rents[0]}, một nhà ${rents[1]}, khách sạn ${rents[-1]} · Cùng màu: {same}/{size}{more}"

    def owed(self, i):
        """Tiền thuê người đang đi phải trả ở ô i, sau khi giảm."""
        if (self.vip == self.turn or self.free) and self.twist != "mirror":
            return 0
        return int(self.rent(i) * self.discount(self.turn, self.owner[i]) * (0.5 if self.era == "pirates" and self.owner[i] == self.leader() else 1) * (0.75 if self.cur["job"] == "Luật sư" else 1))

    def pay_rent(self, i):
        p, o, full, rent = self.cur, self.owner[i], self.rent(i), self.owed(i)
        name, place = p["name"], self.tiles[i]["name"]
        off = f" (giảm {100 - round(100 * rent / full)}% {'nhờ giỏi luật' if p['job'] == 'Luật sư' else 'nhờ giấy phép cướp biển' if self.castle else 'vì nghèo hơn'})" if rent < full else ""
        self.msg = f"{name} trả ${rent} tiền thuê {place} cho {self.players[o]['name']}{off}" if rent else f"{'Thắng mini game có khác' if self.vip == self.turn else 'Phóng nhanh quá' if self.free else 'Đình công'}! {name} ở {place} miễn phí"
        if self.twist == "mirror":  # gương thần: chủ đất trả ngược cho người dừng chân
            self.msg = f"Gương thần! {self.players[o]['name']} phải trả {name} ${rent} vì dám có đất ở {place}"
            return self.pay(o, rent, self.turn)
        p["stats"]["rent"] += rent
        if rent:
            self.deed("payto", self.turn, o)
            self.deed("rentfrom", o, self.turn)
        self.pay(self.turn, rent, o)

    def card(self):
        if self.castle and (self.cur["married"] or self.cur["kids"] or self.cur["shop"]) and self.rng.random() < GRIEF:
            return self.tell(sad=True)
        deck = anhquoc.CARDS if self.castle else CARDS
        text, kind, v, self.art = self.rng.choice(deck if self.rules["items"] else [c for c in deck if c[1] != "item"])
        me = self.turn
        self.msg = f"Cơ hội của {self.cur['name']}: {text}"
        if self.cur["job"] == "Thầy bói":
            self.cur["money"] += 200
            self.msg += " · bói trúng phóc, +$200"
        after = self.end_turn
        if kind == "goto" and v == JAIL:
            self.go_jail()
        elif kind == "goto":
            after = lambda: self.fly(v)
        elif kind == "money":
            if v > 0:
                self.cur["money"] += v
            else:
                self.pay(me, -v)
        elif kind == "freeze":
            self.cur["skip"] = "freeze"
        elif kind == "item":
            self.msg += f": {self.give(me)}"
        elif kind == "gamble":
            if self.rng.random() < 0.5:
                self.cur["money"] += v
                self.msg += f" Ai ngờ thật! Nhận ${v}"
            else:
                self.msg += f" Toang! Mất ${v}"
                self.pay(me, v)
        elif kind == "share":
            q = self.rng.choice([q for i, q in enumerate(self.players) if i != me and not q["out"]])
            pot = q["money"] + self.cur["money"]
            self.cur["money"], q["money"] = pot - pot // 2, pot // 2
            self.msg += f" {q['name']}, mỗi người ${pot // 2}"
        elif kind in ("prank", "sleepy"):
            q = self.rng.choice([q for i, q in enumerate(self.players) if i != me and not q["out"]])
            if kind == "prank":
                q.update(pos=self.rng.choice([i for i in range(len(self.tiles)) if i not in (q["pos"], self.treasure)]), fly=True)
                self.msg += f" {q['name']}, bay tới {self.where(q['pos'])}"
            else:
                q["skip"] = q["skip"] or "freeze"
                self.msg += f" {q['name']}"
        else:
            for i, q in enumerate(self.players):
                if i != me and not q["out"] and not self.cur["out"]:
                    self.pay(i, v, me) if v > 0 else self.pay(me, -v, i)
        self.wait("show", 3.5, after)

    def wreck(self, j):
        """Phá một ô đất: sập một căn nhà, chưa có nhà thì mất đất. Trả về mô tả."""
        place, who = self.tiles[j]["name"], self.players[self.owner[j]]["name"]
        if self.level[j]:
            self.level[j] -= 1
            return f"{place}, {who} mất một căn nhà"
        self.owner[j] = -1
        return f"{place}, {who} mất trắng"

    def reshuffle(self):
        """Xáo nội dung các ô trên từng tầng; đất mang theo chủ, nhà và giá. Ô đầu tầng, nhà tù, đấu trường, cáp treo, cầu trượt, ga đứng yên."""
        fixed, keep = {"go", "jail", "gojail", "ladder", "slide", "station", "arena"}, ("tier", "x", "z", "next")
        for off, n in self.rings:
            spots = [i for i in range(off, off + n) if self.tiles[i]["type"] not in fixed]
            snap = {i: ({k: v for k, v in self.tiles[i].items() if k not in keep}, self.owner[i], self.level[i], self.market[i], (self.before or {}).get(i)) for i in spots}
            for i, j in zip(spots, self.rng.sample(spots, len(spots))):  # ô i nhận nội dung của ô j
                body, self.owner[i], self.level[i], self.market[i], was = snap[j]
                t = self.tiles[i]
                for k in [k for k in t if k not in keep]:
                    del t[k]
                t.update(body)
                if self.before is not None:
                    self.before.pop(i, None) if was is None else self.before.__setitem__(i, was)

    def deal(self, n, instant=False):
        """Mấy tình huống sắp tới hợp nhịp ván, chưa bỏ khỏi chồng bài; hết bộ mới lặp lại. instant: chỉ loại xảy ra ngay, không kéo dài cả vòng."""
        pool = ERAS[self.era][3] if self.era else MILD & anhquoc.YEARS.keys() if self.castle else [k for k in TWISTS if k not in CASTLE_ONLY and strength(k) in HEAT[self.heat()][2]]
        fits = lambda k: k in pool and self.steady(k) and not (instant and TWISTS[k][3])
        if sum(map(fits, self.deck)) < n:
            self.deck = self.rng.sample(list(TWISTS), len(TWISTS))
        return [k for k in reversed(self.deck) if fits(k)][:n]

    def stir(self, key=None, instant=False):
        """Rút một tình huống cho cả bàn. key: chỉ định sẵn."""
        key = key or self.deal(1, instant)[0]
        if key in self.deck:
            self.deck.remove(key)
        self.twist, rng = key, self.rng
        self.tossed = self.round if key in TOSS else self.tossed
        key, alive = self.twist, [i for i, p in enumerate(self.players) if not p["out"]]
        ps = [self.players[i] for i in alive]
        self.icon, self.msg, self.spot = "twist", self.story(key)[2], -1
        lands = [i for i, t in enumerate(self.tiles) if t["type"] == "land"]
        if key == "chase":
            self.wanted = max(alive, key=self.worth)
            self.hunters = set(alive) - {self.wanted}
            for i in self.hunters:
                self.players[i].update(pos=self.behind(self.players[self.wanted]["pos"], rng.randint(2, 7)), fly=True)
            self.msg = f"{self.players[self.wanted]['name']} bị truy nã! Ai đi ngang qua sẽ cướp được ${BOUNTY}"
        elif key == "shuffle":
            self.reshuffle()
        elif key == "storm":
            for p, pos in zip(ps, rng.sample([i for i in range(len(self.tiles)) if i != self.treasure], len(ps))):
                p.update(pos=pos, fly=True)
        elif key == "quake":
            hit = [self.wreck(rng.choice(mine)) for i in alive if (mine := [j for j, o in enumerate(self.owner) if o == i])]
            self.msg = " · ".join(hit) or "Rung lắc dữ dội nhưng chưa ai có đất để mất"
        elif key == "stock":
            news = []
            for p in ps:
                pct = rng.choice([-40, -30, -20, 20, 30, 40])
                p["money"] += p["money"] * pct // 100
                news.append(f"{p['name']} {pct:+}%")
            self.msg = " · ".join(news)
        elif key == "bags":
            bags = [p["items"] for p in ps]
            for p, bag in zip(ps, bags[-1:] + bags[:-1]):
                p["items"] = bag
        elif key == "butler":
            self.msg = " · ".join(f"{self.players[i]['name']} {self.give(i)}" for i in alive)
        elif key == "karma":
            rich = max(alive, key=lambda i: self.players[i]["money"])
            self.msg = f"{self.players[rich]['name']} lắm tiền nhất, khao mỗi người $150"
            for i in alive:
                if i != rich and not self.players[rich]["out"]:
                    self.pay(rich, 150, i)
        elif key == "mines":
            free = [i for i in range(len(self.tiles)) if i not in self.mines and i not in {p["pos"] for p in ps}]
            self.mines.update(dict.fromkeys(rng.sample(free, min(10, len(free))), -1))
        elif key == "taxman":
            rich = max(ps, key=lambda q: q["money"])
            take = rich["money"] // 5
            rich["money"] -= take
            self.pot += take
            self.msg = f"Thanh tra ghé nhà {rich['name']}, truy thu ${take}. Rương kho báu giờ có ${self.pot}"
        elif key == "robbers":
            took = 0
            for q in ps:
                part = q["money"] // 10
                q["money"] -= part
                took += part
            self.drop("cash", min(16, max(1, took // LOOSE)))
            self.msg = f"Băng cướp giật tổng cộng ${took}, chạy rơi {min(16, max(1, took // LOOSE))} cọc tiền khắp bàn. Ai nhanh chân thì nhặt!"
        elif key == "zoo":
            for q in ps:
                q.update(pos=self.behind(q["pos"], rng.randint(3, 8)), fly=True)
        elif key == "itemrain":
            self.msg = " · ".join(f"{self.players[i]['name']} {self.give(i)}, {self.give(i)}" for i in alive)
        elif key == "bubble":
            tier = rng.randrange(3)
            for i in lands:
                if self.tiles[i]["tier"] == tier:
                    self.shock(i, 1.5)
            self.msg = f"Đất tầng {tier + 1} sốt giá! Ai có đất ở đó bỗng giàu lên"
        elif key == "crash":
            for i in lands:
                self.shock(i, 0.6)
        elif key == "rumor":
            mine = [i for i in lands if self.owner[i] >= 0]
            hot, cold = rng.sample(mine if len(mine) > 1 else lands, 2)
            self.shock(hot, 2.5)
            self.shock(cold, 0.35)
            self.msg = f"{self.tiles[hot]['name']} sắp có metro, giá lên ${self.price(hot)}. {self.tiles[cold]['name']} bị đồn có ma, còn ${self.price(cold)}"
        elif key == "coins":
            self.drop("cash", 14)
        elif key == "peels":
            self.drop("peel", SPILL)
        elif key == "gather":
            host = rng.choice(ps)
            self.spot = host["pos"]
            for p in ps:
                p.update(pos=self.spot, fly=p is not host or p["fly"])
            self.msg = f"Cả bàn bị hút về chỗ {host['name']}, đứng chật như xe buýt giờ tan tầm"
        elif key == "kaiju":
            mine = [j for j in lands if self.owner[j] >= 0]
            hit = list({self.owner[j]: j for j in rng.sample(mine, len(mine))}.values())[:3]  # mỗi người chỉ bị dẫm một nhà
            self.spot = hit[0] if hit else rng.choice(lands)
            self.msg = " · ".join(map(self.wreck, hit)) or "Vịt dạo một vòng, chưa có nhà ai để dẫm nên quạc một tiếng rồi về"
        elif key == "ufo":
            k = rng.choice(alive)
            p = self.players[k]
            self.spot = rng.choice([j for j in range(len(self.tiles)) if j not in (p["pos"], self.treasure)])
            p.update(pos=self.spot, fly=True)
            self.msg = f"{p['name']} bị UFO bắt đi, trả về {self.where(self.spot)}, {self.give(k)}"
        elif key == "jobswap":
            work = [(p["job"], p["salary"]) for p in ps]
            for p, (job, salary) in zip(ps, work[-1:] + work[:-1]):
                p.update(job=job, salary=salary)
            self.msg = " · ".join(f"{p['name']} thành {p['job']}" for p in ps)
        elif key == "wallets":
            a, b = rng.sample(ps, 2)
            a["money"], b["money"] = b["money"], a["money"]
            self.msg = f"{a['name']} và {b['name']} cầm nhầm ví của nhau: {a['name']} giờ có ${a['money']}, {b['name']} có ${b['money']}"
        elif key == "chairs":
            seats = [p["pos"] for p in ps]
            for p, pos in zip(ps, seats[-1:] + seats[:-1]):
                p.update(pos=pos, fly=True)
        elif key == "sneeze":
            for p in ps:
                n, i = rng.randint(3, 9), p["pos"]
                if rng.random() < 0.5:
                    i = self.behind(i, n)
                else:
                    for _ in range(n):
                        i = self.tiles[i]["next"][0]
                p.update(pos=i, fly=True)
            self.msg = f"{rng.choice(ps)['name']} hắt xì một cái, cả bàn văng mỗi người một hướng"
        elif key == "builders":
            news = []
            for i in alive:
                mine = [j for j, o in enumerate(self.owner) if o == i and self.level[j] < self.top(j)]
                if mine:
                    j = rng.choice(mine)
                    self.level[j] += 1
                    news.append(f"{self.players[i]['name']} có thêm nhà ở {self.tiles[j]['name']}")
            self.msg = " · ".join(news) or "Thợ tới nơi mới biết chưa ai có đất, đành đi nhậu"
        elif key == "deeds":
            mine = [j for j, o in enumerate(self.owner) if o >= 0]
            for j, o in zip(mine, rng.sample([self.owner[j] for j in mine], len(mine))):
                self.owner[j] = o
            self.msg = "Gió thổi bay hết sổ đỏ! Ai cũng còn đủ số đất, nhưng là đất khác" if len(mine) > 1 else "Gió to lắm, nhưng chưa có mấy sổ đỏ để bay"
        elif key == "gossip":
            p, got = rng.choice(ps), 0
            for q in ps:
                if q is not p:
                    part = min(80, p["money"])
                    p["money"] -= part
                    q["money"] += part
                    got += part
            self.msg = f"Loa phường: {p['name']} {rng.choice(anhquoc.GOSSIP if self.castle else GOSSIP)}! Mất ${got} tiền bịt miệng cả bàn"
        elif key == "karaoke":
            score = {i: rng.randint(0, 100) for i in alive}
            best, worst = max(alive, key=score.get), min(alive, key=score.get)
            self.players[best]["money"] += 300
            paid = min(100, self.players[worst]["money"])
            self.players[worst]["money"] -= paid
            self.pot += paid
            self.msg = " · ".join(f"{self.players[i]['name']} {score[i]} điểm" for i in alive) + f". {self.players[best]['name']} nhận $300, {self.players[worst]['name']} {rng.choice(['hát lạc tông', 'quên lời', 'hát nhầm bài', 'cầm ngược micro'])} nên trả tiền loa"
        elif key == "tiktok":
            poor = min(alive, key=self.worth)
            self.players[poor]["money"] += 200
            for i in alive:
                if i != poor:
                    self.pay(i, 50, poor)
            self.msg = f"{self.players[poor]['name']} {rng.choice(['nhảy trượt chân', 'hát ru con mèo', 'ăn mì bằng đũa ngược', 'ngủ gật khi livestream'])}, clip triệu view! Nhận $200 và tiền chụp ảnh của cả bàn"
        elif key == "lixi":
            got = {i: 50 * rng.randint(1, 8) for i in alive}
            for i, v in got.items():
                self.players[i]["money"] += v
            self.msg = " · ".join(f"{self.players[i]['name']} +${v}" for i, v in got.items())
        elif key == "elevator":
            moves = []
            for q in ps:
                tier = self.tiles[q["pos"]]["tier"]
                to = rng.choice([t for t in range(len(RINGS)) if t != tier])
                q.update(pos=RINGS[to][0], fly=True)
                moves.append(f"{q['name']} {'vọt lên' if to > tier else 'rơi xuống'} tầng {to + 1}")
            self.msg = " · ".join(moves)
        elif key == "bill":
            due = {i: 60 * sum(self.level[j] for j, o in enumerate(self.owner) if o == i) for i in alive}
            for i, v in due.items():
                if v:
                    paid = min(v, self.players[i]["money"])
                    self.players[i]["money"] -= paid
                    self.pot += paid
            self.msg = " · ".join(f"{self.players[i]['name']} trả ${v}" for i, v in due.items() if v) or "Chưa ai có nhà, công ty điện lực về tay trắng"
        elif key == "ghost":
            rich = max(alive, key=self.worth)
            homes = [j for j, o in enumerate(self.owner) if o == rich]
            if homes:
                j = max(homes, key=self.value)
                self.msg = f"Ma về {self.wreck(j)}! Cả bàn đi xem ma, mỗi người được $100 tiền bán vé"
                for i in alive:
                    if i != rich:
                        self.players[i]["money"] += 100
            else:
                self.msg = f"Ma đi tìm nhà của {self.players[rich]['name']} mà không thấy, đành ngồi uống trà rồi về"
        elif key == "commune":
            total = sum(p["money"] for p in ps)
            for p in ps:
                p["money"] = total // len(ps)
            self.msg = f"Cả làng gom được ${total}, chia đều mỗi người ${total // len(ps)}. Người giàu khóc, người nghèo cười"
        elif key == "soulswap":
            rich, poor = self.players[max(alive, key=self.worth)], self.players[min(alive, key=self.worth)]
            if rich is poor:
                self.msg = "Linh hồn bay vòng vòng rồi về chỗ cũ"
            else:
                rich["money"], poor["money"] = poor["money"], rich["money"]
                (a, b) = rich["pos"], poor["pos"]
                rich.update(pos=b, fly=True)
                poor.update(pos=a, fly=True)
                self.msg = f"{rich['name']} và {poor['name']} tỉnh dậy trong thân xác nhau! Đổi tiền mặt và chỗ đứng, đất vẫn giữ nguyên"
        elif key == "giveaway":
            empty, got = [j for j in lands if self.owner[j] < 0], []
            for i in rng.sample(alive, len(alive)):
                if empty:
                    j = empty.pop(rng.randrange(len(empty)))
                    self.owner[j], self.level[j] = i, 0
                    got.append(f"{self.players[i]['name']} được {self.tiles[j]['name']}")
            self.msg = " · ".join(got) or "Hết đất trống để tặng, ban tổ chức xin lỗi và về"
        elif key == "raid":
            p = self.players[max(alive, key=self.worth)]
            p.update(pos=self.jail, skip="jail", fly=True)
            p["stats"]["jail"] += 1
            self.msg = f"{p['name']} giàu quá đáng ngờ, bị mời về đồn uống trà!"
        elif key == "wedding":
            w = rng.choice(alive)
            for i in alive:
                if i != w:
                    self.pay(i, 80, w)
            self.msg = f"{self.players[w]['name']} cưới {rng.choice(['bạn thân từ mẫu giáo', 'người quen trên mạng', 'crush mười năm', 'người bán trà sữa đầu ngõ'])}! Cả bàn mừng mỗi người $80"
        elif key == "football":
            order = rng.sample(alive, len(alive))
            won, lost = order[: len(order) // 2], order[len(order) // 2:]
            for i in won:
                self.players[i]["money"] += 150
            for i in lost:
                paid = min(60, self.players[i]["money"])
                self.players[i]["money"] -= paid
                self.pot += paid
            names = lambda team: ", ".join(self.players[i]["name"] for i in team)
            self.msg = f"Đội {names(won)} thắng {rng.randint(1, 5)}-0 nhờ {rng.choice(['thủ môn đối thủ mải xem điện thoại', 'bóng nảy trúng đầu ăn may', 'trọng tài là bà ngoại', 'đối thủ đá phản lưới ba quả'])}. Đội {names(lost)} góp tiền nước"
        elif key == "jack":
            loot = [q["items"].pop(rng.randrange(len(q["items"]))) for q in ps if q["items"]]
            lucky = rng.choice(ps)
            for item in loot:
                if len(lucky["items"]) < BAG:
                    lucky["items"].append(item)
                else:
                    lucky["money"] += 100
            self.msg = f"Siêu trộm gom {len(loot)} món rồi vứt hết vào túi {lucky['name']}. Cả bàn nhìn {lucky['name']} bằng ánh mắt khác" if loot else "Siêu trộm lục cả bàn mà túi ai cũng rỗng, để lại $5 rồi đi"
        elif key == "tea":
            order, news = sorted(alive, key=self.worth), []
            for poor, rich in zip(order[:len(order) // 2], reversed(order)):
                a, b = self.players[rich], self.players[poor]
                paid = min(200, a["money"])
                a["money"], b["money"] = a["money"] - paid, b["money"] + paid
                news.append(f"{a['name']} mời {b['name']} ly trà ${paid}")
            self.msg = " · ".join(news)
        elif key == "seance":
            news = []
            for i in alive:
                p, luck = self.players[i], rng.randrange(5)
                if luck == 0:
                    p["money"] += 300
                    news.append(f"{p['name']} gặp ma bà ngoại, được cho $300")
                elif luck == 1:
                    paid = min(200, p["money"])
                    p["money"], self.pot = p["money"] - paid, self.pot + paid
                    news.append(f"{p['name']} gặp ma đòi nợ, mất ${paid}")
                elif luck == 2:
                    news.append(f"{p['name']} gặp ma bán hàng rong, {self.give(i)}")
                elif luck == 3:
                    p["skip"] = p["skip"] or "freeze"
                    news.append(f"{p['name']} gặp ma nói nhiều, mất lượt sau")
                else:
                    p.update(pos=rng.choice([j for j in range(len(self.tiles)) if j not in (p["pos"], self.treasure)]), fly=True)
                    news.append(f"{p['name']} bị ma dắt tới {self.tiles[p['pos']]['name']}")
            self.msg = " · ".join(news)
        elif key in ("bigben", "calendar"):
            for p in ps:
                i = p["pos"]
                for _ in range(13 if key == "bigben" else 11):
                    i = self.tiles[i]["next"][0]
                p.update(pos=i, fly=True)
        elif key == "headless":
            count = lambda i: self.owner.count(i)
            prey = [i for i in sorted(alive, key=count, reverse=True)[:2] if count(i)]
            self.msg = " · ".join(self.wreck(max((j for j, o in enumerate(self.owner) if o == i), key=self.value)) for i in prey) or "Kỵ sĩ phi một vòng, chưa ai có đất nên chào rồi về"
        elif key == "curse":
            rich, poor = max(alive, key=self.worth), min(alive, key=self.worth)
            for j in lands:
                if self.owner[j] >= 0 and self.owner[j] in (rich, poor) and rich != poor:
                    self.shock(j, 0.7 if self.owner[j] == rich else 1.5)
            self.msg = f"{self.players[rich]['name']} dính lời nguyền, đất rớt giá thảm. {self.players[poor]['name']} đứng cạnh hưởng ké"
        elif key == "masquerade":
            was = [(p["money"], p["pos"]) for p in ps]
            for p, (money, pos) in zip(ps, was[-1:] + was[:-1]):
                p.update(money=money, pos=pos, fly=True)
            self.msg = " · ".join(f"{p['name']} giờ có ${p['money']}" for p in ps)
        elif key == "ghosttrain":
            stops = rng.sample([j for j, t in enumerate(self.tiles) if t["type"] == "station"], len(ps))
            for p, j in zip(ps, stops):
                p.update(pos=j, money=p["money"] + 100, fly=True)
            self.msg = " · ".join(f"{p['name']} xuống {self.where(p['pos'])}" for p in ps)
        elif key == "lightning":
            mine = [j for j in lands if self.owner[j] >= 0]
            hit = rng.sample(mine, min(8, len(mine)))
            hit += rng.sample([j for j in lands if j not in hit], 8 - len(hit))
            up = [j for j in hit if rng.random() < 0.5]
            for j in hit:
                self.shock(j, 2 if j in up else 0.5)
            names = lambda spots: ", ".join(self.tiles[j]["name"] for j in spots[:4]) or "không nơi nào"
            self.msg = f"Lên gấp đôi: {names(up)}. Rớt một nửa: {names([j for j in hit if j not in up])}"
        elif key == "poltergeist":
            news = []
            for _ in range(2):
                homes = [j for j in lands if self.level[j] and self.owner[j] >= 0]
                a = rng.choice(homes) if homes else None
                yards = [j for j in lands if a is not None and self.owner[j] not in (-1, self.owner[a]) and self.level[j] < self.top(j)]
                if yards:
                    b = rng.choice(yards)
                    self.level[a], self.level[b] = self.level[a] - 1, self.level[b] + 1
                    news.append(f"nhà của {self.players[self.owner[a]]['name']} ở {self.tiles[a]['name']} chạy sang {self.tiles[b]['name']} của {self.players[self.owner[b]]['name']}")
            self.msg = "Sáng ra: " + " · ".join(news) if news else "Yêu tinh tìm mãi không có căn nhà nào để bê, bê tạm cái ghế"
        elif key == "race":
            self.pot += 500
            for p in ps:
                p.update(pos=self.behind(self.treasure, rng.randint(4, 12)), fly=True)
            self.msg = f"Rương giờ có ${self.pot}, cả bàn đứng cách rương 4 tới 12 ô. Chạy!"
        elif key == "coup":
            rich, poor = max(alive, key=self.worth), min(alive, key=self.worth)
            best = lambda i: max((j for j, o in enumerate(self.owner) if o == i), key=self.value, default=None)
            a, b = best(rich), best(poor)
            if a is None or rich == poor:
                self.msg = "Quân đảo chính kéo tới, chưa ai có đất đáng giá nên giải tán"
            else:
                self.owner[a] = poor
                if b is not None:
                    self.owner[b] = rich
                self.msg = f"{self.players[poor]['name']} chiếm {self.tiles[a]['name']} của {self.players[rich]['name']}" + (f", trả lại {self.tiles[b]['name']}" if b is not None else ", chẳng có gì để trả lại")
        elif key == "aura":
            jokes = {-300: "vấp té giữa đường", -150: "vẫy tay chào nhầm người", 200: "đội mũ đẹp", 400: "im lặng nhìn xa xăm", 700: "đi ngang qua mà gió tự thổi"}
            news = []
            for p in ps:
                n = rng.choice(list(jokes))
                n = max(n, -p["money"])
                p["money"] += n
                news.append(f"{p['name']} {jokes.get(n, 'hết tiền để trừ')}: {n:+} hào quang")
            self.msg = " · ".join(news)
        elif key == "sigma":
            where, news = [self.tiles[p["pos"]]["tier"] for p in ps], []
            for p, tier in zip(ps, where):
                if where.count(tier) == 1:
                    p["money"] += 500
                    news.append(f"{p['name']} một mình một đảo, được $500")
                else:
                    paid = min(150, p["money"])
                    p["money"], self.pot = p["money"] - paid, self.pot + paid
            self.msg = " · ".join(news) or "Cả bàn dính nhau như sam, không ai đủ lạnh lùng"
        elif key == "scam":
            won = []
            for p in ps:
                if rng.random() < 1 / 3:
                    p["money"] += 700
                    won.append(p["name"])
                else:
                    paid = min(250, p["money"])
                    p["money"], self.pot = p["money"] - paid, self.pot + paid
            self.msg = f"{', '.join(won)} trúng thật! Mấy người còn lại đang gọi ngân hàng khóa thẻ" if won else "Lừa đảo hết. Cả bàn đang gọi ngân hàng khóa thẻ"
        elif key == "cat":
            for p in ps:
                if p["items"]:
                    p["items"].pop(rng.randrange(len(p["items"])))
            self.drop("cash", 7)
            self.drop("peel", CATNIP)
        elif key == "gacha":
            news = []
            for i in alive:
                p, luck = self.players[i], rng.random()
                if p["money"] < 200:
                    news.append(f"{p['name']} hết tiền nạp")
                    continue
                p["money"] -= 200
                if luck < 0.08:
                    p["money"] += 1500
                    news.append(f"{p['name']} NỔ HŨ $1500")
                else:
                    news.append(f"{p['name']} " + " và ".join(self.give(i) for _ in range(1 + (luck > 0.7))))
            self.msg = " · ".join(news)
        elif key == "fomo":
            news = []
            for i in alive:
                p = self.players[i]
                can = [j for j in lands if self.owner[j] < 0 and self.price(j) // 2 <= p["money"]]
                if can:
                    j = rng.choice(can)
                    p["money"] -= self.price(j) // 2
                    self.owner[j] = i
                    news.append(f"{p['name']} ôm {self.tiles[j]['name']}")
            self.msg = " · ".join(news) or "Hết đất trống rồi, ai cũng lỡ cơ hội"
        elif key == "grass":
            for p, j in zip(ps, rng.sample([j for j, t in enumerate(self.tiles) if t["tier"] == 0 and j != self.treasure], len(ps))):
                p.update(pos=j, money=p["money"] + 100, fly=True)
        elif key == "glitch":
            mine = [j for j in lands if self.owner[j] >= 0]
            lost = rng.sample(mine, min(4, len(mine)))
            self.msg = " · ".join(f"{self.tiles[j]['name']} của {self.players[self.owner[j]]['name']}" for j in lost)
            self.msg = f"Mất tên chủ: {self.msg}. Ai dừng trước thì mua" if lost else "Chưa ai có đất nên lỗi cũng như không"
            for j in lost:
                self.owner[j], self.level[j] = -1, 0
        elif key == "copy":
            best = max(ps, key=lambda p: len(p["items"]))
            for p in ps:
                p["items"] = list(best["items"])
            self.msg = f"Cả bàn chép bài {best['name']}: {', '.join(ITEMS[k][0] for k in best['items'])}" if best["items"] else "Không ai có gì để chép, cả lớp 0 điểm"
        elif key == "donate":
            poor, got = min(alive, key=self.worth), 0
            for i in alive:
                if i != poor:
                    paid = min(200, self.players[i]["money"])
                    self.players[i]["money"] -= paid
                    got += paid
            self.players[poor]["money"] += got
            self.msg = f"{self.players[poor]['name']} nhận ${got}: \"{rng.choice(('Ủng hộ bạn mua mic mới', 'Chơi gà quá, cầm tiền nghỉ đi', 'Cho xin lời chào', 'Em xem anh từ hồi còn 3 viewer'))}\""
        elif key == "uturn":
            best = {i: max((j for j, o in enumerate(self.owner) if o == i), key=self.value, default=None) for i in alive}
            news = []
            for i, to in zip(alive, alive[1:] + alive[:1]):
                if best[i] is not None and to != i:
                    self.owner[best[i]] = to
                    news.append(f"{self.tiles[best[i]]['name']} về tay {self.players[to]['name']}")
            self.msg = " · ".join(news) or "Chưa ai có đất, đảo chiều cho vui"
        elif key == "plot":
            order = sorted(ps, key=lambda p: p["money"])
            for p, n in zip(order, [p["money"] for p in reversed(order)]):
                p["money"] = n
            self.msg = " · ".join(f"{p['name']} giờ có ${p['money']}" for p in ps)
        elif key == "enclose":
            lost = [max(mine, key=self.value) for i in alive if (mine := [j for j in lands if self.owner[j] == i and not self.level[j] and "kind" not in self.tiles[j]])]
            self.msg = "Bị rào: " + " · ".join(f"{self.tiles[j]['name']} của {self.players[self.owner[j]]['name']}" for j in lost) if lost else "Không ai có đất trống, lính rào đi về"
            for j in lost:
                self.owner[j] = -1
        elif key == "partition":
            news = []
            for i, mine in [(i, max(([j for j in lands if self.owner[j] == i and self.tiles[j]["group"] == gr] for gr in range(len(CASTLE))), key=len)) for i in alive]:
                if len(mine) > 1 and len(alive) > 1:
                    j, k = rng.choice(mine), min((k for k in alive if k != i), key=self.owner.count)
                    self.owner[j] = k
                    news.append(f"{self.tiles[j]['name']} của {self.players[i]['name']} về tay {self.players[k]['name']}")
            self.msg = " · ".join(news) or "Chưa ai gom được hai ô cùng màu, chẳng có gì để chia"
        elif key == "recoin":
            news = []
            for p in ps:
                lost = max(0, p["money"] - 5000) // 2
                p["money"] -= lost
                news += [f"{p['name']} mất ${lost}"] * (lost > 0)
            self.msg = " · ".join(news) or "Chưa ai có quá $5000, đổi tiền xong vẫn nghèo như cũ"
        elif key == "plague":
            has = lambda p: [k for k, n in (("married", 1), ("kids", KIDS_WIN), ("shop", 1)) for _ in range(min(n, int(bool(p[k])) if n == 1 else p[k]))]
            p = max(rng.sample(ps, len(ps)), key=lambda p: len(has(p)))
            if has(p):
                key = rng.choice(has(p))
                s = self.mate(p)
                p[key] = p[key] - 1 if key == "kids" else False if key == "married" else 0
                self.msg = f"{p['name']} {dict(married=f'mất {s}', kids='mất một đứa con', shop='phải dẹp quán')[key]}"
            else:
                self.msg = "Chưa ai có gia đình hay quán xá, thần chết xin ly nước rồi đi"
        elif key == "annul":
            pair = [p for p in ps if p["married"]]
            if pair:
                p = rng.choice(pair)
                s, p["married"] = self.mate(p), False
            self.msg = f"{p['name']} mất {s}, độc thân trở lại" if pair else "Cả bàn còn độc thân, vua đành ly hôn một mình"
        elif key == "changeling":
            kids = [p["kids"] for p in ps]
            for p, n in zip(ps, kids[-1:] + kids[:-1]):
                p["kids"] = n
            self.msg = " · ".join(f"{p['name']} giờ có {p['kids']} con" for p in ps) if any(kids) else "Chưa ai có con, tiên bế nhầm con mèo"
        elif key == "draft":
            news = []
            for p in ps:
                stay = min(p["kids"], p["money"] // 800)
                gone, p["kids"] = p["kids"] - stay, stay
                p["money"] -= 800 * stay
                self.pot += 800 * stay
                news += [f"{p['name']}" + (f" nộp ${800 * stay}" if stay else "") + (f"{',' if stay else ''} {gone} con đi lính" if gone else "")] * (stay + gone > 0)
            self.msg = " · ".join(news) or "Chưa ai có con, quan tuyển lính về tay không"
        elif key == "hastings":
            dice = dict(zip(alive, rng.sample(range(2, 13), len(alive))))
            w = max(alive, key=dice.get)
            took = [min(mine, key=self.value) for i in alive if i != w and (mine := [j for j in lands if self.owner[j] == i])]
            self.msg = f"{self.players[w]['name']} đổ {dice[w]}, lên ngôi! " + ("Lấy " + ", ".join(f"{self.tiles[j]['name']} của {self.players[self.owner[j]]['name']}" for j in took) if took else "Tiếc là chưa ai có đất để lấy")
            for j in took:
                self.owner[j] = w
        elif key == "waterloo":
            foes = sorted(alive, key=self.worth, reverse=True)[:2]
            win, lose = rng.sample(foes, 2) if len(foes) == 2 else foes * 2
            mine = [j for j in lands if self.owner[j] == lose]
            if win != lose:
                self.msg = f"{self.players[win]['name']} thắng {self.players[lose]['name']}"
                if mine:
                    j = max(mine, key=self.value)
                    self.owner[j] = win
                    self.msg += f" và lấy {self.tiles[j]['name']}"
                else:
                    self.msg += ", nhưng bên thua chẳng có đất để giao"
        elif key == "monasteries":
            homes = lambda i: sum(self.level[j] for j, o in enumerate(self.owner) if o == i)
            rich = max(alive, key=homes)
            for _ in range(min(2, homes(rich))):
                self.level[max((j for j, o in enumerate(self.owner) if o == rich), key=self.level.__getitem__)] -= 1
                self.msg = f"{self.players[rich]['name']} bị tháo nhà, mỗi người khác được chia $300"
            if self.msg.endswith("được chia $300"):
                for i in alive:
                    self.players[i]["money"] += 300 * (i != rich)
            else:
                self.msg = "Chưa ai có nhà, quân của vua gỡ tạm mái nhà thờ"
        elif key == "blitz":
            hit = []
            for _ in range(5):
                homes = [j for j in lands if self.level[j] and self.owner[j] >= 0]
                if homes:
                    hit.append(self.wreck(rng.choice(homes)))
            self.msg = " · ".join(dict.fromkeys(hit)) or "Đêm nay chưa có căn nhà nào để mất, cả bàn xuống hầm uống trà"
        elif key in ("luddite", "beeching"):
            lost = [j for j in lands if self.owner[j] >= 0 and self.tiles[j].get("kind") == ("works" if key == "luddite" else "coach")]
            self.msg = "Mất chủ: " + " · ".join(f"{self.tiles[j]['name']} của {self.players[self.owner[j]]['name']}" for j in lost) if lost else "Chưa ai mua nên cũng chẳng ai mất gì"
            for j in lost:
                self.owner[j] = -1
        elif key == "magna":
            rich, paid = max(alive, key=self.worth), 0
            for i in alive:
                if i != rich:
                    part = min(600, self.players[rich]["money"])
                    self.players[rich]["money"] -= part
                    self.players[i]["money"] += part
                    paid += part
            self.msg = f"{self.players[rich]['name']} ký tên và nộp tổng cộng ${paid}"
        elif key == "danegeld":
            news = []
            for i in alive:
                p = self.players[i]
                paid = min(100 * self.owner.count(i), p["money"])
                p["money"], self.pot = p["money"] - paid, self.pot + paid
                news += [f"{p['name']} nộp ${paid}"] * (paid > 0)
            self.msg = " · ".join(news) or "Chưa ai có đất, người Viking chê nghèo bỏ đi"
        elif key == "ration":
            news = []
            for p in ps:
                extra = len(p["items"]) - 1
                if extra > 0:
                    p.update(items=p["items"][:1], money=p["money"] + 100 * extra)
                    news.append(f"{p['name']} nộp {extra} món, nhận ${100 * extra}")
            self.msg = " · ".join(news) or "Túi ai cũng gọn, khỏi nộp gì"
        elif key == "trainrob":
            loot = 0
            for i in alive:
                p = self.players[i]
                paid = min(p["money"], 400 * sum(o == i and self.tiles[j].get("kind") == "coach" for j, o in enumerate(self.owner)))
                p["money"] -= paid
                loot += paid
            p = rng.choice(ps)
            p["money"] += loot
            self.msg = f"Các chủ bến mất ${loot}, {p['name']} nhặt được cả bao" if loot else "Chưa ai có bến xe, toa tàu chở toàn thư tình"
        elif key == "abdicate":
            single = [i for i in alive if not self.players[i]["married"]]
            i = max(single, key=self.worth, default=None)
            mine = [j for j in lands if self.owner[j] == i]
            if mine:
                j = max(mine, key=self.value)
                self.owner[j], self.level[j] = -1, 0
                self.players[i]["married"] = self.bride()
                self.msg = f"{self.players[i]['name']} cưới {self.mate(self.players[i])} rồi, bỏ lại {self.tiles[j]['name']}"
            else:
                self.msg = "Ai cũng cưới rồi, chẳng ai bỏ ngai" if i is None else f"{self.players[i]['name']} chưa có đất để bỏ lại, đành ở vậy"
        elif key == "beerflood":
            shut = [p for p in ps if p["shop"]]
            for p in ps:
                paid = min(200, p["money"])
                p.update(shop=0, money=p["money"] - paid)
                self.pot += paid
            self.msg = f"Quán của {', '.join(p['name'] for p in shut)} ngập trong bia" if shut else "Chưa ai mở quán, cả bàn vừa dọn vừa hứng bia"
        elif key == "stink":
            for z in [t["z"] for t in self.tiles if t.get("kind") == "works"][-1:]:
                for j in lands:
                    if self.tiles[j]["z"] == z:
                        self.shock(j, 0.5)
        elif key == "polltax":
            broke = [p for p in ps if p["money"] < 500]
            for p in ps:
                if p in broke:
                    p.update(pos=self.jail, skip="jail", fly=True)
                    p["stats"]["jail"] += 1
                else:
                    p["money"], self.pot = p["money"] - 500, self.pot + 500
            self.msg = f"{', '.join(p['name'] for p in broke)} không đủ tiền nên bị bắt" if broke else f"Ai cũng nộp đủ. Rương giờ có ${self.pot}"
        elif key == "lotto":
            pot = 500
            for p in ps:
                part = min(100, p["money"])
                p["money"] -= part
                pot += part
            p = rng.choice(ps)
            p["money"] += pot
            self.msg = f"{p['name']} trúng xổ số khu phố ${pot}, cả bàn vỗ tay không vui lắm"

    def isle_event(self, key=None):
        """Sự kiện của một đảo đang có người đứng."""
        rng = self.rng
        tier_of = lambda p: self.tiles[p["pos"]]["tier"]
        here = {tier_of(p) for p in self.players if not p["out"]}
        if not key:
            tier = rng.choice(sorted(here))  # đảo nào có người cũng như nhau, nên đảo tuyết ít người vẫn hay có chuyện
            key = rng.choice([k for k, v in ISLES.items() if v[4] == tier and self.steady(k)])
        self.tossed = self.round if key in TOSS else self.tossed
        tier = ISLES[key][4]
        ps = [(i, p) for i, p in enumerate(self.players) if not p["out"] and tier_of(p) == tier]
        self.twist, self.icon, self.spot, news = key, "twist", -1, []
        for i, p in ps:
            if key == "monkeys":
                if p["items"]:
                    item = p["items"].pop(rng.randrange(len(p["items"])))
                    news.append(f"{p['name']} mất {ITEMS[item][0]}")
                else:
                    lost = min(150, p["money"])
                    p["money"] -= lost
                    news.append(f"{p['name']} mất ${lost}")
            elif key == "fruit":
                p["money"] += 250
                news.append(f"{p['name']} +$250")
            elif key == "wave":
                shore = [j for j, t in enumerate(self.tiles) if t["tier"] == 0 and j != self.treasure]
                p.update(pos=rng.choice(shore), fly=True)
                news.append(f"{p['name']} trôi về {self.tiles[p['pos']]['name']}")
            elif key == "blizzard":
                p["skip"] = p["skip"] or "freeze"
                news.append(f"{p['name']} mất lượt sau")
            elif key == "aurora":
                p["money"] += 200
                news.append(f"{p['name']} +$200, {self.give(i)}")
        if key == "chest":
            busy = {p["pos"] for p in self.players}
            self.treasure = rng.choice([j for j, t in enumerate(self.tiles) if t["tier"] == 1 and j not in busy])
            self.pot += 500
            news = [f"Rương giờ có ${self.pot}, ở {self.tiles[self.treasure]['name']}"]
        self.msg = " · ".join(news)

    def event(self, key):
        me, p, rng = self.turn, self.cur, self.rng
        name, i, after = p["name"], p["pos"], self.end_turn
        rivals = [k for k, q in enumerate(self.players) if k != me and not q["out"]]
        lands = lambda k: [j for j, o in enumerate(self.owner) if o == k]
        if key in ("ladder", "slide"):
            to = self.tiles[i]["to"]
            pilot = p["job"] == "Phi công"
            fee = 0 if pilot else min(p["money"], RIDE[key])
            p["money"] += 200 if pilot else -fee
            self.pot += fee
            self.msg = f"{name} {'đi cáp treo lên' if key == 'ladder' else 'trượt một mạch xuống'} tầng {self.tiles[to]['tier'] + 1}, {'bay quen tay nên được thưởng $200' if pilot else f'đóng ${fee} vào rương kho báu chung'}"
            after = lambda: self.fly(to, 2.5)
        elif key == "hole":
            to = rng.choice([j for j in range(len(self.tiles)) if j != i])
            self.msg = f"Hố đen nuốt {name}, nhả ra ở {self.where(to)}"
            after = lambda: self.fly(to)
        elif key == "back":
            steps = rng.randint(2, 6)
            to = self.behind(i, steps)
            self.msg = f"{name} bị đẩy lùi {steps} ô"
            after = lambda: self.fly(to)
        elif key == "thief":
            prey = [k for k in rivals if self.players[k]["job"] != "Công an"]
            if prey:
                r = max(prey, key=lambda k: self.players[k]["money"])
                got = self.steal(self.players[r], p, THIEF)
                self.msg = f"{name} móc túi {self.players[r]['name']} lấy ${got}"
            else:
                self.msg = f"{name} định móc túi, ai dè gặp Công an"
        elif key == "swap":
            q = self.players[rng.choice(rivals)]
            p["pos"], q["pos"] = q["pos"], p["pos"]
            p["fly"] = q["fly"] = True
            self.msg = f"{name} bị tráo chỗ với {q['name']}"
        elif key == "freeze":
            p["skip"] = "freeze"
            self.msg = f"{name} bị đóng băng, mất lượt sau"
        elif key == "meteor":
            owned = [j for j, o in enumerate(self.owner) if o >= 0]
            if owned:
                self.msg = f"Thiên thạch rơi trúng {self.wreck(rng.choice(owned))}"
            else:
                self.msg = "Thiên thạch rơi xuống biển, hú hồn"
        elif key == "landswap":
            rivals = [k for k in rivals if lands(k)]
            if lands(me) and rivals:
                r = rng.choice(rivals)
                a, b = rng.choice(lands(me)), rng.choice(lands(r))
                self.owner[a], self.owner[b] = r, me
                self.msg = f"Tráo sổ đỏ: {name} mất {self.tiles[a]['name']}, nhận {self.tiles[b]['name']} của {self.players[r]['name']}"
            else:
                self.msg = "Tráo đất: chưa đủ đất để tráo"
        elif key == "rich":
            amount = 0 if p["job"] == "Kế toán" else self.worth(me) // 10
            self.msg = f"{name} nộp thuế nhà giàu ${amount}" if amount else f"{name} làm sổ sách khéo, khỏi nộp thuế"
            self.pay(me, amount)
        elif key == "revolution":
            alive = [me, *rivals]
            share = sum(self.players[k]["money"] for k in alive) // len(alive)
            for k in alive:
                self.players[k]["money"] = share
            self.msg = f"Cách mạng! Tiền mặt chia đều, mỗi người ${share}"
        elif key == "casino":
            bet = p["money"] // 5
            won = rng.random() < 0.5
            p["money"] += bet if won else -bet
            self.msg = f"{name} đặt ${bet} ở sòng bài và {'thắng đậm, ẵm gấp đôi!' if won else 'thua sạch, về tay trắng phần đó'}"
        elif key == "tunnel":
            n, to = rng.randint(8, 15), i
            for _ in range(n):
                to = self.tiles[to]["next"][0]
            self.msg = f"{name} chui đường hầm, ló ra ở {self.tiles[to]['name']}, cách đó {n} ô"
            after = lambda: self.fly(to)
        elif key == "police":
            if p["job"] == "Công an":
                self.msg = f"{name} gặp đồng nghiệp, chào nhau rồi đi"
            else:
                fine = p["money"] // 10
                p["money"] -= fine
                self.pot += fine
                self.msg = f"{name} bị cảnh sát phạt ${fine} vì đi xe không đội mũ, tiền vào rương kho báu"
        elif key == "wallet":
            q = self.players[rng.choice(rivals)]
            p["money"], q["money"] = q["money"], p["money"]
            self.msg = f"{name} cầm nhầm ví của {q['name']}: giờ có ${p['money']}, còn {q['name']} có ${q['money']}"
        elif key == "fiesta":
            got = self.collect(self.scaled(60))
            p["money"] += got
            self.msg = f"{name} mở tiệc tân gia, cả bàn mừng tổng cộng ${got}"
        self.wait("show", 3, after)

    def bride(self):
        """Người vừa cưới: Trung Cổ thì ghi luôn tên bạn đời vào married để hiện cạnh tên người chơi, không trùng ai đang có; bàn kia chỉ ghi True."""
        return self.rng.choice([n for n in anhquoc.BRIDES if all(n != p["married"] for p in self.players)]) if self.castle else True

    @staticmethod
    def mate(p):
        return p["married"] if type(p["married"]) is str else "bạn đời"

    def tell(self, push=False, sad=False):
        """Trung Cổ: rút một lá Cuộc đời, push: lá đưa tới mốc còn thiếu; sad: chỉ lá buồn, cần có gia đình hoặc quán. Chỉ ra lá làm được việc, hết bộ mới lặp; lá giành giật nhắm vào người có tiến độ cao nhất."""
        p, me, rng = self.cur, self.turn, self.rng
        rivals = sorted((i for i, q in enumerate(self.players) if i != me and not q["out"]), key=self.progress, reverse=True)
        kin = lambda q: bool(q["married"]) + min(q["kids"], KIDS_WIN) + bool(q["shop"])
        foe = lambda ok: next((i for i in rivals if ok(self.players[i])), None)
        tall = lambda k: max((i for i, o in enumerate(self.owner) if o == k and self.level[i]), key=self.level.__getitem__, default=None)
        grow = max((i for i, o in enumerate(self.owner) if o == me and self.level[i] < self.top(i)), key=self.level.__getitem__, default=None)
        gap = CASTLE_SAVINGS - p["money"]
        prey = {"elope": None if p["married"] else foe(lambda q: q["married"]), "nanny": foe(lambda q: q["kids"]), "takeover": None if p["shop"] else foe(lambda q: q["shop"]),
                "inspector": next((i for i in rivals if tall(i) is not None), None), "chest": max((i for i in rivals if self.players[i]["money"] >= 500), key=lambda i: self.players[i]["money"], default=None),
                "register": foe(lambda q: kin(q) > kin(p)), "rumor": foe(kin),
                "eloped": foe(lambda q: q["married"]) if p["married"] else None, "lifeboat": foe(lambda q: q["married"]) if p["married"] else None, "romeo": foe(lambda q: q["kids"]) if p["kids"] else None,
                "physic": foe(lambda q: q["money"] >= self.scaled(FATE_SUM["physic"])) if p["kids"] else None, "solomon": foe(lambda q: q["kids"]) if p["kids"] < KIDS_WIN else None}
        can = {"match": not p["married"], "foundling": p["kids"] < KIDS_WIN, "twins": p["married"] and p["kids"] < KIDS_WIN, "pub": not p["shop"], "mason": grow is not None, "hoard": gap > 0,
               "kin": p["married"], "school": p["kids"], "rats": p["shop"], "beam": tall(me) is not None, "debt": p["money"] >= 1000,
               "sellpub": p["shop"] and gap > 0, "indenture": p["kids"] and gap > 0, "widow": not p["married"] and p["money"] >= self.scaled(200),
               **dict.fromkeys(("fever", "mother", "debtors", "evac"), p["kids"]), **dict.fromkeys(("sea", "letter", "forget", "somme"), p["married"]), "pudding": p["shop"],
               "doctor": p["kids"] and p["money"] >= self.scaled(FATE_SUM["doctor"]), "ransom": p["married"] and p["money"] >= self.scaled(FATE_SUM["ransom"]), **{k: i is not None for k, i in prey.items()}}
        if push:  # thiếu mốc nào thì ra lá của mốc đó; đủ vợ chồng, con, quán rồi thì tới khách sạn và tiền
            gain = {k for k in GAINS if can[k] and (k != "nanny" or can["foundling"])} or {k for k in ("mason", "hoard") if can[k]}
            can = {k: k in gain for k in can} if gain else can
        if sad:
            can = {k: can[k] and k in SORROWS for k in can}
        if not any(can[k] for k in self.tales):
            self.tales = rng.sample(list(LIFE_DECK), len(LIFE_DECK))
        key = next(k for k in self.tales if can[k])
        self.tales.remove(key)
        self.art, self.tale, text, *yes = LIFE_DECK[key]
        b = prey.get(key)
        q, s = self.players[b] if b is not None else None, self.mate(p)
        t = q and self.mate(q)
        if yes:
            n = self.scaled(FATE_SUM[key])
            cost = n if key in ("widow", "doctor", "ransom") else 0
            self.offer = {"life": key, "cost": cost, "title": self.tale, "text": text.format(n=n, a=p["name"], b=q and q["name"], s=s, t=t), "yes": yes[0] + (f" ${cost}" if cost else ""), "land": None}
            if len(yes) > 1:
                self.offer["no"] = yes[1]
            if key in PLEAS:
                self.offer.update(host=b, plea=n)
                self.msg = f"{p['name']} chờ {q['name']} quyết định"
                return self.wait("ask", 20 if q["on"] else 1, lambda: self.reply(b, False))
            return self.wait("buy", 20 if p["on"] else 1, lambda: self.decide(False))
        was, n, place = self.lives(), 0, None
        if key in ("match", "elope"):
            n = self.collect(self.scaled(100)) if key == "match" else 0
            p.update(money=p["money"] + n, married=q["married"] if q else self.bride())
            s = self.mate(p)
            if q:
                q["married"] = False
        elif key in ("foundling", "twins", "nanny"):
            p["kids"] += 2 if key == "twins" else 1
            if q:
                q["kids"] -= 1
        elif key in ("pub", "takeover"):
            n = q["shop"] if q else self.scaled(SHOP)
            p.update(shop=n, opened=True)
            if q:
                q["shop"] = 0
        elif key == "mason":
            place, n = grow, min(2, self.top(grow) - self.level[grow])
            self.level[grow] += n
        elif key in ("beam", "inspector"):
            place = tall(me if q is None else b)
            self.level[place] -= 1
        elif key == "hoard":
            n = max(10, gap // 40 * 10)
            p["money"] += n
        elif key == "debt":
            n = p["money"] * 15 // 100
            p["money"] -= n
        elif key == "chest":
            n = q["money"] // 10
            q["money"], p["money"] = q["money"] - n, p["money"] + n
        elif key == "register":
            for f in ("married", "kids", "shop"):
                p[f], q[f] = q[f], p[f]
        elif key == "rumor":
            lost, s = rng.choice([f for f in ("married", "kids", "shop") if q[f]]), self.mate(q)
            q[lost] = q[lost] - 1 if lost == "kids" else 0 if lost == "shop" else False
            n = {"married": f"bị {s} bỏ", "kids": "có một đứa con dọn đi", "shop": "phải đóng cửa quán"}[lost]
        elif key in ("fever", "mother", "debtors"):
            p["kids"] -= 1
            if key == "debtors":
                p.update(pos=self.jail, fly=True, skip="jail")
                p["stats"]["jail"] += 1
        elif key in ("evac", "somme"):
            n = AWAY[key]
            self.later.append([self.round + n, key, me, p["kids"] if key == "evac" else p["married"], None])
            p.update({"evac": {"kids": 0}, "somme": {"married": False}}[key])
        elif key in ("sea", "letter", "forget", "eloped"):
            n = self.scaled(150) if key == "sea" else p["money"] // 5
            p.update(married=False, money=p["money"] + {"sea": n, "letter": -n}.get(key, 0))
            if q:
                q["married"] = False
        elif key == "pudding":
            n = p["money"] // 10
            p.update(shop=0, money=p["money"] - n)
        else:
            p.update({"kin": {"married": False}, "school": {"kids": p["kids"] - 1}, "rats": {"shop": 0}}[key])
        self.msg = text.format(a=p["name"], b=q and q["name"], s=s, t=t, n=n, place=place is not None and self.tiles[place]["name"]) + self.shift(was)
        self.wait("show", 4, self.end_turn)

    def answer(self, k, yes):
        """Người k vừa quyết số phận nhà của người đang đi, theo lá đang mở."""
        o, self.offer = self.offer, None
        p, q, n, was = self.cur, self.players[k], o["plea"], self.lives()
        a, b, s, t = p["name"], q["name"], self.mate(p), self.mate(q)
        if o["life"] == "physic":
            if yes:
                q["money"] -= min(n, q["money"])
                self.later.append([self.round + AWAY["physic"], "physic", self.turn, 2 * n, k])
            else:
                p["kids"] -= 1
            self.msg = f"{b} đưa thuốc, con của {a} qua khỏi. {AWAY['physic']} vòng nữa {a} trả {b} ${2 * n}" if yes else f"{b} đóng cửa. Trời chưa sáng, {a} đã mất con"
        elif o["life"] == "romeo":
            if yes:
                p["money"], q["money"] = p["money"] + n, q["money"] + n
            else:
                p["kids"] -= 1
            self.msg = f"{b} gật đầu, hai nhà mở tiệc, mỗi nhà nhận ${n}" if yes else f"{b} lắc đầu. Con của {a} bỏ nhà đi trong đêm"
        elif o["life"] == "solomon":
            if yes:
                p["kids"], q["kids"], q["money"] = p["kids"] + 1, q["kids"] - 1, q["money"] + n
            self.msg = f"{b} để đứa bé về với {a}, nhận ${n}. Căn phòng nhỏ nhà {b} từ nay để trống" if yes else f"{b} ôm chặt đứa bé. {a} quay về, trên tay vẫn cầm món đồ chơi"
        else:
            (q if yes else p)["married"] = False
            q["money"] += n * yes
            self.msg = f"{b} nhường chỗ: {s} sống sót, {t} đứng lại trên boong. {b} được vinh danh ${n}" if yes else f"{b} giữ chỗ cho {t}. {a} không còn gặp lại {s}"
        self.msg += self.shift(was)
        self.wait("show", 5, self.end_turn)

    def comeback(self):
        """Sang vòng mới: những chuyện nhà tới lúc có hồi kết. Trả về lời kể."""
        due, self.later, news = [x for x in self.later if x[0] <= self.round], [x for x in self.later if x[0] > self.round], ""
        for _, key, k, what, to in due:
            p = self.players[k]
            if p["out"] or to is not None and self.players[to]["out"]:
                continue
            if key == "evac":
                p["kids"] += what
                news += f" · tàu về ga, {what} đứa con của {p['name']} chạy ùa ra"
            elif key == "physic":
                paid = min(what, p["money"])
                p["money"], self.players[to]["money"] = p["money"] - paid, self.players[to]["money"] + paid
                news += f" · {p['name']} trả ơn {self.players[to]['name']} ${paid} tiền thuốc năm nào"
            elif self.rng.random() < 0.5:
                news += f" · đèn trước hiên tắt, {what} không về nữa"
            elif p["married"]:
                news += f" · {what} trở về từ sông Somme, thấy {p['name']} đã có {self.mate(p)} nên lặng lẽ quay đi"
            else:
                p["married"] = what
                news += f" · có người gõ cửa nhà {p['name']}: {what} đã trở về!"
        return news

    def progress(self, k):
        """Tiến độ Gia đình hạnh phúc của người k, 0 tới 100. Năm mốc chia đều, mốc làm dở vẫn được tính một phần; 100 là vừa đủ năm mốc."""
        p, tall = self.players[k], max((self.level[i] for i, o in enumerate(self.owner) if o == k), default=0)
        return round(20 * (bool(p["married"]) + min(1, p["kids"] / KIDS_WIN) + bool(p["shop"]) + min(1, tall / HOTEL))) + 20 * min(CASTLE_SAVINGS, max(0, p["money"])) // CASTLE_SAVINGS

    def lives(self):
        return [self.progress(k) for k in range(len(self.players))]

    def shift(self, was):
        """Câu báo tiến độ Cuộc đời vừa đổi: người đang đi, và ai khác lệch từ 5% trở lên."""
        return "".join(f" · {self.players[k]['name']} {a}% → {b}%" for k, (a, b) in enumerate(zip(was, self.lives())) if a != b and (k == self.turn or abs(a - b) >= 5))

    def life(self):
        p, rng = self.cur, self.rng
        if self.castle:
            push = self.round >= FATE_SURE or rng.random() < FATE_PUSH
            if push or rng.random() < TALE:
                return self.tell(push)
        name, money = p["name"], p["money"]
        empty = [i for i, t in enumerate(self.tiles) if t["type"] == "land" and self.owner[i] < 0]
        land = rng.choice(empty) if empty else None
        keys = [k for k in CHOICES if (k != "house" or land is not None) and self.choice_cost(k, land) <= money]
        if p["married"]:
            keys = [k for k in keys if k != "marry"] + ["child", "divorce"]  # có gia đình thì chuyện nhà nhiều hơn
        else:
            keys = [k for k in keys if k != "child"]
        if len(p["items"]) >= BAG or not self.rules["items"]:
            keys = [k for k in keys if k != "insure"]
        keys += ["promote", "fired", "bonus"] if p["job"] != JOBLESS else ["hop"]
        keys += [k for k in FATES if p["kids"] or k not in ("scholar", "vase")] + ["birthday", "reunion"]
        lands = [i for i, o in enumerate(self.owner) if o == self.turn and self.level[i] < self.top(i)]
        big = [k for k in keys if k in ("marry", "shop", "house", "invest", "study", "child")]
        key = rng.choice(keys + big * 4 + ["repair"] * bool(lands))  # nhiều chuyện vặt nên lựa chọn lớn nhân 4 để vẫn chiếm chừng 1/3
        if self.endless and not self.castle and rng.random() < LIFE_PUSH:  # chế độ Vô hạn: thường ra đúng mốc Cuộc đời còn thiếu
            got = self.goals(self.turn)
            key = next((k for k, need in (("marry", not got[0]), ("child", not got[1]), ("shop", not got[2]), ("house", not got[3])) if need and k in keys), key)  # lựa chọn lớn ra thường hơn chuyện vặt
        rivals = [i for i, q in enumerate(self.players) if i != self.turn and not q["out"]]
        if key in CHOICES:
            _, title, text, yes = CHOICES[key]
            if self.castle:
                title, text, yes = (new or old for new, old in zip(anhquoc.CHOICES[key], (title, text, yes)))
            cost, k = self.choice_cost(key, land), self.scaled
            text = text.format(gift=k(100), spouse=k(SPOUSE), win=k({"invest": 1000, "lottery": 1000, "sue": 400}.get(key, 0)), cost=cost, shop=k(SHOP), land=self.tiles[land]["name"] if land is not None else "")
            self.offer = {"life": key, "cost": cost, "title": title, "text": text, "yes": yes + (f" ${cost}" if cost else ""), "land": land}
            return self.wait("buy", 20 if p["on"] else 1, lambda: self.decide(False))
        if key == "promote":
            p["salary"] += 150
            self.msg = f"{name} được thăng chức, lương lên ${p['salary']} mỗi vòng"
        elif key == "fired":
            self.msg = f"{name} bị sếp đuổi việc, không còn làm {p['job']}"
            p.update(job=JOBLESS, salary=0)
        elif key == "divorce":
            lost = money * 15 // 100
            s = f" {self.mate(p)}" if self.castle else ""
            p.update(money=money - lost, married=False)
            self.msg = f"{name} ly hôn{s}, chia tài sản mất ${lost}"
        elif key == "bonus":
            p["money"] += 2 * p["salary"]
            self.msg = f"{name} là nhân viên của năm, thưởng ${2 * p['salary']}"
        elif key == "birthday":
            got = self.collect(self.scaled(80))
            p["money"] += got
            self.msg = f"Sinh nhật {name}! Cả bàn mừng ${got}"
        elif key == "reunion":
            treat = self.scaled(60)
            self.msg = f"{name} đi họp lớp, lỡ khao cả bàn mỗi người ${treat}"
            for i in rivals:
                if not p["out"]:
                    self.pay(self.turn, treat, i)
        elif key == "repair":
            i = rng.choice(lands)
            self.level[i] += 1
            self.msg = f"{name} được tặng một căn nhà ở {self.tiles[i]['name']}"
        else:
            base, text = FATES[key]
            text = anhquoc.FATES[key] if self.castle else text
            money = self.scaled(abs(base)) * (1 if base > 0 else -1)  # chuyện đời cũng lớn dần theo ván, như tiền thuê
            self.msg = f"{name} {text.replace(f'${abs(base)}', f'${abs(money)}')}"
            if money > 0:
                p["money"] += money
            else:
                self.pay(self.turn, -money)
        self.wait("show", 3, self.end_turn)

    def done(self):
        """Ván đã đi được bao nhiêu phần, từ 0 tới 1 (chế độ Vô hạn: tới HORIZON thì đứng ở 1)."""
        return min(1, (self.round - 1) / max(1, self.rounds - 1))

    def goals(self, k):
        """Các mốc Cuộc đời viên mãn người k đã đạt, theo thứ tự LIFE_GOALS."""
        p = self.players[k]
        house = any(o == k and self.level[i] >= (HOTEL if self.castle else 1) for i, o in enumerate(self.owner))
        if self.castle:
            return [bool(p["married"]), p["kids"] >= KIDS_WIN, bool(p["shop"]), house, p["money"] >= CASTLE_SAVINGS]
        return [p["married"], p["kids"] > 0, p["opened"], house, p["money"] >= SAVINGS]

    def heat(self):
        """Nhịp ván lúc này: 0 êm đềm, 1 nóng dần, 2 hỗn loạn."""
        done = self.done()
        return next(k for k, h in enumerate(HEAT) if done < h[1])

    def life_k(self):
        """Hệ số của chuyện Cuộc đời: đầu ván 1,5, cuối ván 4, để vẫn đáng kể khi tiền cả bàn đã nhiều lên."""
        return 1.5 + 2.5 * self.done()

    def scaled(self, n):
        return int(round(n * self.life_k(), -1))

    def choice_cost(self, key, land=None):
        if key == "house":
            return 10 ** 9 if land is None else self.price(land) * 6 // 5  # đắt hơn giá thật một chút: trả cho việc không cần dừng đúng ô
        return self.scaled(CHOICES[key][0])

    def collect(self, each):
        """Mỗi người khác góp tối đa từng này tiền mặt; trả về tổng góp được."""
        got = 0
        for q in self.players:
            if q is not self.cur and not q["out"]:
                part = min(each, q["money"])
                q["money"] -= part
                got += part
        return got

    def job_fair(self):
        """Ô Chọn nghề: bắt buộc lấy một trong hai nghề lộ mặt hoặc nghề bí mật (None); hết giờ thì bốc đại."""
        p = self.cur
        shown = self.rng.sample([j for j in self.jobs() if j != p["job"]], 2)
        self.offer = {"jobs": [[j, *JOBS[j]] for j in shown] + [None], "text": f"Nghề cũ: {p['job']}, ${p['salary']} mỗi vòng. Bắt buộc đổi!"}
        self.wait("buy", 20 if p["on"] else 1, lambda: self.decide(False))

    def pick_job(self, k):
        o, p = self.offer, self.cur
        if self.phase != "buy" or not o or "jobs" not in o or type(k) is not int or not 0 <= k < len(o["jobs"]):
            return
        self.offer = None
        known = [j[0] for j in o["jobs"] if j]
        self.employ(p, known[k] if o["jobs"][k] else self.rng.choice([j for j in self.jobs() if j not in (*known, p["job"])]))
        self.msg = f"{p['name']} giờ làm {p['job']}, lương ${p['salary']} mỗi vòng. {JOBS[p['job']][1]}"
        self.wait("show", 3, self.end_turn)

    def hire(self, p):
        self.employ(p, self.rng.choice([j for j in self.jobs() if j != p["job"]]))

    @staticmethod
    def employ(p, job):
        p.update(job=job, salary=JOBS[job][0])

    def choose(self, key, cost, land=None):
        """Người chơi đồng ý một lựa chọn Cuộc đời."""
        p, name, k = self.cur, self.cur["name"], self.scaled
        p["money"] -= cost
        if key == "marry":
            got = self.collect(k(100))
            p.update(money=p["money"] + got, married=self.bride())
            self.msg = f"{name} lên xe hoa{f' với {self.mate(p)}' if self.castle else ''}, tiền mừng ${got}!"
        elif key == "child":
            n = 2 if self.rng.random() < 0.2 else 1
            p["kids"] += n
            self.msg = f"{name} sinh đôi! Tiền sữa nhân hai" if n == 2 else f"{name} có thêm một bé"
        elif key == "study":
            ok = self.rng.random() < 0.7
            p["salary"] += 200 * ok
            self.msg = f"{name} tốt nghiệp, lương lên ${p['salary']} mỗi vòng" if ok else f"{name} trượt tốt nghiệp, mất ${cost}"
        elif key == "invest":
            ok = self.rng.random() < 0.45
            p["money"] += k(1000) * ok
            self.msg = f"{name} đầu tư trúng lớn, nhận ${k(1000)}!" if ok else f"{name} bị bạn thân lừa, mất trắng ${cost}"
        elif key == "poker":
            pot = cost + self.collect(cost)
            won = self.rng.choice([q for q in self.players if not q["out"]])
            won["money"] += pot
            self.msg = f"{won['name']} ăn trọn ván bài ${pot}!"
        elif key == "lottery":
            ok = self.rng.random() < 0.1
            p["money"] += k(1000) * ok
            self.msg = f"{name} trúng số ${k(1000)}!" if ok else f"{name} trật vé số, còn thiếu đúng một con"
        elif key == "sue":
            rich = max((q for q in self.players if q is not p and not q["out"]), key=lambda q: q["money"])
            got = min(k(400), rich["money"]) if self.rng.random() < 0.5 else 0
            rich["money"] -= got
            p["money"] += got
            self.msg = f"{name} thắng kiện {rich['name']}, đòi được ${got}" if got else f"{name} thua kiện {rich['name']}, mất ${cost} án phí"
        elif key == "insure":
            p["items"].append("shield")
            self.msg = f"{name} mua bảo hiểm, nhận Khiên"
        elif key == "shop":
            p["shop"], p["opened"] = k(SHOP), True  # opened: đã từng mở quán, tính cho Cuộc đời viên mãn dù quán có ế
            self.msg = f"{name} khai trương quán cà phê, mỗi vòng lời ${p['shop']}"
        elif key == "sellpub":
            p.update(shop=0, money=p["money"] + k(800))
            self.msg = f"{name} bán quán lấy ${k(800)}"
        elif key == "indenture":
            p.update(kids=p["kids"] - 1, money=p["money"] + k(800))
            self.msg = f"{name} gửi một đứa con đi học việc, nhận ${k(800)}"
        elif key == "widow":
            p.update(married=self.bride(), kids=p["kids"] + 1)
            self.msg = f"{name} cưới {self.mate(p)}, một lần được cả bạn đời lẫn con"
        elif key == "doctor":
            self.msg = f"{name} mời được thầy thuốc giỏi, tới sáng thì con hạ sốt"
        elif key == "ransom":
            self.msg = f"{name} nộp đủ tiền chuộc, {self.mate(p)} xuống tàu, gầy đi nhiều nhưng còn sống"
        elif key == "house":
            self.owner[land] = self.turn
            self.msg = f"{name} mua được {self.tiles[land]['name']} qua người quen"
        else:
            self.hire(p)
            self.msg = f"{name} nhảy việc, giờ là {p['job']} lương ${p['salary']}"

    def land_tax(self, k):
        """Thuế nhà đất của người k: ô nào thuộc bộ màu gom được càng nhiều thì thuế suất càng cao."""
        lands = [i for i, o in enumerate(self.owner) if o == k and not self.castle]
        same = [self.tiles[i]["group"] for i in lands]
        return int(sum(self.value(i) * PROPERTY_TAX[same.count(self.tiles[i]["group"]) - 1] for i in lands))

    def payday(self):
        """Cuối mỗi vòng: lĩnh lương trừ tiền nuôi con; người thất nghiệp có thể xin được việc."""
        extra = self.comeback()
        for k, p in enumerate(self.players):
            if p["out"]:
                continue
            if p["job"] == JOBLESS and self.rng.random() < 0.5:
                self.hire(p)
            p["money"] += max(0, p["salary"] - KID_COST * p["kids"])
            if p["married"]:
                p["money"] += self.scaled(SPOUSE)
            if p.get("shop"):
                if self.rng.random() < SHOP_RISK:
                    p["shop"] = 0
                    extra += f" · quán của {p['name']} ế quá, đóng cửa"
                else:
                    p["money"] += p["shop"]
            for _ in range(p["kids"]):
                if self.rng.random() < KID_GIFT and len(p["items"]) < BAG:
                    extra += f" · con {p['name']} nhặt được đồ chơi: {self.give(k)}"
            job, got = p["job"], 0
            if job == "Giáo viên":
                p["salary"] += 15
            elif job == "Streamer":
                got = self.rng.randrange(0, 401, 10)
                extra += f" · {p['name']} được donate ${got}"
            elif job == "Bán vé số" and self.rng.random() < 1 / 8:
                got = 1500
                extra += f" · {p['name']} TRÚNG SỐ $1500!"
            elif job == "Ảo thuật gia" and self.rng.random() < 0.5:
                if self.rules["items"]:
                    extra += f" · {p['name']} biến ra đồ: {self.give(k)}"
                else:
                    got = TRICK
                    extra += f" · {p['name']} biến ra ${got}"
            elif job == "Ăn bám":
                for q in self.players:
                    if q is not p and not q["out"]:
                        part = min(100, q["money"])
                        q["money"] -= part
                        got += part
                extra += f" · {p['name']} xin được ${got}"
            p["money"] += got
        for i, o in enumerate(self.owner):
            if o >= 0 and not self.castle:
                self.players[o]["money"] += int(self.price(i) * INCOME * (1 + self.level[i]) * (1.5 if self.players[o]["job"] == "Nông dân" else 1))
        taxed = spent = 0
        for k, p in enumerate(self.players):
            if p["out"]:
                continue
            tax = 0 if p["job"] == "Kế toán" else min(p["money"], self.land_tax(k))
            p["money"] -= tax
            spend = int(SPENDING * max(0, p["money"] - SPEND_FLOOR))
            p["money"] -= spend
            taxed, spent = taxed + tax, spent + spend
        if taxed:
            extra += f" · cả bàn nộp ${taxed} thuế nhà đất"
        if spent:
            extra += f" · tiêu xài sinh hoạt ${spent}"
        for p in self.players:
            p["worn"] = p.get("worn", 0) + 1 if "shield" in p["items"] else 0
            if p["worn"] >= SHIELD_LIFE:
                p["items"].remove("shield")
                p["worn"] = 0
                extra += f" · khiên của {p['name']} mục mất"
        news = (" · Từ vòng này hết cứu trợ, hết hồi sinh: vỡ nợ là bị loại hẳn!" if self.castle and self.round == CASTLE_LATE else "") + extra + self.levy()
        for p in self.players:
            if p["out"] and p["back"] and self.round >= p["back"] and (not self.limit or self.round <= self.limit) and not self.duel:
                p.update(out=False, revived=True, skip="")
                self.lend(p)
                news += f" · {p['name']} HỒI SINH với ${RESCUE} tiền nợ!"
        for i, p in enumerate(self.players):
            if not p["debt"] or sum(not q["out"] for q in self.players) < 2:
                continue
            if self.round > self.lose_at(p) and i in self.owner:  # còn đất thì được bán tháo để trả nợ đã
                self.sales.append([i, p["debt"], "debt"])
                news += f" · {p['name']} nợ quá lâu, phải bán tháo đất!"
            elif self.round > self.lose_at(p):
                self.bust(i)
                news += f" · {p['name']} nợ quá lâu, PHÁ SẢN!"
            elif self.round > p["due"]:
                p.update(debt=p["debt"] + FINE, due=p["due"] + TERM)
                news += f" · {p['name']} quá hạn trả nợ, phạt ${FINE}"
        alive = [i for i, p in enumerate(self.players) if not p["out"]]
        low = min(map(self.worth, alive))
        poor = self.rng.choice([i for i in alive if self.worth(i) == low])  # gỡ gạc theo cả ván, không theo một mini game
        p, rich = self.players[poor], max(alive, key=self.worth)
        middle = sorted((i for i in alive if i not in (poor, rich)), key=self.worth)
        pairs = [(poor, rich, AID)] + [(*middle, AID / 2)] * (len(middle) == 2)
        self.bets = [[a, b, part, 0] for a, b, part in pairs if self.mini_due and part and self.worth(b) > self.worth(a) and self.lead(b, a)]
        gift = [self.give(poor)] if self.rules["items"] and len(p["items"]) < BAG else []
        if any(b[1] == rich for b in self.bets):
            gift.append(f"mini game mà hạng cao hơn {self.players[rich]['name']} thì được vặt {AID:.0%} {'tiền mặt' if self.castle else 'chênh lệch tiền mặt'}")
        if not self.rules["items"] and not gift:
            self.msg = f"Lĩnh lương!{news.replace(' ·', '', 1)}"
        else:
            self.msg = f"Lĩnh lương! {p['name']} nghèo nhất, {', '.join(gift) or 'mà ai cũng nghèo như nhau'}{news}"
        self.icon = "salary"

    def decide(self, yes):
        if "bail" in self.offer:
            self.offer = None
            return self.bail(yes)
        if "jobs" in self.offer:
            return self.pick_job(self.rng.randrange(len(self.offer["jobs"])))
        o, self.offer = self.offer, None
        if "life" in o:
            self.msg, was = f"{self.cur['name']} nghĩ lại rồi thôi", self.lives()
            if not yes and o["life"] == "ransom":
                self.msg = f"Không ai nộp tiền chuộc. {self.cur['name']} không còn gặp lại {self.mate(self.cur)}"
                self.cur["married"] = False
                self.msg += self.shift(was)
            elif not yes and o["life"] == "doctor":
                lost = self.rng.random() < 0.5
                self.cur["kids"] -= lost
                self.msg = f"Trời sáng thì đã muộn, {self.cur['name']} mất đứa con út" if lost else f"{self.cur['name']} thức trắng đêm, may mà con tự hạ sốt"
                self.msg += self.shift(was)
            if yes:
                self.choose(o["life"], o["cost"], o.get("land"))
                self.msg += self.shift(was) if self.castle else ""
            return self.wait("show", 3, self.end_turn)
        t, p = self.tiles[o["tile"]], self.cur
        if "rent" in o and not yes:
            self.pay_rent(o["tile"])
            return self.quick(3.2, self.end_turn)
        if "rent" in o:
            host = self.owner[o["tile"]]
            boss = self.players[host]
            if self.castle and o["fee"]:
                self.offer = {k: o[k] for k in ("tile", "cost", "rent", "fee")} | {"host": host}
                self.msg = f"{p['name']} đòi chiếm {t['name']}! {boss['name']} bán hay giữ?"
                return self.wait("ask", 12 if boss["on"] else 1, lambda: self.reply(host, True))  # không trả lời thì coi như bán, khỏi tự tiêu tiền của người vắng mặt
            if self.castle:
                return self.seize(o, host)
            self.offer = {**o, "host": host, "ask": None, "top": None, "bids": [], "fold": [], "marks": [[m, o["cost"] * (100 + m) // 100] for m in MARKUPS]}
            self.msg = f"{p['name']} đòi mua {t['name']}! {boss['name']} đang ra giá"
            return self.wait("price", 8 if boss["on"] else 1, lambda: self.mark(host, 25))
        if yes:
            p["money"] -= o["cost"]
            if o["up"]:
                self.level[o["tile"]] += 1
            self.owner[o["tile"]] = self.turn
            self.msg = f"{p['name']} {'nâng cấp' if o['up'] else 'mua'} {t['name']} với giá ${o['cost']}"
        else:
            self.deed("refuse", self.turn)
            self.msg = f"{p['name']} bỏ qua {t['name']}"
        self.quick(1.5, self.end_turn)

    def seize(self, o, host, sold=True):
        """Trung Cổ, xong màn đòi chiếm: bán thì chủ cũ nhận tiền, giữ thì chủ nộp fee vào rương, người đòi không được gì. Kiểu nào ô đó cũng được yên CALM vòng."""
        i, p, boss = o["tile"], self.cur, self.players[host]
        if sold:  # đưa tiền trước để chủ đất đủ tiền trả nếu gương thần bắt trả ngược
            p["money"] -= o["cost"]
            boss["money"] += o["cost"]
            self.deed("seize", self.turn, host)
        else:
            boss["money"] -= o["fee"]
            self.pot += o["fee"]
        self.pay_rent(i)
        self.calm[i] = self.round + CALM
        rent, name = f"{p['name']} {'nhận' if self.twist == 'mirror' else 'trả'} ${o['rent']} tiền thuê", self.tiles[i]["name"]
        if sold:
            self.owner[i] = self.turn
            self.msg = f"{rent}, rồi chiếm {name} của {boss['name']} với giá ${o['cost']}!"
        else:
            self.msg = f"{boss['name']} nộp ${o['fee']} vào Kho báu vua John để giữ {name}, yên tới hết vòng {self.calm[i]}. {rent}"
        self.quick(4, self.end_turn)

    # ---- đấu giá đất đang có chủ ----
    def mark(self, k, percent):
        """Chủ đất cộng thêm phần trăm vào giá sàn, rồi mở đấu giá cho những người còn lại."""
        o = self.offer
        if self.phase != "price" or k != o["host"] or type(percent) is not int or percent not in MARKUPS:
            return
        o["ask"] = o["need"] = o["cost"] * (100 + percent) // 100
        self.msg = f"{self.players[k]['name']} bán {self.tiles[o['tile']]['name']} giá từ ${o['ask']}. Ai mua?"
        self.wait("bid", 12, self.hammer)
        self.call()

    def bid(self, k, amount):
        o = self.offer
        if self.phase != "bid" or k not in o["can"] or type(amount) is not int or not o["need"] <= amount <= self.players[k]["money"]:
            return
        o["top"], o["need"] = [k, amount], amount + max(10, o["ask"] // 10)
        o["bids"].append(o["top"])
        self.msg = f"{self.players[k]['name']} ra giá ${amount}"
        self.deadline = max(self.deadline, self.now + 5)  # ra giá phút chót thì người khác vẫn kịp trả lời
        self.total, self.dirty = self.deadline - self.now, True
        self.call()

    def fold(self, k):
        if self.phase == "bid" and k in self.offer["can"]:
            self.offer["fold"].append(k)
            self.dirty = True
            self.call()

    def call(self):
        """Tính lại ai còn ra giá được; không còn ai thì gõ búa luôn."""
        o = self.offer
        o["can"] = [k for k, p in enumerate(self.players) if p["on"] and not p["out"] and p["money"] >= o["need"] and k not in (o["host"], *o["fold"], *(o["top"] or [])[:1])]
        if not o["can"]:
            self.hammer()

    def hammer(self):
        o, self.offer = self.offer, None
        if "fire" in o:
            return self.scrap(o)
        i, host, name = o["tile"], o["host"], self.tiles[o["tile"]]["name"]
        k, price = o["top"] or (None, 0)
        if k is not None:
            self.players[k]["money"] -= price
            self.players[host]["money"] += price
        if k != self.turn:
            self.pay_rent(i)  # người đòi mua không mua được thì vẫn trả thuê cho chủ cũ
        rent = "" if k == self.turn else " · " + self.msg
        if k is None:
            fee = min(self.players[host]["money"], int((o["ask"] - o["cost"]) * KEEP_FEE))
            self.players[host]["money"] -= fee
            self.pot += fee
            self.calm[i] = self.round + CALM
            self.msg = f"Không ai mua, {self.players[host]['name']} giữ {name}{f', nộp ${fee} vào rương' if fee else ''}{rent}"
        else:
            self.owner[i] = k
            self.msg = f"{self.players[k]['name']} mua đứt {name} của {self.players[host]['name']} với giá ${price}{rent}"
        self.wait("show", 4, self.end_turn)

    # ---- bán tháo khi vỡ nợ ----
    def sell_off(self, then):
        """Người thiếu tiền bán tháo đất trước khi bị tính vỡ nợ: cả bàn đấu giá trọn gói, xong hết thì làm tiếp then."""
        self.after, k = then, self.sales[0][0]
        p, need = self.players[k], sum(miss for i, miss, _ in self.sales if i == k)
        lot, got = [], p["money"]
        for i in self.lands(k):
            if got < need:
                lot.append(i)
                got += int(FIRE * self.value(i))
        if p["out"] or not lot:
            return self.settle(k, "")
        ask = sum(int(FIRE * self.value(i)) for i in lot)
        self.offer = {"fire": lot, "tile": lot[0], "host": k, "debt": need, "bank": sum(int(SCRAP * self.value(i)) for i in lot), "ask": ask, "need": ask, "top": None, "bids": [], "fold": []}
        self.at, self.icon, self.art = -1, "sale", "hut"
        self.msg = f"{p['name']} thiếu ${need - p['money']}, bán tháo {len(lot)} ô đất từ ${ask}. Ai mua?"
        self.wait("bid", 15, self.hammer)
        self.call()

    def lands(self, k):
        """Đất của người k, rẻ nhất trước."""
        return sorted((i for i, o in enumerate(self.owner) if o == k), key=self.value)

    def scrap(self, o):
        """Gõ búa gói đất bán tháo: có người trả thì sang tên, không thì ngân hàng mua rẻ từng ô tới khi đủ nợ."""
        k, p = o["host"], self.players[o["host"]]
        if o["top"]:
            who, price = o["top"]
            self.players[who]["money"] -= price
            p["money"] += price
            for i in o["fire"]:
                self.owner[i] = who
            return self.settle(k, f"{self.players[who]['name']} mua {len(o['fire'])} ô của {p['name']} với giá ${price}")
        sold = 0
        for i in self.lands(k):
            if p["money"] >= o["debt"]:
                break
            p["money"] += int(SCRAP * self.value(i))
            self.owner[i], self.level[i] = -1, 0
            sold += 1
        self.settle(k, f"Không ai mua, ngân hàng lấy {sold} ô của {p['name']} với {SCRAP:.0%} giá trị")

    def settle(self, k, news):
        """Trả các khoản còn thiếu bằng tiền vừa có; vẫn thiếu thì vỡ nợ."""
        p, mine, short, late, owed = self.players[k], [s for s in self.sales if s[0] == k], 0, False, []
        self.sales = [s for s in self.sales if s[0] != k]
        if not p["out"]:
            for _, miss, to in mine:
                paid = min(miss, p["money"])
                p["money"] -= paid
                short += miss - paid
                if to == "debt":
                    p["debt"] -= paid
                    late = late or paid < miss
                elif to is not None and not self.players[to]["out"]:
                    self.players[to]["money"] += paid
                    owed.append((miss - paid, to))
            if short:
                self.msg = news
                self.default(k, late)
                self.cover(k, owed)
                news = self.msg.removeprefix(" · ")
            else:
                news = " · ".join(filter(None, [news, f"{p['name']} trả đủ, thoát phá sản!"]))
        self.at, self.icon, self.art, self.msg = -1, "sale", "hut", news

        def go():
            self.icon = self.art = self.msg = ""
            self.sell_off(self.after) if self.sales else self.after()
        self.wait("show", 4 if news else 0, go)

    @property
    def alone(self):
        return sum(not p["out"] for p in self.players) <= 1

    def sets(self, k):
        """Các bộ màu người k đang có đủ, và các bộ chỉ còn thiếu đúng một ô: {nhóm: [ô]}."""
        groups = {}
        for i, t in enumerate(self.tiles):
            if t["type"] == "land":
                groups.setdefault(t["group"], []).append(i)
        full = [gr for gr, js in groups.items() if all(self.owner[j] == k for j in js)]
        near = {gr: [j for j in js if self.owner[j] != k] for gr, js in groups.items() if sum(self.owner[j] == k for j in js) == len(js) - 1}
        return full, near

    def victor(self):
        """Người thắng sớm ở chế độ Vô hạn và Trung Cổ, nếu có: [người, lý do]."""
        alive = [k for k, p in enumerate(self.players) if not p["out"]]
        if not self.endless or len(alive) < 2:
            return None
        for k in alive:
            if self.castle and self.solid(k) >= self.rules["sets"]:
                return [k, f"Lãnh chúa: nắm trong tay {self.rules['sets']} bộ màu"]
            if self.round >= WIN_FROM and all(self.goals(k)):
                return [k, "Gia đình hạnh phúc: có đôi có cặp, con đàn cháu đống, quán đông, khách sạn và tiền đầy két" if self.castle else "Cuộc đời viên mãn: có gia đình, con, quán, nhà và tiền tiết kiệm"]
        return None

    def threats(self):
        """Ai sắp viên mãn, để cả bàn kịp ra tay phá."""
        out = []
        for k, p in enumerate(self.players):
            if p["out"]:
                continue
            got = self.goals(k) if self.endless else []
            names = ["kết hôn", f"{KIDS_WIN} con", "quán đang mở", "khách sạn", f"${CASTLE_SAVINGS} tiền mặt"] if self.castle else [n.lower() for n in LIFE_GOALS]
            lack = [js[0] for gr, js in self.sets(k)[1].items() if gr < len(CASTLE)] if self.castle and self.solid(k) == self.rules["sets"] - 1 else []
            if lack:
                out.append([k, f"thêm {' hoặc '.join(self.tiles[j]['name'] for j in lack)} là đủ {self.rules['sets']} bộ màu, thắng"])
            if sum(got) == len(names) - 1:
                out.append([k, f"thiếu {names[got.index(False)]} là {'thắng' if self.castle else 'viên mãn'}"])
        return out

    def solid(self, k):
        """Trung Cổ: số bộ màu người k giữ đủ, không tính bến xe và công xưởng."""
        return sum(gr < len(CASTLE) for gr in self.sets(k)[0])

    def win(self, k, why):
        self.champ, self.turn = [k, why], k  # thẻ và máy quay hướng về người thắng
        self.at, self.icon, self.art, self.msg = -1, "champ", "crown", f"{self.players[k]['name']} chiến thắng! {why}"
        self.wait("show", 4, self.finish)

    def end_turn(self):
        if self.sales:
            return self.sell_off(self.end_turn)
        p = self.cur
        won, self.alerts = self.victor(), self.threats()  # tính mỗi lượt chứ không mỗi lần gửi trạng thái cho đỡ nặng
        if won:
            return self.win(*won)
        if self.doubles and not p["out"] and not p["skip"]:
            self.msg = f"{p['name']} đổ đôi, được đi tiếp!"
            self.begin_roll()
        else:
            self.next_turn()

    def next_turn(self, force_mini=False):
        if self.sales:
            return self.sell_off(lambda: self.next_turn(force_mini))
        self.doubles, self.at, self.vip, self.free = 0, -1, None, False
        alive = [i for i, p in enumerate(self.players) if not p["out"]]
        if len(alive) <= 1:
            return self.finish()
        self.queue = [i for i in self.queue if i in alive]
        self.watch()
        if news := self.report():
            self.icon, self.art, self.msg = "quest", "", news
            return self.wait("show", 4, lambda: self.next_turn(force_mini))
        if not self.queue and self.judged != self.round:  # hết vòng: thời căng phán quyết trước khi sang vòng mới
            self.judged = self.round
            if news := self.verdict():
                self.icon, self.art, self.msg = "verdict", "", news
                return self.wait("show", 5, self.next_turn)
            if self.phase == "rose":
                return
        if not self.queue:
            self.players[min(alive, key=self.worth)]["stats"]["low"] += 1
            self.round += 1
            self.twist, self.hunters, self.fresh = None, set(), True
            self.pot += POT_GROW
            self.trade()
            self.payday()
            self.queue = sorted((i for i, p in enumerate(self.players) if not p["out"]), key=lambda i: self.order.index(i) if i in self.order else len(self.players))  # người vừa hồi sinh đi sau
            self.quick(3, self.finish if len(self.queue) < 2 else (lambda: self.start_mini(True)) if force_mini else self.start_mini)
        elif force_mini:
            self.start_mini(True)
        else:
            self.turn = self.queue.pop(0)
            self.begin_roll()

    def feats(self):
        """Danh hiệu theo thành tích của ván vừa xong: [(khóa, người)]."""
        P, best, out = self.players, self.champ[0] if self.champ else self.leader(), []
        for i, p in enumerate(P):
            won, crowd = i == best, len(P) > 2
            got = {
                "arena": p["wins"] >= 4 and p["wins"] * 2 > sum(q["wins"] for q in P),
                "comeback": won and crowd and self.round >= 10 and p["stats"]["low"] * 3 >= self.round,
                "empire": won and crowd and self.worth(i) > EMPIRE * sum(max(0, self.worth(j)) for j in range(len(P)) if j != i),
                "spy": p["orders"] >= SPIES,
                "blitz": won and crowd and (bool(self.champ) or sum(not q["out"] for q in P) == 1) and self.round <= 20,
                "bare": won and self.round >= 10 and self.rules["items"] and not p["stats"]["used"],
                "proxy": won, "commission": p["orders"] >= 4, "night": self.round >= NIGHT,
            }
            out += [(k, i) for k, ok in got.items() if ok and (FEATS[k][2] < 2 or p.get("boss"))]
        return out

    def finish(self):
        """Hết ván: còn từ hai người thì trao danh hiệu rồi mới chốt thứ hạng."""
        if self.sales:
            return self.sell_off(self.finish)
        alive = [i for i, p in enumerate(self.players) if not p["out"]]
        if len(alive) > 1 and self.awards is None:
            self.awards = []
            for key in self.rng.sample(list(AWARDS), len(AWARDS)):
                score = {i: self.players[i]["kids"] if key == "kids" else self.players[i]["stats"][key] for i in alive}
                top = max(score.values())
                if top and len(self.awards) < AWARD_COUNT:
                    self.awards.append((key, self.rng.choice([i for i in alive if score[i] == top])))
            self.awards += sorted(self.feats(), key=lambda a: FEATS[a[0]][2])  # cái quý nhất trao sau cùng
            if self.awards:
                self.at, self.icon, self.art, self.msg = -1, "award", "", f"{'' if self.champ else 'Hết giờ! '}Lễ trao danh hiệu, ai có hồ sơ thì được cất vào bộ sưu tập"
                return self.wait("show", 3.5, self.next_award)
        elif self.awards is None:  # cả bàn đã phá sản: khỏi làm lễ, danh hiệu vẫn tính
            for key, i in self.feats():
                self.players[i]["titles"].append(key)
        self.close()

    def next_award(self):
        if not self.awards:
            return self.close()
        self.prize, self.turn = self.awards.pop(0)  # camera nhìn theo người đang đến lượt
        self.cur["titles"].append(self.prize)
        self.msg = f"{MEDALS[self.prize][0]} ({MEDALS[self.prize][1]}): {self.cur['name']}!"
        self.wait("show", 3, self.next_award)

    def close(self):
        self.phase, self.deadline, self.dirty = "over", None, True
        self.msg = f"{self.players[self.champ[0]]['name']} chiến thắng! {self.champ[1]}" if self.champ else "Kết thúc ván!"

    # ---- tiền ----
    def price(self, i):
        """Giá đất hiện tại: giá gốc nhân hệ số của sàn đất."""
        return round(self.tiles[i]["price"] * self.market[i])

    def shock(self, i, k):
        self.market[i] = min(MARKET[1], max(MARKET[0], self.market[i] * k))

    def trade(self):
        """Sang vòng mới: mỗi ô đất lên hoặc xuống giá, có ô tăng sốc, có ô sập; giá lệch xa thì bị kéo dần về giá gốc."""
        if not VOLATILITY:
            return
        rng, lands = self.rng, [i for i, t in enumerate(self.tiles) if t["type"] == "land"]
        self.before = {i: self.price(i) for i in lands}
        self.history = (self.history + [self.index()])[-40:]
        for i in lands:
            lucky = rng.random()
            if self.castle:  # giá đứng yên như cờ tỷ phú, chỉ tình huống mới làm lệch rồi nguội dần
                self.shock(i, self.market[i] ** -0.5)
                continue
            self.shock(i, self.market[i] ** -0.08 * math.exp(rng.gauss(0, VOLATILITY * HEAT[self.heat()][4])) * (1.5 if lucky < 0.06 else 0.65 if lucky > 0.94 else 1))

    def index(self):
        """Chỉ số giá đất: giá trung bình cả bàn so với giá gốc, tính theo phần trăm."""
        lands = [i for i, t in enumerate(self.tiles) if t["type"] == "land"]
        return round(100 * sum(self.market[i] for i in lands) / max(1, len(lands)))

    def trend(self, i):
        """Phần trăm lên xuống so với vòng trước."""
        return round(100 * (self.price(i) / self.before[i] - 1)) if self.before and i in self.before else 0

    def drop(self, kind, n):
        """Rải đồ ra các ô còn trống."""
        busy = {p["pos"] for p in self.players} | {self.treasure} | set(self.mines) | set(self.litter)
        free = [i for i in range(len(self.tiles)) if i not in busy]
        self.litter.update(dict.fromkeys(self.rng.sample(free, min(n, len(free))), kind))
        while len(self.litter) > 30:
            del self.litter[next(iter(self.litter))]  # cũ nhất thì dọn trước

    def base_rent(self, i, level):
        return self.price(i) * RENT[level] * (1 + PEAK * self.done())

    @property
    def rise(self):
        """Trung Cổ: tiền thuê vòng này gấp mấy lần vòng đầu."""
        return (1 + CASTLE_RISE * (self.round - 1)) * (1 + STEAM * self.age() * (self.era == "steam"))

    @property
    def times(self):
        """Trung Cổ: công xưởng thu gấp mấy lần xúc xắc khi chủ có một, có cả hai."""
        return [round(k * self.rise) for k in WORKS_RENT]

    def rent(self, i):
        t = self.tiles[i]
        if self.twist == "strike":
            return 0
        full, boom = self.full(i), 2 if self.twist == "boom" else 1
        if self.castle and "kind" in t:
            same = sum(self.owner[j] == self.owner[i] for j, u in enumerate(self.tiles) if u.get("group") == t["group"])
            return boom * (round(COACH_RENT * 2 ** (same - 1) * self.rise) if t["kind"] == "coach" else self.times[same - 1] * sum(self.dice))
        if self.castle:
            return round(self.price(i) * CASTLE_RENT[self.level[i]] * (2 if full and not self.level[i] else 1) * boom * self.rise)
        return round(self.base_rent(i, self.level[i]) * (2 if full else 1) * boom)

    def value(self, i):
        return self.price(i) + self.level[i] * self.tiles[i].get("build", self.price(i) // 2)

    def worth(self, pid):
        p = self.players[pid]
        family = WEDDING_BONUS * bool(p.get("married")) + KID_BONUS * p.get("kids", 0)
        return p.get("money", 0) - p.get("debt", 0) + family + sum(self.value(i) for i, o in enumerate(self.owner) if o == pid)

    def pay(self, pid, amount, to=None):
        """Thiếu tiền mà còn đất thì phần thiếu ghi lại, hết lượt bán tháo đất để trả (sell_off); không còn đất thì vỡ nợ ngay."""
        p = self.players[pid]
        paid = min(amount, p["money"])
        p["money"] -= paid
        if to is not None:
            self.players[to]["money"] += paid
        if paid < amount and pid in self.owner:
            self.sales.append([pid, amount - paid, to])
            self.msg += f" · {p['name']} thiếu ${amount - paid}, phải bán tháo đất!"
        elif paid < amount:
            self.default(pid)
            self.cover(pid, [(amount - paid, to)] if to is not None else [])

    def cover(self, pid, owed):
        """Trung Cổ: ai vỡ nợ thì nhà vua trả thay phần thiếu [(tiền, chủ nợ)] để chủ đất nhận đủ; còn được cứu trợ thì ghi vào nợ của người đó."""
        p = self.players[pid]
        for miss, to in owed if self.castle else []:
            boss = self.players[to]
            if miss and not boss["out"]:
                boss["money"] += miss
                p["debt"] += 0 if p["out"] else miss
                self.msg += f" · nhà vua trả thay ${miss} cho {boss['name']}{'' if p['out'] else ', ghi vào nợ'}"

    def default(self, pid, late=False):
        """Vỡ nợ: được cứu trợ; nợ quá lâu, trong 1/3 cuối ván (Trung Cổ: từ vòng CASTLE_LATE) hoặc chỉ còn hai người thì phá sản."""
        p = self.players[pid]
        if late or (self.round >= CASTLE_LATE if self.castle else self.round > self.rounds - min(self.third, FINALE)) or self.duel:
            self.bust(pid)
            self.msg += f" · {p['name']} PHÁ SẢN{', bị loại hẳn' if self.castle and not p['back'] else ''}!"
        else:  # còn sớm thì không bắt ai ngồi chờ
            self.lend(p)
            self.msg += f" · {p['name']} vỡ nợ, được cứu trợ ${RESCUE}"

    @staticmethod
    def steal(victim, thief, least, part=STEAL):
        """Lấy tiền mặt của nạn nhân, người càng nhiều tiền mất càng nhiều. Trả về số lấy được."""
        got = min(victim["money"], max(least, int(victim["money"] * part)))
        victim["money"] -= got
        thief["money"] += got
        return got

    def toll(self, i):
        """Người đang đi trả thuế nhập cảnh ô i cho chủ đất, nhiều nhất là hết tiền mặt. Trả về số đã trả."""
        o, p = self.owner[i], self.cur
        if self.castle or o < 0 or o == self.turn or self.players[o]["out"] or p["job"] == "Kế toán" or self.vip == self.turn or self.free:
            return 0
        fee = min(p["money"], int(self.rent(i) * self.discount(self.turn, o) * TOLL * (5 if self.twist == "customs" else 1) * (0.75 if p["job"] == "Luật sư" else 1)))
        p["money"] -= fee
        p["stats"]["rent"] += fee
        self.players[o]["money"] += fee
        return fee

    def discount(self, pid, owner):
        """Phần tiền thuê phải trả: nghèo hơn chủ đất thì được giảm."""
        if self.castle:
            return 1.0
        mine, theirs = max(0, self.worth(pid)), max(1, self.worth(owner))
        return min(1.0, max(RELIEF, mine / theirs))

    def levy(self):
        """Quỹ chung: ai giàu vượt xa mức trung bình thì góp tiền mặt, chia đều cho những người còn lại. Trả về lời kể."""
        alive, news = [i for i, p in enumerate(self.players) if not p["out"]], ""
        wealth = {i: self.worth(i) for i in alive}
        line = LEVY_FROM * max(0, sum(wealth.values())) / len(alive)
        for i in alive:
            share = int(min(self.players[i]["money"], max(0, wealth[i] - line) * LEVY)) // max(1, len(alive) - 1) // 10 * 10
            if share and len(alive) > 1:
                for j in alive:
                    self.players[j]["money"] += share if j != i else -share * (len(alive) - 1)
                news += f" · {self.players[i]['name']} góp quỹ chung, mỗi người còn lại +${share}"
        return news

    @property
    def third(self):
        return round(self.rounds / 3)

    @property
    def duel(self):
        """Chỉ còn hai người đấu nhau: không cứu trợ, không hồi sinh, ai vỡ nợ trước là thua."""
        return sum(not p["out"] for p in self.players) <= 2

    def bust(self, pid):
        """Loại khỏi ván: tịch thu hết đất và tiền, xóa nợ. Lần đầu thì REST vòng sau được quay lại, trừ Trung Cổ từ vòng CASTLE_LATE."""
        last = self.players[pid]["revived"] or self.castle and self.round >= CASTLE_LATE
        self.players[pid].update(out=True, money=0, debt=0, back=0 if last else self.round + REST)
        for i, o in enumerate(self.owner):
            if o == pid:
                self.owner[i], self.level[i] = -1, 0

    def lose_at(self, p):
        """Hết vòng này mà còn nợ thì bị loại: chỉ được mang nợ liên tục tối đa 1/3 ván."""
        return p["since"] + self.third

    def lend(self, p):
        """Cho vay một khoản cứu trợ; trả trong TERM vòng sau vòng này."""
        if not p["debt"]:
            p["since"] = self.round
        p.update(money=RESCUE, debt=p["debt"] + RESCUE, due=self.round + TERM)

    def repay(self):
        """Người đang tới lượt trả nợ: trả hết nếu đủ tiền, không thì trả được bao nhiêu hay bấy nhiêu, tròn $100."""
        p = self.cur
        paid = min(p["debt"], p["money"] // 100 * 100)
        if self.phase != "roll" or paid <= 0:
            return
        p["money"] -= paid
        p["debt"] -= paid
        self.msg = f"{p['name']} trả nợ ${paid}" + ("" if p["debt"] else ", hết nợ!")
        self.dirty = True

    # ---- mini game ----
    def start_mini(self, forced=False):
        if not (forced or self.mini_due):
            self.ranking, self.locked = [], None
            return self.after_mini()
        if not self.bag:
            pool = CASTLE_GAMES if self.castle else MINIGAMES  # hai bàn không chung trò nào
            self.lap = self.lap or self.rng.sample(pool, len(pool))
            self.bag = self.lap[:]  # hết bộ thì đi lại đúng thứ tự cũ, để hai lần gặp một trò luôn cách nhau trọn bộ
        self.introduce(self.bag.pop())

    def introduce(self, cls):
        absent = [i for i, p in enumerate(self.players) if p["out"]]  # người đã phá sản không chơi, để không phá được ai
        self.mini, self.demo = cls(len(self.players), self.rng, absent) if absent else cls(len(self.players), self.rng), None
        if self.mini.stake:
            self.mini.fund([max(0, p["money"]) for p in self.players], self.scaled(50))
        self.mini.level = 0.0 if self.drill else min(1.0, max(0, self.round - 2) / max(1, self.rounds - 1))  # vòng đầu nhẹ, vòng cuối căng nhất
        for p in self.players:
            p["ready"] = bool(p.get("bot"))
        self.wait("intro", 25, self.run_mini)

    def practice(self, cls):
        """Tập một mini game từ phòng chờ, xong lại về phòng chờ."""
        self.drill = True
        self.seat()
        self.introduce(cls)

    def step_demo(self, dt):
        """Máy diễn mẫu trên bản sao của đúng sân sắp chơi; hết 14 giây hoặc phân thắng bại thì diễn lại."""
        if not self.demo or self.demo.done or self.demo.t > 14:
            self.demo = deepcopy(self.mini)
            self.demo.t, self.demo.rng = 0.0, random.Random()
        n = len(self.players)
        self.keys = [bots.play(self.demo, i, clumsy=i == n - 1 and n > 2) for i in range(n)]
        self.demo.step(dt, self.keys)

    def snapshot(self):
        """Khung hình mini game gửi cho client; lúc giới thiệu kèm phím mà máy đang bấm."""
        if self.phase == "intro" and self.demo:
            return {**self.demo.snapshot(), "keys": [[round(x), round(z), int(a), int(d)] for x, z, a, d in self.keys]}
        return self.mini.snapshot()

    def peek(self, i):
        """Phần khung hình mini game chỉ người i được thấy."""
        m = self.demo if self.phase == "intro" and self.demo else self.mini
        return m.secret(i) if 0 <= i < len(m.bodies) else None

    def ready(self, p):
        p["ready"] = True
        self.dirty = True
        if all(q["ready"] or not q["on"] or q["out"] for q in self.players):
            self.deadline = self.now

    def run_mini(self):
        self.phase, self.deadline, self.dirty = "mini", None, True

    def end_mini(self):
        self.result = []
        raw = self.mini.places()
        # hạng và thưởng chỉ tính giữa những người còn trong ván
        alive = {i: sum(raw[j] < pl for j in range(len(raw)) if not self.players[j]["out"]) for i, pl in enumerate(raw) if not self.players[i]["out"]}
        # đồng hạng thì bốc thăm; hòa cả bàn thì giữ thứ tự cũ
        self.ranking = sorted(alive, key=lambda i: (alive[i], self.rng.random())) if len(set(alive.values())) > 1 else []
        self.locked = self.ranking[-1] if self.ranking else None
        if self.ranking:
            self.deed("win", self.ranking[0])
            self.deed("last", self.ranking[-1])
        for i in alive:
            for j in alive:
                if alive[i] < alive[j]:
                    self.deed("beat", i, j)
        for bet in self.bets:
            poor, rich, part, _ = bet
            if poor in alive and rich in alive and alive[poor] < alive[rich]:
                bet[3] = int(self.lead(rich, poor) * part)
                self.players[rich]["money"] -= bet[3]
                self.players[poor]["money"] += bet[3]
        for i, place in alive.items():
            p = self.players[i]
            gain = int(REWARDS[place] * PRIZE[self.heat()]) * (1 + self.rules["mini"] * (p["job"] == "Ca sĩ phòng trà"))
            if self.mini.stake:  # điểm là tiền thật vừa lời hay lỗ
                gain += self.mini.bodies[i].score
                gain = max(-p["money"], gain)
                for _ in range(self.mini.gifts.count(i)):
                    self.give(i)
            p["money"] += gain
            lucky = place == 0 and any(alive.values())  # chỉ hạng nhất; cả bàn hòa thì thôi
            p["wins"] += lucky
            self.result.append({"i": i, "place": place + 1, "gain": gain, "gift": self.give(i) if lucky else "", "first": i in self.ranking[:1], "locked": i == self.locked})
        self.result.sort(key=lambda r: r["place"])
        self.wait("result", 6, self.after_mini)

    def after_mini(self):
        self.mini, self.result, self.bets = None, None, []
        if self.drill:
            return self.reset()
        self.msg = ""
        if self.limit and self.round > self.limit:
            return self.finish()
        if self.ranking:  # đi theo xếp hạng; người thắng đã đi trong vòng này rồi thì được thêm một lượt
            w = self.vip = self.ranking[0]
            self.msg = f"{self.players[w]['name']} thắng mini game, {'được đi trước' if w in self.queue else 'được thêm một lượt'}, lượt này khỏi trả tiền thuê!"
            self.queue = [i for i in self.ranking if i == w or i in self.queue]
        self.turn = self.queue.pop(0)
        if not self.fresh:
            return self.begin_roll()
        self.fresh = False
        self.surprise()

    def public(self):
        keys = ("name", "char", "hero", "skin", "hat", "gear", "color", "dice", "title", "frame", "boo", "av", "money", "pos", "skip", "fly", "out", "on", "bot", "ready", "job", "salary", "married", "kids", "shop", "debt", "due", "revived", "back", "immune", "items", "boost", "titles", "wins", "hints", "orders", "voice")
        out = {
            "phase": self.phase, "turn": self.turn, "round": min(self.round, self.limit or self.round), "rounds": self.rounds, "limit": self.limit, "rules": self.rules,
            "levels": {k: [RULES[k][self.castle], *RULES[k][2]] for k in self.rules} if self.phase == "lobby" else None, "endless": self.endless, "castle": self.castle,
            "drill": self.drill, "thrown": self.thrown, "paused": self.paused, "left": max(0, self.deadline - self.now) if self.deadline is not None else None, "total": self.total,
            "tiles": self.tiles, "dice": self.dice, "first": self.first, "msg": self.msg, "icon": self.icon, "art": self.art, "tale": self.tale, "meet": self.meet, "at": self.at, "path": self.path, "owner": self.owner, "level": self.level,
            "treasure": [self.treasure, self.pot], "used": self.used, "heat": self.heat(), "era": self.era and [*ERAS[self.era][:3]], "rose": self.rose and {"bet": self.rose["bet"], "done": list(self.rose["picks"]), "shown": [self.rose["picks"].get(i) for i in range(len(self.players))] if self.rose["shown"] else None}, "motion": self.motion and {"laws": [self.story(k)[:3] for k in self.motion["keys"]], "done": list(self.motion["picks"]), "shown": self.motion["shown"]}, "stake": self.stake() if self.phase not in ("lobby", "over") else None, "year": anhquoc.YEARS.get(self.twist) if self.castle else None, "again": self.again, "tribute": self.tribute, "twist": self.twist and [self.twist, *self.story(self.twist), *(ISLES[self.twist][4:] if self.twist in ISLES else [])], "locked": self.locked, "bets": self.bets, "fx": self.fx, "offer": self.offer, "wish": self.wishes(), "sites": [[*s, *self.ladder(s[0])[self.level[s[0]]:][:2]] for s in self.sites()], "result": self.result,
            "rent": [self.rent(i) if o >= 0 else 0 for i, o in enumerate(self.owner)], "times": self.times if self.castle else None, "fine": self.fine, "told": self.cur["told"] == self.round if self.phase == "roll" else True, "litter": list(self.litter.items()), "spot": self.spot, "index": self.history + [self.index()], "champ": self.champ, "prize": self.prize, "threats": self.alerts if self.phase not in ("lobby", "over") else [],
            "price": [self.price(i) if t["type"] == "land" else 0 for i, t in enumerate(self.tiles)], "trend": [self.trend(i) for i in range(len(self.tiles))],
            "mini": self.mini and {"id": self.mini.id, "name": self.mini.name, "desc": self.mini.desc, "act": self.mini.act, "dash": self.mini.dash, "fixed": self.mini.fixed, "taps": self.mini.taps,
                                   "goal": self.mini.goal or ("Sống sót lâu nhất" if self.mini.elimination else "Nhiều điểm nhất"),
                                   "map": self.mini.map, "hills": self.mini.hills, "tiers": self.mini.tiers, "half": self.mini.half or 11, "radius": self.mini.radius,
                                   "mut": self.mini.mut and [self.mini.mut, *MUTATORS[self.mini.mut]]},
            "players": [{**{k: p.get(k) for k in keys}, "perk": self.job(p["job"])[2] if p.get("job") in JOBS else "", "pick": [self.job(j) for j in p.get("pick") or []], "worth": self.worth(i), "goals": self.goals(i) if self.endless else None, "life": self.progress(i) if self.castle and self.endless else None, "solid": self.solid(i) if self.castle else 0, "lose": self.lose_at(p) if p.get("debt") else 0} for i, p in enumerate(self.players)],
        }
        if self.castle:
            out.update({k: anhquoc.say(out[k]) for k in ("msg", "offer", "result", "champ") if k != "msg" or not self.prize})  # tên danh hiệu giữ nguyên như trong bộ sưu tập
            for p in out["players"]:
                p.update(job=anhquoc.say(p["job"]), hints=[[anhquoc.say(text), no] for text, no in p["hints"] or []])
        return out
