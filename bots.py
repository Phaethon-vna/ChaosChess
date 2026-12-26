"""Máy chơi mini game: dùng để diễn mẫu trước mỗi trận và làm đối thủ khi tập.
Mỗi hàm nhận (game, số thứ tự, nhân vật) và trả về (hướng x, hướng z, Space, Shift)."""
import math

IDLE = (0, 0, False, False)


def near(b, spots):
    return min(spots, key=lambda p: math.hypot(p[0] - b.x, p[1] - b.z), default=None)


def go(m, b, x, z, act=False, dash=False, stop=0.4):
    dx, dz = x - b.x, z - b.z
    d = math.hypot(dx, dz)
    if d <= stop:
        return 0, 0, act, dash
    dx, dz = dx / d, dz / d
    if m.blocks and math.hypot(b.vx, b.vz) < 2 and m.t > 0.3:  # kẹt vào khối: lách sang bên và nhảy
        s = 1 if int(m.t * 1.2 + b.x) % 2 else -1
        dx, dz, act = dx * 0.3 - dz * s, dz * 0.3 + dx * s, act or m.act == "Nhảy"
    return dx, dz, act, dash


def away(m, b, x, z):
    """Chạy khỏi một điểm, ưu tiên không dồn mình vào tường."""
    dx, dz = b.x - x, b.z - z
    d = math.hypot(dx, dz) or 1
    r = m.half or 8
    return go(m, b, b.x + dx / d * 4 - b.x * abs(b.x) / r / r * 4, b.z + dz / d * 4 - b.z * abs(b.z) / r / r * 4)


def foes(m, b):
    return [(o.x, o.z) for o in m.alive if o is not b]


def wander(m, i, b):
    a = m.t * 0.7 + i * 1.6
    return go(m, b, math.cos(a) * 4, math.sin(a) * 4)


def crumble(m, i, b):
    spots = []
    for k in range(8):
        a = k * math.pi / 4 + i
        p = b.x + math.cos(a) * 2.2, b.z + math.sin(a) * 2.2
        c = m.index(*p)
        if c is not None and m.cells[c] is None:
            spots.append((sum(m.floor(b.x + math.cos(a) * r, b.z + math.sin(a) * r) for r in (3.5, 5)) - math.hypot(*p) * 0.1, p))
    if not spots:
        return b.fx, b.fz, True, False
    x, z = max(spots)[1]
    return go(m, b, x, z, act=not m.floor((b.x + x) / 2, (b.z + z) / 2))


def sumo(m, i, b):
    if math.hypot(b.x, b.z) > m.size * 0.7:
        return go(m, b, 0, 0)
    foe = near(b, foes(m, b))
    return go(m, b, *foe, act=math.hypot(foe[0] - b.x, foe[1] - b.z) < 3.5 and m.rng.random() < 0.1) if foe else IDLE


def coins(m, i, b):
    spot = near(b, [(x, z) for _, kind, x, y, z in m.items if kind != "bomb" and y < 4])
    return go(m, b, *spot, stop=0.1) if spot else wander(m, i, b)


def sweeper(m, i, b):
    r = math.hypot(b.x, b.z)
    for k, a in enumerate(m.angles[: 2 if m.t > 8 else 1]):
        gap = (a - math.atan2(b.z, b.x)) % math.pi  # thanh dài xuyên tâm nên lặp lại mỗi nửa vòng
        gap = math.pi - gap if k == 0 else gap  # còn bao nhiêu góc nữa thì thanh tới nơi
        if 0.35 < gap * r < 1.0:
            return 0, 0, True, False
    return go(m, b, b.x / (r or 1) * 5, b.z / (r or 1) * 5)


def bomb(m, i, b):
    if m.holder is b:
        foe = near(b, foes(m, b))
        return go(m, b, *foe, dash=m.rng.random() < 0.03) if foe else IDLE
    h = m.holder
    return away(m, b, h.x, h.z) if math.hypot(h.x - b.x, h.z - b.z) < 7 else wander(m, i, b)


def paint(m, i, b):
    size = 2 * m.half / m.N
    spots = [((k % m.N + 0.5) * size - m.half, (k // m.N + 0.5) * size - m.half) for k, c in enumerate(m.cells) if c != i]
    ahead = (b.x + b.fx, b.z + b.fz)
    spot = min(spots, key=lambda p: math.hypot(p[0] - ahead[0], p[1] - ahead[1]), default=None)
    return go(m, b, *spot, act=m.rng.random() < 0.02, stop=0.1) if spot else IDLE


def meteors(m, i, b):
    for _, x, z, r, _ in m.rocks:
        if math.hypot(b.x - x, b.z - z) < r + 0.7:
            return away(m, b, x, z)
    return 0, 0, False, False


def hill(m, i, b):
    return go(m, b, m.x, m.z, dash=m.rng.random() < 0.02, stop=0.8)


def crown(m, i, b):
    if m.holder is b:
        foe = near(b, foes(m, b))
        return away(m, b, *foe) if foe else IDLE
    x, z = (m.holder.x, m.holder.z) if m.holder else (m.spot[0], m.spot[2])
    return go(m, b, x, z, dash=m.rng.random() < 0.03)


def bulls(m, i, b):
    for _, x, z, dx, dz in m.herd:
        ahead, side = (b.x - x) * dx + (b.z - z) * dz, abs((b.x - x) * dz) + abs((b.z - z) * dx)
        if 0 < ahead < 4.2 and side < 1.7:
            return 0, 0, True, False
    return go(m, b, math.cos(i * 1.6) * 3, math.sin(i * 1.6) * 3)


def storm(m, i, b):
    return go(m, b, -m.wind[0] * 0.35, -m.wind[1] * 0.35, act=math.hypot(b.x, b.z) > 8)


def pinball(m, i, b):
    for x, z, vx, vz, age in m.balls:
        d = math.hypot(b.x - x, b.z - z)
        if age > 1 and d < 3 and (b.x - x) * vx + (b.z - z) * vz > 0:
            return 0, 0, d < 2.6, False
    return go(m, b, math.cos(i * 1.6) * 6, math.sin(i * 1.6) * 6)


def redlight(m, i, b):
    return (0, -1, False, False) if m.light == "green" else IDLE


def snowball(m, i, b):
    foe = near(b, foes(m, b))
    if not foe:
        return IDLE
    d = math.hypot(foe[0] - b.x, foe[1] - b.z) or 1
    facing = (b.fx * (foe[0] - b.x) + b.fz * (foe[1] - b.z)) / d / (math.hypot(b.fx, b.fz) or 1)
    x, z, _, _ = go(m, b, *foe) if d > 4 else go(m, b, foe[0] + (foe[1] - b.z), foe[1] - (foe[0] - b.x))
    return x, z, d < 11 and facing > 0.9, False


def colors(m, i, b):
    cells = [((k % m.N - m.N / 2 + 0.5) * m.SIZE, (k // m.N - m.N / 2 + 0.5) * m.SIZE) for k, c in enumerate(m.cells) if c == m.target]
    return go(m, b, *near(b, cells))


def walls(m, i, b):
    for _, at, way, top, gaps, _ in sorted(m.walls, key=lambda w: abs(w[1] - b.z)):
        ahead = (b.z - at) * way
        if ahead < 0:
            continue
        if not gaps:
            return 0, 0, ahead < 2.2, False
        return go(m, b, min(gaps, key=lambda x: abs(x - b.x)), b.z, stop=0.2)
    return go(m, b, (i - 1.5) * 3, 0)


def goals(m, i, b):
    sx, sz = m.SIDES[i]
    ball = max(m.balls, key=lambda k: k[0] * sx + k[1] * sz, default=(0, 0))  # bóng gần khung của mình nhất
    clamp = lambda v: max(-3.6, min(3.6, v))
    return go(m, b, *((sx * 9.4, clamp(ball[1])) if sx else (clamp(ball[0]), sz * 9.4)), stop=0.3)


def balloon(m, i, b):
    full = m.size[i] >= 5 + i * 2
    if full or m.size[i] and math.hypot(b.x, b.z) > m.R + 1:
        return go(m, b, *m.homes[i])
    x, z, _, _ = go(m, b, math.cos(i * 1.6) * 1.8, math.sin(i * 1.6) * 1.8)
    return x, z, True, False


def moles(m, i, b):
    spot = near(b, [(x, z) for _, x, z, kind, left, _ in m.up if kind != "bad" and left > 0.3])
    if not spot:
        return IDLE
    return go(m, b, *spot, act=1.2 < math.hypot(spot[0] - b.x, spot[1] - b.z) < 3.2, stop=0.1)


def chicks(m, i, b):
    hx, hz = (v * (m.half - 2) for v in m.homes[i])
    edge = m.half - m.PEN
    free = [(k[0], k[1]) for k in m.flock if not (k[0] * hx > 0 and k[1] * hz > 0 and abs(k[0]) > edge and abs(k[1]) > edge)]
    spot = min(free, key=lambda p: math.hypot(p[0] - b.x, p[1] - b.z) + math.hypot(p[0] - hx, p[1] - hz) * 0.4, default=None)
    if not spot:
        return IDLE
    dx, dz = spot[0] - hx, spot[1] - hz
    d = math.hypot(dx, dz) or 1
    return go(m, b, spot[0] + dx / d * 2, spot[1] + dz / d * 2)  # đứng sau lưng gà, đuổi nó về phía chuồng


def simon(m, i, b):
    if not m.cmd or m.cmd == "stop" or m.marks[i] or m.rng.random() > 0.12:
        return IDLE
    return (0, 0, True, False) if m.cmd == "jump" else (*m.MOVES[m.cmd], False, False)


def chop(m, i, b):
    return 0, 0, abs(m.needle - m.spots[i]) < 0.12 + 0.05 * i and m.rng.random() < 0.5, False


def shells(m, i, b):
    if m.state not in ("mix", "pick"):
        return go(m, b, (i - 1.5) * 3, 4)
    cup = m.gift if (m.round + i) % 3 else (m.gift + 1) % m.N  # thỉnh thoảng nhìn nhầm cho giống người
    return go(m, b, m.cups[cup], m.Z + 2.4) if m.state == "pick" else IDLE


def dizzy(m, i, b):
    if b.z > 1:
        x = min(m.NEAR, key=lambda k: abs(k - b.x))
        to = (x, 8.0) if abs(b.x - x) > 0.7 and b.z > 7 else (x, 0.2)
    else:
        x = min(m.FAR, key=lambda k: abs(k - b.x))
        to = (x, -0.6) if abs(b.x - x) > 0.7 and b.z > -1.9 else (x, -10)
    x, z, _, _ = go(m, b, *to, stop=0.1)
    c, s = math.cos(-m.sway(b) * 0.9), math.sin(-m.sway(b) * 0.9)  # bẻ lái ngược lại cơn say, hơi thiếu một chút
    return x * c - z * s, x * s + z * c, False, False


def snowroll(m, i, b):
    prey = [(o.x, o.z) for j, o in m.here if j != i and m.size[i] > m.size[j] * 1.1 and not m.calm[j]]
    foe = near(b, prey)
    if foe and m.size[i] > 0.7:
        return go(m, b, *foe, act=m.rng.random() < 0.02)
    a = m.t * 0.9 + i * 1.6
    return go(m, b, math.cos(a) * 7, math.sin(a) * 7)


def gifts(m, i, b):
    if m.hands[i]:
        return go(m, b, *m.homes[i])
    foe = near(b, [(o.x, o.z) for j, o in m.here if j != i and m.hands[j]])
    if foe and math.hypot(foe[0] - b.x, foe[1] - b.z) < 3.5:
        return go(m, b, *foe, act=m.rng.random() < 0.15)
    spot = near(b, [(k[1], k[2]) for k in m.loose] + [h for j, h in enumerate(m.homes) if j != i and m.stash[j]])
    return go(m, b, *spot, stop=0.1) if spot else wander(m, i, b)


def toilet(m, i, b):
    spot = near(b, [(x, z) for x, z, who in m.seats if who < 0])
    return go(m, b, *spot, act=m.rng.random() < 0.04, stop=0.1) if spot else wander(m, i, b)


def lava(m, i, b):
    if m.state == "safe" and m.left > 0.6:
        return wander(m, i, b)
    if b.y > 0.9:
        return IDLE
    x, z, *_ = min((k for k in m.blocks if k[4] == 0 and k[5] == 1.2), key=lambda k: math.hypot(k[0] - b.x, k[1] - b.z))
    return go(m, b, x, z, act=math.hypot(b.vx, b.vz) < 5)


def draw(m, i, b):
    return 0, 0, m.rng.random() < (0.1 if m.state == "fire" else 0.004 if m.word > 0 else 0), False


def glass(m, i, b):
    edge = m.ROWS * m.GAP / 2
    row = -1 if b.z > edge else m.ROWS if b.z < -edge else round((m.ROWS - 1) / 2 - b.z / m.GAP)
    if row >= m.ROWS - 1:
        return go(m, b, b.x, -11)
    lane = m.safe[row + 1]
    if (i * 3 + row + m.crossed + int(m.t / 4)) % 6 == 0:  # thỉnh thoảng nhớ nhầm
        lane = (lane + 1) % m.LANES
    x, z = m.spot(row + 1, lane)
    if row < 0 and abs(b.x - x) > 0.5:
        return go(m, b, x, edge + 0.9, stop=0.2)
    return go(m, b, x, z, act=abs(b.x - x) > 1.5, stop=0.1)


def spicy(m, i, b):
    return 0, 0, m.hot[i] < 0.86 - 0.09 * i and m.rng.random() < 0.4, False


def tug(m, i, b):
    return 0, 0, m.rng.random() < 0.38 + 0.05 * i, False


def lights(m, i, b):
    near_beam = min(m.beams, key=lambda k: math.hypot(k[0] - b.x, k[1] - b.z))
    dx, dz = b.x - near_beam[0], b.z - near_beam[1]
    d = math.hypot(dx, dz) or 1
    if d > near_beam[2] + 2.5:
        return wander(m, i, b)
    x, z = b.x + dx / d * 4, b.z + dz / d * 4
    lim = m.half - 1
    return go(m, b, max(-lim, min(lim, x)), max(-lim, min(lim, z)), dash=d < near_beam[2])


STEER = {"u": (0, -1), "d": (0, 1), "l": (-1, 0), "r": (1, 0)}


def press(m, i, key, act=False):
    """Máy nhấn một phím hướng: gọi thẳng vào game và trả về hướng để màn mẫu sáng đúng phím."""
    m.tap(i, key)
    return *STEER[key], act, False


def dance(m, i, b):
    if m.over[i]:
        return IDLE
    if m.spot[i] < len(m.seq):
        right = m.want(i)
        return press(m, i, right if m.rng.random() > 0.02 * i else m.BACK[right]) if m.rng.random() < 0.2 else IDLE
    return 0, 0, abs(m.at - m.GOAL * m.span) < 0.05 + 0.06 * i and m.rng.random() < 0.6, False


def beat(m, i, b):
    note = next((k for k in m.notes if i not in k[3] and k[1] != "x" and abs(k[2]) < 0.04 + 0.04 * i), None)
    return press(m, i, note[1]) if note and m.rng.random() < 0.6 - 0.1 * i else IDLE


def echo(m, i, b):
    if m.state != "play" or m.marks[i] or m.rng.random() > 0.12:
        return IDLE
    return press(m, i, m.seq[m.spot[i]] if m.rng.random() > 0.03 * (i + 1) else m.rng.choice(m.DIRS))


def recall(m, i, b):
    if m.look > 0 or m.drop:
        return IDLE
    slot = lambda k: ((k % m.N - (m.N - 1) / 2) * m.SIZE, (k // m.N - (m.N - 1) / 2) * m.SIZE)
    cells = [slot(k) for k, c in enumerate(m.cells) if c == (m.target if (m.round + i) % 7 else (m.target + 1) % 4)]  # lâu lâu nhớ nhầm màu
    spot = near(b, cells)
    return go(m, b, *spot, stop=0.6) if spot else IDLE


def pairs(m, i, b):
    mine = next((k for k, c in m.open.items() if c[0] == i and c[1] is None), None)
    free = [k for k in range(len(m.cards)) if k not in m.gone and k not in m.open and m.cards[k] != m.KINDS]
    if mine is not None and (m.uid + mine + i) % 3:
        free = [k for k in free if m.cards[k] == m.cards[mine]] or free  # phần lớn là nhớ đúng thẻ còn lại
    if not free:
        return IDLE
    k = min(free, key=lambda k: math.hypot(m.spot(k)[0] - b.x, m.spot(k)[1] - b.z) + (k * 7 + i * 5) % 11)
    x, z = m.spot(k)
    return go(m, b, x, z, act=math.hypot(x - b.x, z - b.z) < 0.6 and m.rng.random() < 0.3)


def ghosts(m, i, b):
    if m.state != "pick":
        return go(m, b, (i - 1.5) * 3, 7) if m.state == "fly" else IDLE
    k = m.options.index(m.count)
    if (m.round + i) % 4 == 0:  # thỉnh thoảng đếm nhầm
        k = (k + 1) % 4
    return go(m, b, m.SPOTS[k] + (i - 1.5) * 0.6, 3.5)


def cook(m, i, b):
    if m.fire[i] >= 0:
        x, z = m.homes[i]
        return go(m, b, x * 0.9, z * 0.9, act=m.fire[i] > m.RAW + 0.3 + 0.25 * i and m.rng.random() < 0.3, stop=0.8)
    if m.hands[i] >= 0:
        return go(m, b, *m.homes[i])
    x, z = m.crates[m.need[i][0]]
    return go(m, b, x, z, act=math.hypot(x - b.x, z - b.z) < 1.5 and m.rng.random() < 0.2)


# ---- trò riêng của bàn Trung Cổ ----
def dragon(m, i, b):
    d = math.hypot(b.x, b.z)
    brave = 9 + 5 * i  # mỗi người một độ liều
    if m.state != "sleep" and not (m.state == "stir" and i == 1) or m.purse[i] > brave:
        return go(m, b, b.x / (d or 1) * 8, b.z / (d or 1) * 8, act=d < m.R and b.cool == 0) if d < m.R + 1 else IDLE
    return go(m, b, b.x / (d or 1) * 2, b.z / (d or 1) * 2)


def maze(m, i, b):
    here, way = m.cell(b.x, b.z), m.far(m.rose)
    x, z = m.spot(here)
    if here != m.rose:
        n = m.CELLS
        ahead = [c for d in (1, -1, n, -n) if (c := m.beside(here, d)) is not None and ((here, d) if d > 0 else (c, -d)) in m.open]
        to = m.spot(min(ahead, key=way.__getitem__))
        off = abs(b.z - z) if to[1] == z else abs(b.x - x)  # đi giữa lối rồi mới rẽ
        x, z = to if off < 0.7 else (x, z)
    dx, dz = x - b.x, z - b.z
    d = math.hypot(dx, dz) or 1
    return dx / d, dz / d, False, False


def tarts(m, i, b):
    for g in m.guards:
        if math.hypot(b.x - g[0], b.z - g[1]) < m.SIGHT + 0.8 and not b.safe:
            a = math.atan2(b.z - g[1], b.x - g[0])
            turn = (a - g[2] + math.pi) % (2 * math.pi) - math.pi
            if abs(turn) < m.CONE + 0.5:  # lách ngang ra khỏi vệt đèn
                s = 1 if turn > 0 else -1
                return go(m, b, b.x - math.sin(a) * s * 3, b.z + math.cos(a) * s * 3)
    spot = near(b, [(t[1], t[2]) for t in m.tarts if not any(m.sees(g, t[1], t[2]) for g in m.guards)])
    return go(m, b, *spot, stop=0.1) if spot else IDLE


def volley(m, i, b):
    dx, dz = m.DIRS[m.dir]
    k = m.SIZE + 1.1
    if m.state != "aim":
        x, z = near(b, m.spots)
        return go(m, b, x + (b.x - x) * 0.6 + 1.5, z + (b.z - z) * 0.6 + 1.5, stop=1.5)
    x, z = near(b, [(x + dx * k, z + dz * k) for x, z in m.spots])
    if (x - b.x) * dx + (z - b.z) * dz > 0.8 and abs((x - b.x) * dz - (z - b.z) * dx) < m.SIZE + 0.4:  # đang ở mặt trước ụ gỗ: vòng qua cạnh
        side = 1 if (b.x - x) * dz - (b.z - z) * dx > 0 else -1
        return go(m, b, b.x + dz * side * 3 + dx, b.z - dx * side * 3 + dz)
    return go(m, b, x, z, stop=0.2)


def plague(m, i, b):
    if m.state != "run":
        return wander(m, i, b)
    others = [(o.x, o.z) for j, o in m.here if j != i and m.sick[j] != m.sick[i]]
    if not others:
        return wander(m, i, b)
    foe = near(b, others)
    d = math.hypot(foe[0] - b.x, foe[1] - b.z)
    if m.sick[i]:
        return go(m, b, *foe, act=d < 4 and m.rng.random() < 0.1, stop=0)
    x, z, _, _ = away(m, b, *foe)
    return x, z, d < 2.5 and m.rng.random() < 0.2, False


def archery(m, i, b):
    aim = [(k[1] + k[4] * m.heat ** 0.6 * (m.LINE - 0.8 - k[2]) / m.FLY, k[5], k[6]) for k in m.marks if k[5] > 0]
    aim = [a for a in aim if abs(a[0]) < 10]
    if not aim:
        return IDLE
    x, _, wide = max(aim, key=lambda a: a[1] - abs(a[0] - b.x) * 0.8)
    return go(m, b, x, b.z, act=abs(x - b.x) < wide * 0.7 and m.rng.random() < 0.3, stop=0.2)


def derby(m, i, b):
    x, way = m.place(m.run[i])
    gap = min((way * (h - x) for h in m.HEDGES if way * (h - x) > 0), default=99)
    key = "lr"[int(m.t * (8 - i)) % 2]
    return press(m, i, key, act=0 < gap < max(0.7, m.pace[i] * 0.3) and b.ground)


def table(m, i, b):
    if m.state != "pick" or m.picks[i] is not None or m.left > m.THINK - 0.8 - 0.7 * i:
        return IDLE
    return press(m, i, "r" if m.rng.random() < 0.35 else "l")


def auction(m, i, b):
    if m.state != "bid" or i == m.leader:
        return IDLE
    odds = sum(n * k for n, k in m.GOODS.values()) / sum(k for _, k in m.GOODS.values())
    worth = m.secret(i)[1] / m.unit + 3 * odds + (m.chest * 7 + i * 5) % 5 - 3.5  # món đã thấy, ba món kia tính trung bình, mỗi người liều một kiểu
    return 0, 0, m.ask <= worth * m.unit and m.rng.random() < 0.04, False


def bell(m, i, b):
    return 0, 0, m.state == "count" and m.pulls[i] is None and m.clock >= m.target * (1 + ((m.round * 5 + i * 7) % 11 - 5) / 45), False


def tower(m, i, b):
    mid, _ = m.floors[i][-1]
    return 0, 0, b.cool == 0 and abs(m.swing(i) - mid) < 0.25 + 0.1 * i and m.rng.random() < 0.5, False


def siege(m, i, b):
    off = m.keep[i] - m.wind[i] + (m.told[i][0] + i) % 3 - 1 - m.power[i]  # cứ ba phát thì lệch hai
    off = max(-m.power[i], min(m.FAR - m.power[i], off))
    if m.shot[i] or m.rng.random() > 0.1:
        return IDLE
    return press(m, i, ("r" if off > 0 else "l") if abs(off) > 3 else "u" if off > 0 else "d") if off else (0, 0, True, False)


def crest(m, i, b):
    x, z = m.spot(m.signs.index(m.want[i]))
    if (m.t * 0.5 + i * 0.6) % 3 < 0.9:  # còn đang ngó quanh tìm
        return IDLE
    return go(m, b, x, z, act=math.hypot(x - b.x, z - b.z) < 1 and m.rng.random() < 0.3)


def pilgrims(m, i, b):
    walls = [p for j, o in m.here if j != i for p in m.tail(j)]
    spot = near(b, [(x, z) for _, x, z in m.lost])
    dx, dz, _, _ = go(m, b, *spot, stop=0) if spot else (b.fx, b.fz, False, False)
    for x, z in walls:
        d = math.hypot(x - b.x, z - b.z)
        if d < 2.6 and (x - b.x) * dx + (z - b.z) * dz > 0:  # sắp đâm vào đuôi đoàn khác: rẽ ngang
            s = 1 if (x - b.x) * dz - (z - b.z) * dx > 0 else -1
            return dz * -s, dx * s, False, False
    return dx, dz, False, False


def thames(m, i, b):
    way, rows, pace = m.side[i], m.ROWS, m.heat ** 0.6
    row = next((k for k, z in enumerate(rows) if abs(b.z - z) < m.DEEP), None) if abs(b.z) <= m.BANK else None
    ahead = [z for z in rows if (z - b.z) * way > (1.5 if b.ground else 0.8 if b.vy > 1 else -1.2)]  # đang rơi thì nhắm hàng gần nhất
    to = min(ahead, key=lambda z: abs(z - b.z)) if ahead else way * (m.BANK + 1.5)
    if abs(to) > m.BANK:
        return 0, way, b.ground, False
    k = rows.index(to)
    boats = [q[1] + q[4] * pace * (0.5 if b.ground else 0.2) for q in m.boats if q[2] == k]
    x = min(boats, key=lambda v: abs(v - b.x))
    if not b.ground:
        return go(m, b, x, to, stop=0.2)
    if abs(b.z) > m.BANK and abs(b.z) > m.BANK + 0.8:
        return go(m, b, b.x, way * -(m.BANK + 0.5))
    if abs(x - b.x) < 1.6 and abs(b.x) < 9.5:
        return 0, way, True, False
    if row is None:
        return IDLE
    mine = m.under(b.x, b.z)
    return go(m, b, mine[1], rows[row]) if mine else IDLE


def blaze(m, i, b):
    hot = [p for p, f in zip(m.HOUSES, m.fire) if f > 0]
    to = near(b, m.WELLS if not m.water[i] else hot)
    if not to:
        return IDLE
    if abs(to[0] - b.x) > 2 and min(abs(b.z - z) for z in (-9, -3, 3, 9)) > 0.6 and max(abs(b.x), abs(b.z)) < 9:  # ra lối giữa hai dãy nhà rồi mới chạy ngang
        return go(m, b, b.x, min((-9, -3, 3, 9), key=lambda z: abs(z - b.z) + abs(z - to[1]) * 0.5), stop=0.1)
    return go(m, b, *to)


def powder(m, i, b):
    here, hot = m.cell(b), {c for k in m.kegs for c in m.reach(k[1], m.power(k[3]))} | {c for f in m.flames for c in f[1]}

    def way(goal, bad=()):
        """Ô kế tiếp trên đường ngắn nhất tới một ô thỏa goal."""
        back, line = {here: None}, [here]
        for c in line:
            if goal(c):
                while back[c] not in (None, here):
                    c = back[c]
                return c
            for d in m.beside(c):
                if d not in back and d not in m.pillars and d not in m.crates and d not in bad:
                    back[d] = c
                    line.append(d)

    if here in hot:
        to = way(lambda c: c not in hot)
    else:
        blast = m.reach(here, m.power(i))
        prey = blast & m.crates or any(j != i and m.cell(o) in blast for j, o in m.here)
        if prey and not any(k[3] == i for k in m.kegs) and way(lambda c: c not in blast | hot, hot) is not None and m.rng.random() < 0.3:
            return 0, 0, True, False
        to = way(lambda c: any(d in m.crates for d in m.beside(c)), hot) if not any(k[3] == i for k in m.kegs) else here
    if to is None:
        return IDLE
    x, z = m.spot(to)
    dx, dz = x - b.x, z - b.z
    d = math.hypot(dx, dz)
    return (dx / d, dz / d, False, False) if d > 0.2 else IDLE


def tin(m, i, b):
    if m.hook[i]:
        return IDLE
    first = next((q for far in range(2, 40) for q in [m.caught(*m.tip(i, far / 2))] if q), None)
    return 0, 0, first is not None and first[1] not in ("keg", "stone") and m.rng.random() < 0.25, False


def bowls(m, i, b):
    if m.state != "aim" or not m.bag[i] or m.left > m.AIM - 1:
        return IDLE
    jack, miss = m.balls[0], ((m.round * 7 + m.bag[i] * 3 + i * 5) % 7 - 3) / 3  # mỗi viên lệch một kiểu
    dx, dz = jack[2] - b.x, b.z - jack[3]
    off = math.atan2(dx, dz) + 0.05 * miss - m.aim[i]
    if abs(off) > 0.02:
        return max(-1, min(1, off * 12)), 0, False, False
    want = math.sqrt(2 * m.DRAG * max(1, math.hypot(dx, dz) - 1.4)) + 0.4 * miss
    return 0, 0, abs(m.pace(m.force(i)) - want) < 0.5, False


def barrow(m, i, b):
    if m.state != "think" or i not in m.inside or m.pick[i] or m.left > 1.5:
        return IDLE
    return 0, 0, len(m.path) + sum(c in m.OMENS for c in m.path) > 1 + (i + m.trip - 1) % 4 * 2, False


def fence(m, i, b):
    line = m.trail[i]
    prey = near(b, [m.spot(c) for j, t in enumerate(m.trail) if j != i for c in t])
    if prey and math.hypot(prey[0] - b.x, prey[1] - b.z) < 3.5:
        return go(m, b, *prey, stop=0)
    if len(line) < 9 + 2 * i:  # đi vòng qua những điểm đổi theo giờ, đủ dài thì về nhà khép rào
        a = int(m.t / 1.1) * 2.4 + i * 1.7
        return go(m, b, math.cos(a) * 8.5, math.sin(a) * 8.5, stop=0)
    return go(m, b, *near(b, [m.spot(c) for c, o in enumerate(m.land) if o == i]), stop=0)


def masque(m, i, b):
    ring = m.RINGS[(int(m.t / 4.5) * (i + 2) + i) % 5]
    prey = m.suspect(i)
    if prey is not None and m.rng.random() < (0.05 if prey < len(m.bodies) else 0.002):  # tinh mắt hơn đoán bừa, nhưng vẫn có lúc nhầm
        return 0, 0, True, False
    if m.t * 0.7 % 1 < 0.15 or math.hypot(ring[0] - b.x, ring[1] - b.z) < 1:
        return IDLE
    a = round(math.atan2(ring[1] - b.z, ring[0] - b.x) / (math.pi / 4)) * math.pi / 4
    return math.cos(a), math.sin(a), False, False


def dover(m, i, b):
    slide = m.v[i] ** 2 / (2 * m.TURF[m.turf][1])
    return 0, 0, m.state == "run" and b.z - slide < m.EDGE + ((m.round * 5 + i * 3) % 8) * 0.35 - 0.1, False


def play(m, i, clumsy=False):
    """Bước đi của người thứ i. clumsy: phản xạ kém, để màn mẫu cho thấy cả lúc thua."""
    b = m.bodies[i]
    if not b.alive or m.t < 0 or clumsy and m.t % 3 > 1.2:
        return IDLE
    if m.zone is not None and math.hypot(b.x, b.z) > max(m.zone - 1, 0.5) and (m.id != "colors" or not m.drop and m.left > 1):
        x, z, act, dash = go(m, b, 0, 0)
        return (-x, -z, act, dash) if m.mut == "reverse" else (x, z, act, dash)
    box = near(b, [(x, z) for _, x, z in m.boxes])
    if box and math.hypot(box[0] - b.x, box[1] - b.z) < (2.5 if m.elimination else 5) and m.floor((b.x + box[0]) / 2, (b.z + box[1]) / 2):
        x, z, act, dash = go(m, b, *box, stop=0.1)
        return (-x, -z, act, dash) if m.mut == "reverse" else (x, z, act, dash)
    x, z, act, dash = globals().get(m.id, wander)(m, i, b)
    return (-x, -z, act, dash) if m.mut == "reverse" else (x, z, act, dash)


# ---- máy chơi bàn cờ ----
PACE = 1.2  # máy nghĩ chừng này giây rồi mới làm, để người chơi kịp thấy


def board(g):
    """Ván đang chờ máy thì làm đúng một việc thay máy, qua cùng những hàm người chơi dùng. Gọi mỗi khung hình."""
    since, rng, me = g.now - g.deadline + g.total, g.rng, g.turn
    ai = [i for i, p in enumerate(g.players) if p.get("bot") and not p["out"]]
    if since < PACE or not ai:
        return
    if g.phase == "jobs":
        for i in ai:
            g.first_job(g.players[i], rng.randrange(3))
    elif g.phase == "order":
        i = next((i for i in ai if not g.first[i]), None)
        if i is not None and since > PACE + 0.7 * ai.index(i):  # lần lượt từng máy
            g.first_roll(i)
    elif g.phase == "vote":
        for i in ai:
            g.vote(i, rng.randrange(2))
    elif g.phase == "rose":
        for i in ai:
            g.pluck(i, rng.randrange(2))
    elif g.phase == "ask" and g.offer["host"] in ai:
        g.reply(g.offer["host"], agree(g))
    elif g.phase == "price" and g.offer["host"] in ai:
        g.mark(g.offer["host"], rng.choice((0, 25, 50)))
    elif g.phase == "bid":
        i = next((i for i in g.offer["can"] if i in ai), None)
        if i is not None:
            g.bid(i, g.offer["need"]) if g.offer["need"] <= worth_to(g, i) else g.fold(i)
    elif me in ai and g.phase == "fork":
        g.take(max(range(len(g.offer["ways"])), key=lambda k: landing(g, g.offer["ways"][k]["end"])))
    elif me in ai and g.phase == "buy":
        g.decide(wants(g))
    elif me in ai and g.phase == "roll":
        turn(g)


def turn(g):
    """Trước khi đổ xúc xắc: trả nợ, xây nhà, hỏi mua mảnh cuối, tố giác, dùng đồ; mỗi lần gọi làm một việc."""
    p, me, rng = g.cur, g.turn, g.rng
    if p["debt"] and p["money"] > p["debt"] + 800:
        g.repay()
    can = [x for x in g.sites() if p["money"] - x[1] > 700]
    if can:
        return g.build(max(can, key=lambda x: x[1])[0])
    last = [w for w in g.wishes() if p["money"] - w[1] > 600]
    if last and rng.random() < 0.5:
        return g.ask_last(*rng.choice(last))
    for k, q in enumerate(g.players):
        left = [n for n, h in enumerate(q["hints"]) if not h[1]]
        if k != me and len(left) in (1, 2) and p["money"] > 1500 and rng.random() < 0.4:  # còn hai dòng nghi vấn trở xuống mới dám tố
            g.accuse(k, rng.choice(left))
            if g.phase != "roll":
                return
    foes = [i for i, q in enumerate(g.players) if i != me and not q["out"] and not q["immune"]]
    for slot in range(len(p["items"])):
        if rng.random() < 0.5:
            g.use_item(slot, max(foes, key=lambda i: (g.solid(i) if g.castle else 0, g.worth(i))) if foes else None)
            if g.phase != "roll":
                return
    g.roll()


def landing(g, end):
    """Rẽ lối này thì dừng ở chỗ tốt cỡ nào."""
    if end < 0 or g.tiles[end]["type"] != "land" or g.owner[end] == g.turn:
        return 0
    return 1 if g.owner[end] < 0 else -g.rent(end)


def danger(g, k):
    """Bàn Trung Cổ: người k chỉ còn thiếu một bộ màu là thắng."""
    return g.castle and g.solid(k) >= g.rules["sets"] - 1


def worth_to(g, i):
    """Giá cao nhất người i chịu trả trong cuộc đấu giá đang mở."""
    lots = g.offer.get("fire") or [g.offer["tile"]]
    mine = {j for js in g.sets(i)[1].values() for j in js}
    return min(g.players[i]["money"] * 0.75, sum(g.value(j) * (4 if j in mine else 1.9) for j in lots))


def agree(g):
    """Chủ nhà trả lời: bán mảnh cuối của bộ màu, hay lá Cuộc đời hỏi tới mình."""
    o, rng = g.offer, g.rng
    if "fee" in o:  # Trung Cổ: bị đòi chiếm đất. Ô nằm trong nhóm màu đang gom, hoặc người kia sắp thắng, thì giữ nếu còn dư tiền
        group, me = g.tiles[o["tile"]]["group"], o["host"]
        pair = sum(k == me for k, t in zip(g.owner, g.tiles) if t.get("group") == group) > 1
        return g.players[me]["money"] - o["fee"] < 500 or not (pair or danger(g, g.turn) or rng.random() < 0.5)
    if "plea" not in o:
        return not danger(g, g.turn) and rng.random() < 0.4
    if o["life"] == "physic":
        return g.players[o["host"]]["money"] > 2 * o["plea"]
    return o["life"] == "romeo" or rng.random() < 0.2  # nhường con, nhường bạn đời thì hiếm khi


def wants(g):
    """Người đang tới lượt có nhận lời mời trên thẻ không."""
    o, p, rng = g.offer, g.cur, g.rng
    if "bail" in o:
        return p["money"] > 1500
    if "jobs" in o:
        return False  # hết quyền chọn thì game bốc đại một nghề
    left = p["money"] - o["cost"]
    if "life" in o:
        if o["life"] in ("doctor", "ransom", "widow"):
            return True
        if o["life"] in ("sellpub", "indenture"):
            return left < 500
        if o["life"] in ("marry", "child", "shop", "house", "study", "insure"):
            return left > 400
        return left > 800 and rng.random() < 0.5
    if "rent" in o:  # đất người khác: đáng lấy khi đủ bộ cho mình hoặc phá bộ của người sắp thắng
        host = g.owner[o["tile"]]
        near = o["tile"] in {j for js in g.sets(g.turn)[1].values() for j in js}
        return left - o["rent"] > 300 and rng.random() < (0.85 if near or danger(g, host) else 0.25)
    return left > 150
