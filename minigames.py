"""Mini game thời gian thực, chạy trên server. Thêm game mới: kế thừa Mini, thêm vào MINIGAMES,
rồi thêm phần vẽ cùng id trong client.js."""
import math

GRAVITY, JUMP, RADIUS = 22, 8, 0.7


# Biến tấu ngẫu nhiên, có thể rơi vào bất kỳ mini game nào
MUTATORS = {
    "fast": ("Siêu tốc", "Ai cũng chạy nhanh gấp rưỡi"),
    "moon": ("Mặt trăng", "Trọng lực yếu, nhảy là bay"),
    "reverse": ("Ngược phím", "Trái thành phải, lên thành xuống"),
    "slippery": ("Trơn như mỡ", "Phanh không ăn"),
    "bouncy": ("Nảy tưng tưng", "Chạm nhau là văng xa"),
    "giant": ("Khổng lồ", "Ai cũng to gấp rưỡi, khó né hơn"),
    "tiny": ("Tí hon", "Ai cũng bé xíu, khó trúng mà cũng khó húc"),
    "drunk": ("Say xỉn", "Tay lái lảo đảo, chạy không thẳng"),
    "bombs": ("Mưa bom", "Bom rơi khắp sân, nhắm cả vào người"),
    "boxes": ("Mưa hộp bí ẩn", "Hộp bí ẩn rơi dày gấp ba"),
    "wind": ("Gió lùa", "Gió thổi lệch cả sân, đổi hướng liên tục"),
}


def _sym(x, z, *rest):
    """Nhân một vật ra các góc đối xứng."""
    return [(sx * x, sz * z, *rest) for sx in ((1, -1) if x else (1,)) for sz in ((1, -1) if z else (1,))]


# Địa hình sân 24x24. Khối: (x, z, nửa rộng, nửa dài, đáy, đỉnh); nhảy thường lên được 1.2, cầu hở gầm để chạy bên dưới
TERRAINS = [
    {  # kim tự tháp giữa sân, hai tháp canh nối bằng cầu
        "blocks": [(0, 0, 3.4, 3.4, 0, 1.2), (0, 0, 1.7, 1.7, 0, 2.4), *_sym(8.5, 0, 1.2, 1.2, 0, 2.4),
                   *_sym(4.5, 0, 2.9, 0.7, 2.1, 2.4), *_sym(8.5, 2.2, 1.2, 1.0, 0, 1.2), *_sym(4.2, 7.4, 2.2, 0.35, 0, 2.6)],
        "bushes": [*_sym(6, 4.9), *_sym(0, 9.6)], "pads": _sym(0, 4.7), "portals": _sym(10.9, 0),
    },
    {  # mê cung tường cao, bệ nhún để vọt qua tường
        "blocks": [(0, 0, 1.5, 1.5, 0, 1.2), *_sym(6.5, 4, 0.35, 2.5, 0, 2.6), *_sym(3, 7.5, 2.5, 0.35, 0, 2.6),
                   *_sym(3.4, 2.2, 0.35, 1.4, 0, 2.6), *_sym(0, 4, 1.6, 0.35, 0, 2.6), *_sym(9.5, 0, 1.3, 0.35, 0, 1.2)],
        "bushes": [*_sym(4.7, 5.6), *_sym(9.3, 5.4), *_sym(0, 9.8)], "pads": _sym(8.5, 2.6), "portals": _sym(0, 5.9),
    },
    {  # bốn bục góc hai tầng, cầu vòng trên cao
        "blocks": [*_sym(6.5, 6.5, 2, 2, 0, 1.2), *_sym(6.5, 6.5, 0.9, 0.9, 0, 2.4), *_sym(0, 6.5, 5.6, 0.6, 2.1, 2.4),
                   *_sym(6.5, 0, 0.6, 5.6, 2.1, 2.4), *_sym(2.6, 2.6, 1.2, 0.35, 0, 1.2)],
        "bushes": [*_sym(0, 4.4), *_sym(4.4, 0), *_sym(10.3, 3.6)], "pads": _sym(3, 9.2), "portals": _sym(0, 10.4),
    },
]
BUSH, PAD = 1.35, 0.8


def make_terrain(rng):
    t = rng.choice(TERRAINS)
    if rng.random() < 0.5:  # xoay 90 độ
        t = {k: [(v[1], v[0], *((v[3], v[2], *v[4:]) if k == "blocks" else ())) for v in vs] for k, vs in t.items()}
    return t


STEP = 0.5  # một bậc đất; đi bộ tự bước lên được nên game không có phím nhảy vẫn leo được
MOUNDS = [(x, z) for x in (-4.5, 0, 4.5) for z in (-4.5, 0, 4.5)]


def make_relief(kind, n, rng):
    """Độ cao (số bậc) của lưới n x n ô. Hai ô kề nhau chênh tối đa một bậc."""
    flip = kind in ("ridge", "valley", "twin", "waves") and rng.random() < 0.5

    def level(u, v):  # u, v: khoảng cách tới tâm, tính bằng ô
        if flip:
            u, v = v, u
        ring = int(max(abs(u), abs(v)))
        if kind == "hill":
            return min(4, max(0, 5 - ring))
        if kind == "bowl":
            return min(4, max(0, ring - 1))
        if kind == "ridge":
            return max(0, 4 - int(abs(v)))
        if kind == "valley":
            return min(4, int(abs(v)))
        if kind == "twin":
            return max(0, 4 - int(min(max(abs(u - s), abs(v)) for s in (-3.5, 3.5))))
        if kind in ("waves", "steps"):
            return round(1 + math.sin(v * 0.9))
        d = min(max(abs(u - x), abs(v - z)) for x, z in MOUNDS)  # gò đất quanh mỗi hang
        return int(d < 1.2)
    c = (n - 1) / 2
    return [level(i % n - c, i // n - c) for i in range(n * n)]


# Hộp bí ẩn rơi giữa trận: tên hiện lên đầu, là tin vui hay tin xui
BOXES = {
    "fast": ("Giày gió!", True), "shield": ("Khiên!", True), "points": ("Trúng lớn!", True), "freeze": ("Đóng băng cả lũ!", True),
    "swap": ("Tráo chỗ!", True), "slow": ("Dính keo…", False), "dizzy": ("Hộp nổ!", False),
}


# Sinh tử: từ 60% thời gian, vòng an toàn thu từ REACH về tâm, khép hẳn lúc 90%; đứng ngoài đủ BURN giây thì cháy
SUDDEN, CLOSED, REACH, BURN = 0.6, 0.9, 14.0, 2.0
MUT_ODDS = 0.7  # phần trận có biến tấu
EARLY = 0.15  # bấm sớm chừng này giây, lúc chưa chạm đất hoặc chưa hồi xong, vẫn được tính


class Body:
    def __init__(self, x, z):
        self.x, self.y, self.z = x, 0.0, z
        self.vx = self.vy = self.vz = 0.0
        self.alive, self.died = True, math.inf
        self.score, self.stun, self.cool, self.fast = 0, 0.0, 0.0, 1.0
        self.fx, self.fz = -x, -z  # hướng nhìn
        self.ground, self.port, self.hidden = True, 0.0, False
        self.ghost = False  # người vắng mặt
        self.burn = 0.0  # đã đứng ngoài vòng sinh tử bao nhiêu giây
        self.act = self.lunge = 0.0  # lần bấm hành động, bấm lao còn chờ thực hiện trong bao nhiêu giây
        self.shield, self.boost, self.boosted, self.safe = False, 1.0, 0.0, 0.0  # khiên; tốc độ từ hộp và thời gian còn lại; giây bất tử


class Mini:
    id = name = desc = ""
    act = "Nhảy"  # Space: "Nhảy", "Lao", hoặc việc riêng của game (tự đọc self.inputs)
    mutable = True  # có bốc biến tấu không
    fixed = False  # đứng tại chỗ, phím hướng không dùng để chạy
    taps = False  # máy khách gửi từng lần nhấn phím hướng (hàm tap), để bấm nhanh không bị sót
    dur, speed, grip, bounce = 45, 7.0, 10.0, 4.0
    half = 11.0  # nửa cạnh sân vuông có tường; None = không tường
    elimination = True
    goal = ""  # cách thắng; bỏ trống thì theo elimination
    terrain, dash = False, False  # sân có địa hình; Shift để lao
    relief, N = (), 14  # các kiểu địa hình bậc thang có thể bốc trúng; số ô mỗi cạnh
    tiers = ()  # sân tròn nhiều tầng: (bán kính, độ cao), từ ngoài vào trong
    lucky, prize = True, 0  # có rơi hộp bí ẩn không; số điểm khi mở trúng điểm thưởng
    sudden, ring = False, None  # có vòng sinh tử khép lại cuối trận không; vòng thu tới bán kính ring, None là khép hẳn
    stake = False  # chơi bằng tiền thật trên bàn cờ: điểm là tiền lời, lỗ; cần hàm fund và danh sách gifts
    level = 0.0  # 0 ở vòng đầu, 1 ở vòng cuối ván: vòng sau vào trận đã khó sẵn
    bomb_every, blast = 0, 13.0  # giây giữa hai quả bom rơi (0: không có), sức hất

    def __init__(self, n, rng, absent=()):
        """absent: số thứ tự những người vắng mặt (đã phá sản). Chỗ của họ vẫn giữ để số thứ tự không lệch, nhưng không ai thấy hay chạm được."""
        self.rng, self.t, self.done = rng, -5.0, False  # 2 giây chuẩn bị rồi đếm ngược 3 giây
        self.gravity, self.radius = GRAVITY, RADIUS
        self.mut = rng.choice([k for k in MUTATORS if k != "boxes" or self.lucky]) if self.mutable and rng.random() < MUT_ODDS else None
        self.draft, self.gust = (0.0, 0.0), 0.0
        if self.mut == "fast":
            self.speed *= 1.5
        elif self.mut == "moon":
            self.gravity *= 0.45
        elif self.mut == "slippery":
            self.grip = min(self.grip, 2)
        elif self.mut == "bouncy":
            self.bounce = 14
        elif self.mut == "giant":
            self.radius = 1.05
        elif self.mut == "tiny":
            self.radius = 0.4
        elif self.mut == "bombs":
            self.bomb_every = min(self.bomb_every or 9, 2.4)
        self.bodies = [Body(6 * math.cos(a), 6 * math.sin(a))
                       for a in (2 * math.pi * i / n + math.pi / 4 for i in range(n))]
        for i in absent:
            self.bodies[i].ghost, self.bodies[i].alive, self.bodies[i].died = True, False, -1.0
        self.map = None
        if self.terrain:
            self.map, self.half = make_terrain(rng), 12.0
            for b, (x, z) in zip(self.bodies, _sym(10.3, 10.3)):
                b.x, b.z, b.fx, b.fz = x, z, -x, -z
        self.blocks = self.map["blocks"] if self.map else []
        self.hills = make_relief(rng.choice(self.relief), self.N, rng) if self.relief else None
        self.bombs, self.bomb_next, self.herd, self.herd_next, self.uid = [], 1.0, [], 0.3, 0
        self.inputs = [(0, 0, False)] * n
        self.boxes, self.box_next, self.opened = [], rng.uniform(4, 7), None  # hộp: [id, x, z]; lần mở gần nhất: [số, ai, món]
        self.setup()
        for b in self.bodies:
            b.y = self.height(b.x, b.z)

    def setup(self): ...
    def update(self, dt): ...
    def touch(self, a, b): ...
    def tap(self, i, key): ...
    def extra(self): return None
    def secret(self, i): return None  # phần chỉ người i được thấy
    def floor(self, x, z): return True

    @property
    def alive(self):
        return [b for b in self.bodies if b.alive]

    @property
    def here(self):
        """(số thứ tự, nhân vật) của những người có mặt, kể cả đã bị loại trong trận."""
        return [(i, b) for i, b in enumerate(self.bodies) if not b.ghost]

    def ground(self, x, z):
        """Độ cao mặt đất, chưa kể các khối."""
        if self.hills:
            s = 2 * (self.half or 11) / self.N
            c, r = (min(self.N - 1, max(0, int((v + s * self.N / 2) // s))) for v in (x, z))
            return self.hills[r * self.N + c] * STEP
        d = math.hypot(x, z)
        return max((h for r, h in self.tiers if d <= r), default=0.0)

    @property
    def heat(self):
        """Độ căng: 1 lúc đầu, tăng dần tới khoảng 2.3 cuối trận, vòng càng về sau càng cao."""
        return 1 + 1.3 * min(1, max(0, self.t) / self.dur) + 0.4 * self.level

    @property
    def zone(self):
        """Bán kính vòng an toàn; None khi chưa tới pha sinh tử."""
        past = self.t / self.dur - SUDDEN
        if past < 0 or not self.sudden:
            return None
        return max(self.ring or 0.0, REACH * (1 - past / (CLOSED - SUDDEN)))

    def step_zone(self, dt):
        zone = self.zone
        if zone is None:
            return
        for b in self.alive:
            if math.hypot(b.x, b.z) < zone:
                b.burn = max(0.0, b.burn - dt / 2)  # vào trong thì nguội dần
                continue
            b.burn += dt
            if b.burn >= BURN:
                self.scorch(b)

    def scorch(self, b):
        if self.elimination:
            return self.kill(b)
        b.burn = 0.0
        self.fling(b, -b.x, -b.z, 14)  # game tính điểm: choáng và bị hất về giữa

    def step_boxes(self, dt):
        self.box_next -= dt
        rain = self.mut == "boxes"
        if self.box_next <= 0 and len(self.boxes) < (6 if rain else 3):
            self.box_next, self.uid = self.rng.uniform(5, 9) / self.heat / (3 if rain else 1), self.uid + 1
            r = (self.half or 9) - 1.5
            for _ in range(12):
                x, z = self.rng.uniform(-r, r), self.rng.uniform(-r, r)
                if self.floor(x, z) and self.height(x, z) < 1.5:
                    self.boxes.append([self.uid, x, z])
                    break
        for k in self.boxes[:]:
            h = self.height(k[1], k[2])
            got = [b for b in self.alive if not b.stun and math.hypot(b.x - k[1], b.z - k[2]) < 0.7 + self.radius and abs(b.y - h) < 1.6]
            if got:
                self.open_box(self.rng.choice(got))
            if got or not self.floor(k[1], k[2]):
                self.boxes.remove(k)

    def open_box(self, b, key=None):
        others = [o for o in self.alive if o is not b]
        if not key:
            keys = [k for k in BOXES if (k != "points" or self.prize) and (k not in ("swap", "freeze") or others)]
            key = self.rng.choices(keys, [3 if k == "points" else 1 for k in keys])[0]
        i = self.bodies.index(b)
        self.opened = [(self.opened or [0])[0] + 1, i, key]
        if key in ("fast", "slow"):
            b.boost, b.boosted = (1.5, 5.0) if key == "fast" else (0.55, 3.0)
        elif key == "shield":
            b.shield = True
        elif key == "points":
            self.bonus(i, self.prize)
        elif key == "freeze":
            for o in others:
                o.stun = 1.4
        elif key == "dizzy":
            self.fling(b, self.rng.uniform(-1, 1), self.rng.uniform(-1, 1), 5)
        else:
            o = self.rng.choice(others)
            for a in ("x", "y", "z", "vx", "vy", "vz"):
                va, vo = getattr(b, a), getattr(o, a)
                setattr(b, a, vo)
                setattr(o, a, va)

    def bonus(self, i, n):
        self.bodies[i].score += n

    def height(self, x, z):
        return max((t for bx, bz, w, d, _, t in self.blocks if abs(x - bx) < w and abs(z - bz) < d), default=0) or self.ground(x, z)

    def step_bombs(self, dt):
        self.bomb_next -= dt
        if self.bomb_next <= 0:
            self.bomb_next, self.uid = self.bomb_every * self.rng.uniform(0.6, 1.4) / self.heat, self.uid + 1
            r = (self.half or 8) - 1
            x, z = self.rng.uniform(-r, r), self.rng.uniform(-r, r)
            if self.alive and self.rng.random() < 0.5:  # nhắm vào một người
                b = self.rng.choice(self.alive)
                x, z = b.x, b.z
            self.bombs.append([self.uid, x, z, 1.5])
        for k in self.bombs:
            k[3] -= dt
            if k[3] <= 0:
                h = self.height(k[1], k[2])
                for b in self.alive:
                    if math.hypot(b.x - k[1], b.z - k[2]) < 2.3 and abs(b.y - h) < 2:
                        self.fling(b, b.x - k[1], b.z - k[2], self.blast)
                self.on_blast(k[1], k[2])
        self.bombs = [k for k in self.bombs if k[3] > 0]

    def on_blast(self, x, z): ...

    def step_herd(self, dt, every, speed, across=False):
        """Bò chạy ngang sân; across: chỉ chạy theo chiều trái phải."""
        self.herd_next -= dt
        if self.herd_next <= 0:
            self.herd_next, self.uid = every, self.uid + 1
            r = self.half or 11
            side, lane = self.rng.choice((-1, 1)), self.rng.uniform(1 - r, r - 1)
            self.herd.append([self.uid, -18 * side, lane * 0.8, side, 0] if across or self.rng.random() < 0.5
                             else [self.uid, lane, -18 * side, 0, side])
        for bull in self.herd:
            bull[1] += bull[3] * speed * dt
            bull[2] += bull[4] * speed * dt
            for b in self.alive:
                if not b.stun and -0.5 < b.y - self.ground(b.x, b.z) < 1.1 and math.hypot(b.x - bull[1], b.z - bull[2]) < 0.75 + self.radius:
                    self.gored(b, bull)
        self.herd = [k for k in self.herd if abs(k[1]) < 19 and abs(k[2]) < 19]

    def gored(self, b, bull):
        self.fling(b, bull[3] + (b.x - bull[1]) * 0.4, bull[4] + (b.z - bull[2]) * 0.4, 17)

    def fling(self, b, dx, dz, power):
        """Hất văng theo hướng (dx, dz) và làm choáng."""
        d = math.hypot(dx, dz) or 1
        b.vx, b.vz, b.vy, b.y, b.stun = dx / d * power, dz / d * power, 6, b.y + 0.01, 0.8

    def kill(self, b):
        if not b.alive or b.safe:
            return
        if b.shield:  # khiên đỡ một mạng: bật lên cao và về gần giữa sân
            b.shield, b.safe, b.vx, b.vz, b.vy, b.y = False, 1.5, 0.0, 0.0, 6.0, 4.0
            spots = [(x, z) for x in range(-8, 9, 2) for z in range(-8, 9, 2) if self.floor(x, z)]
            if not self.floor(b.x, b.z) and spots:
                b.x, b.z = self.rng.choice(spots)
            return
        b.alive, b.died = False, self.t

    def lose_life(self, b):
        """Trừ một mạng (b.score); hết mạng thì loại, khiên đỡ được thì giữ lại đúng 1 mạng. Trả về True nếu bị trừ."""
        if not b.alive or b.safe:
            return False
        b.score -= 1
        if b.score <= 0:
            self.kill(b)
            b.score = 1 if b.alive else 0
        return True

    def step(self, dt, inputs):
        self.t += dt
        if self.t < 0:
            return
        self.inputs = inputs
        for b, inp in zip(self.bodies, inputs):
            if b.alive:
                self.move(b, dt, *inp)
        self.collide()
        self.update(dt)
        if self.mut == "wind":
            self.gust -= dt
            if self.gust <= 0:
                a, w = self.rng.uniform(0, 2 * math.pi), 3 + 3 * self.heat
                self.draft, self.gust = (math.cos(a) * w, math.sin(a) * w), self.rng.uniform(2.5, 4.5)
            for b in self.alive:
                b.vx, b.vz = b.vx + self.draft[0] * dt, b.vz + self.draft[1] * dt
        self.step_zone(dt)
        if self.bomb_every:
            self.step_bombs(dt)
        if self.lucky:
            self.step_boxes(dt)
        if self.t >= self.dur or (self.elimination and len(self.alive) <= 1):
            self.done = True

    def move(self, b, dt, ix, iz, act, dash=False):
        b.stun, b.cool, b.port = max(0, b.stun - dt), max(0, b.cool - dt), max(0, b.port - dt)
        b.safe, b.boosted = max(0, b.safe - dt), max(0, b.boosted - dt)
        speed = self.speed * b.fast * (b.boost if b.boosted else 1)
        if b.stun:
            ix = iz = 0
            act = dash = False
            b.act = b.lunge = 0.0
        if self.mut == "reverse":
            ix, iz = -ix, -iz
        elif self.mut == "drunk":  # xoay hướng bấm qua lại theo nhịp lảo đảo
            a = 0.75 * math.sin(self.t * 2.1) + 0.35 * math.sin(self.t * 5.3)
            ix, iz = ix * math.cos(a) - iz * math.sin(a), ix * math.sin(a) + iz * math.cos(a)
        n = math.hypot(ix, iz)
        if n > 1:
            ix, iz = ix / n, iz / n
        if n > 0.1:
            b.fx, b.fz = ix, iz
        k = min(1, self.grip * (0.15 if b.stun else 1) * dt)  # đang choáng thì trượt đi, không phanh được
        b.vx += (ix * speed - b.vx) * k
        b.vz += (iz * speed - b.vz) * k
        b.act = EARLY if act else max(0.0, b.act - dt)
        b.lunge = EARLY if dash else max(0.0, b.lunge - dt)
        if b.act and self.act == "Nhảy" and b.ground:
            b.vy, b.act = JUMP, 0.0
        if (b.act and self.act == "Lao" and b.ground or b.lunge and self.dash) and b.cool == 0:
            b.act = b.lunge = 0.0
            f = math.hypot(b.fx, b.fz) or 1
            b.vx, b.vz, b.cool = b.fx / f * 17, b.fz / f * 17, 1.2
        b.x += b.vx * dt
        b.z += b.vz * dt
        for bx, bz, w, d, low, top in self.blocks:
            ox, oz = w + 0.45 - abs(b.x - bx), d + 0.45 - abs(b.z - bz)
            if ox > 0 and oz > 0 and b.y < top - 0.3 and b.y + 1.5 > low:  # đụng cạnh khối: đẩy ra phía gần nhất
                if ox < oz:
                    b.x += math.copysign(ox, b.x - bx)
                else:
                    b.z += math.copysign(oz, b.z - bz)
        if self.half:
            b.x = max(-self.half, min(self.half, b.x))
            b.z = max(-self.half, min(self.half, b.z))
        was, walking = b.y, b.ground and b.vy <= 0
        b.vy -= self.gravity * dt
        b.y += b.vy * dt
        under = [self.ground(b.x, b.z)] if was >= -0.05 and self.floor(b.x, b.z) else []
        if walking and under and 0 < b.y - under[0] < STEP + 0.05 and not self.blocks:
            b.y = under[0]  # đi xuống bậc thì bám đất, không rơi tự do từng bậc
        for bx, bz, w, d, low, top in self.blocks:
            if abs(b.x - bx) < w + 0.3 and abs(b.z - bz) < d + 0.3:
                if top <= was + 0.3:
                    under.append(top)
                elif b.vy > 0 and was + 1.5 <= low < b.y + 1.5:  # cụng đầu vào gầm cầu
                    b.y, b.vy = low - 1.5, 0.0
        b.ground = bool(under) and b.y <= max(under)
        if b.ground:
            b.y, b.vy = max(under), 0.0
        if self.map:
            self.gadgets(b)
        if b.y < -6:
            self.kill(b)

    def gadgets(self, b):
        near = lambda p, r: math.hypot(b.x - p[0], b.z - p[1]) < r
        b.hidden = b.y < 1 and any(near(p, BUSH) for p in self.map["bushes"])
        if b.ground and b.y == 0 and any(near(p, PAD) for p in self.map["pads"]):
            b.vy, b.ground = math.sqrt(2 * self.gravity * 3.6), False  # luôn vọt cao 3.6
        if not b.port and b.y < 1:
            a, z = self.map["portals"]
            to = z if near(a, PAD) else a if near(z, PAD) else None
            if to:
                b.x, b.z, b.port = *to, 1.2

    def collide(self):
        live = self.alive
        for i, a in enumerate(live):
            for b in live[i + 1:]:
                dx, dz = b.x - a.x, b.z - a.z
                d = math.hypot(dx, dz)
                if d >= 2 * self.radius or abs(a.y - b.y) > 1.2:
                    continue
                nx, nz = (dx / d, dz / d) if d > 1e-6 else (1.0, 0.0)
                push = (2 * self.radius - d) / 2
                a.x, a.z, b.x, b.z = a.x - nx * push, a.z - nz * push, b.x + nx * push, b.z + nz * push
                # đổi vận tốc theo phương va chạm, cộng thêm độ nảy
                va, vb = a.vx * nx + a.vz * nz, b.vx * nx + b.vz * nz
                if va > vb:
                    da, db = vb - va - self.bounce, va - vb + self.bounce
                    a.vx, a.vz, b.vx, b.vz = a.vx + nx * da, a.vz + nz * da, b.vx + nx * db, b.vz + nz * db
                self.touch(a, b)

    def places(self):
        """Hạng từ 0; bằng điểm thì đồng hạng."""
        key = [b.died if self.elimination else b.score for b in self.bodies]
        return [sum(o > k for o in key) for k in key]

    def snapshot(self):
        r = lambda v: round(v, 2)
        return {"t": "mini", "time": r(self.t), "dur": self.dur, "x": self.extra(), "zone": self.zone and r(self.zone),
                "bombs": [[k[0], r(k[1]), r(k[2]), r(k[3]), self.height(k[1], k[2])] for k in self.bombs],
                "bulls": [[k[0], r(k[1]), r(k[2]), k[3], k[4]] for k in self.herd],
                "b": [[r(b.x), r(b.y), r(b.z), int(b.alive), b.score, int(b.stun > 0), r(b.fx), r(b.fz),
                       int(b.hidden), int(b.ground), int(b.shield or b.safe > 0), r(b.cool), r(min(1, b.burn / BURN))]
                      for b in self.bodies],
                "boxes": [[k[0], r(k[1]), self.height(k[1], k[2]), r(k[2])] for k in self.boxes],
                "opened": self.opened and [*self.opened, *BOXES[self.opened[2]]]}


class Crumble(Mini):
    id, name = "crumble", "Sàn sụp"
    desc = "Ô gạch nào có người giẫm lên sẽ sụp, có ô còn tự sụp. Đừng đứng yên, người cuối cùng còn trên sàn thắng!"
    N, SIZE, half, relief = 13, 1.7, None, ("hill", "bowl", "twin", "waves")

    def setup(self):
        self.cells = [None] * self.N ** 2  # None: nguyên; >0: sắp sụp; <=0: mất

    def ground(self, x, z):
        i = self.index(x, z)
        return 0.0 if i is None else self.hills[i] * STEP

    def index(self, x, z):
        c, r = math.floor(x / self.SIZE + self.N / 2), math.floor(z / self.SIZE + self.N / 2)
        return r * self.N + c if 0 <= c < self.N and 0 <= r < self.N else None

    def floor(self, x, z):
        i = self.index(x, z)
        return i is not None and (self.cells[i] is None or self.cells[i] > 0)

    def update(self, dt):
        self.cells = [c if c is None else c - dt for c in self.cells]
        for b in self.alive:
            i = self.index(b.x, b.z)
            if b.ground and i is not None and self.cells[i] is None:
                self.cells[i] = 0.55 / self.heat ** 0.5
        if self.t > 4 and self.rng.random() < (1 + self.t * 0.35) * self.heat * dt:  # ô tự sụp mỗi lúc một nhanh
            i = self.rng.randrange(len(self.cells))
            if self.cells[i] is None:
                self.cells[i] = 0.9

    def extra(self):
        return "".join("0" if c is None else "1" if c > 0 else "2" for c in self.cells)


class Sumo(Mini):
    id, name, act = "sumo", "Húc văng", "Lao"
    desc = "Lao vào nhau để hất bạn bè khỏi võ đài. Võ đài nhỏ dần, bom rơi từ trên trời!"
    dur, grip, bounce, half, bomb_every, blast = 60, 3.0, 7.0, None, 2.5, 7.0
    tiers = ((8.2, 0.45), (5.6, 0.9), (3.0, 1.35))

    @property
    def size(self):
        return max(1.5, 11 - 9.5 * max(0, self.t) / (38 - 8 * self.level))

    def floor(self, x, z):
        return math.hypot(x, z) <= self.size

    def extra(self):
        return round(self.size, 2)


class Coins(Mini):
    id, name = "coins", "Mưa xu"
    desc = "Nhặt xu (+1) và kim cương (+3), leo cả lên bục. Né bom, trúng là choáng!"
    dur, elimination, terrain, dash, prize = 40, False, True, True, 6

    def setup(self):
        self.items, self.next = [], 0.0  # [id, loại, x, y, z]

    def update(self, dt):
        self.next -= dt
        if self.next <= 0:
            self.next, self.uid = 0.22 / self.heat ** 0.5, self.uid + 1
            kind = self.rng.choices(("coin", "gem", "bomb"), (60, 10, 22 * self.heat))[0]  # càng về cuối càng lắm bom
            self.items.append([self.uid, kind, self.rng.uniform(-11, 11), 12.0, self.rng.uniform(-11, 11)])
        keep = []
        for it in self.items:
            _, kind, x, y, z = it
            rest = self.height(x, z) + 0.4
            it[3] = y = max(rest, y - 9 * dt)
            near = [b for _, b in self.here if math.hypot(b.x - x, b.z - z) < (2 if kind == "bomb" else 1.1) and abs(b.y + 0.4 - y) < 1.4]
            if kind == "bomb" and y <= rest:
                for b in near:
                    b.stun = 1.3
            elif kind != "bomb" and near:
                min(near, key=lambda b: math.hypot(b.x - x, b.z - z)).score += 3 if kind == "gem" else 1
            else:
                keep.append(it)
        self.items = keep[-50:]

    def extra(self):
        return [[i, k, round(x, 2), round(y, 2), round(z, 2)] for i, k, x, y, z in self.items]


class Sweeper(Mini):
    id, name = "sweeper", "Thanh quét"
    desc = "Nhảy qua thanh quét, trúng là bị loại. Càng lúc càng nhanh!"
    dur, half, CORE = 60, None, 2.2

    def setup(self):
        self.angles = [0.0, 0.0]  # chạy dọc hai trục, cách xa vị trí xuất phát

    def floor(self, x, z):
        return math.hypot(x, z) <= 11

    def update(self, dt):
        w = min(3.4, (0.7 + self.t * 0.09) * (1 + 0.25 * self.level))  # chậm lúc đầu để ai cũng kịp phản ứng
        self.angles[0] += w * dt
        if self.t > 8:  # thanh thứ hai quay ngược
            self.angles[1] -= w * 0.6 * dt
        for b in self.alive:
            r = math.hypot(b.x, b.z)
            if r < self.CORE:  # cột giữa
                f = self.CORE / (r or 1)
                b.x, b.z = (b.x * f, b.z * f) if r else (self.CORE, 0.0)
            for a in self.angles[: 2 if self.t > 8 else 1]:
                if -1 < b.y < 0.55 and abs(b.x * math.sin(a) - b.z * math.cos(a)) < 0.5:
                    self.kill(b)

    def extra(self):
        return [round(a, 3) for a in self.angles[: 2 if self.t > 6 else 1]]  # hiện trước 2 giây


class HotBomb(Mini):
    id, name = "bomb", "Bom nóng"
    desc = "Ai cầm bom hãy chạm vào người khác để chuyền. Cẩn thận, thỉnh thoảng bom tự nhảy sang người bất kỳ!"
    dur, terrain, dash, bomb_every = 70, True, True, 3.0

    def setup(self):
        self.give(self.rng.choice(self.alive))
        self.fuse, self.hop = 12.0, 6.0  # hop: giây tới lần bom tự nhảy

    def give(self, b):
        for k in self.bodies:
            k.fast = 1.0
        self.holder, self.lock, b.fast = b, 0.6, 1.2  # cầm bom chạy nhanh hơn để đuổi kịp

    def touch(self, a, b):
        if self.lock <= 0 and self.holder in (a, b):
            self.give(b if self.holder is a else a)

    def update(self, dt):
        self.lock -= dt
        self.fuse -= dt
        self.hop -= dt
        if self.hop <= 0:
            self.hop = self.rng.uniform(4, 9)
            if self.fuse > 1.5:  # sắp nổ thì thôi, để còn kịp chạy
                self.give(self.rng.choice(self.alive))
        if self.fuse <= 0:
            self.kill(self.holder)
            self.give(self.rng.choice(self.alive))
            self.fuse = self.rng.uniform(7, 11) / self.heat ** 0.5

    def extra(self):
        return [self.bodies.index(self.holder), round(self.fuse, 1)]


class Paint(Mini):
    id, name, act = "paint", "Tô màu", "Lao"
    desc = "Chạy đến đâu tô màu đến đó. Bom rơi sẽ xóa sạch màu quanh nó!"
    dur, elimination, bomb_every, prize = 35, False, 1.8, 38
    relief = ("hill", "bowl", "ridge", "valley", "twin", "waves")

    def setup(self):
        self.cells = [-1] * self.N ** 2

    def update(self, dt):
        size = 2 * self.half / self.N
        for i, b in self.here:
            c = min(self.N - 1, int((b.x + self.half) / size))
            r = min(self.N - 1, int((b.z + self.half) / size))
            self.cells[r * self.N + c] = i
        for i, b in self.here:
            b.score = self.cells.count(i)

    def bonus(self, i, n):
        """Nổ màu: tô luôn n ô gần nhất chưa phải của mình."""
        size, b = 2 * self.half / self.N, self.bodies[i]
        far = lambda k: math.hypot((k % self.N + 0.5) * size - self.half - b.x, (k // self.N + 0.5) * size - self.half - b.z)
        for k in sorted((k for k, c in enumerate(self.cells) if c != i), key=far)[:n]:
            self.cells[k] = i

    def on_blast(self, x, z):
        size = 2 * self.half / self.N
        for i in range(len(self.cells)):
            if math.hypot((i % self.N + 0.5) * size - self.half - x, (i // self.N + 0.5) * size - self.half - z) < 2.6:
                self.cells[i] = -1

    def extra(self):
        return "".join("." if c < 0 else str(c) for c in self.cells)


class Meteors(Mini):
    id, name = "meteors", "Tận thế"
    desc = "Thiên thạch rơi vào vòng đỏ. Chạy ra ngoài trước khi nó chạm đất, càng lúc càng dày!"
    dur, relief, sudden = 45, ("hill", "bowl", "ridge", "valley", "twin", "waves"), True

    def setup(self):
        self.rocks, self.next = [], 0.5  # [id, x, z, bán kính, giây còn lại]

    def update(self, dt):
        self.next -= dt
        if self.next <= 0:
            self.next, self.uid = max(0.06, 0.4 - self.t * 0.017) / (1 + 0.3 * self.level), self.uid + 1
            x, z = self.rng.uniform(-11, 11), self.rng.uniform(-11, 11)
            if self.alive and self.rng.random() < 0.55:  # nhắm thẳng vào một người
                b = self.rng.choice(self.alive)
                x, z = b.x, b.z
            self.rocks.append([self.uid, x, z, self.rng.uniform(1.4, 2.7), 1.4])
        for r in self.rocks:
            r[4] -= dt
            if r[4] <= 0:
                for b in self.alive:
                    if math.hypot(b.x - r[1], b.z - r[2]) < r[3]:
                        self.kill(b)
        self.rocks = [r for r in self.rocks if r[4] > 0]

    def extra(self):
        return [[r[0], *(round(v, 2) for v in r[1:])] for r in self.rocks]


class Hill(Mini):
    id, name = "hill", "Vua đồi"
    desc = "Đứng trong vòng vàng để ghi điểm. Vòng di chuyển liên tục, húc người khác ra ngoài!"
    dur, elimination, bounce, terrain, dash, bomb_every, prize = 40, False, 8.0, True, True, 2.2, 140

    def setup(self):
        self.x = self.z = self.tx = self.tz = 0.0
        self.time = [0.0] * len(self.bodies)

    def update(self, dt):
        d = math.hypot(self.tx - self.x, self.tz - self.z)
        if d < 0.2:
            self.tx, self.tz = self.rng.uniform(-9, 9), self.rng.uniform(-9, 9)
        else:
            step = min(d, 2.8 * self.heat * dt)
            self.x += (self.tx - self.x) / d * step
            self.z += (self.tz - self.z) / d * step
        for i, b in self.here:
            if not b.stun and math.hypot(b.x - self.x, b.z - self.z) < self.size:
                self.time[i] += dt * self.heat  # cuối trận điểm vào nhanh hơn, còn cơ hội lật kèo
            b.score = int(self.time[i] * 10)

    @property
    def size(self):
        return 3.3 / self.heat ** 0.5  # vòng nhỏ dần

    def bonus(self, i, n):
        self.time[i] += n / 10

    def extra(self):
        return [round(self.x, 2), round(self.z, 2), round(self.size, 2)]


class Crown(Mini):
    id, name = "crown", "Cướp vương miện"
    desc = "Đội vương miện để ghi điểm, chạm vào là cướp được, trúng bom thì rơi. Núp bụi được nhưng không có điểm!"
    dur, elimination, terrain, dash, bomb_every, prize = 45, False, True, True, 2.0, 150

    def setup(self):
        self.holder, self.lock = None, 0.0
        self.spot = (0.0, self.height(0, 0), 0.0)  # chỗ vương miện nằm khi chưa ai đội
        self.time = [0.0] * len(self.bodies)

    def take(self, b):
        if self.holder:
            self.holder.fast = 1.0
        self.holder, self.lock, b.fast = b, 0.7, 0.9  # đội vương miện thì chậm hơn một chút

    def touch(self, a, b):
        if self.lock <= 0 and self.holder in (a, b):
            self.take(b if self.holder is a else a)

    def fling(self, b, dx, dz, power):
        super().fling(b, dx, dz, power)
        if b is self.holder:
            b.fast, self.holder, self.lock = 1.0, None, 0.6
            self.spot = (b.x, self.height(b.x, b.z), b.z)

    def update(self, dt):
        self.lock -= dt
        if not self.holder:
            x, y, z = self.spot
            near = [b for _, b in self.here if not b.stun and math.hypot(b.x - x, b.z - z) < 1.2 and abs(b.y - y) < 1]
            if near and self.lock <= 0:
                self.take(min(near, key=lambda b: math.hypot(b.x - x, b.z - z)))
            return
        i = self.bodies.index(self.holder)
        if not self.holder.hidden:
            self.time[i] += dt * self.heat
        self.holder.score = int(self.time[i] * 10)

    def bonus(self, i, n):
        self.time[i] += n / 10
        self.bodies[i].score = int(self.time[i] * 10)

    def extra(self):
        return [self.bodies.index(self.holder) if self.holder else -1, *(round(v, 2) for v in self.spot)]


class Bulls(Mini):
    id, name = "bulls", "Bò tót"
    desc = "Đàn bò lao ngang sân và không có tường chắn. Né hoặc nhảy qua, bị húc là văng khỏi sân!"
    dur, half, relief, sudden = 50, None, ("hill", "ridge", "twin", "waves"), True

    def floor(self, x, z):
        return abs(x) <= 11 and abs(z) <= 11

    def update(self, dt):
        self.step_herd(dt, max(0.26, 1.0 - self.t * 0.03) / (1 + 0.3 * self.level), min(20, 10 + self.t * 0.28))


class Storm(Mini):
    id, name, act = "storm", "Bão trên băng", "Lao"
    desc = "Sàn băng trơn trượt, gió đổi hướng liên tục và mạnh dần. Đừng để bị thổi bay!"
    dur, half, grip, R, sudden = 60, None, 1.6, 10.5, True
    tiers = ((7.6, 0.45), (4.6, 0.9))

    def setup(self):
        self.wind, self.next = (0.0, 0.0), 0.0

    def floor(self, x, z):
        return math.hypot(x, z) <= self.R

    def update(self, dt):
        self.next -= dt
        if self.next <= 0:
            self.next = self.rng.uniform(1.5, 3)
            a, w = self.rng.uniform(0, 2 * math.pi), min(19, 4 + 2 * self.level + self.t * 0.33)
            self.wind = (math.cos(a) * w, math.sin(a) * w)
        for b in self.alive:
            b.vx += self.wind[0] * dt
            b.vz += self.wind[1] * dt

    def extra(self):
        return [round(w, 2) for w in self.wind]


class Pinball(Mini):
    id, name = "pinball", "Bóng điên"
    desc = "Bóng nảy khắp phòng và mỗi lúc một nhiều. Né hoặc nhảy qua, trúng là bị loại!"
    dur, relief = 50, ("bowl", "valley", "waves")

    def setup(self):
        self.balls, self.next = [], 0.0  # [x, z, vx, vz, tuổi]

    def update(self, dt):
        self.next -= dt
        if self.next <= 0 and len(self.balls) < 24:
            self.next = 1.8 / self.heat
            a = self.rng.uniform(0, 2 * math.pi)
            v = self.rng.uniform(6, 10) * self.heat ** 0.5
            self.balls.append([0.0, 0.0, math.cos(a) * v, math.sin(a) * v, 0.0])
        for k in self.balls:
            k[4] += dt
            if k[4] < 1:  # bóng mới phồng lên 1 giây, chưa gây hại
                continue
            for i in (0, 1):
                k[i] += k[i + 2] * dt
                if abs(k[i]) > 10.6:
                    k[i], k[i + 2] = math.copysign(10.6, k[i]), -k[i + 2]
            for b in self.alive:
                if b.y - self.ground(b.x, b.z) < 0.9 and math.hypot(b.x - k[0], b.z - k[1]) < 0.55 + self.radius * 0.8:
                    self.kill(b)

    def extra(self):
        return [[round(k[0], 2), round(k[1], 2), round(min(1, k[4]), 2)] for k in self.balls]


class RedLight(Mini):
    id, name, act = "redlight", "Đèn xanh đèn đỏ", "Lao"
    desc = "Chạy lên vạch đích phía trên. Đèn đỏ mà còn bấm phím, hoặc bị bò húc, là về vạch xuất phát!"
    goal = "Về đích trước"
    dur, elimination, speed, START, GOAL = 45, False, 3.4, 10.5, -10.0
    relief = ("steps",)

    def setup(self):
        self.light, self.next, self.finish = "green", 2.0, {}
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 4, self.START, 0, -1

    def step(self, dt, inputs):
        super().step(dt, inputs)
        if self.t < 0:
            return
        self.step_herd(dt, 1.4 / self.heat, 7 * self.heat ** 0.5, across=True)
        self.next -= dt
        if self.next <= 0:
            self.light = {"green": "yellow", "yellow": "red", "red": "green"}[self.light]
            self.next = {"green": self.rng.uniform(0.8, 2.6) / self.heat ** 0.5, "yellow": 0.45, "red": self.rng.uniform(0.8, 2)}[self.light]
            self.grace = 0.2  # bù độ trễ mạng khi vừa chuyển đỏ
        self.grace = getattr(self, "grace", 0) - dt
        for i, b in self.here:
            ix, iz, act = inputs[i][:3]
            if i in self.finish:
                continue
            if self.light == "red" and self.grace <= 0 and (ix or iz or act):
                b.z, b.vx, b.vz = self.START, 0.0, 0.0
            b.score = max(0, min(99, int((self.START - b.z) / (self.START - self.GOAL) * 100)))
            if b.z <= self.GOAL:
                self.finish[i] = self.t
                b.score = 1000 - len(self.finish)
        if len(self.finish) >= max(1, len(self.here) - 1):
            self.done = True

    def gored(self, b, bull):
        if b.z > self.GOAL:
            b.z, b.stun = self.START, 0.5

    def extra(self):
        return self.light


class Snowball(Mini):
    id, name, act = "snowball", "Ném tuyết", "Ném"
    desc = "Ném cầu tuyết theo hướng đang nhìn, trúng ai được 1 điểm và làm người đó choáng. Nấp sau tường mà bắn!"
    dur, elimination, terrain, dash, bomb_every, prize = 45, False, True, True, 4.0, 3

    def setup(self):
        self.bomb_next = 12.0  # nửa sau trận mới có bom, phá thế nấp một chỗ
        self.balls = []  # [id, x, y, z, vx, vz, người ném, giây còn lại]

    def update(self, dt):
        for i, b in self.here:
            if b.act and not b.cool and not b.stun:
                b.act = 0.0
                f = math.hypot(b.fx, b.fz) or 1
                self.uid, b.cool = self.uid + 1, 0.45
                self.balls.append([self.uid, b.x, b.y + 0.8, b.z, b.fx / f * 17, b.fz / f * 17, i, 1.1])
        for k in self.balls:
            k[1], k[3], k[7] = k[1] + k[4] * dt, k[3] + k[5] * dt, k[7] - dt
            if any(abs(k[1] - x) < w and abs(k[3] - z) < d and low < k[2] < top for x, z, w, d, low, top in self.blocks):
                k[7] = 0
            for i, b in self.here:
                if k[7] > 0 and i != k[6] and not b.stun and math.hypot(b.x - k[1], b.z - k[3]) < 0.4 + self.radius and abs(b.y + 0.8 - k[2]) < 1.1:
                    self.fling(b, k[4], k[5], 8)
                    self.bodies[k[6]].score += 1
                    k[7] = 0
        self.balls = [k for k in self.balls if k[7] > 0]

    def extra(self):
        return [[k[0], *(round(v, 2) for v in k[1:4])] for k in self.balls]


class Colors(Mini):
    id, name = "colors", "Đúng màu"
    desc = "Nhìn màu được gọi rồi chạy về ô cùng màu. Hết giờ, mọi ô khác màu sẽ rơi xuống!"
    dur, half, N, SIZE = 70, None, 6, 3.6

    def setup(self):
        self.round, self.drop = 0, False
        self.deal()

    def deal(self):
        cells = [i % 4 for i in range(self.N ** 2)]
        self.rng.shuffle(cells)
        self.target, self.drop = self.rng.randrange(4), False
        keep = max(1, 7 - self.round - round(2 * self.level))  # càng về sau càng ít ô đúng màu
        for i in [i for i, c in enumerate(cells) if c == self.target][keep:]:
            cells[i] = self.rng.choice([c for c in range(4) if c != self.target])
        self.rise = [self.rng.random() < 0.35 for _ in cells]  # vài ô nhô lên một bậc
        self.cells, self.left, self.round = cells, max(1.2, 3.8 - self.round * 0.27 - 0.5 * self.level), self.round + 1

    def ground(self, x, z):
        c, r = math.floor(x / self.SIZE + self.N / 2), math.floor(z / self.SIZE + self.N / 2)
        return STEP * self.rise[r * self.N + c] if 0 <= c < self.N and 0 <= r < self.N else 0.0

    def floor(self, x, z):
        c, r = math.floor(x / self.SIZE + self.N / 2), math.floor(z / self.SIZE + self.N / 2)
        return 0 <= c < self.N and 0 <= r < self.N and (not self.drop or self.cells[r * self.N + c] == self.target)

    def update(self, dt):
        self.left -= dt
        if self.left <= 0:
            if self.drop:
                self.deal()
            else:
                self.drop, self.left = True, 1.6

    def extra(self):
        return ["".join(map(str, self.cells)), self.target, int(self.drop), round(self.left, 1), "".join(str(int(v)) for v in self.rise)]


class Walls(Mini):
    id, name = "walls", "Tường thủng"
    desc = "Tường lao tới đẩy bạn khỏi sân. Chui qua lỗ hổng, còn tường thấp thì nhảy qua!"
    dur, half, THICK = 60, None, 0.45

    def setup(self):
        self.walls, self.next = [], 0.5  # [id, z, chiều, đỉnh, [tâm lỗ hổng], nửa rộng lỗ]

    def floor(self, x, z):
        return abs(x) <= 11 and abs(z) <= 7.5

    def update(self, dt):
        speed = min(13, 5 + 1.5 * self.level + self.t * 0.17)
        self.next -= dt
        if self.next <= 0:
            self.next, self.uid = max(0.85, 2.4 - self.t * 0.04), self.uid + 1
            way = self.rng.choice((-1, 1)) if self.t > 15 else 1
            low = self.rng.random() < 0.25
            gaps = [] if low else [self.rng.uniform(-9.3, 9.3) for _ in range(self.rng.choice((1, 1, 2)))]
            self.walls.append([self.uid, -17.0 * way, way, 0.8 if low else 2.4, gaps, max(1.15, 1.9 - self.t * 0.015)])
        for w in self.walls:
            w[1] += w[2] * speed * dt
            for b in self.alive:
                reach = self.THICK + 0.5
                if b.y >= w[3] - 0.1 or b.y < -0.5 or abs(b.z - w[1]) > reach or any(abs(b.x - g) < w[5] for g in w[4]):
                    continue
                side = w[2] if (b.z - w[1]) * w[2] > -0.2 else -w[2]  # đứng trước tường thì bị đẩy theo, đứng sau thì bị chặn lại
                b.z = w[1] + side * reach
        self.walls = [w for w in self.walls if abs(w[1]) < 18]

    def extra(self):
        return [[w[0], round(w[1], 2), w[3], [round(g, 2) for g in w[4]], round(w[5], 2)] for w in self.walls]


class Goals(Mini):
    id, name, act = "goals", "Giữ khung thành", "Lao"
    desc = "Mỗi người giữ một khung thành cùng màu. Lọt lưới là mất một mạng, hết 5 mạng là bị loại!"
    goal = "Còn nhiều mạng nhất"
    dur, elimination, MOUTH, prize = 70, False, 4.0, 1
    SIDES = [(-1, 0), (1, 0), (0, -1), (0, 1)]

    def setup(self):
        self.balls, self.next = [], 0.0  # [x, z, vx, vz]
        for b, (x, z) in zip(self.bodies, self.SIDES):
            b.x, b.z, b.fx, b.fz, b.score = x * 9, z * 9, -x, -z, 5

    def serve(self):
        a = self.rng.uniform(0, 2 * math.pi)
        return [0.0, 0.0, math.cos(a) * 7, math.sin(a) * 7]

    def update(self, dt):
        self.next -= dt
        if self.next <= 0 and len(self.balls) < 4:
            self.next = 12 / self.heat
            self.balls.append(self.serve())
        for k in self.balls:
            k[0], k[1] = k[0] + k[2] * dt, k[1] + k[3] * dt
            for b in self.alive:
                dx, dz = k[0] - b.x, k[1] - b.z
                d = math.hypot(dx, dz)
                if d < 0.6 + self.radius and b.y < 1:
                    nx, nz = (dx / d, dz / d) if d > 1e-6 else (1.0, 0.0)
                    v = min(13 + 2.5 * self.heat, max(8, math.hypot(k[2], k[3]) + self.heat))
                    k[0], k[1], k[2], k[3] = b.x + nx * (0.6 + self.radius), b.z + nz * (0.6 + self.radius), nx * v, nz * v
            for i in (0, 1):
                if abs(k[i]) > 10.5:
                    side = (math.copysign(1, k[i]), 0) if i == 0 else (0, math.copysign(1, k[i]))
                    keeper = self.SIDES.index(side)
                    if abs(k[1 - i]) < self.MOUTH and keeper < len(self.bodies) and self.bodies[keeper].alive:
                        self.lose_life(self.bodies[keeper])
                        k[:] = self.serve()
                        break
                    k[i], k[i + 2] = math.copysign(10.5, k[i]), -k[i + 2]
        if len(self.alive) <= 1:
            self.done = True

    def places(self):
        key = [(b.score, b.died if b.died < math.inf else 0) for b in self.bodies]
        return [sum(o > k for o in key) for k in key]

    def extra(self):
        return [[round(v, 2) for v in k[:2]] for k in self.balls]


class Balloon(Mini):
    id, name, act = "balloon", "Bơm bóng liều", "Bơm"
    desc = "Vào vòng giữa bấm Space để bơm, rồi chạy về góc cùng màu để cất điểm. Bơm càng to càng dễ nổ mất trắng!"
    dur, elimination, bounce, R, HOME, SAFE, bomb_every, prize = 45, False, 7.0, 3.0, 9.0, 5, 3.5, 32
    relief = ("hill",)  # chỗ bơm nằm trên đỉnh đồi

    def setup(self):
        self.bomb_next = 10.0
        self.size, self.homes = [0] * len(self.bodies), _sym(self.HOME, self.HOME)
        for b, (x, z) in zip(self.bodies, self.homes):
            b.x, b.z, b.fx, b.fz = x, z, -x, -z

    def update(self, dt):
        for i, b in self.here:
            if b.act and not b.cool and not b.stun and math.hypot(b.x, b.z) < self.R:
                b.act = 0.0
                self.size[i], b.cool = self.size[i] + 1, 0.14
                if self.rng.random() < max(0, self.size[i] - self.SAFE) * 0.016 * self.heat:
                    self.size[i] = 0
                    self.fling(b, b.x or 1, b.z, 12)
            x, z = self.homes[i]
            if self.size[i] and math.hypot(b.x - x, b.z - z) < 1.9:
                b.score, self.size[i] = b.score + self.size[i], 0
            b.fast = 1 - min(0.35, self.size[i] * 0.015)  # bóng to thì cồng kềnh

    def extra(self):
        return self.size


class Moles(Mini):
    id, name = "moles", "Đập chuột"
    desc = "Nhảy lên đầu thú chui khỏi hang: thường 1 điểm, sư tử vàng 3 điểm. Đạp phải bom thì mất 2 điểm!"
    dur, elimination, prize, relief = 45, False, 13, ("mounds",)
    HOLES = [(x, z) for x in (-7, 0, 7) for z in (-7, 0, 7)]

    def setup(self):
        self.up, self.next = [], 0.3  # [id, x, z, loại, giây còn lại, thời gian ló lên]

    def update(self, dt):
        self.next -= dt
        free = [h for h in self.HOLES if all((k[1], k[2]) != h for k in self.up)]
        if self.next <= 0 and free:
            self.next, self.uid = max(0.28, 0.8 - self.t * 0.012), self.uid + 1
            self.up.append([self.uid, *self.rng.choice(free), self.rng.choices(("mole", "gold", "bad"), (62, 14, 16 * self.heat))[0], *[2.0 / self.heat ** 0.6] * 2])
        for k in self.up:
            k[4] -= dt
            for _, b in self.here:
                if k[4] > 0 and b.vy < 0 and 0.2 < b.y - self.ground(b.x, b.z) < 1.4 and math.hypot(b.x - k[1], b.z - k[2]) < 1.15:
                    k[4], b.vy = 0, 6.0  # nảy lên để nhảy tiếp sang hang khác
                    if k[3] == "bad":
                        b.score = max(0, b.score - 2)
                        self.fling(b, b.x - k[1], b.z - k[2], 10)
                    else:
                        b.score += 3 if k[3] == "gold" else 1
        self.up = [k for k in self.up if k[4] > 0]

    def extra(self):
        return [[*k[:4], round(k[4], 2), round(k[5], 2)] for k in self.up]


class Chicks(Mini):
    id, name, act = "chicks", "Lùa gà", "Lao"
    desc = "Gà con sợ người, lại gần là chạy. Lùa chúng vào chuồng cùng màu, hết giờ ai nhiều gà nhất thì thắng!"
    dur, elimination, half, PEN, COUNT = 45, False, 13.0, 4.8, 16
    relief = ("twin", "ridge", "hill")

    def setup(self):
        self.homes = _sym(1, 1)
        for b, (x, z) in zip(self.bodies, self.homes):
            b.x, b.z, b.fx, b.fz = x * 6.5, z * 6.5, -x, -z
        self.flock = [[*(self.rng.uniform(-4, 4) for _ in "xz"), 0.0, 0.0, 0.0] for _ in range(self.COUNT)]  # [x, z, vx, vz, giây tới lúc đổi hướng]

    def update(self, dt):
        for k in self.flock:
            k[4] -= dt
            if k[4] <= 0:  # đi lang thang
                a, v = self.rng.uniform(0, 2 * math.pi), self.rng.choice((0, 0, 1.2))
                k[2], k[3], k[4] = math.cos(a) * v, math.sin(a) * v, self.rng.uniform(0.6, 1.8)
            near = min((b for _, b in self.here), key=lambda b: math.hypot(b.x - k[0], b.z - k[1]))
            dx, dz = k[0] - near.x, k[1] - near.z
            d = math.hypot(dx, dz)
            if d < 3.2:
                k[2], k[3], k[4] = dx / (d or 1) * 5.2 * self.heat ** 0.3, dz / (d or 1) * 5.2 * self.heat ** 0.3, 0.35
            k[0] = max(-self.half, min(self.half, k[0] + k[2] * dt))
            k[1] = max(-self.half, min(self.half, k[1] + k[3] * dt))
        if self.t > 12:  # bò chạy qua làm gà tán loạn
            self.step_herd(dt, 4 / self.heat, 9)
            for k in self.flock:
                for bull in self.herd:
                    dx, dz = k[0] - bull[1], k[1] - bull[2]
                    d = math.hypot(dx, dz) or 1
                    if d < 2.6:
                        k[2], k[3], k[4] = dx / d * 8, dz / d * 8, 0.5
        edge = self.half - self.PEN
        for b, (x, z) in zip(self.bodies, self.homes):
            b.score = sum(k[0] * x > edge and k[1] * z > edge for k in self.flock)

    def extra(self):
        return [[round(v, 2) for v in k[:4]] for k in self.flock]


class Simon(Mini):
    id, name, act, mutable, fixed = "simon", "Theo hiệu lệnh", "Nhảy", False, True
    lucky, worth = False, 1  # worth: điểm của lượt này, lượt vàng thì bốc thăm cho từng người, từ 1 tới 12
    desc = "Bấm đúng phím hướng hoặc Space theo hiệu lệnh, người nhanh nhất được thêm điểm. Lượt vàng trúng điểm ngẫu nhiên. Biển cấm thì đừng bấm!"
    dur, elimination = 40, False
    MOVES = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 3.6, 3.0, 0, 1
        self.cmd, self.left, self.marks = "", 1.0, [0] * n  # marks: 1 đúng, -1 sai, 0 chưa bấm
        self.held = [(0, 0, False)] * n

    def move(self, b, dt, *_):
        super().move(b, dt, 0, 0, False)  # đứng tại chỗ, chỉ phản xạ

    def update(self, dt):
        self.left -= dt
        for i, b in self.here:
            ix, iz, act = self.inputs[i][:3]
            now = (round(ix), round(iz), bool(act))
            fresh, self.held[i] = now != self.held[i] and now != (0, 0, False), now  # phải bấm mới, giữ phím từ trước không tính
            if not self.cmd or not fresh or self.marks[i]:
                continue
            if now[2] if self.cmd == "jump" else now[:2] == self.MOVES.get(self.cmd):
                b.score += self.rng.randint(1, 12) if self.worth > 1 else 1 if 1 in self.marks else 2
                self.marks[i], b.vy = 1, 5.0
            else:
                self.marks[i], b.score, b.stun = -1, max(0, b.score - 1), 0.5
        if self.left <= 0:
            if self.cmd:
                if self.cmd == "stop":
                    for b, m in zip(self.bodies, self.marks):
                        b.score += m == 0
                self.cmd, self.left = "", self.rng.uniform(0.4, 1.1)
            else:
                self.cmd = self.rng.choice((*self.MOVES, "jump", "stop"))
                self.left, self.marks = max(0.55, 1.5 - self.t * 0.024 - 0.2 * self.level), [0] * len(self.bodies)
                self.worth = self.rng.choice((1, 1, 1, 12))

    def extra(self):
        return [self.cmd, self.marks, self.worth]


class Chop(Mini):
    id, name, act, mutable, fixed = "chop", "Bổ củi", "Bổ", False, True
    desc = "Bấm Space khi con trượt vào vạch xanh để bổ củi. Trúng giữa được 3 điểm, trúng rìa 1 điểm, trật là củi bay vào đầu!"
    dur, elimination, lucky, half, WIDE, MID = 35, False, False, 8.5, 0.26, 0.09

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 4.6, 1.0, 0, 1
        self.phase, self.spots, self.cuts = 0.0, [0.0] * n, [[0, 0] for _ in range(n)]  # vạch xanh của từng người; [số nhát, điểm nhát cuối]

    @property
    def needle(self):
        return math.sin(self.phase)

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def update(self, dt):
        self.phase += dt * 2.3 * self.heat ** 0.8
        for i, b in self.here:
            if b.act and not b.cool and not b.stun:
                off, b.cool = abs(self.needle - self.spots[i]), 0.3
                gain = 3 if off < self.MID else 1 if off < self.WIDE else 0
                self.cuts[i] = [self.cuts[i][0] + 1, gain]
                b.score += gain
                if gain:
                    self.spots[i] = self.rng.uniform(-0.7, 0.7)
                else:
                    b.stun = 1.0
            b.act = 0.0  # đây là game canh nhịp: bấm lúc nào tính lúc đó, không cộng dồn

    def extra(self):
        return [round(self.needle, 3), [round(s, 2) for s in self.spots], self.cuts]


class Shells(Mini):
    id, name, act, lucky = "shells", "Úp ly", "Lao", False
    desc = "Nhìn kỹ quà nằm dưới ly nào. Ly đảo xong thì chạy tới đứng trước ly đó, đúng được 3 điểm, sai là bị ly hất văng!"
    dur, elimination, N, Z = 50, False, 5, -4.0

    def setup(self):
        self.cups = [(k - (self.N - 1) / 2) * 3.8 for k in range(self.N)]
        self.round, self.swap = 0, None  # swap: [ly a, ly b, x của a, x của b, đã đảo được bao nhiêu phần]
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (len(self.bodies) - 1) / 2) * 3, 6.0, 0, -1
        self.deal()

    def deal(self):
        self.gift, self.state, self.left, self.round = self.rng.randrange(self.N), "show", 1.4, self.round + 1
        self.todo = min(12, 3 + 2 * self.round)

    def update(self, dt):
        for _, b in self.here:
            b.z = max(b.z, self.Z + 1.5)
        if self.state == "mix":
            if not self.swap:
                a, b = self.rng.sample(range(self.N), 2)
                self.swap = [a, b, self.cups[a], self.cups[b], 0.0]
            a, b, xa, xb, done = self.swap
            done = min(1.0, done + dt / max(0.2, 0.6 - 0.07 * self.round - 0.1 * self.level))
            self.cups[a], self.cups[b], self.swap[4] = xa + (xb - xa) * done, xb + (xa - xb) * done, done
            if done == 1:
                self.swap, self.todo = None, self.todo - 1
                if not self.todo:
                    self.state, self.left = "pick", 2.8
            return
        self.left -= dt
        if self.left > 0:
            return
        if self.state == "show":
            self.state = "mix"
        elif self.state == "pick":
            self.state, self.left = "open", 1.7
            for _, b in self.here:
                cup = min(range(self.N), key=lambda k: abs(self.cups[k] - b.x))
                if b.z > self.Z + 4.2 or abs(self.cups[cup] - b.x) > 1.7:
                    continue
                if cup == self.gift:
                    b.score += 3
                else:
                    self.fling(b, 0, 1, 14)
        else:
            self.deal()

    def extra(self):
        seen = self.gift if self.state in ("show", "open") else -1  # lúc đang giấu thì không gửi đáp án cho client
        arc = {}
        if self.swap:
            h = round(math.sin(math.pi * self.swap[4]) * 1.5, 2)
            arc = {self.swap[0]: h, self.swap[1]: -h}
        return [self.state, [[round(x, 2), round(self.Z + arc.get(k, 0), 2)] for k, x in enumerate(self.cups)], seen]


class Dizzy(Mini):
    id, name, act = "dizzy", "Say xe về nhà", "Lao"
    desc = "Say xe nên bấm thẳng mà người cứ đi xiêu. Lảo đảo qua cầu về tới nhà là được 1 điểm, ngã thì làm lại từ đầu!"
    goal = "Về nhà nhiều lần nhất"
    dur, elimination, speed, half, START, HOME, prize = 45, False, 5.2, None, 9.5, -8.6, 1
    NEAR, FAR = (-5.0, 5.0), (-8.5, 0.0, 8.5)  # tim cầu ở nửa đầu và nửa sau

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 3, self.START, 0, -1

    def sway(self, b):
        """Góc lệch giữa hướng bấm và hướng đi, đảo qua đảo lại theo từng người."""
        return 0.95 * math.sin(max(0, self.t) * 1.1 * self.heat ** 0.5 + self.bodies.index(b) * 1.7)

    def move(self, b, dt, ix, iz, act, dash=False):
        c, s = math.cos(self.sway(b)), math.sin(self.sway(b))
        super().move(b, dt, ix * c - iz * s, ix * s + iz * c, act, dash)

    def floor(self, x, z):
        if abs(x) > 11 or abs(z) > 11:
            return False
        return abs(z) >= 7 or abs(z) <= 1.7 or any(abs(x - k) <= 1.5 for k in (self.NEAR if z > 0 else self.FAR))

    def home(self, b):
        b.z, b.y, b.vx, b.vy, b.vz, b.stun = self.START, 0.0, 0.0, 0.0, 0.0, 0.0

    def kill(self, b):
        self.home(b)  # rơi cầu thì làm lại
        b.x, b.stun = max(-9.0, min(9.0, b.x)), 0.7

    def update(self, dt):
        for _, b in self.here:
            if b.z <= self.HOME and b.ground:
                b.score += 1
                self.home(b)

    def extra(self):
        return [round(self.sway(b), 2) for b in self.bodies]


class Snowroll(Mini):
    id, name, act = "snowroll", "Lăn cầu tuyết", "Lao"
    desc = "Chạy để cầu tuyết trước mặt to dần. Cầu to cán được cầu nhỏ: kẻ bị cán văng xa và mất nửa quả. Hết giờ ai to nhất thắng!"
    goal = "Cầu tuyết to nhất"
    dur, elimination, prize = 45, False, 40
    relief = ("waves", "bowl")
    BIG = 2.3

    def setup(self):
        n = len(self.bodies)
        self.size, self.calm = [0.45] * n, [0.0] * n  # bán kính cầu; số giây còn lại chưa thể bị cán tiếp
        self.balls = [[b.x, b.z] for b in self.bodies]

    def update(self, dt):
        for i, b in self.here:
            self.calm[i] = max(0, self.calm[i] - dt)
            if not b.stun:
                self.size[i] = min(self.BIG, self.size[i] + math.hypot(b.vx, b.vz) * dt * 0.0065 * self.heat)
            f, reach = math.hypot(b.fx, b.fz) or 1, self.radius + self.size[i]
            k, ball = min(1, 11 * dt), self.balls[i]
            ball[0] += (b.x + b.fx / f * reach - ball[0]) * k
            ball[1] += (b.z + b.fz / f * reach - ball[1]) * k
            b.fast = 1 - 0.16 * (self.size[i] - 0.45)
        for i, (x, z) in enumerate(self.balls):
            for j, b in self.here:
                if i == j or self.bodies[i].ghost or self.calm[j] or self.bodies[i].stun or self.size[i] < self.size[j] * 1.08:
                    continue
                ox, oz = self.balls[j]
                if math.hypot(b.x - x, b.z - z) < self.size[i] + self.radius or math.hypot(ox - x, oz - z) < (self.size[i] + self.size[j]) * 0.9:
                    self.fling(b, b.x - self.bodies[i].x, b.z - self.bodies[i].z, 13)
                    self.size[j], self.calm[j] = max(0.45, self.size[j] / 2), 2.2
        for i, b in self.here:
            b.score = int(self.size[i] * 100)

    def bonus(self, i, n):
        self.size[i] = min(self.BIG, self.size[i] + n / 100)

    def extra(self):
        return [[round(x, 2), round(z, 2), round(r, 2)] for (x, z), r in zip(self.balls, self.size)]


class Gifts(Mini):
    id, name, act = "gifts", "Trộm báu vật lâu đài", "Lao"
    desc = "Khuân báu vật lâu đài ma về góc cùng màu, mỗi lần một hộp. Góc nhà người khác cũng trộm được! Lao trúng kẻ đang ôm đồ là đồ rơi ra."
    goal = "Nhà nhiều báu vật nhất"
    dur, elimination, prize, HOME, R = 50, False, 2, 9.0, 2.0
    relief = ("hill",)

    def setup(self):
        n = len(self.bodies)
        self.homes, self.stash, self.hands = _sym(self.HOME, self.HOME)[:n], [2] * n, [False] * n
        for i, b in enumerate(self.bodies):
            self.stash[i] *= not b.ghost
        self.loose, self.next = [], 3.0  # quà nằm dưới đất: [id, x, z]
        for b, (x, z) in zip(self.bodies, self.homes):
            b.x, b.z, b.fx, b.fz, b.score = x, z, -x, -z, 2
        for k in range(5):
            self.drop(2 * math.cos(k * 1.257), 2 * math.sin(k * 1.257))

    def drop(self, x, z):
        self.uid += 1
        self.loose.append([self.uid, max(-10.0, min(10.0, x)), max(-10.0, min(10.0, z))])

    def fling(self, b, dx, dz, power):
        super().fling(b, dx, dz, power)
        i = self.bodies.index(b)
        if self.hands[i]:
            self.hands[i] = False
            d = math.hypot(dx, dz) or 1
            self.drop(b.x - dx / d * 2, b.z - dz / d * 2)

    def touch(self, a, b):
        for hitter, prey in ((a, b), (b, a)):
            if hitter.cool > 0.8 and not prey.stun and self.hands[self.bodies.index(prey)]:  # cool còn cao nghĩa là vừa lao
                self.fling(prey, prey.x - hitter.x, prey.z - hitter.z, 10)

    def update(self, dt):
        self.next -= dt
        if self.next <= 0 and len(self.loose) < 6:
            self.next = 3.2 / self.heat
            self.drop(self.rng.uniform(-3, 3), self.rng.uniform(-3, 3))
        for i, b in self.here:
            at = lambda x, z, r: math.hypot(b.x - x, b.z - z) < r
            if b.stun:
                continue
            if self.hands[i]:
                if at(*self.homes[i], self.R):
                    self.hands[i], self.stash[i] = False, self.stash[i] + 1
            else:
                near = next((k for k in self.loose if at(k[1], k[2], 1.2)), None)
                house = next((j for j, h in enumerate(self.homes) if j != i and self.stash[j] and at(*h, self.R)), None)
                if near:
                    self.loose.remove(near)
                    self.hands[i] = True
                elif house is not None:
                    self.stash[house] -= 1
                    self.hands[i] = True
            b.fast = 0.82 if self.hands[i] else 1.0
        for b, n in zip(self.bodies, self.stash):
            b.score = n

    def bonus(self, i, n):
        self.stash[i] += n

    def extra(self):
        return [self.stash, [int(h) for h in self.hands], [[k[0], round(k[1], 2), round(k[2], 2)] for k in self.loose]]


class Toilet(Mini):
    id, name, act = "toilet", "Giành toilet", "Lao"
    desc = "Cả bọn cùng đau bụng mà luôn thiếu một cái toilet! Chuông reo là chạy tới ngồi. Ai hụt thì mất một mạng, hết 2 mạng là bị loại."
    goal = "Người nhịn giỏi cuối cùng"
    dur = 70

    def setup(self):
        self.state, self.left, self.seats = "walk", 2.2, []  # seats: [x, z, số thứ tự người ngồi hoặc -1]
        for b in self.bodies:
            b.score = 2

    def open(self):
        reach = max(1.5, min(8.5, (self.zone or 14) - 2))
        want = max(1, len(self.alive) - 1)
        for _ in range(400):
            x, z = self.rng.uniform(-reach, reach), self.rng.uniform(-reach, reach)
            if len(self.seats) == want:
                break
            if math.hypot(x, z) < reach + 0.5 and all(math.hypot(x - s[0], z - s[1]) > min(3, reach) for s in self.seats):
                self.seats.append([x, z, -1])

    def update(self, dt):
        self.left -= dt
        if self.state == "walk" and self.left <= 0:
            self.open()
            self.state, self.left = "rush", 6 / self.heat ** 0.5
        elif self.state == "rush":
            for s in self.seats:
                if s[2] < 0:
                    taken = {k[2] for k in self.seats}
                    near = [(math.hypot(b.x - s[0], b.z - s[1]), i) for i, b in enumerate(self.bodies) if b.alive and not b.stun and i not in taken]
                    if near and min(near)[0] < 1.1:
                        s[2] = min(near)[1]
            if self.left <= 0 or all(s[2] >= 0 for s in self.seats):
                seated = {s[2] for s in self.seats}
                for i, b in self.here:
                    if i not in seated and self.lose_life(b):
                        self.fling(b, self.rng.uniform(-1, 1), self.rng.uniform(-1, 1), 3)
                self.state, self.left = "flush", 1.5
        elif self.state == "flush" and self.left <= 0:
            self.state, self.left, self.seats = "walk", self.rng.uniform(0.8, 2.4), []
        for x, z, i in self.seats:
            if i >= 0:
                b = self.bodies[i]
                b.x, b.z, b.vx, b.vz, b.fx, b.fz = x, z, 0.0, 0.0, 0, 1

    def extra(self):
        return [self.state, [[round(x, 2), round(z, 2), i] for x, z, i in self.seats]]


class Lava(Mini):
    id, name = "lava", "Sàn là dung nham"
    desc = "Sàn nhấp nháy cam là sắp hóa dung nham: leo ngay lên bục hoặc cầu! Dính dung nham mất một mạng, hết 2 mạng là bị loại."
    dur, terrain, dash = 60, True, True

    def setup(self):
        self.state, self.left, self.calm = "safe", 3.0, [0.0] * len(self.bodies)  # calm: vừa bị phỏng thì được miễn vài giây
        for b in self.bodies:
            b.score = 2

    def update(self, dt):
        self.left -= dt
        if self.left <= 0:
            self.state = {"safe": "warn", "warn": "lava", "lava": "safe"}[self.state]
            self.left = {"safe": self.rng.uniform(1.4, 3.2), "warn": 1.4, "lava": 2.2}[self.state] / (1 if self.state == "lava" else self.heat ** 0.5)
        for i, b in self.here:
            self.calm[i] = max(0, self.calm[i] - dt)
            if self.state == "lava" and b.alive and b.y < 0.7 and not self.calm[i] and self.lose_life(b):
                self.calm[i] = 2.4
                if b.alive:
                    b.vy, b.ground, b.stun = 9.0, False, 0.5  # phỏng chân nhảy dựng lên

    def extra(self):
        return [self.state, round(self.left, 2)]


class Draw(Mini):
    id, name, act, mutable, fixed = "draw", "Cao bồi rút súng", "Bắn", False, True
    lucky = False
    desc = "Chờ bảng hiện đúng chữ BẮN! rồi mới bấm Space, nhanh nhất được 3 điểm. Bắn lúc chưa có lệnh hoặc mắc lừa chữ giả là mất 1 điểm!"
    dur, elimination = 45, False
    FAKES = 5  # số chữ giả, khớp WORDS trong client.js

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 3.8, 3.0, 0, 1
        self.deal()

    def deal(self):
        self.state, self.word, self.marks = "wait", -1, [0] * len(self.bodies)  # word: -1 trống, 0 là BẮN!, còn lại là chữ giả; marks: thứ tự bắn trúng, -1 là cướp cò
        self.left = self.rng.uniform(1.0, 2.6) / self.heat ** 0.3
        self.tricks = self.rng.choice((0, 0, 1, 1, 2))  # còn mấy lần lừa trước khi có lệnh thật

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def update(self, dt):
        self.left -= dt
        for i, b in self.here:
            if b.act and not b.stun and not self.marks[i] and self.state != "show":
                if self.state == "fire":
                    self.marks[i] = max(0, *self.marks) + 1
                    b.score += max(1, 4 - self.marks[i])
                else:
                    self.marks[i], b.score, b.stun = -1, max(0, b.score - 1), 0.7
            b.act = 0.0  # chỉ tính đúng lúc bấm
        if self.left > 0 and not (self.state == "fire" and all(self.marks[i] for i, _ in self.here)):
            return
        if self.state == "wait" and self.word < 0 and self.tricks:
            self.word, self.left, self.tricks = self.rng.randint(1, self.FAKES), self.rng.uniform(0.7, 1.1), self.tricks - 1
        elif self.state == "wait" and self.word > 0:
            self.word, self.left = -1, self.rng.uniform(0.5, 1.8)
        elif self.state == "wait":
            self.state, self.word, self.left = "fire", 0, 1.5
        elif self.state == "fire":
            self.state, self.left = "show", 1.0
        else:
            self.deal()

    def extra(self):
        return [self.word, self.marks]


class Glass(Mini):
    id, name = "glass", "Cầu kính"
    desc = "Mỗi hàng chỉ có một ô kính thật, đạp nhầm ô giả là vỡ và làm lại từ đầu. Nhớ đường của người đi trước mà qua cầu!"
    goal = "Qua cầu nhiều lần nhất"
    dur, elimination, half, prize, START, HOME = 55, False, None, 1, 9.0, -8.2
    ROWS, LANES, GAP, LANE = 5, 3, 2.6, 4.0  # hàng và làn kính; khoảng cách giữa hai hàng, hai làn

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 2.6, self.START, 0, -1
        self.holes, self.crossed = [0.0] * self.ROWS * self.LANES, 0  # giây còn lại trước khi ô vỡ lành lại
        self.lay()

    def lay(self):
        """Ô thật của từng hàng; hai hàng liền nhau lệch nhiều nhất một làn để nhảy chéo tới được."""
        self.safe = [self.rng.randrange(self.LANES)]
        while len(self.safe) < self.ROWS:
            self.safe.append(self.rng.choice([k for k in range(self.LANES) if abs(k - self.safe[-1]) < 2]))

    def spot(self, row, lane):
        return (lane - (self.LANES - 1) / 2) * self.LANE, ((self.ROWS - 1) / 2 - row) * self.GAP

    def tile(self, x, z):
        """(hàng, làn) của ô kính tại (x, z), None nếu là khe hở."""
        row, lane = round((self.ROWS - 1) / 2 - z / self.GAP), round(x / self.LANE + (self.LANES - 1) / 2)
        if not (0 <= row < self.ROWS and 0 <= lane < self.LANES) or abs(x - self.spot(row, lane)[0]) > 1.7:
            return None
        return row, lane

    def floor(self, x, z):
        if abs(z) > self.ROWS * self.GAP / 2:
            return abs(z) <= 11 and abs(x) <= 8
        at = self.tile(x, z)
        return bool(at) and not self.holes[at[0] * self.LANES + at[1]]

    def home(self, b):
        b.z, b.y, b.vx, b.vy, b.vz, b.stun = self.START, 0.0, 0.0, 0.0, 0.0, 0.0

    def kill(self, b):
        self.home(b)  # rớt thì làm lại
        b.stun = 0.6

    def update(self, dt):
        self.holes = [max(0.0, h - dt) for h in self.holes]
        for _, b in self.here:
            if b.z <= self.HOME and b.ground:
                b.score, self.crossed = b.score + 1, self.crossed + 1
                self.home(b)
                if self.crossed % 3 == 0:  # ai cũng thuộc đường rồi thì đổi đường mới
                    self.lay()
            elif b.ground and abs(b.z) < self.ROWS * self.GAP / 2:
                at = self.tile(b.x, b.z)
                if at and at[1] != self.safe[at[0]]:
                    self.holes[at[0] * self.LANES + at[1]] = 5.0

    def extra(self):
        return ["".join("2" if h else "0" for h in self.holes), self.crossed // 3]


class Spicy(Mini):
    id, name, act, mutable, fixed = "spicy", "Ăn mì cay", "Ăn", False, True
    lucky = False
    desc = "Bấm Space liên tục để húp mì, càng cay ăn càng ngon: thanh cay ở vùng đỏ thì mỗi miếng được 2 điểm. Nhưng đầy thanh là phun lửa, ngồi thở và mất 6 điểm!"
    goal = "Nhiều điểm nhất"
    RED = 0.62  # từ mức này trở lên là vùng đỏ
    dur, elimination, BITE, COOL = 35, False, 0.12, 0.42

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 4.6, 1.0, 0, 1
        self.hot = [0.0] * n

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def update(self, dt):
        for i, b in self.here:
            self.hot[i] = max(0.0, self.hot[i] - self.COOL * dt)
            if b.act and not b.cool and not b.stun:
                b.score, b.act, b.cool = b.score + (2 if self.hot[i] >= self.RED else 1), 0.0, 0.07
                self.hot[i] += self.BITE * self.rng.uniform(0.5, 1.7) * self.heat ** 0.5  # miếng có miếng không có ớt
                if self.hot[i] >= 1:
                    self.hot[i], b.score, b.stun = 0.3, max(0, b.score - 6), 1.8

    def extra(self):
        return [round(h, 2) for h in self.hot]


class Tug(Mini):
    id, name, act, mutable, fixed = "tug", "Kéo co bốn phía", "Kéo", False, True
    lucky = False
    desc = "Bốn sợi dây buộc chung một nút. Bấm Space thật nhanh để kéo nút về phía mình. Ai kéo được nút tới vạch trước mặt là thắng ngay!"
    goal = "Kéo nút gần mình nhất"
    dur, elimination, SEAT, LINE, PULL = 30, False, 7.5, 4.2, 0.42

    def setup(self):
        n = len(self.bodies)
        self.dirs = [(math.sin(2 * math.pi * k / n + math.pi / 4), math.cos(2 * math.pi * k / n + math.pi / 4)) for k in range(n)]
        for b, (dx, dz) in zip(self.bodies, self.dirs):
            b.x, b.z, b.fx, b.fz = dx * self.SEAT, dz * self.SEAT, -dx, -dz
        self.knot, self.vel = [0.0, 0.0], [0.0, 0.0]

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def update(self, dt):
        for i, b in self.here:
            if b.act and not b.cool and not b.stun:
                b.act, b.cool = 0.0, 0.06
                pull = self.PULL * self.rng.uniform(0.7, 1.3)  # dây chùng dây căng, mỗi cú kéo mạnh yếu khác nhau
                self.vel[0] += self.dirs[i][0] * pull
                self.vel[1] += self.dirs[i][1] * pull
        drag = math.exp(-3.2 * dt)
        for k in (0, 1):
            self.vel[k] *= drag
            self.knot[k] += self.vel[k] * dt
        for i, b in self.here:
            b.score = round(10 * (self.knot[0] * self.dirs[i][0] + self.knot[1] * self.dirs[i][1]))
            if b.score >= 10 * self.LINE and self.t > 0:
                self.t = self.dur  # nút qua vạch: thắng ngay
        if math.hypot(*self.knot) > 2 * self.LINE:
            self.knot = [k * 0.98 for k in self.knot]

    def extra(self):
        return [round(self.knot[0], 2), round(self.knot[1], 2)]


class Lights(Mini):
    id, name = "lights", "Đèn pha nhà tù"
    desc = "Trời tối, đèn pha rọi khắp sân. Đứng trong vùng sáng quá lâu là bị bắt, mất một mạng. Hết 2 mạng là bị loại!"
    dur, dash, CATCH = 50, True, 0.4

    def setup(self):
        self.beams = []  # [x, z, bán kính, pha chuyển động, tốc độ]
        self.calm = [0.0] * len(self.bodies)
        self.seen = [0.0] * len(self.bodies)
        for b in self.bodies:
            b.score = 2
        for _ in range(3):
            self.add_beam()

    def add_beam(self):
        rng = self.rng
        self.beams.append([0.0, 0.0, rng.uniform(2.5, 3.3), rng.uniform(0, 6.28), rng.uniform(0.45, 0.75), rng.uniform(0.5, 0.9)])

    def update(self, dt):
        h = self.half - 1.5
        if self.t > 0 and len(self.beams) < 3 + int(self.t / 8):  # càng về sau càng nhiều đèn
            self.add_beam()
        for k in self.beams:
            k[3] += dt * k[4] * self.heat ** 0.5
            k[0], k[1] = math.sin(k[3] * 1.3 + k[5] * 4) * h, math.sin(k[3] * k[5] * 2.1) * h
        for i, b in self.here:
            self.calm[i] = max(0.0, self.calm[i] - dt)
            lit = b.alive and not self.calm[i] and any(math.hypot(b.x - x, b.z - z) < r for x, z, r, *_ in self.beams)
            self.seen[i] = self.seen[i] + dt if lit else max(0.0, self.seen[i] - dt * 2)
            if self.seen[i] >= self.CATCH and self.t > 0 and self.lose_life(b):
                self.seen[i], self.calm[i], b.stun = 0.0, 2.2, 0.6

    def places(self):
        key = [(b.died, b.score) for b in self.bodies]  # sống lâu hơn xếp trên; cùng sống tới cuối thì ai còn nhiều mạng hơn xếp trên
        return [sum(o > k for o in key) for k in key]

    def extra(self):
        return [[round(x, 2), round(z, 2), round(r, 2)] for x, z, r, *_ in self.beams] + [[round(s / self.CATCH, 2) for s in self.seen]]


class Keys(Mini):
    """Khung chung của các trò bấm phím: đứng một hàng, mỗi lần nhấn phím hướng là một lần tap."""
    act, mutable, fixed, taps, lucky = "", False, True, True, False
    elimination, half = False, 9.5
    DIRS = "udlr"

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 3.8, 1.5, 0, 1
        self.streak, self.said = [0] * n, [[0, 0] for _ in range(n)]  # chuỗi đúng liên tiếp; [số lần chấm, điểm chấm cuối] để máy khách biết có cú mới
        self.begin()

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def judge(self, i, grade, gain=0):
        """grade: 3 tuyệt đỉnh, 2 đẹp, 1 tạm, 0 trượt."""
        b = self.bodies[i]
        self.said[i] = [self.said[i][0] + 1, grade]
        self.streak[i] = self.streak[i] + 1 if grade > 1 else 0
        b.score = max(0, b.score + gain)
        if grade:
            b.vy = 3.0 + grade
        else:
            b.stun = 0.4

    def tap(self, i, key):
        if self.t >= 0 and not self.done and self.bodies[i].alive and key in self.DIRS:
            self.bodies[i].fx, self.bodies[i].fz = {"u": (0, -1), "d": (0, 1), "l": (-1, 0), "r": (1, 0)}[key]  # quay người theo phím cho ra dáng nhảy
            self.press(i, key)


class Dance(Keys):
    id, name, act = "dance", "Vũ điệu phím", "Chốt nhịp"
    desc = "Bấm đúng dãy mũi tên, rồi bấm Space đúng lúc bóng lăn vào vạch vàng. Mũi tên đỏ thì bấm NGƯỢC lại. Bấm sai một phím là làm lại từ đầu dãy!"
    dur, GOAL = 48, 0.84  # vạch vàng nằm ở phần này của thanh nhịp
    BACK = {"u": "d", "d": "u", "l": "r", "r": "l"}

    def begin(self):
        self.bar, self.spot, self.over = 0, [0] * len(self.bodies), [False] * len(self.bodies)
        self.deal()

    def deal(self):
        n = min(9, 4 + self.bar // 2 + round(self.level))
        red = 0 if self.bar < 2 else 0.15 + 0.15 * self.level
        self.seq = "".join(c.upper() if self.rng.random() < red else c for c in self.rng.choices(self.DIRS, k=n))  # chữ hoa: mũi tên đỏ
        self.span = max(2.9, 4.4 - self.bar * 0.1 - 0.3 * self.level) + 0.12 * max(0, n - 6)
        self.at, self.bar = 0.0, self.bar + 1
        self.spot, self.over = [0] * len(self.bodies), [False] * len(self.bodies)

    def want(self, i):
        c = self.seq[self.spot[i]]
        return self.BACK[c.lower()] if c.isupper() else c

    def press(self, i, key):
        if not self.over[i] and self.spot[i] < len(self.seq):
            self.spot[i] = self.spot[i] + 1 if key == self.want(i) else 0

    def update(self, dt):
        self.at += dt
        for i, b in self.here:
            if b.act and not self.over[i]:
                off, n = abs(self.at - self.GOAL * self.span), len(self.seq)
                grade = 0 if self.spot[i] < n else 3 if off < 0.09 else 2 if off < 0.2 else 1 if off < 0.36 else 0
                self.over[i] = True
                self.judge(i, grade, (0, n // 2, n, 2 * n)[grade] + min(5, self.streak[i]) * (grade > 1))
            b.act = 0.0
        if self.at >= self.span:
            for i, _ in self.here:
                if not self.over[i]:
                    self.judge(i, 0)
            self.deal()

    def extra(self):
        return [self.seq, round(self.at / self.span, 3), self.GOAL, self.spot, self.over, self.said, self.streak, round(self.span, 2)]


class Beat(Keys):
    id, name = "beat", "Mưa phím"
    desc = "Phím trôi theo nhịp từ phải sang trái. Phím nào chạm vòng tròn thì bấm đúng phím đó. Đúng liên tiếp thì điểm nhân lên. Gặp đầu lâu thì ĐỪNG bấm gì!"
    dur, WINDOW = 42, 0.24

    def begin(self):
        self.notes, self.next = [], 1.2  # phím: [id, hướng, còn bao nhiêu giây tới vòng, những ai đã xử lý]
        self.lead = 2.3 - 0.4 * self.level

    def press(self, i, key):
        near = [k for k in self.notes if abs(k[2]) < self.WINDOW and i not in k[3]]
        bad = next((k for k in near if k[1] == "x" and abs(k[2]) < 0.16), None)
        note = min((k for k in near if k[1] == key), key=lambda k: abs(k[2]), default=None)
        if note:
            off = abs(note[2])
            note[3].add(i)
            grade = 3 if off < 0.08 else 2 if off < 0.16 else 1
            self.judge(i, grade, grade + min(4, self.streak[i] // 5))
        elif bad:
            bad[3].add(i)
            self.judge(i, 0, -4)
        else:
            self.judge(i, 0, -1)  # bấm bừa thì mất điểm, để không ai đập loạn cả bốn phím

    def update(self, dt):
        self.next -= dt
        if self.next <= 0 and self.t < self.dur - self.lead - 0.4:
            self.uid += 1
            gap = max(0.27, 0.62 / self.heat ** 0.9)
            self.notes.append([self.uid, "x" if self.t > 8 and self.rng.random() < 0.12 else self.rng.choice(self.DIRS), self.lead + self.next, set()])
            self.next += gap * self.rng.choice((1, 1, 1, 0.5, 2) if self.t > 15 else (1, 1, 1, 2))
        for k in self.notes:
            k[2] -= dt
            if k[2] <= -self.WINDOW:
                for i, _ in self.here:
                    if i not in k[3] and k[1] != "x":
                        self.judge(i, 0)
                        self.bodies[i].stun = 0.0
        self.notes = [k for k in self.notes if k[2] > -self.WINDOW]

    def extra(self):
        return [[[k[0], k[1], round(k[2], 3), sorted(k[3])] for k in self.notes], self.lead, self.said, self.streak]


class Echo(Keys):
    id, name = "echo", "Nhại điệu nhảy"
    desc = "Nhìn kỹ dãy mũi tên hiện ra từng cái một, rồi bấm lại đúng thứ tự theo trí nhớ. Sai một phím là nghỉ lượt đó. Dãy càng lúc càng dài!"
    dur = 60

    def begin(self):
        self.round = 0
        self.deal()

    def deal(self):
        n = len(self.bodies)
        self.seq = "".join(self.rng.choices(self.DIRS, k=min(10, 3 + self.round + round(self.level))))
        self.pace = max(0.42, 0.8 - 0.05 * self.round - 0.1 * self.level)  # mỗi mũi tên hiện bao lâu
        self.state, self.left, self.round = "show", 0.7 + self.pace * len(self.seq), self.round + 1
        self.spot, self.marks = [0] * n, [0] * n  # marks: 1 bấm xong, -1 đã sai

    def press(self, i, key):
        if self.state != "play" or self.marks[i]:
            return
        if key != self.seq[self.spot[i]]:
            self.marks[i] = -1
            return self.judge(i, 0)
        self.spot[i] += 1
        self.bodies[i].score += 1
        if self.spot[i] == len(self.seq):
            first = 1 not in self.marks
            self.marks[i] = 1
            self.judge(i, 3 if first else 2, 4 if first else 2)

    def update(self, dt):
        self.left -= dt
        if self.state == "play" and all(self.marks[i] for i, _ in self.here):
            self.left = min(self.left, 0.0)
        if self.left > 0:
            return
        if self.state == "show":
            self.state, self.left = "play", 2.2 + 0.6 * len(self.seq)
        elif self.state == "play":
            self.state, self.left = "open", 1.6
        else:
            self.deal()

    def extra(self):
        k, on = -1, ""
        if self.state == "show":
            past = self.pace * len(self.seq) - self.left
            k = int(past / self.pace) if past >= 0 else -1
            on = self.seq[k] if 0 <= k < len(self.seq) and past % self.pace < self.pace * 0.78 else ""
        # lúc phải nhớ thì không gửi đáp án cho máy khách
        return [self.state, len(self.seq), k, on, self.spot, self.marks, self.seq if self.state == "open" else "", round(max(0, self.left), 2), self.said, self.streak]


class Recall(Colors):
    id, name = "recall", "Sàn trí nhớ"
    desc = "Nhớ kỹ màu của từng ô. Sàn tắt đèn rồi mới gọi màu: chạy về ô từng có màu đó theo trí nhớ. Hết giờ, ô sai màu rơi hết!"
    N, SIZE = 4, 5.2

    def deal(self):
        super().deal()
        self.rise = [False] * self.N ** 2
        self.look = max(1.7, 3.6 - 0.2 * self.round - 0.5 * self.level)  # còn được nhìn màu bao lâu
        self.left = max(2.1, 3.9 - 0.2 * self.round)

    def update(self, dt):
        if self.look > 0:
            self.look -= dt
        else:
            super().update(dt)

    def extra(self):
        cells, target, drop, left, rise = super().extra()
        if self.look > 0:
            return [cells, -1, 0, round(self.look, 1), rise]
        return [cells if self.drop else "4" * len(cells), target, drop, left, rise]


class Pairs(Mini):
    id, name, act, dash = "pairs", "Lật thẻ tìm cặp", "Lật", True
    desc = "Đứng lên thẻ rồi bấm Space để lật. Lật trúng hai hình giống nhau được 3 điểm, sai thì thẻ úp lại. Nhớ cả thẻ người khác vừa lật! Trúng thẻ ma là bị hù mất 1 điểm."
    dur, elimination, half, prize = 55, False, 10.5, 2
    COLS, ROWS, GAP, KINDS = 6, 4, 3.1, 11

    def setup(self):
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (len(self.bodies) - 1) / 2) * 4, 8.4, 0, -1
        self.deal()

    def deal(self):
        self.cards = [k for k in range(self.KINDS) for _ in (0, 1)] + [self.KINDS] * 2  # số cuối là thẻ ma
        self.rng.shuffle(self.cards)
        self.open, self.gone = {}, set()  # thẻ đang ngửa: [ai lật, còn bao lâu thì úp, None là chờ thẻ thứ hai]

    def spot(self, k):
        return (k % self.COLS - (self.COLS - 1) / 2) * self.GAP, (k // self.COLS - (self.ROWS - 1) / 2) * self.GAP

    def under(self, b):
        c, r = round(b.x / self.GAP + (self.COLS - 1) / 2), round(b.z / self.GAP + (self.ROWS - 1) / 2)
        return r * self.COLS + c if 0 <= c < self.COLS and 0 <= r < self.ROWS else None

    def update(self, dt):
        for k, card in list(self.open.items()):
            if card[1] is not None:
                card[1] -= dt
                if card[1] <= 0:
                    del self.open[k]
        for i, b in self.here:
            k = self.under(b)
            if not b.act or b.stun or b.cool > 0.9 or k is None or k in self.open or k in self.gone:
                continue
            b.act = 0.0
            if any(c[0] == i and c[1] is not None for c in self.open.values()):
                continue  # hai thẻ vừa lật sai còn chưa úp lại
            mine = next((j for j, c in self.open.items() if c[0] == i), None)
            self.open[k] = [i, None]
            if self.cards[k] == self.KINDS:
                self.open[k][1], b.score = 1.0, max(0, b.score - 1)
                self.fling(b, self.rng.uniform(-1, 1), 1, 9)
                if mine is not None:
                    self.open[mine][1] = 1.0
            elif mine is None:
                continue
            elif self.cards[mine] == self.cards[k]:
                b.score, b.vy = b.score + 3, 6.0
                del self.open[k], self.open[mine]
                self.gone |= {k, mine}
                if len(self.gone) == 2 * self.KINDS:
                    self.deal()
            else:
                self.open[k][1] = self.open[mine][1] = 0.9

    def extra(self):
        # thẻ úp là -1, thẻ đã ăn là -2; không gửi hình của thẻ còn úp
        return [[-2 if k in self.gone else self.cards[k] if k in self.open else -1 for k in range(len(self.cards))], [self.open[k][0] if k in self.open else -1 for k in range(len(self.cards))]]


class Ghosts(Mini):
    id, name, act = "ghosts", "Đếm ma", "Lao"
    desc = "Đếm xem có bao nhiêu CON MA bay ngang, đừng đếm nhầm dơi. Ma bay hết thì chạy vào ô có con số đúng: được 3 điểm, sai thì bị ma hất văng!"
    dur, elimination, half, prize = 58, False, 10.0, 2
    SPOTS, R = (-7.2, -2.4, 2.4, 7.2), 2.1

    def setup(self):
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (len(self.bodies) - 1) / 2) * 3, 6.5, 0, -1
        self.round = 0
        self.deal()

    def deal(self):
        self.round += 1
        self.count = self.rng.randint(2 + self.round, 5 + 2 * self.round)
        fake = self.rng.randint(1, 2 + self.round)
        span = 3.0 + 0.3 * self.round
        kinds = [1] * self.count + [0] * fake
        self.rng.shuffle(kinds)
        pace = 6.5 + 0.9 * self.round + 2 * self.level
        self.queue = sorted([self.rng.uniform(0.3, span), k] for k in kinds)  # [bao giờ bay ra, 1 là ma, 0 là dơi]
        self.pace, self.flock, self.clock = pace, [], 0.0
        low = max(1, self.count - self.rng.randint(0, 3))
        self.options, self.state, self.left = [low + k for k in range(4)], "fly", 0.0
        self.rng.shuffle(self.options)

    def update(self, dt):
        self.clock += dt
        if self.state == "fly":
            while self.queue and self.queue[0][0] <= self.clock:
                _, kind = self.queue.pop(0)
                self.uid += 1
                side = self.rng.choice((-1, 1))
                self.flock.append([self.uid, -15.0 * side, self.rng.uniform(0.5, 2.6), self.rng.uniform(-3, 2.5), kind, side * self.pace * self.rng.uniform(0.8, 1.3)])
            for g in self.flock:
                g[1] += g[5] * dt
            self.flock = [g for g in self.flock if abs(g[1]) < 15.5]
            if not self.queue and not self.flock:
                self.state, self.left = "pick", max(2.4, 4.0 - 0.2 * self.round)
            return
        self.left -= dt
        if self.left > 0:
            return
        if self.state == "pick":
            self.state, self.left = "open", 1.8
            for _, b in self.here:
                k = next((k for k, x in enumerate(self.SPOTS) if math.hypot(b.x - x, b.z - 3.5) < self.R), None)
                if k is not None and self.options[k] == self.count:
                    b.score += 3
                elif k is not None:
                    self.fling(b, b.x - self.SPOTS[k] + self.rng.uniform(-0.3, 0.3), 1, 13)
        else:
            self.deal()

    def extra(self):
        shown = self.state != "fly"
        return [self.state, [[g[0], round(g[1], 2), round(g[2], 2), round(g[3], 2), g[4], int(g[5] > 0)] for g in self.flock], self.options if shown else [], self.count if self.state == "open" else -1, round(max(0, self.left), 1)]


class Cook(Mini):
    id, name, act, dash = "cook", "Bếp ma náo loạn", "Lấy đồ / bưng nồi", True
    desc = "Tới thùng bấm Space lấy đúng nguyên liệu món của mình, mang về vạc cùng màu. Đủ đồ thì canh kim vào vạch xanh rồi bấm Space bưng ra. Để lâu là nổ vạc! Bưng trộm vạc nhà khác cũng được, lao trúng ai đang cầm đồ là rơi đồ."
    dur, elimination, prize, HOME, R = 60, False, 2, 8.6, 2.1
    KINDS, RAW, DONE, BURN = 6, 2.0, 3.4, 4.6  # số loại nguyên liệu; giây trên bếp: còn sống tới RAW, vừa chín tới DONE, hơi cháy tới BURN rồi nổ

    def setup(self):
        n = len(self.bodies)
        self.homes, self.crates = _sym(self.HOME, self.HOME)[:n], [(3.6 * math.cos(k * math.tau / self.KINDS), 3.6 * math.sin(k * math.tau / self.KINDS)) for k in range(self.KINDS)]
        self.need, self.hands, self.fire, self.said, self.made = [[] for _ in range(n)], [-1] * n, [-1.0] * n, [[0, 0] for _ in range(n)], [0] * n
        for i, (b, (x, z)) in enumerate(zip(self.bodies, self.homes)):
            b.x, b.z, b.fx, b.fz = x * 0.85, z * 0.85, -x, -z
            self.order(i)

    def order(self, i):
        self.need[i], self.fire[i] = self.rng.sample(range(self.KINDS), min(4, 2 + (self.made[i] + 1) // 2 + (self.level > 0.6))), -1.0
        self.made[i] += 1

    def fling(self, b, dx, dz, power):
        super().fling(b, dx, dz, power)
        self.hands[self.bodies.index(b)] = -1

    def touch(self, a, b):
        for hitter, prey in ((a, b), (b, a)):
            if hitter.cool > 0.8 and not prey.stun and self.hands[self.bodies.index(prey)] >= 0:  # cool còn cao nghĩa là vừa lao
                self.fling(prey, prey.x - hitter.x, prey.z - hitter.z, 9)

    def say(self, i, grade):
        """grade: 0 nổ vạc, 1 còn sống, 2 hơi cháy, 3 vừa chín, 4 bỏ nhầm đồ, 5 bưng trộm."""
        self.said[i] = [self.said[i][0] + 1, grade]

    def update(self, dt):
        for i, _ in self.here:
            if self.fire[i] >= 0:
                self.fire[i] += dt * self.heat ** 0.5
                if self.fire[i] >= self.BURN:
                    self.order(i)
                    self.say(i, 0)
                    for _, b in self.here:
                        dx, dz = b.x - self.homes[i][0], b.z - self.homes[i][1]
                        if math.hypot(dx, dz) < 3:
                            self.fling(b, dx, dz, 11)
        for i, b in self.here:
            if b.stun:
                continue
            home = next((j for j, h in enumerate(self.homes) if math.hypot(b.x - h[0], b.z - h[1]) < self.R and self.bodies[j].alive), None)
            if home == i and self.hands[i] >= 0 and self.fire[i] < 0:
                kind, self.hands[i] = self.hands[i], -1
                if kind in self.need[i]:
                    self.need[i].remove(kind)
                    if not self.need[i]:
                        self.fire[i] = 0.0
                else:
                    self.say(i, 4)
                    self.fling(b, -b.x, -b.z, 7)
                b.act = 0.0
            elif b.act and home is not None and self.fire[home] >= 0 and (home == i or self.fire[home] >= self.RAW):  # vạc nhà khác phải chín mới trộm được
                at, b.act = self.fire[home], 0.0
                grade = 1 if at < self.RAW else 3 if at < self.DONE else 2
                b.score += (0, 1, 2, 4)[grade]
                b.vy = 5.0
                self.order(home)
                self.say(i, grade if home == i else 5)
            elif b.act:
                kind = next((k for k, (x, z) in enumerate(self.crates) if math.hypot(b.x - x, b.z - z) < 1.7), None)
                if kind is not None:
                    self.hands[i], b.act = kind, 0.0

    def extra(self):
        return [self.need, self.hands, [round(f, 2) for f in self.fire], self.said]


MINIGAMES = [Crumble, Sumo, Coins, Sweeper, HotBomb, Paint, Meteors, Hill, Crown, Bulls, Storm, Pinball, RedLight,
             Snowball, Colors, Walls, Goals, Balloon, Moles, Chicks, Simon,
             Chop, Shells, Dizzy, Snowroll, Gifts, Toilet,
             Lava, Draw, Glass, Spicy, Tug, Lights,
             Dance, Beat, Echo, Recall, Pairs, Ghosts, Cook]
