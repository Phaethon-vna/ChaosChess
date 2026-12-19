"""Luật bàn cờ. Không biết gì về mạng: server gọi tick(now) và các hành động của người chơi."""
import random

from minigames import MINIGAMES, MUTATORS

START_MONEY, MAX_LEVEL = 3000, 3
RENT = [3.5, 8, 15, 25]  # tiền thuê = giá đất x hệ số theo cấp nhà 0..3
INFLATION = 0.5  # mỗi vòng tiền thuê tăng thêm 50% mức gốc; mô phỏng 4 người: ván 10 vòng có phá sản ~35%, 15 vòng ~80%
REWARDS = [300, 200, 100, 0]
RINGS = [(0, 36), (36, 24), (60, 12)]  # (ô đầu, số ô) của từng tầng, từ dưới lên
GO_PAY = [200, 250, 150]  # tiền qua ô đầu mỗi tầng; tầng đỉnh ngắn nên trả ít hơn
JAIL, ARENA, GOJAIL = 9, 18, 27  # ba góc của tầng 1

# Cuộc đời: nghề và lương mỗi vòng
JOBS = {"Bán trà đá": 80, "Shipper": 110, "Giáo viên": 140, "Streamer": 160, "Ca sĩ phòng trà": 180,
        "Lập trình viên": 220, "Bác sĩ": 260, "Phi công": 300}
JOBLESS = "Thất nghiệp"
KID_COST, KID_BONUS, WEDDING_BONUS = 40, 400, 500
# lựa chọn ở ô Cuộc đời: giá, câu hỏi, giải thích, chữ trên nút
CHOICES = {
    "marry": (200, "Làm đám cưới?", f"Mỗi người mừng $100, cộng ${WEDDING_BONUS} tài sản", "Cưới"),
    "child": (0, "Sinh con?", f"Tốn ${KID_COST} mỗi vòng, cộng ${KID_BONUS} tài sản", "Sinh con"),
    "study": (300, "Đi học thêm?", "70% đỗ: lương +$120 mỗi vòng", "Đi học"),
    "invest": (400, "Bạn thân rủ đầu tư?", "45% nhận $1000, 55% mất trắng", "Đầu tư"),
    "hop": (0, "Nhảy việc?", "Đổi sang một nghề ngẫu nhiên", "Nhảy việc"),
}

EVENTS = {
    "hole": "Hố đen", "thief": "Trộm", "swap": "Tráo chỗ", "freeze": "Đóng băng", "meteor": "Thiên thạch",
    "back": "Đi lùi", "landswap": "Tráo đất", "rich": "Thuế nhà giàu", "revolution": "Cách mạng",
}

PLACES = [
    "Cà Mau", "Cần Thơ", "Vũng Tàu", "Phan Thiết", "Đà Lạt", "Nha Trang", "Quy Nhơn", "Hội An", "Đà Nẵng", "Huế",
    "Phong Nha", "Ninh Bình", "Sa Pa", "Hải Phòng", "Hạ Long", "Phú Quốc", "Sài Gòn", "Hà Nội", "Bến Tre", "Châu Đốc",
    "Tây Ninh", "Côn Đảo", "Buôn Ma Thuột", "Pleiku", "Kon Tum", "Phú Yên", "Lý Sơn", "Vinh", "Thanh Hóa", "Mộc Châu",
    "Điện Biên", "Hà Giang", "Cao Bằng", "Lạng Sơn", "Cát Bà", "Mũi Né", "Biên Hòa", "Mỹ Tho", "Tam Đảo", "Mai Châu",
]


def tier_of(i):
    return next(t for t, (off, n) in enumerate(RINGS) if i < off + n)


def make_map(rng):
    """Bàn 3 tầng, mỗi tầng một vòng kín nối nhau bằng thang và cầu trượt. Góc tầng 1 cố định, còn lại trộn."""
    names = iter(rng.sample(PLACES, 24))
    chance, arena = {"type": "chance", "name": "Cơ hội"}, {"type": "arena", "name": "Đấu trường"}
    life = {"type": "life", "name": "Cuộc đời"}
    up, down = {"type": "ladder", "name": "Thang"}, {"type": "slide", "name": "Cầu trượt"}
    ev = lambda *keys: [{"type": "event", "key": k, "name": EVENTS[k]} for k in keys]
    tax, gift = {"type": "tax", "name": "Thuế", "price": 150}, {"type": "gift", "name": "Hộp quà"}
    groups = [range(4), range(4, 7), range(7, 8)]  # đất tầng cao đắt hơn
    extras = [
        [up] * 3 + [chance] * 2 + [life] * 3 + [gift] * 3 + [tax] + ev(*(k for k in EVENTS if k != "revolution")),
        [up] * 2 + [down] * 2 + [arena, life, gift, gift] + ev("hole", "swap", "thief", "meteor", "freeze", "landswap"),
        [down] * 3 + [arena, gift, life] + ev("revolution", "thief"),
    ]
    corners = {0: {"type": "go", "name": "Xuất phát"}, JAIL: {"type": "jail", "name": "Nhà tù"}, ARENA: arena,
               GOJAIL: {"type": "gojail", "name": "Vào tù"}, RINGS[1][0]: {"type": "go", "name": "Trạm giữa"},
               RINGS[2][0]: {"type": "go", "name": "Đỉnh tháp"}}
    tiles = []
    for tier, (off, n) in enumerate(RINGS):
        lands = [{"type": "land", "name": next(names), "price": 60 + 45 * g + 10 * k, "group": g}
                 for g in rng.sample(groups[tier], len(groups[tier])) for k in range(3)]  # cùng màu vẫn gần nhau
        special = rng.sample(extras[tier], len(extras[tier]))
        free = [i for i in range(off, off + n) if i not in corners]
        spots = set(rng.sample(free, len(special)))
        for i in range(off, off + n):
            t = dict(corners.get(i) or (special.pop() if i in spots else lands.pop(0)), tier=tier)
            if t["type"] in ("ladder", "slide"):  # nối tới ô cùng hướng ở tầng kế
                to, m = RINGS[tier + (1 if t["type"] == "ladder" else -1)]
                t["to"] = to + round((i - off) / n * m) % m
            tiles.append(t)
    return tiles


# Vật phẩm phá nhau: tên, công dụng, có cần chọn mục tiêu không
ITEMS = {
    "rocket": ("Tên lửa", "Một người mất $400 và văng lùi 5 ô", True),
    "punch": ("Găng đấm", "Đấm một người rơi xuống tầng dưới, ở tầng 1 thì vào tù", True),
    "magnet": ("Nam châm", "Hút $300 tiền mặt của một người", True),
    "ice": ("Bom băng", "Một người mất lượt kế tiếp", True),
    "hammer": ("Búa tạ", "Đập một căn nhà ở ô đắt nhất của một người, chưa có nhà thì mất đất", True),
    "mine": ("Mìn", "Đặt ngay ô đang đứng, chỉ bạn thấy. Ai dừng ở đó trả bạn $400", False),
    "boost": ("Xúc xắc đôi", "Lượt này đi gấp đôi số ô", False),
    "shield": ("Khiên", "Tự đỡ một đòn vật phẩm, không cần bấm", False),
}
BAG = 3  # số ô đồ

# Giải bí mật cuối ván: thống kê -> (tên giải, lý do). Mỗi ván bốc ngẫu nhiên vài giải.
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
AWARD_COUNT, AWARD_SHARE = 3, 0.35  # số giải; tiền mỗi giải so với tài sản trung bình cả bàn (lật kèo ~20-25% số ván)
POT, POT_GROW = 500, 250  # kho báu lúc mới xuất hiện, tiền cộng thêm mỗi vòng

# (nội dung, loại, giá trị)
CARDS = [
    ("Trúng vé số! Nhận $200", "money", 200),
    ("Bán trà đá vỉa hè đắt khách. Nhận $100", "money", 100),
    ("Lì xì đầu năm. Nhận $50", "money", 50),
    ("Vượt đèn đỏ. Phạt $100", "money", -100),
    ("Điện thoại rơi xuống ao. Mất $150", "money", -150),
    ("Sinh nhật bạn! Mỗi người tặng $50", "each", 50),
    ("Bạn khao cả nhóm. Trả mỗi người $40", "each", -40),
    ("Về Xuất phát", "goto", 0),
    ("Đến thẳng Đấu trường!", "goto", ARENA),
    ("Bị công an gọi lên phường. Vào tù!", "goto", JAIL),
]


class Game:
    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.now = 0.0
        self.players = []
        self.dirty = True
        self.bag = []
        self.reset()

    def reset(self):
        """Về phòng chờ; chỉ giữ người còn kết nối."""
        self.players = [p for p in self.players if p["on"]]
        self.phase, self.turn, self.round, self.rounds = "lobby", 0, 1, 10
        self.tiles = make_map(self.rng)  # mỗi ván một bản đồ mới
        self.owner, self.level = [-1] * len(self.tiles), [0] * len(self.tiles)
        self.dice, self.doubles, self.msg, self.icon = [1, 1], 0, "", ""
        self.mini, self.result, self.offer = None, None, None
        self.awards, self.prize = None, 0
        self.treasure, self.pot = self.rng.randrange(1, len(self.tiles)), POT
        self.locked = None  # người về bét: khóa túi đồ tới mini game sau
        self.queue, self.ranking = [], []  # những người còn lượt trong vòng; xếp hạng mini game vừa rồi
        self.mines, self.fx, self.used = {}, None, False  # mìn: ô -> người đặt
        self.deadline = self.total = self.then = None
        self.dirty = True

    def add_player(self, name, **extra):
        p = {"name": name, "on": True, **extra}
        self.players.append(p)
        self.dirty = True
        return p

    def start(self, rounds):
        for p, job in zip(self.players, self.rng.sample(list(JOBS), len(self.players))):
            p.update(money=START_MONEY, pos=0, skip="", fly=False, out=False, ready=False,
                     job=job, salary=JOBS[job], married=False, kids=0,
                     items=[self.rng.choice(list(ITEMS))], boost=False,
                     stats=dict.fromkeys(AWARDS, 0), medals=0)
        self.rounds = rounds
        self.msg = "Bắt đầu!"
        self.queue = list(range(1, len(self.players)))
        self.begin_roll()

    # ---- đồng hồ ----
    def wait(self, phase, secs, then):
        self.phase, self.total, self.then = phase, secs, then
        self.deadline = self.now + secs
        self.dirty = True

    def tick(self, now, dt=0.0, inputs=None):
        self.now = now
        if self.phase == "mini":
            self.mini.step(dt, inputs or [(0, 0, False)] * len(self.players))
            if self.mini.done:
                self.end_mini()
        elif self.deadline is not None and now >= self.deadline:
            then, self.deadline = self.then, None
            then()

    # ---- lượt đi ----
    @property
    def cur(self):
        return self.players[self.turn]

    def begin_roll(self):
        p = self.cur
        if p["skip"]:
            self.msg = f"{p['name']} {'ngồi tù' if p['skip'] == 'jail' else 'bị đóng băng'}, mất lượt này"
            self.icon, p["skip"] = p["skip"], ""
            self.wait("show", 2.2, self.next_turn)
        else:
            self.used = False
            self.wait("roll", 20 if p["on"] else 1.5, self.roll)

    # ---- vật phẩm ----
    def give(self, pid):
        """Thêm một món ngẫu nhiên; túi đầy thì đổi thành tiền. Trả về mô tả."""
        p = self.players[pid]
        if len(p["items"]) >= BAG:
            p["money"] += 100
            return "túi đầy, đổi lấy $100"
        key = self.rng.choice(list(ITEMS))
        p["items"].append(key)
        return f"nhận {ITEMS[key][0]}"

    def use_item(self, slot, target):
        """Người đang đến lượt dùng một món trước khi đổ xúc xắc, mỗi lần đổ tối đa một món."""
        me, p = self.turn, self.cur
        if self.phase != "roll" or self.used or me == self.locked or type(slot) is not int or not 0 <= slot < len(p["items"]):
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
        self.used, self.icon = True, key
        p["stats"]["used"] += 1
        q, name = self.players[target], p["name"]
        blocked = target != me and "shield" in q["items"]
        self.fx = {"n": (self.fx or {"n": 0})["n"] + 1, "key": key, "from": me, "to": target, "blocked": blocked}
        q["stats"]["hits"] += target != me
        tier = tier_of(q["pos"])
        off, n = RINGS[tier]
        if blocked:
            q["items"].remove("shield")
            self.icon, self.msg = "shield", f"{q['name']} giơ khiên đỡ {ITEMS[key][0]} của {name}!"
        elif key == "rocket":
            q.update(pos=off + (q["pos"] - off - 5) % n, fly=True)
            self.msg = f"{name} nã tên lửa vào {q['name']}: mất $400, văng 5 ô"
            self.pay(target, 400)
        elif key == "punch":
            if tier:
                low, m = RINGS[tier - 1]
                q.update(pos=low + round((q["pos"] - off) / n * m) % m, fly=True)
                self.msg = f"{name} đấm {q['name']} rơi xuống tầng {tier}"
            else:
                q.update(pos=JAIL, fly=True, skip="jail")
                q["stats"]["jail"] += 1
                self.msg = f"{name} đấm {q['name']} bay thẳng vào tù"
        elif key == "magnet":
            got = min(300, q["money"])
            q["money"] -= got
            p["money"] += got
            self.msg = f"{name} hút ${got} của {q['name']}"
        elif key == "ice":
            q["skip"] = q["skip"] or "freeze"
            self.msg = f"{name} đóng băng {q['name']}, mất lượt tới"
        elif key == "hammer":
            lands = [i for i, o in enumerate(self.owner) if o == target]
            if lands:
                i = max(lands, key=self.value)
                if self.level[i]:
                    self.level[i] -= 1
                else:
                    self.owner[i] = -1
                self.msg = f"{name} nện búa vào {self.tiles[i]['name']} của {q['name']}"
            else:
                self.msg = f"{name} nện búa hụt, {q['name']} chưa có đất"
        elif key == "mine":
            self.mines[p["pos"]] = me
            self.msg = f"{name} vừa gài mìn đâu đó…"
        else:
            p["boost"] = True
            self.msg = f"{name} lắc xúc xắc đôi, đi gấp đôi!"
        self.wait("show", 2.4, self.resume_roll)

    def resume_roll(self):
        if sum(not p["out"] for p in self.players) <= 1:
            return self.finish()
        self.wait("roll", 20 if self.cur["on"] else 1.5, self.roll)

    def roll(self):
        p = self.cur
        self.dice = [self.rng.randint(1, 6), self.rng.randint(1, 6)]
        self.doubles = self.doubles + 1 if self.dice[0] == self.dice[1] else 0
        p["stats"]["doubles"] += self.doubles > 0
        self.msg = f"{p['name']} đổ được {sum(self.dice)}"
        if self.doubles == 3:
            self.msg = f"{p['name']} đổ đôi 3 lần: vào tù!"
            self.go_jail()
            self.wait("show", 3, self.next_turn)
        else:
            steps = sum(self.dice)
            if p["boost"]:
                p["boost"], steps = False, steps * 2
                self.msg += f" x2 = {steps}"
            self.walk(steps)

    def walk(self, steps):
        p, self.chain = self.cur, 0
        tier = tier_of(p["pos"])
        off, n = RINGS[tier]
        laps, at = divmod(p["pos"] - off + steps, n)
        if laps:
            p["money"] += laps * GO_PAY[tier]
            self.msg += f" · qua {self.tiles[off]['name']} +${laps * GO_PAY[tier]}"
        p["stats"]["steps"] += steps
        if 0 < (self.treasure - p["pos"]) % n <= steps and tier_of(self.treasure) == tier:
            self.loot()
        p.update(pos=off + at, fly=False)
        # client chờ xúc xắc 0.9s rồi nhảy 0.22s mỗi ô
        self.wait("move", 1.4 + 0.22 * steps, self.land)

    def fly(self, pos):
        """Bị đưa thẳng tới ô khác, kể cả khác tầng."""
        p, self.chain = self.cur, self.chain + 1
        p.update(pos=pos, fly=True)
        if pos == 0:
            p["money"] += GO_PAY[0]
            self.msg = f"{p['name']} về Xuất phát +${GO_PAY[0]}"
        if pos == self.treasure:
            self.loot()
        self.wait("move", 1.3, self.land)

    def loot(self):
        """Người đang đi nhặt kho báu; rương mới hiện ở chỗ khác, càng về cuối ván càng to."""
        self.cur["money"] += self.pot
        self.msg += f" · nhặt KHO BÁU +${self.pot}!"
        busy = {p["pos"] for p in self.players} | {self.treasure}
        self.treasure = self.rng.choice([i for i in range(1, len(self.tiles)) if i not in busy])
        self.pot = POT + POT_GROW * (self.round - 1) // 2

    def go_jail(self):
        self.cur.update(pos=JAIL, fly=True, skip="jail")
        self.cur["stats"]["jail"] += 1
        self.icon = "gojail"
        self.doubles = 0

    def land(self):
        p, i = self.cur, self.cur["pos"]
        t, name = self.tiles[i], self.cur["name"]
        boss = self.mines.get(i, self.turn)
        if boss != self.turn:
            del self.mines[i]
            if not self.players[boss]["out"]:
                self.icon, self.msg = "mine", f"BÙM! {name} đạp mìn của {self.players[boss]['name']}, mất $400"
                self.fx = {"n": (self.fx or {"n": 0})["n"] + 1, "key": "mine", "from": self.turn, "to": self.turn, "blocked": False, "hit": True}
                self.pay(self.turn, 400, boss)
                return self.wait("show", 2.6, self.end_turn if p["out"] else self.land)
        kind = t["type"]
        self.icon = "" if kind in ("land", "go", "jail") else t.get("key", kind)  # ô vừa giẫm, để client hiện thông báo to
        if self.chain > 2 and kind != "land":  # bị hất tới hất lui đủ rồi, dừng để lượt chơi không kéo dài mãi
            self.msg = f"{name} choáng váng dừng ở {t['name']}"
        elif kind == "land":
            o = self.owner[i]
            if o == self.turn or o < 0:
                up = o == self.turn
                cost = t["price"] // 2 if up else t["price"]
                if p["money"] >= cost and not (up and self.level[i] >= MAX_LEVEL):
                    verb = "Nâng cấp" if up else "Mua"
                    same = sum(self.owner[j] == self.turn for j, u in enumerate(self.tiles) if u.get("group") == t["group"])
                    self.offer = {"tile": i, "cost": cost, "up": up, "title": f"{verb} {t['name']}?", "yes": f"{verb} ${cost}",
                                  "text": f"Thu thuê ${int(self.base_rent(i, self.level[i] + up))} · Cùng màu: {same}/3"}
                    return self.wait("buy", 15 if p["on"] else 1, lambda: self.decide(False))
                self.msg = f"{name} về nhà mình ở {t['name']}" if up else f"{name} không đủ tiền mua {t['name']}"
            else:
                rent = self.rent(i)
                self.msg = f"{name} trả ${rent} tiền thuê {t['name']} cho {self.players[o]['name']}"
                p["stats"]["rent"] += rent
                self.pay(self.turn, rent, o)
        elif kind == "tax":
            self.msg = f"{name} nộp thuế ${t['price']}"
            self.pay(self.turn, t["price"])
        elif kind == "gojail":
            self.msg = f"{name} bị bắt vào tù!"
            self.go_jail()
        elif kind == "arena":
            self.msg = f"{name} mở Đấu trường! Tất cả vào mini game"
            return self.wait("show", 2.5, lambda: self.next_turn(force_mini=True))
        elif kind == "chance":
            return self.card()
        elif kind == "life":
            return self.life()
        elif kind == "gift":
            self.msg = f"{name} mở quà: {self.give(self.turn)}"
        elif kind in ("ladder", "slide", "event"):
            p["stats"]["events"] += 1
            return self.event(t.get("key", kind))
        else:
            self.msg = f"{name} dừng ở {t['name']}"
        self.wait("show", 2.5, self.end_turn)

    def card(self):
        text, kind, v = self.rng.choice(CARDS)
        me = self.turn
        self.msg = f"Cơ hội của {self.cur['name']}: {text}"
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
        else:
            for i, q in enumerate(self.players):
                if i != me and not q["out"] and not self.cur["out"]:
                    self.pay(i, v, me) if v > 0 else self.pay(me, -v, i)
        self.wait("show", 3.5, after)

    def event(self, key):
        me, p, rng = self.turn, self.cur, self.rng
        name, i, after = p["name"], p["pos"], self.end_turn
        rivals = [k for k, q in enumerate(self.players) if k != me and not q["out"]]
        lands = lambda k: [j for j, o in enumerate(self.owner) if o == k]
        if key in ("ladder", "slide"):
            to = self.tiles[i]["to"]
            self.msg = f"{name} {'leo thang lên' if key == 'ladder' else 'trượt chân rơi xuống'} tầng {tier_of(to) + 1}"
            after = lambda: self.fly(to)
        elif key == "hole":
            to = rng.choice([j for j in range(len(self.tiles)) if j != i])
            self.msg = f"Hố đen nuốt {name}, nhả ra ở {self.tiles[to]['name']} tầng {tier_of(to) + 1}"
            after = lambda: self.fly(to)
        elif key == "back":
            off, n = RINGS[tier_of(i)]
            steps = rng.randint(2, 6)
            to = off + (i - off - steps) % n
            self.msg = f"{name} bị đẩy lùi {steps} ô"
            after = lambda: self.fly(to)
        elif key == "thief":
            r = max(rivals, key=lambda k: self.players[k]["money"])
            got = min(200, self.players[r]["money"])
            self.players[r]["money"] -= got
            p["money"] += got
            self.msg = f"{name} móc túi {self.players[r]['name']} lấy ${got}"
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
                j = rng.choice(owned)
                who, place = self.players[self.owner[j]]["name"], self.tiles[j]["name"]
                if self.level[j]:
                    self.level[j] -= 1
                    self.msg = f"Thiên thạch rơi trúng {place}, {who} mất một căn nhà"
                else:
                    self.owner[j] = -1
                    self.msg = f"Thiên thạch xóa sổ {place}, {who} mất trắng"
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
            amount = self.worth(me) // 10
            self.msg = f"{name} nộp thuế nhà giàu ${amount}"
            self.pay(me, amount)
        elif key == "revolution":
            alive = [me, *rivals]
            share = sum(self.players[k]["money"] for k in alive) // len(alive)
            for k in alive:
                self.players[k]["money"] = share
            self.msg = f"Cách mạng! Tiền mặt chia đều, mỗi người ${share}"
        self.wait("show", 3, after)

    def life(self):
        p, rng = self.cur, self.rng
        name, money = p["name"], p["money"]
        keys = [k for k, c in CHOICES.items() if c[0] <= money]
        if p["married"]:
            keys = [k for k in keys if k != "marry"] + ["child", "divorce"]  # có gia đình thì chuyện nhà nhiều hơn
        else:
            keys = [k for k in keys if k != "child"]
        keys += ["promote", "fired"] if p["job"] != JOBLESS else ["hop"]
        key = rng.choice(keys + ["inherit", "hospital"])
        if key in CHOICES:
            cost, title, text, yes = CHOICES[key]
            self.offer = {"life": key, "cost": cost, "title": title, "text": text, "yes": yes + (f" ${cost}" if cost else "")}
            return self.wait("buy", 15 if p["on"] else 1, lambda: self.decide(False))
        if key == "promote":
            p["salary"] += 80
            self.msg = f"{name} được thăng chức, lương lên ${p['salary']} mỗi vòng"
        elif key == "fired":
            self.msg = f"{name} bị sếp đuổi việc, không còn làm {p['job']}"
            p.update(job=JOBLESS, salary=0)
        elif key == "divorce":
            lost = money * 15 // 100
            p.update(money=money - lost, married=False)
            self.msg = f"{name} ly hôn, chia tài sản mất ${lost}"
        elif key == "inherit":
            p["money"] += 400
            self.msg = f"{name} được ông chú để lại thừa kế $400"
        else:
            self.msg = f"{name} nhập viện vì ăn lẩu quá cay, viện phí $200"
            self.pay(self.turn, 200)
        self.wait("show", 3, self.end_turn)

    def hire(self, p):
        p["job"] = self.rng.choice([j for j in JOBS if j != p["job"]])
        p["salary"] = JOBS[p["job"]]

    def choose(self, key, cost):
        """Người chơi đồng ý một lựa chọn Cuộc đời."""
        p, name = self.cur, self.cur["name"]
        p["money"] -= cost
        if key == "marry":
            got = 0
            for q in self.players:
                if q is not p and not q["out"]:
                    gift = min(100, q["money"])
                    q["money"] -= gift
                    got += gift
            p.update(money=p["money"] + got, married=True)
            self.msg = f"{name} lên xe hoa, tiền mừng ${got}!"
        elif key == "child":
            n = 2 if self.rng.random() < 0.2 else 1
            p["kids"] += n
            self.msg = f"{name} sinh đôi! Tiền sữa nhân hai" if n == 2 else f"{name} có thêm một bé"
        elif key == "study":
            ok = self.rng.random() < 0.7
            p["salary"] += 120 * ok
            self.msg = f"{name} tốt nghiệp, lương lên ${p['salary']} mỗi vòng" if ok else f"{name} trượt tốt nghiệp, mất $300"
        elif key == "invest":
            ok = self.rng.random() < 0.45
            p["money"] += 1000 * ok
            self.msg = f"{name} đầu tư trúng lớn, nhận $1000!" if ok else f"{name} bị bạn thân lừa, mất trắng $400"
        else:
            self.hire(p)
            self.msg = f"{name} nhảy việc, giờ là {p['job']} lương ${p['salary']}"

    def payday(self):
        """Cuối mỗi vòng: lĩnh lương trừ tiền nuôi con; người thất nghiệp có thể xin được việc."""
        for p in self.players:
            if p["out"]:
                continue
            if p["job"] == JOBLESS and self.rng.random() < 0.5:
                self.hire(p)
            p["money"] += max(0, p["salary"] - KID_COST * p["kids"])
        alive = [i for i, p in enumerate(self.players) if not p["out"]]
        low = min(map(self.worth, alive))
        poor = self.rng.choice([i for i in alive if self.worth(i) == low])  # gỡ gạc theo cả ván, không theo một mini game
        self.msg = f"Lĩnh lương! {self.players[poor]['name']} nghèo nhất, {self.give(poor)}"
        self.icon = "salary"

    def decide(self, yes):
        o, self.offer = self.offer, None
        if "life" in o:
            self.msg = f"{self.cur['name']} nghĩ lại rồi thôi"
            if yes:
                self.choose(o["life"], o["cost"])
            return self.wait("show", 3, self.end_turn)
        t, p = self.tiles[o["tile"]], self.cur
        if yes:
            p["money"] -= o["cost"]
            if o["up"]:
                self.level[o["tile"]] += 1
            self.owner[o["tile"]] = self.turn
            self.msg = f"{p['name']} {'nâng cấp' if o['up'] else 'mua'} {t['name']}"
        else:
            self.msg = f"{p['name']} bỏ qua {t['name']}"
        self.wait("show", 1.5, self.end_turn)

    def end_turn(self):
        p = self.cur
        if self.doubles and not p["out"] and not p["skip"]:
            self.msg = f"{p['name']} đổ đôi, được đi tiếp!"
            self.begin_roll()
        else:
            self.next_turn()

    def next_turn(self, force_mini=False):
        self.doubles = 0
        alive = [i for i, p in enumerate(self.players) if not p["out"]]
        if len(alive) <= 1:
            return self.finish()
        self.queue = [i for i in self.queue if i in alive]
        if not self.queue:  # hết vòng
            self.round += 1
            self.pot += POT_GROW
            self.queue = alive
            self.payday()
            self.wait("show", 3, self.start_mini)
        elif force_mini:
            self.start_mini()
        else:
            self.turn = self.queue.pop(0)
            self.begin_roll()

    def finish(self):
        """Hết ván: còn từ hai người thì trao giải bí mật rồi mới chốt thứ hạng."""
        alive = [i for i, p in enumerate(self.players) if not p["out"]]
        if len(alive) > 1 and self.awards is None:
            self.prize = int(sum(map(self.worth, alive)) / len(alive) * AWARD_SHARE) // 10 * 10
            self.awards = []
            for key in self.rng.sample(list(AWARDS), len(AWARDS)):
                score = {i: self.players[i]["kids"] if key == "kids" else self.players[i]["stats"][key] for i in alive}
                top = max(score.values())
                if top and len(self.awards) < AWARD_COUNT:
                    self.awards.append((key, self.rng.choice([i for i in alive if score[i] == top])))
            self.msg, self.icon = f"Hết giờ! Lễ trao giải bí mật, mỗi giải ${self.prize}", "award"
            return self.wait("show", 3.5, self.next_award)
        self.close()

    def next_award(self):
        if not self.awards:
            return self.close()
        key, self.turn = self.awards.pop(0)  # camera nhìn theo người đang đến lượt
        self.cur["money"] += self.prize
        self.cur["medals"] += 1
        self.msg = f"{AWARDS[key][0]} ({AWARDS[key][1]}): {self.cur['name']} +${self.prize}"
        self.wait("show", 4, self.next_award)

    def close(self):
        self.phase, self.deadline, self.dirty = "over", None, True
        self.msg = "Kết thúc ván!"

    # ---- tiền ----
    def base_rent(self, i, level):
        return self.tiles[i]["price"] * RENT[level] * (1 + INFLATION * (self.round - 1))

    def rent(self, i):
        t = self.tiles[i]
        full = all(self.owner[j] == self.owner[i] for j, u in enumerate(self.tiles) if u.get("group") == t["group"])
        return int(self.base_rent(i, self.level[i]) * (2 if full else 1))

    def value(self, i):
        return self.tiles[i]["price"] + self.level[i] * (self.tiles[i]["price"] // 2)

    def worth(self, pid):
        p = self.players[pid]
        family = WEDDING_BONUS * p.get("married", False) + KID_BONUS * p.get("kids", 0)
        return p.get("money", 0) + family + sum(self.value(i) for i, o in enumerate(self.owner) if o == pid)

    def pay(self, pid, amount, to=None):
        """Thiếu tiền thì tự bán đất rẻ nhất (nửa giá); vẫn thiếu thì phá sản."""
        p = self.players[pid]
        lands = sorted((i for i, o in enumerate(self.owner) if o == pid), key=self.value)
        while p["money"] < amount and lands:
            i = lands.pop(0)
            p["money"] += self.value(i) // 2
            self.owner[i], self.level[i] = -1, 0
            self.msg += f" · bán {self.tiles[i]['name']}"
        paid = min(amount, p["money"])
        p["money"] -= paid
        if to is not None:
            self.players[to]["money"] += paid
        if paid < amount:
            p["out"] = True
            self.msg += f" · {p['name']} PHÁ SẢN!"

    # ---- mini game ----
    def start_mini(self):
        if not self.bag:
            self.bag = self.rng.sample(MINIGAMES, len(MINIGAMES))
        self.mini = self.bag.pop()(len(self.players), self.rng)
        for p in self.players:
            p["ready"] = False
        self.wait("intro", 15, self.run_mini)

    def ready(self, p):
        p["ready"] = True
        self.dirty = True
        if all(q["ready"] or not q["on"] for q in self.players):
            self.deadline = self.now

    def run_mini(self):
        self.phase, self.deadline, self.dirty = "mini", None, True

    def end_mini(self):
        self.result = []
        places = self.mini.places()
        alive = {i: pl for i, pl in enumerate(places) if not self.players[i]["out"]}
        # đồng hạng thì bốc thăm; hòa cả bàn thì giữ thứ tự cũ
        self.ranking = sorted(alive, key=lambda i: (alive[i], self.rng.random())) if len(set(alive.values())) > 1 else []
        self.locked = self.ranking[-1] if self.ranking else None
        for i, place in enumerate(places):
            # người đã phá sản vẫn chơi mini game cho vui nhưng không nhận tiền
            gain = 0 if self.players[i]["out"] else REWARDS[place]
            self.players[i]["money"] += gain
            lucky = place == 0 and any(places) and not self.players[i]["out"]  # chỉ hạng nhất; cả bàn hòa thì thôi
            self.result.append({"i": i, "place": place + 1, "gain": gain, "gift": self.give(i) if lucky else "", "first": i in self.ranking[:1], "locked": i == self.locked})
        self.result.sort(key=lambda r: r["place"])
        self.wait("result", 6, self.after_mini)

    def after_mini(self):
        self.mini = self.result = None
        self.msg = ""
        if self.round > self.rounds:
            return self.finish()
        if self.ranking:  # đi theo xếp hạng; người thắng đã đi trong vòng này rồi thì được thêm một lượt
            w = self.ranking[0]
            self.msg = f"{self.players[w]['name']} thắng mini game, {'được đi trước' if w in self.queue else 'được thêm một lượt'}!"
            self.queue = [i for i in self.ranking if i == w or i in self.queue]
        self.turn = self.queue.pop(0)
        self.begin_roll()

    def public(self):
        keys = ("name", "char", "av", "money", "pos", "skip", "fly", "out", "on", "ready", "job", "salary", "married", "kids", "items", "boost", "medals")
        return {
            "phase": self.phase, "turn": self.turn, "round": min(self.round, self.rounds), "rounds": self.rounds,
            "left": max(0, self.deadline - self.now) if self.deadline is not None else None, "total": self.total,
            "tiles": self.tiles, "dice": self.dice, "msg": self.msg, "icon": self.icon, "owner": self.owner, "level": self.level,
            "treasure": [self.treasure, self.pot], "used": self.used, "locked": self.locked, "fx": self.fx, "offer": self.offer, "result": self.result,
            "rent": [self.rent(i) if o >= 0 else 0 for i, o in enumerate(self.owner)],
            "mini": self.mini and {"id": self.mini.id, "name": self.mini.name, "desc": self.mini.desc, "act": self.mini.act, "dash": self.mini.dash,
                                   "map": self.mini.map, "half": self.mini.half or 9,
                                   "mut": self.mini.mut and [self.mini.mut, *MUTATORS[self.mini.mut]]},
            "players": [{**{k: p.get(k) for k in keys}, "worth": self.worth(i)} for i, p in enumerate(self.players)],
        }
