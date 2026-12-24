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


CASTLE_GAMES = [Dragon, Maze, Tarts, Volley, Plague, Archery, Derby, Table]
