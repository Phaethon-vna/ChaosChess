"""Mini game riêng của bàn Trung Cổ, không trò nào trùng với ba đảo. Thêm trò mới: kế thừa Mini, thêm vào CASTLE_GAMES,
rồi thêm máy chơi mẫu trong bots.py, cảnh và phần vẽ cùng id trong client.js."""
import math

from minigames import Mini, _sym


class Dragon(Mini):
    id, name, act = "dragon", "Hang rồng", "Lao"
    desc = "Đứng trong vòng vàng là nhặt được vàng, càng gần rồng càng nhanh. Vàng chỉ thành của bạn khi ra khỏi vòng. Rồng mở mắt là sắp phun lửa: ai còn trong vòng mất sạch vàng đang ôm. Có lúc nó chỉ dọa!"
    goal = "Cất được nhiều vàng nhất"
    dur, elimination, prize, R, CORE = 50, False, 6, 5.6, 2.6
    WARN, BURNING = 0.95, 0.8

    def setup(self):
        self.state, self.left, self.real = "sleep", 4.0, True
        self.purse, self.told = [0.0] * len(self.bodies), [[0, 0] for _ in self.bodies]  # vàng đang ôm; [số lần cất hoặc mất, số vàng]
        for b, (x, z) in zip(self.bodies, _sym(8.5, 8.5)):
            b.x, b.z, b.fx, b.fz = x, z, -x, -z

    def touch(self, a, b):
        for hitter, prey in ((a, b), (b, a)):
            if hitter.cool > 0.8 and not prey.stun:  # vừa lao trúng: xô người kia văng đi
                self.fling(prey, prey.x - hitter.x, prey.z - hitter.z, 11)

    def tell(self, i, n):
        self.told[i] = [self.told[i][0] + 1, n]

    def update(self, dt):
        self.left -= dt
        if self.left <= 0:
            if self.state == "sleep":
                self.state, self.left, self.real = "stir", self.WARN / self.heat ** 0.3, self.rng.random() < 0.7
            elif self.state == "stir" and self.real:
                self.state, self.left = "fire", self.BURNING
            else:
                self.state, self.left = "sleep", self.rng.uniform(1.6, 6) / self.heat ** 0.6
        for i, b in self.here:
            d = math.hypot(b.x, b.z)
            if d < self.R:
                if self.state == "fire":
                    if self.purse[i] >= 1:
                        self.tell(i, -int(self.purse[i]))
                    self.purse[i] = 0.0
                    if not b.stun:
                        self.fling(b, b.x, b.z, 16)
                elif not b.stun:
                    self.purse[i] += dt * (4 if d < self.CORE + self.radius else 2)
            elif self.purse[i]:
                n, self.purse[i] = int(self.purse[i]), 0.0
                if n:
                    b.score += n
                    self.tell(i, n)

    def extra(self):
        return [self.state, [int(p) for p in self.purse], self.told]


class Maze(Mini):
    id, name, act = "maze", "Mê cung Hampton Court", "Lao"
    desc = "Mê cung hàng rào của cung điện Hampton Court, ai vào cũng lạc. Chạy tới bông hồng vàng trước người khác thì được 1 điểm, rồi hoa mọc ở chỗ khác."
    goal = "Hái nhiều hoa hồng nhất"
    dur, elimination, half, prize, CELLS, S = 55, False, 11.2, 1, 7, 3.2

    def setup(self):
        n, rng = self.CELLS, self.rng
        self.open = {(c, d) for c in range(n * n) for d in (1, n) if self.beside(c, d) is not None and rng.random() < 0.22}  # vài lối thông thêm để không ai bị chặn đường cụt
        seen, trail = {0}, [0]
        while trail:  # đào mê cung: ô nào cũng tới được
            free = [(c, d) for d in (1, -1, n, -n) if (c := self.beside(trail[-1], d)) is not None and c not in seen]
            if not free:
                trail.pop()
                continue
            c, d = rng.choice(free)
            self.open.add((trail[-1], d) if d > 0 else (c, -d))
            seen.add(c)
            trail.append(c)
        half, thin = self.S / 2 + 0.2, 0.2
        self.blocks = []
        for c in range(n * n):
            x, z = self.spot(c)
            if c % n < n - 1 and (c, 1) not in self.open:
                self.blocks.append((x + self.S / 2, z, thin, half, 0, 2.6))
            if c // n < n - 1 and (c, n) not in self.open:
                self.blocks.append((x, z + self.S / 2, half, thin, 0, 2.6))
        for b, c in zip(self.bodies, (n * n - 1, n - 1, n * n - n, 0)):
            b.x, b.z = self.spot(c)
            b.fx, b.fz = -b.x, -b.z
        self.rose, self.picked = n * n // 2, 0

    def beside(self, c, d):
        """Ô kề bên ô c theo bước d: 1, -1 sang ngang, CELLS, -CELLS lên xuống; None nếu ra ngoài."""
        n = self.CELLS
        ok = 0 <= c % n + d < n if abs(d) == 1 else 0 <= c + d < n * n
        return c + d if ok else None

    def spot(self, c):
        n = self.CELLS
        return (c % n - (n - 1) / 2) * self.S, (c // n - (n - 1) / 2) * self.S

    def cell(self, x, z):
        n = self.CELLS
        k = lambda v: min(n - 1, max(0, round(v / self.S + (n - 1) / 2)))
        return k(z) * n + k(x)

    def far(self, c):
        """Số bước từ ô c tới mọi ô."""
        n, steps, line = self.CELLS, {c: 0}, [c]
        for a in line:
            for d in (1, -1, n, -n):
                b = self.beside(a, d)
                if b is not None and b not in steps and ((a, d) if d > 0 else (b, -d)) in self.open:
                    steps[b] = steps[a] + 1
                    line.append(b)
        return steps

    def update(self, dt):
        x, z = self.spot(self.rose)
        got = [(math.hypot(b.x - x, b.z - z), i, b) for i, b in self.here if not b.stun and math.hypot(b.x - x, b.z - z) < 0.6 + self.radius]
        if got:
            min(got)[2].score += 1
            self.picked += 1
            ways = [self.far(self.cell(b.x, b.z)) for _, b in self.here]
            gap = lambda c: max(w[c] for w in ways) - min(w[c] for w in ways) - 0.3 * min(w[c] for w in ways)  # hoa mới mọc chỗ ai cũng xa gần như nhau
            spots = sorted((c for c in range(self.CELLS ** 2) if min(w[c] for w in ways) > 3), key=gap)
            self.rose = self.rng.choice(spots[:5] or [c for c in range(self.CELLS ** 2) if c != self.rose])

    def extra(self):
        n = self.CELLS
        return ["".join(str(((c, 1) in self.open) + 2 * ((c, n) in self.open)) for c in range(n * n)), *(round(v, 2) for v in self.spot(self.rose)), self.picked]


class Tarts(Mini):
    id, name, act = "tarts", "Trộm bánh của Nữ hoàng", "Lao"
    desc = "Nhặt bánh nướng rơi khắp sân, bánh vàng được 3 điểm. Đừng để lính gác thấy: lọt vào vệt đèn của họ là bị ném về góc và rơi mất 2 bánh!"
    goal = "Nhiều bánh nhất"
    dur, elimination, prize, SIGHT, CONE = 50, False, 3, 5.4, 0.5

    def setup(self):
        self.corners = _sym(9.8, 9.8)
        for b, (x, z) in zip(self.bodies, self.corners):
            b.x, b.z, b.fx, b.fz, b.safe = x, z, -x, -z, 2.0
        self.tarts, self.next, self.caught = [], 0.0, [0] * len(self.bodies)
        self.guards = [[0.0, 0.0, k * 2.1, 5.0 * math.cos(k * 2.1), 5.0 * math.sin(k * 2.1)] for k in range(3)]  # chỗ đứng, hướng nhìn, chỗ đang đi tới
        for _ in range(8):
            self.bake()

    def bake(self):
        self.uid += 1
        self.tarts.append([self.uid, self.rng.uniform(-9, 9), self.rng.uniform(-9, 9), int(self.rng.random() < 0.15)])

    def sees(self, g, x, z):
        dx, dz = x - g[0], z - g[1]
        turn = (math.atan2(dz, dx) - g[2] + math.pi) % (2 * math.pi) - math.pi
        return math.hypot(dx, dz) < self.SIGHT and abs(turn) < self.CONE

    def update(self, dt):
        self.next -= dt
        if self.next <= 0 and len(self.tarts) < 10:
            self.next = 0.9 / self.heat
            self.bake()
        for g in self.guards:
            dx, dz = g[3] - g[0], g[4] - g[1]
            if math.hypot(dx, dz) < 0.5:
                g[3], g[4] = self.rng.uniform(-8, 8), self.rng.uniform(-8, 8)
                continue
            turn = (math.atan2(dz, dx) - g[2] + math.pi) % (2 * math.pi) - math.pi
            g[2] += max(-2.2 * dt, min(2.2 * dt, turn))
            if abs(turn) < 0.6:  # quay mặt xong mới bước
                step = 2.4 * self.heat ** 0.6 * dt / math.hypot(dx, dz)
                g[0], g[1] = g[0] + dx * step, g[1] + dz * step
        for i, b in self.here:
            if b.stun:
                continue
            for t in [t for t in self.tarts if math.hypot(b.x - t[1], b.z - t[2]) < 0.5 + self.radius]:
                self.tarts.remove(t)
                b.score += 3 if t[3] else 1
            if not b.safe and any(self.sees(g, b.x, b.z) for g in self.guards):
                self.caught[i] += 1
                if b.shield:
                    b.shield, b.safe = False, 1.5
                    continue
                b.score = max(0, b.score - 2)
                b.x, b.z = max(self.corners, key=lambda c: min(math.hypot(c[0] - g[0], c[1] - g[1]) for g in self.guards))
                b.vx = b.vz = 0.0
                b.stun, b.safe = 0.9, 2.4

    def extra(self):
        return [[[t[0], round(t[1], 2), round(t[2], 2), t[3]] for t in self.tarts], [[round(g[0], 2), round(g[1], 2), round(g[2], 2)] for g in self.guards], self.caught]


class Volley(Mini):
    id, name, act = "volley", "Mưa tên Agincourt", "Lao"
    desc = "Năm 1415, tên bay rợp trời. Xem mũi tên đỏ báo hướng bắn rồi núp sau ụ gỗ, phía khuất tên. Mỗi người 3 mạng, ụ gỗ vỡ dần, chỗ núp chật dần!"
    dur, half, SIZE, SHADOW, LIVES = 55, 10.0, 1.1, 4.4, 3
    DIRS = [(1, 0), (-1, 0), (0, 1), (0, -1)]
    lucky = False

    def setup(self):
        self.state, self.left, self.dir, self.round = "calm", 1.5, 0, 0
        self.spots = _sym(4.6, 4.6) + [(0, 0)]
        self.raise_shields()
        for b in self.bodies:
            b.score = 0 if b.ghost else self.LIVES

    def raise_shields(self):
        self.blocks = [(x, z, self.SIZE, self.SIZE, 0, 2.6) for x, z in self.spots]

    def covered(self, x, z):
        """Chỗ này có ụ gỗ nào che khỏi loạt tên đang tới không."""
        dx, dz = self.DIRS[self.dir]
        for bx, bz in self.spots:
            along, side = (x - bx) * dx + (z - bz) * dz, abs((x - bx) * dz - (z - bz) * dx)
            if 0 < along < self.SHADOW and side < self.SIZE + 0.35:
                return True
        return False

    def update(self, dt):
        self.left -= dt
        if self.left > 0:
            return
        if self.state == "calm":
            self.state, self.left, self.dir = "aim", max(1.1, 2.7 / self.heat), self.rng.randrange(4)
        elif self.state == "aim":
            self.state, self.left, self.round = "rain", 0.7, self.round + 1
            dx, dz = self.DIRS[self.dir]
            for b in self.alive:
                if not self.covered(b.x, b.z) and self.lose_life(b) and b.alive:
                    self.fling(b, dx, dz, 9)
                    b.safe = 1.0
            if self.round % 2 == 0 and len(self.spots) > 1:
                self.spots.pop(self.rng.randrange(len(self.spots)))
                self.raise_shields()
        else:
            self.state, self.left = "calm", 0.9

    def places(self):
        """Ai trụ lâu hơn thì hơn; cùng trụ tới hết giờ thì so số mạng còn lại."""
        key = [(b.died, b.score) for b in self.bodies]
        return [sum(o > k for o in key) for k in key]

    def extra(self):
        return [self.state, self.dir, [list(s) for s in self.spots], self.round]


class Plague(Mini):
    id, name, act = "plague", "Dịch hạch", "Lao"
    desc = "Một người nhiễm bệnh, chạm ai là lây người đó. Còn khỏe thì mỗi giây 1 điểm, người bệnh lây được một người thì 4 điểm. Ai cũng bệnh hoặc hết giờ thì chữa khỏi, đổi người bệnh khác."
    goal = "Nhiều điểm nhất"
    dur, elimination, prize, SPAN = 56, False, 5, 13.0

    def setup(self):
        n = len(self.bodies)
        self.sick, self.turns, self.well, self.given, self.state, self.left = [False] * n, [0] * n, [0.0] * n, [0] * n, "rest", 1.0
        self.gift = [0] * n

    def touch(self, a, b):
        i, j = self.bodies.index(a), self.bodies.index(b)
        if self.state != "run" or self.sick[i] == self.sick[j]:
            return
        giver, prey = (i, j) if self.sick[i] else (j, i)
        victim = self.bodies[prey]
        if victim.safe or self.bodies[giver].stun:
            return
        if victim.shield:
            victim.shield, victim.safe = False, 1.5
            return
        self.sick[prey] = True
        self.given[giver] += 1
        victim.stun = 0.6

    def update(self, dt):
        self.left -= dt
        here = [i for i, _ in self.here]
        if self.state == "run":
            for i in here:
                self.well[i] += dt * (not self.sick[i])
            if self.left <= 0 or all(self.sick[i] for i in here):
                self.state, self.left, self.sick = "rest", 1.6, [False] * len(self.bodies)
        elif self.left <= 0:
            least = min(self.turns[i] for i in here)
            zero = self.rng.choice([i for i in here if self.turns[i] == least])  # ai cũng phải làm người bệnh, không ai hai lần liền
            self.turns[zero] += 1
            self.sick[zero], self.state, self.left = True, "run", self.SPAN
        for i, b in self.here:
            b.fast = 1.13 if self.sick[i] else 1.0
            b.score = int(self.well[i]) + 4 * self.given[i] + self.gift[i]

    def bonus(self, i, n):
        self.gift[i] += n

    def extra(self):
        return [self.state, [int(s) for s in self.sick], max(0, math.ceil(self.left))]


class Archery(Mini):
    id, name, act = "archery", "Hội bắn cung Sherwood", "Bắn"
    desc = "Chạy trái phải, bấm Space để bắn thẳng lên. Bia gần 1 điểm, bia giữa 2, bia xa 4, quả táo vàng 6. Bắn trúng ông Sheriff thì mất 3 điểm!"
    dur, elimination, lucky, LINE, FLY = 40, False, False, 8.6, 24.0
    ROWS = {"near": (1.5, 1, 1.15), "mid": (-3.2, 2, 1.0), "far": (-7.8, 4, 0.85)}  # loại bia: (z, điểm, nửa bề ngang)
    KINDS = {"apple": (6, 0.6), "sheriff": (-3, 0.95)}

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 4.6, self.LINE, 0, -1
        self.marks, self.arrows, self.hits, self.wait_for = [], [], [[0, 0] for _ in range(n)], dict.fromkeys(self.ROWS, 0.0)
        for kind in self.ROWS:
            for x in (-6, 0, 6):
                self.stand(kind, x + self.rng.uniform(-1.5, 1.5))

    def stand(self, row, x=None):
        z, points, wide = self.ROWS[row]
        k = {"near": 0, "mid": 1, "far": 2}[row]
        way = 1 if k % 2 else -1
        special = self.rng.random()
        kind = row
        if x is None and special < 0.28:
            kind = "sheriff" if special < 0.17 else "apple"
            points, wide = self.KINDS[kind]
        self.uid += 1
        self.marks.append([self.uid, -12.5 * way if x is None else x, z, kind, way * (2.0 + 1.1 * k) * self.rng.uniform(0.85, 1.25), points, wide])

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, ix, 0, act)
        b.z, b.vz, b.fx, b.fz = self.LINE, 0.0, 0, -1

    def update(self, dt):
        for row in self.ROWS:
            self.wait_for[row] -= dt
            if self.wait_for[row] <= 0:
                self.wait_for[row] = self.rng.uniform(1.6, 2.8) / self.heat ** 0.5
                self.stand(row)
        for m in self.marks:
            m[1] += m[4] * self.heat ** 0.6 * dt
        self.marks = [m for m in self.marks if abs(m[1]) < 13]
        for i, b in self.here:
            b.z = self.LINE  # xô nhau cũng không ai lấn vạch
            if b.act and not b.cool and not b.stun:
                b.act, b.cool, self.uid = 0.0, 0.55, self.uid + 1
                self.arrows.append([self.uid, b.x, self.LINE - 0.8, i])
        for a in self.arrows[:]:
            was, a[2] = a[2], a[2] - self.FLY * dt
            hit = next((m for m in sorted(self.marks, key=lambda m: -m[2]) if a[2] <= m[2] < was and abs(a[1] - m[1]) < m[6]), None)
            if hit:
                self.marks.remove(hit)
                b = self.bodies[a[3]]
                b.score = max(0, b.score + hit[5])
                self.hits[a[3]] = [self.hits[a[3]][0] + 1, hit[5]]
            if hit or a[2] < -12:
                self.arrows.remove(a)

    def extra(self):
        return [[[m[0], round(m[1], 2), m[2], m[3]] for m in self.marks], [[a[0], round(a[1], 2), round(a[2], 2), a[3]] for a in self.arrows], self.hits]


class Derby(Mini):
    id, name, act, mutable, fixed, taps = "derby", "Đua ngựa gỗ Ascot", "Nhảy", False, True, True
    lucky = False
    desc = "Bấm mũi tên Trái, Phải luân phiên thật đều để ngựa chạy, bấm trùng một phím thì không nhanh hơn. Tới rào thì bấm Space nhảy qua, vấp là khựng lại. Chạy đủ 6 chặng qua lại!"
    goal = "Về đích trước"
    dur, elimination, half, W, LAPS, PUSH, DRAG = 45, False, 11.0, 9.6, 6, 0.95, 1.15
    HEDGES = (-3.2, 3.2)

    def setup(self):
        n = len(self.bodies)
        self.lanes = [(i - (n - 1) / 2) * 4.2 + 1 for i in range(n)]
        self.run, self.pace, self.foot, self.finish, self.trips = [0.0] * n, [0.0] * n, [""] * n, {}, [0] * n
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = -self.W, self.lanes[i], 1, 0

    @property
    def length(self):
        return 2 * self.W * self.LAPS

    def place(self, far):
        """Chạy được far thì đang ở x nào, chạy về hướng nào."""
        lap, rest = divmod(min(far, self.length - 0.001), 2 * self.W)
        way = -1 if lap % 2 else 1
        return way * (rest - self.W), way

    def tap(self, i, key):
        b = self.bodies[i]
        if key not in ("l", "r") or not b.alive or b.stun or self.t < 0 or i in self.finish or key == self.foot[i]:
            return
        self.foot[i] = key
        self.pace[i] = min(9.5, self.pace[i] + self.PUSH)

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def update(self, dt):
        for i, b in self.here:
            was, _ = self.place(self.run[i])
            if i not in self.finish:
                self.pace[i] *= math.exp(-self.DRAG * dt)
                if not b.stun:
                    self.run[i] += self.pace[i] * dt
            x, way = self.place(self.run[i])
            if b.y < 0.55 and i not in self.finish and any(min(was, x) < h <= max(was, x) for h in self.HEDGES) and abs(x - was) < 2:
                self.trips[i] += 1
                self.pace[i], b.stun = 1.0, 0.7
            b.x, b.z, b.vx, b.vz, b.fx, b.fz = x, self.lanes[i], 0.0, 0.0, way, 0
            if self.run[i] >= self.length and i not in self.finish:
                self.finish[i] = self.t
                b.score = 1000 - len(self.finish)
            elif i not in self.finish:
                b.score = min(99, int(100 * self.run[i] / self.length))
        if len(self.finish) >= max(1, len(self.here) - 1):
            self.t = self.dur

    def collide(self): ...  # mỗi ngựa một làn

    def extra(self):
        return [[round(p, 1) for p in self.pace], [min(self.LAPS, int(r / (2 * self.W)) + 1) for r in self.run], self.trips, self.foot]


class Table(Mini):
    id, name, act, mutable, fixed, taps = "table", "Bàn Tròn phản bội", "", False, True, True
    lucky = False
    desc = "Mỗi vòng một đống vàng giữa Bàn Tròn. Giấu tay chọn: Trái là CHIA, Phải là CƯỚP. Ai cũng chia thì chia đều. Đúng một kẻ cướp thì hắn ôm trọn. Từ hai kẻ cướp thì chúng về tay không, người chịu chia được đền."
    goal = "Nhiều vàng nhất"
    dur, elimination, ROUNDS, THINK, SHOW = 50, False, 6, 5.0, 3.2

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            a = 2 * math.pi * i / n + math.pi / 4
            b.x, b.z = 4.6 * math.cos(a), 4.6 * math.sin(a)
            b.fx, b.fz = -b.x, -b.z
        self.state, self.left, self.round, self.picks, self.gain = "pick", self.THINK, 1, [None] * n, [0] * n

    @property
    def pot(self):
        return 12 * (1 + (self.round - 1) // 2)

    def tap(self, i, key):
        if self.state == "pick" and self.t >= 0 and key in ("l", "r") and self.bodies[i].alive and self.picks[i] is None:
            self.picks[i] = int(key == "r")

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, False)

    def share(self):
        """Mỗi người được bao nhiêu vàng vòng này; ai không chọn thì coi như chia."""
        here = [i for i, _ in self.here]
        thieves = [i for i in here if self.picks[i]]
        good = [i for i in here if not self.picks[i]]
        gain = [0] * len(self.bodies)
        for i in here:
            gain[i] = self.pot // len(here) if not thieves else (self.pot if len(thieves) == 1 else 0) if self.picks[i] else self.pot // 2 // len(good) if len(thieves) > 1 else 0
        return gain

    def update(self, dt):
        self.left -= dt
        if self.state == "pick" and (self.left <= 0 or all(self.picks[i] is not None for i, _ in self.here)):
            self.state, self.left, self.gain = "show", self.SHOW, self.share()
            for b, n in zip(self.bodies, self.gain):
                b.score += n
        elif self.state == "show" and self.left <= 0:
            if self.round == self.ROUNDS:
                self.t = self.dur
                return
            self.state, self.left, self.round, self.picks = "pick", self.THINK, self.round + 1, [None] * len(self.bodies)

    def extra(self):
        show = self.state == "show"
        return [self.state, max(0, math.ceil(self.left)), self.pot, self.round, [int(p is not None) for p in self.picks], [p or 0 for p in self.picks] if show else None, self.gain if show else None]


class Auction(Mini):
    id, name, act, mutable, fixed = "auction", "Đấu giá rương Sotheby", "Trả giá", False, True
    lucky, stake = False, True
    desc = "Đấu bằng TIỀN THẬT của bạn! Mỗi rương có 4 món, mỗi người chỉ được hé nhìn một món, nói thật hay nói dối tùy bạn. Bấm Space để trả giá cao hơn. Hết giờ, người trả cao nhất trả tiền và nhận cả rương, kể cả đồ bỏ phải tốn phí dọn!"
    goal = "Lời nhiều tiền nhất"
    dur, elimination, CHESTS, PEEK, HAMMER, LIMIT, SHOW = 92, False, 4, 4.0, 3.0, 14.0, 4.5
    # món: (đáng mấy phần tiền, hay gặp cỡ nào); số âm là phí dọn, gift là một món đồ dùng trên bàn cờ
    GOODS = {"crown": (12, 1), "hoard": (6, 2), "potions": (4, 3), "roseGold": (3, 3), "kegs": (2, 3), "gift": (0, 2), "banana": (-1, 3), "tomb": (-2, 2), "toilet": (-3, 2)}

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 4.2, 5.5, 0, -1
        self.wallet, self.unit, self.gifts, self.chest = [2000] * n, 100, [], 0
        self.deal()
        self.goods, self.chest = [], 0  # xếp rương lúc vào trận: màn diễn mẫu là bản sao nên xếp sẵn thì lộ hết

    def fund(self, wallet, unit):
        """Tiền mặt thật của từng người, và một phần tiền đáng bao nhiêu ở vòng này."""
        self.wallet, self.unit = wallet, unit

    def deal(self):
        self.chest += 1
        self.goods = self.rng.choices(list(self.GOODS), [k for _, k in self.GOODS.values()], k=4)
        self.state, self.left, self.limit, self.leader, self.price, self.gain = "peek", self.PEEK, self.LIMIT, None, 0, 0

    @property
    def ask(self):
        """Giá phải trả nếu bấm lúc này."""
        return 2 * self.unit if self.leader is None else self.price + self.unit

    def secret(self, i):
        """Món người i hé thấy trong rương; chỉ gửi cho đúng người đó."""
        if not self.goods or self.state == "show" or self.bodies[i].ghost:
            return None
        key = self.goods[i % 4]
        return [key, self.GOODS[key][0] * self.unit]

    def bid(self, i):
        if self.state != "bid" or i == self.leader or self.ask > self.wallet[i] + self.bodies[i].score:
            return
        self.price, self.leader = self.ask, i
        self.left = min(self.HAMMER, self.limit)

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def update(self, dt):
        if not self.goods:
            self.deal()
        for i, b in self.here:
            if b.act:
                b.act = 0.0
                self.bid(i)
        self.left -= dt
        self.limit -= dt * (self.state == "bid")
        if self.left > 0:
            return
        if self.state == "peek":
            self.state, self.left = "bid", 5.0
        elif self.state == "bid":
            self.state, self.left = "show", self.SHOW
            if self.leader is not None:
                b = self.bodies[self.leader]
                self.gain = sum(self.GOODS[k][0] for k in self.goods) * self.unit - self.price
                b.score = max(-self.wallet[self.leader], b.score + self.gain)
                self.gifts += [self.leader] * self.goods.count("gift")
        elif self.chest < self.CHESTS:
            self.deal()
        else:
            self.t = self.dur

    def extra(self):
        show = self.state == "show"
        return [self.state, round(max(0, self.left), 1), self.chest, self.price, self.leader, self.ask, [[k, self.GOODS[k][0] * self.unit] for k in self.goods] if show else None, self.gain]


class Bell(Mini):
    id, name, act, mutable, fixed = "bell", "Chuông Big Ben", "Kéo chuông", False, True
    lucky = False
    desc = "Đồng hồ Big Ben hỏng kim! Nhớ số giây được giao, đếm thầm trong đầu rồi bấm Space đúng lúc đó. Mỗi vòng chỉ được kéo một lần. Càng sát càng nhiều điểm, sát nhất bàn được thêm 2."
    goal = "Nhiều điểm nhất"
    dur, elimination, READ, SHOW, OVER = 95, False, 3.0, 4.5, 1.4
    RANGE = ((3, 5), (5, 8), (7, 11), (4, 12))  # số giây của từng vòng
    MARKS = ((0.02, 5), (0.05, 3), (0.1, 2), (0.18, 1))  # lệch bao nhiêu phần của số giây thì được mấy điểm

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 4.2, 5, 0, -1
        self.round, self.target = 0, 0
        self.deal()

    def deal(self):
        was, n = self.target, len(self.bodies)
        self.round += 1
        while self.target == was:
            self.target = self.rng.randint(*self.RANGE[self.round - 1])
        self.state, self.left, self.clock, self.pulls, self.gain = "read", self.READ, 0.0, [None] * n, [0] * n

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def grade(self):
        off = [None if p is None else abs(p - self.target) / self.target for p in self.pulls]
        best = min((o for o in off if o is not None), default=None)
        return [0 if o is None else next((n for far, n in self.MARKS if o <= far), 0) + 2 * (o == best) for o in off]

    def update(self, dt):
        if self.state == "count":
            self.clock += dt
            for i, b in self.here:
                if b.act and self.pulls[i] is None:
                    self.pulls[i] = self.clock
            if self.clock > self.target * self.OVER or all(self.pulls[i] is not None for i, _ in self.here):
                self.state, self.left, self.gain = "show", self.SHOW, self.grade()
                for b, n in zip(self.bodies, self.gain):
                    b.score += n
        else:
            self.left -= dt
            if self.left <= 0 and self.state == "read":
                self.state = "count"
            elif self.left <= 0 and self.round < len(self.RANGE):
                self.deal()
            elif self.left <= 0:
                self.t = self.dur
        for b in self.bodies:
            b.act = 0.0  # bấm lúc chưa tới lượt đếm thì không để dành

    def extra(self):
        show = self.state == "show"
        return [self.state, self.target, self.round, [int(p is not None) for p in self.pulls], [p and round(p, 2) for p in self.pulls] if show else None, self.gain]


class Tower(Mini):
    id, name, act, mutable, fixed = "tower", "Xây tháp Salisbury", "Thả đá", False, True
    lucky = False
    desc = "Phiến đá đung đưa trên đầu tháp của bạn. Bấm Space để thả: lệch bao nhiêu thì bị gọt mất bấy nhiêu, tháp càng cao càng hẹp. Thả trượt hẳn thì sập 2 tầng. Thả thật khít thì đá rộng ra lại!"
    goal = "Tháp cao nhất"
    dur, elimination, W, SWING, FIT = 45, False, 2.2, 1.8, 0.17

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 5.6, 5, 0, -1
        self.floors = [[(0.0, self.W)] for _ in range(n)]  # từng tầng: (lệch tâm, bề ngang), tầng đầu là móng
        self.beat, self.told = [i * 1.7 for i in range(n)], [[0, ""] for _ in range(n)]

    def swing(self, i):
        return self.SWING * math.sin(self.beat[i])

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def drop(self, i):
        floors, x = self.floors[i], self.swing(i)
        mid, wide = floors[-1]
        off = abs(x - mid)
        if off < self.FIT:
            word = "fit"
            floors.append((mid, min(self.W, wide + 0.3)))
        elif wide - off > 0.2:
            word = "ok"
            floors.append(((x + mid) / 2, wide - off))
        else:
            word = "miss"
            del floors[max(1, len(floors) - 2):]
            self.bodies[i].stun = 0.8
        self.told[i] = [self.told[i][0] + 1, word]

    def update(self, dt):
        for i, b in self.here:
            self.beat[i] += dt * (1.5 + 0.04 * min(20, len(self.floors[i]))) * self.heat ** 0.3
            if b.act and not b.cool and not b.stun:
                b.act, b.cool = 0.0, 0.45
                self.drop(i)
            b.score = len(self.floors[i]) - 1

    def collide(self): ...

    def extra(self):
        r = lambda v: round(v, 2)
        return [[r(self.swing(i)) for i in range(len(self.bodies))], [[len(f), [[r(x), r(w)] for x, w in f[-7:]]] for f in self.floors], self.told]


class Siege(Mini):
    id, name, act, mutable, fixed, taps = "siege", "Vây thành Kenilworth", "Bắn", False, True, True
    lucky = False
    desc = "Ngắm máy bắn đá: Lên, Xuống chỉnh một nấc, Trái, Phải chỉnh bốn nấc, Space để bắn. Gió đổi sau mỗi phát, nhìn cờ mà bù. Trúng giữa tháp 5 điểm, sát cạnh 2 điểm, rồi tháp mọc chỗ khác."
    goal = "Nhiều điểm nhất"
    dur, elimination, FAR, FLY, LINE = 50, False, 20, 1.0, 9.0

    def setup(self):
        n = len(self.bodies)
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 5.2, self.LINE, 0, -1
        self.power, self.wind = [8] * n, [self.gale() for _ in range(n)]
        self.keep = [self.rng.randint(5, self.FAR - 2) for _ in range(n)]
        self.shot = [None] * n  # viên đá đang bay: [đã bay bao lâu, rơi ở nấc nào]
        self.last, self.told = [None] * n, [[0, 0] for _ in range(n)]

    def gale(self):
        return self.rng.randint(-3, 3)

    def tap(self, i, key):
        if self.t >= 0 and self.bodies[i].alive:
            self.power[i] = max(0, min(self.FAR, self.power[i] + {"u": 1, "d": -1, "l": -4, "r": 4}.get(key, 0)))

    def move(self, b, dt, ix, iz, act, dash=False):
        super().move(b, dt, 0, 0, act)

    def update(self, dt):
        for i, b in self.here:
            if b.act and self.shot[i] is None:
                b.act = 0.0
                self.shot[i] = [0.0, self.power[i] + self.wind[i]]
            if self.shot[i] is None:
                continue
            self.shot[i][0] += dt / self.FLY
            if self.shot[i][0] < 1:
                continue
            self.last[i], self.shot[i] = self.shot[i][1], None
            n = {0: 5, 1: 2}.get(abs(self.last[i] - self.keep[i]), 0)
            b.score += n
            self.told[i], self.wind[i] = [self.told[i][0] + 1, n], self.gale()
            if n:
                self.keep[i] = self.rng.choice([k for k in range(4, self.FAR - 1) if abs(k - self.keep[i]) > 2])

    def extra(self):
        return [self.power, self.wind, self.keep, [s and [round(s[0], 2), s[1]] for s in self.shot], self.last, self.told]


class Crest(Mini):
    id, name, act = "crest", "Tìm gia huy", "Nhận"
    lucky = False
    desc = "Trên đầu bạn là gia huy của nhà mình. Tìm đúng tấm khiên y hệt trên sân, chạy tới đứng lên rồi bấm Space để nhận. Nhận nhầm nhà người ta thì bị đánh choáng!"
    goal = "Nhận đúng nhiều nhất"
    dur, elimination, COLS, ROWS, GAP_X, GAP_Z, REACH = 45, False, 6, 5, 3.6, 4.2, 1.7

    def setup(self):
        self.signs = self.rng.sample(range(self.COLS * self.ROWS), self.COLS * self.ROWS)  # ô nào mang gia huy nào; gia huy = kiểu * 5 + màu
        n = len(self.bodies)
        self.want, self.told, self.uses = self.rng.sample(self.signs, n), [[0, 0] for _ in range(n)], 0

    def spot(self, k):
        return (k % self.COLS - (self.COLS - 1) / 2) * self.GAP_X, (k // self.COLS - (self.ROWS - 1) / 2) * self.GAP_Z

    def update(self, dt):
        for i, b in self.here:
            if not b.act or b.stun:
                continue
            b.act = 0.0
            far, k = min((math.hypot(b.x - x, b.z - z), k) for k in range(len(self.signs)) for x, z in [self.spot(k)])
            if far > self.REACH:
                continue
            good = self.signs[k] == self.want[i]
            self.told[i] = [self.told[i][0] + 1, int(good)]
            if not good:
                b.stun = 1.2
                continue
            b.score += 1
            o = self.rng.choice([o for o in range(len(self.signs)) if o != k])
            self.signs[k], self.signs[o] = self.signs[o], self.signs[k]  # đổi chỗ để người khác không nhớ sẵn được
            self.want[i] = self.rng.choice([s for s in self.signs if s not in self.want])

    def extra(self):
        return [self.signs, self.want, self.told]


class Pilgrims(Mini):
    id, name, act, mutable = "pilgrims", "Đoàn hành hương Canterbury", "Lao", False
    lucky = False
    desc = "Bạn dẫn đầu một đoàn người và không bao giờ dừng chân. Chạm người lạc đường để họ nối đuôi theo. Đâm vào đuôi đoàn khác thì nửa đoàn của bạn tan hàng. Vòng đầu chặn đường người khác đi!"
    goal = "Đoàn đông nhất"
    dur, elimination, speed, GAP, LOST = 50, False, 6.0, 1.05, 6

    def setup(self):
        self.path = [[(b.x, b.z)] for b in self.bodies]  # vết chân của người dẫn đầu, mới nhất ở cuối
        self.lost, self.told, self.fresh = [], [[0, 0] for _ in self.bodies], 0.0
        for _ in range(self.LOST):
            self.stray()

    def stray(self, x=None, z=None):
        r = self.half - 1
        self.uid += 1
        self.lost.append([self.uid, self.rng.uniform(-r, r) if x is None else x, self.rng.uniform(-r, r) if z is None else z])

    def move(self, b, dt, ix, iz, act, dash=False):
        if not (ix or iz):  # không bấm gì thì vẫn đi thẳng, sát tường thì quay đầu
            ix, iz = (-b.x, -b.z) if max(abs(b.x), abs(b.z)) > self.half - 0.3 else (b.fx, b.fz)
        super().move(b, dt, ix, iz, act)

    def tail(self, i):
        """Chỗ đứng của từng người trong đoàn i, gần đầu đoàn nhất trước."""
        path, spots, far = self.path[i], [], 0.0
        for (ax, az), (bx, bz) in zip(reversed(path), reversed(path[:-1])):
            far += math.hypot(ax - bx, az - bz)
            if far >= self.GAP * (len(spots) + 1):
                spots.append((bx, bz))
                if len(spots) >= self.bodies[i].score:
                    return spots
        return spots + [path[0]] * (self.bodies[i].score - len(spots))

    def update(self, dt):
        for i, b in self.here:
            if math.hypot(b.x - self.path[i][-1][0], b.z - self.path[i][-1][1]) > 0.2:
                self.path[i] = [*self.path[i], (b.x, b.z)][-(6 * b.score + 20):]
            for k in [k for k in self.lost if math.hypot(b.x - k[1], b.z - k[2]) < 0.5 + self.radius]:
                self.lost.remove(k)
                b.score += 1
        tails = [self.tail(i) if not b.ghost else [] for i, b in enumerate(self.bodies)]
        for i, b in self.here:
            if b.safe or b.stun or not any(math.hypot(b.x - x, b.z - z) < 0.35 + self.radius for j, spots in enumerate(tails) if j != i for x, z in spots):
                continue
            gone = (b.score + 1) // 2
            self.told[i] = [self.told[i][0] + 1, gone]
            for x, z in tails[i][b.score - gone:]:
                if len(self.lost) < 18:
                    self.stray(x + self.rng.uniform(-1, 1), z + self.rng.uniform(-1, 1))
            b.score, b.stun, b.safe = b.score - gone, 0.6, 2.5
        self.fresh -= dt
        if self.fresh <= 0 and len(self.lost) < self.LOST:
            self.fresh = 0.8
            self.stray()

    def extra(self):
        r = lambda v: round(v, 2)
        return [[[[r(x), r(z)] for x, z in self.tail(i)] if not b.ghost else [] for i, b in enumerate(self.bodies)], [[k[0], r(k[1]), r(k[2])] for k in self.lost], self.told]


class Thames(Mini):
    id, name = "thames", "Nhảy thuyền sông Thames"
    lucky = False
    desc = "Cầu London sập rồi! Nhảy từ thuyền này sang thuyền kia để qua sông, tới bờ bên kia thì được 1 điểm rồi nhảy ngược về. Thuyền chở bạn trôi theo, rớt xuống nước thì quay lại bờ cũ."
    goal = "Qua sông nhiều lần nhất"
    dur, elimination, BANK, DEEP = 50, False, 7.3, 1.25
    ROWS = (5.3, 1.8, -1.8, -5.3)

    def setup(self):
        n = len(self.bodies)
        self.boats, self.side, self.falls = [], [-1] * n, [0] * n  # thuyền: [số, x, hàng, nửa dài, vận tốc]; side: bờ đang nhắm tới
        for i, b in enumerate(self.bodies):
            b.x, b.z, b.fx, b.fz = (i - (n - 1) / 2) * 3, 9.3, 0, -1
        for row in range(len(self.ROWS)):
            for k in range(4):
                self.uid += 1
                self.boats.append([self.uid, k * 8.0 - 14 + self.rng.uniform(-1, 1), row, 2.3 - 0.2 * (row % 2), (1 if row % 2 else -1) * (1.5 + 0.35 * row)])

    def under(self, x, z):
        return next((k for k in self.boats if abs(z - self.ROWS[k[2]]) < self.DEEP and abs(x - k[1]) < k[3]), None)

    def floor(self, x, z):
        return abs(z) > self.BANK or self.under(x, z) is not None

    def update(self, dt):
        pace = self.heat ** 0.6
        for b in self.alive:
            boat = b.ground and abs(b.z) <= self.BANK and self.under(b.x, b.z)
            if boat:
                b.x += boat[4] * pace * dt
        for k in self.boats:
            k[1] += k[4] * pace * dt
            if abs(k[1]) > 16:
                k[1] -= math.copysign(32, k[1])
        for i, b in self.here:
            if b.y < -1.5:
                b.x, b.y, b.z, b.vx, b.vy, b.vz, b.stun = max(-9, min(9, b.x)), 0.0, -self.side[i] * 9.3, 0.0, 0.0, 0.0, 0.7
                self.falls[i] += 1
            elif b.ground and b.z * self.side[i] > self.BANK:
                b.score += 1
                self.side[i] *= -1

    def extra(self):
        return [[[k[0], round(k[1], 2), k[2], k[3], 1 if k[4] > 0 else -1] for k in self.boats], self.side, self.falls]


class Blaze(Mini):
    id, name, act = "blaze", "Cháy nhà Pudding Lane", "Lao"
    lucky = False
    desc = "London bốc cháy! Chạy ngang giếng để múc 3 xô nước, rồi chạy tới sát nhà đang cháy để dập. Lửa nhỏ 1 điểm, lửa lớn 2 điểm. Để lâu quá thì nhà sập và lửa lan sang nhà bên."
    goal = "Dập nhiều lửa nhất"
    dur, elimination, PAIL, NEAR = 48, False, 3, 2.3
    HOUSES = [(x, z) for z in (-6, 0, 6) for x in (-5.4, -1.8, 1.8, 5.4)]
    WELLS = [(-9.6, -3), (9.6, 3)]

    def setup(self):
        self.blocks = [(x, z, 0.95, 0.95, 0, 2.6) for x, z in self.HOUSES]
        for b, (x, z) in zip(self.bodies, _sym(9.5, 9.5)):
            b.x, b.z, b.fx, b.fz = x, z, -x, -z
        self.fire, self.water, self.told = [0.0] * len(self.HOUSES), [self.PAIL] * len(self.bodies), [[0, 0] for _ in self.bodies]
        self.spark = 0.0
        for k in self.rng.sample(range(len(self.HOUSES)), 3):
            self.fire[k] = 0.1

    def height(self, x, z):
        return 0.0  # không ai đứng được trên mái, bom và đồ rơi tính ở mặt đất

    def light(self, near=None):
        cold = [k for k, f in enumerate(self.fire) if f == 0 and (near is None or math.dist(self.HOUSES[k], self.HOUSES[near]) < 6.1)]
        if cold:
            self.fire[self.rng.choice(cold)] = 0.1

    def update(self, dt):
        self.spark -= dt
        if self.spark <= 0:
            self.spark = self.rng.uniform(1.0, 1.7) / self.heat ** 0.6
            self.light()
        for k, f in enumerate(self.fire):
            if f > 0:
                self.fire[k] = f + dt * 0.16
                if self.fire[k] >= 2:  # cháy rụi: lửa lan sang nhà bên, nền nhà nguội dần rồi dựng lại
                    self.fire[k] = -6.0
                    self.light(k)
            elif f < 0:
                self.fire[k] = min(0.0, f + dt)
        for i, b in self.here:
            if b.stun:
                continue
            if self.water[i] < self.PAIL and any(math.hypot(b.x - x, b.z - z) < 1.7 for x, z in self.WELLS):
                self.water[i] = self.PAIL
            hot = [k for k, (x, z) in enumerate(self.HOUSES) if self.fire[k] > 0 and math.hypot(b.x - x, b.z - z) < self.NEAR]
            if hot and self.water[i]:
                k = max(hot, key=self.fire.__getitem__)
                n = 2 if self.fire[k] >= 1 else 1
                self.water[i], self.fire[k], b.score, self.told[i] = self.water[i] - 1, 0.0, b.score + n, [self.told[i][0] + 1, n]

    def extra(self):
        return [[round(f, 2) for f in self.fire], self.water, self.told]


CASTLE_GAMES = [Dragon, Maze, Tarts, Volley, Plague, Archery, Derby, Table, Auction, Bell, Tower, Siege, Crest, Pilgrims, Thames, Blaze]
