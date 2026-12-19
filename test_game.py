"""Chạy: python test_game.py"""
import random

from game import ARENA, AWARD_COUNT, BAG, CHOICES, EVENTS, GOJAIL, ITEMS, JAIL, JOBLESS, JOBS, RINGS, START_MONEY, Game
from minigames import BUSH, MINIGAMES, MUTATORS, PAD, TERRAINS

RING_TILES = sum(n for _, n in RINGS)


def play(seed, n, money):
    rng = random.Random(seed)
    g = Game(rng)
    for i in range(n):
        g.add_player(f"P{i}")
    g.start(10)
    for p in g.players:
        p["money"] = money
    now, minis = 0.0, 0
    for _ in range(200_000):
        if g.phase == "over":
            break
        if g.phase == "roll":
            if rng.random() < 0.5 and not g.used:
                g.use_item(rng.randrange(3), rng.randrange(n))
            if g.phase == "roll":
                g.roll()
        elif g.phase == "buy":
            g.decide(rng.random() < 0.8)
        elif g.phase == "fork":
            g.take(rng.randrange(2))
        elif g.phase == "intro":
            minis += 1
            for p in g.players:
                g.ready(p)
        elif g.phase != "mini":
            now = g.deadline
        now += 1 / 30
        g.tick(now, 1 / 30, [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.random() < 0.1) for _ in g.players])
        g.public()
        assert all(p["money"] >= 0 for p in g.players), "tiền âm"
        assert all(not g.players[o]["out"] for o in g.owner if o >= 0), "người phá sản còn đất"
    assert g.phase == "over", f"ván không kết thúc, kẹt ở {g.phase}"
    assert minis or money < START_MONEY  # vốn thấp có thể phá sản ngay vòng đầu
    return any(p["out"] for p in g.players)


def test_full_games():
    assert any([play(s, 2 + s % 3, START_MONEY if s % 2 else 100) for s in range(40)]), "cần ít nhất một ván có phá sản"


def test_rent_and_bankrupt():
    g = Game(random.Random(1))
    for n in "AB":
        g.add_player(n)
    g.start(10)
    a, b, c = (i for i, t in enumerate(g.tiles) if t.get("group") == 0)  # giá 60, 70, 80
    g.owner[a] = g.owner[b] = 0
    assert g.rent(a) == 270
    g.owner[c] = 0
    assert g.rent(a) == 540  # đủ bộ màu x2
    g.round = 3
    assert g.rent(a) == 1080  # lạm phát 50% mỗi vòng
    g.players[0]["money"] = 10
    g.pay(0, 30, 1)  # bán ô rẻ nhất được 30
    assert g.players[0]["money"] == 10 and g.owner[a] == -1 and g.owner[b] == 0
    g.pay(0, 999, 1)
    assert g.players[0]["out"] and g.players[1]["money"] == START_MONEY + 30 + 10 + 35 + 40


def test_every_character_has_its_model():
    import re
    import server
    source = (server.HERE / "chars.js").read_text("utf8")
    ids = re.findall(r'\["(\w+)", "', source)
    assert len(ids) == len(set(ids)) == server.CHARS and all(f"/pets/animal-{k}.glb" in server.FILES for k in ids)
    kit = re.search(r"const KIT = \[(.*?)\];", (server.HERE / "props.js").read_text("utf8"), re.S)[1]
    assert all(f"/kit/{k}.glb" in server.FILES for k in re.findall(r'"([\w-]+)"', kit))
    assert all((server.HERE / name).is_file() for name, _ in server.FILES.values())


def test_map_changes_every_game():
    g, seen = Game(random.Random(3)), set()
    for _ in range(50):
        g.reset()
        seen.add(str(g.tiles))
        assert len(g.tiles) == len(g.owner) > RING_TILES
        assert [g.tiles[i]["type"] for i in (0, JAIL, ARENA, GOJAIL, RINGS[1][0], RINGS[2][0])] == ["go", "jail", "arena", "gojail", "go", "go"]
        assert {t["key"] for t in g.tiles if t["type"] == "event"} == set(EVENTS)
        for i, t in enumerate(g.tiles):
            if i < RING_TILES:
                assert t["tier"] == sum(i >= off for off, _ in RINGS) - 1
            if "to" in t:
                assert g.tiles[t["to"]]["tier"] == t["tier"] + (1 if t["type"] == "ladder" else -1)
        lands = [t for t in g.tiles if t["type"] == "land"]
        assert len({t["name"] for t in lands}) == 36
        assert all(sum(t["group"] == k for t in lands) == 3 for k in range(12))
        at = [(t["x"], t["z"]) for t in g.tiles]
        assert len(set(at)) == len(at)
        for off, n in RINGS:  # mỗi tầng là một đường liền khép kín, không tự chạm
            loop = at[off:off + n]
            for i, (x, z) in enumerate(loop):
                near = {k for k, (a, b) in enumerate(loop) if abs(a - x) + abs(b - z) == 1}
                assert near == {(i - 1) % n, (i + 1) % n}
        step = lambda i, j: abs(at[i][0] - at[j][0]) + abs(at[i][1] - at[j][1]) == 1
        assert all(step(i, j) and g.tiles[j]["tier"] == t["tier"] for i, t in enumerate(g.tiles) for j in t["next"])
        forks = [i for i, t in enumerate(g.tiles) if len(t["next"]) > 1]
        assert sum(i < RINGS[1][0] for i in forks) >= 2 and any(RINGS[1][0] <= i < RINGS[2][0] for i in forks)
        for i in forks:  # lối tắt nhập lại phía trước, gần hơn đường chính và không né được ô đầu tầng
            j, k = g.tiles[i]["next"][1], 1
            while j >= RING_TILES:
                j, k = g.tiles[j]["next"][0], k + 1
            assert j - i > k and g.behind(j, j - i) == i
        kinds = [(t["tier"], t["type"]) for t in g.tiles if "to" in t]
        assert [kinds.count(k) for k in ((0, "ladder"), (1, "ladder"), (1, "slide"), (2, "slide"))] == [3, 2, 1, 2]
        assert all("to" not in g.tiles[t["to"]] for t in g.tiles if "to" in t), "thang dẫn thẳng vào thang"
    assert len(seen) == 50


def started(n=3):
    g = Game(random.Random(5))
    for i in range(n):
        g.add_player(f"P{i}")
    g.start(10)
    g.chain, g.treasure = 0, -100  # cất kho báu để các test tiền không bị ảnh hưởng
    for t in g.tiles:
        t["next"] = t["next"][:1]  # bỏ ngã rẽ cho dễ tính
    return g


def test_walk_stays_on_tier():
    g = started()
    p = g.cur
    p["pos"] = 50
    g.walk(5)
    assert p["pos"] == 3 and p["money"] == START_MONEY + 200
    p["pos"] = 100
    g.walk(20)  # đúng một vòng tầng đỉnh
    assert p["pos"] == 100 and p["money"] == START_MONEY + 200 + 150


def test_fork():
    g = started()
    p = g.cur
    g.tiles[3]["next"].append(RING_TILES)
    g.tiles[RING_TILES]["next"] = [10]
    p["pos"] = 1
    g.walk(5)
    assert p["pos"] == 3 and g.path["tiles"] == [2, 3]
    g.then()
    assert g.phase == "fork" and [w["end"] for w in g.offer["ways"]] == [6, 11]
    for bad in (2, -1, None, True, "1"):
        g.take(bad)
        assert g.phase == "fork"
    g.take(1)
    assert p["pos"] == 11 and g.path["tiles"] == [RING_TILES, 10, 11] and g.offer is None and g.then == g.land
    g.take(0)  # bấm trễ: không có tác dụng
    assert p["pos"] == 11 and p["stats"]["steps"] == 5
    p["pos"] = 1
    g.walk(2)  # dừng đúng ngã rẽ: lượt sau mới hỏi
    assert p["pos"] == 3 and g.then == g.land
    g.walk(4)
    g.then()
    g.then()  # hết giờ: đi đường chính
    assert p["pos"] == 7
    assert g.behind(RING_TILES, 1) == 3 and g.behind(10, 1) == 9


def test_events():
    g = started()
    a, b, c = g.players
    a["money"], b["money"], c["money"] = 1500, 3000, 1500
    g.event("thief")
    assert (a["money"], b["money"]) == (1700, 2800)
    g.event("revolution")
    assert a["money"] == b["money"] == c["money"] == 2000
    g.event("rich")
    assert a["money"] == 1800
    g.event("freeze")
    assert a["skip"] == "freeze"
    g.begin_roll()
    assert a["skip"] == "" and g.icon == "freeze" and g.phase == "show"  # mất đúng một lượt
    a["pos"], b["pos"], c["pos"] = 5, 40, 40
    g.event("swap")
    assert a["pos"] == 40 and 5 in (b["pos"], c["pos"])
    x, y = [i for i, t in enumerate(g.tiles) if t["type"] == "land"][:2]
    g.event("landswap")  # chưa ai có đất: không lỗi
    g.owner[x], g.owner[y] = 0, 1
    g.event("landswap")
    assert (g.owner[x], g.owner[y]) == (1, 0)
    g.owner[y], g.level[x] = -1, 1
    g.event("meteor")
    assert (g.owner[x], g.level[x]) == (1, 0)
    g.event("meteor")
    assert g.owner[x] == -1
    g.event("meteor")  # không còn đất: không lỗi
    lad = next(i for i, t in enumerate(g.tiles) if t["type"] == "ladder")
    a["pos"] = lad
    g.event("ladder")
    g.then()
    assert a["pos"] == g.tiles[lad]["to"] and a["fly"]
    for key in ("hole", "back"):
        a["pos"] = 33
        g.event(key)
        g.then()
        assert a["pos"] != 33


def test_life():
    g = started()
    a, b, c = g.players
    assert len({p["job"] for p in g.players}) == 3 and a["salary"] == JOBS[a["job"]]
    g.offer = {"life": "marry", "cost": 200}
    g.decide(True)
    assert a["married"] and a["money"] == START_MONEY and b["money"] == START_MONEY - 100
    g.choose("child", 0)
    assert a["kids"] in (1, 2) and g.worth(0) == START_MONEY + 500 + 400 * a["kids"]
    a.update(job="Shipper", salary=100, kids=1)
    g.payday()
    assert a["money"] == START_MONEY + 60
    a["kids"] = 9
    g.payday()
    assert a["money"] == START_MONEY + 60  # tiền nuôi con không làm âm lương
    g.offer = {"life": "invest", "cost": 400}
    g.decide(False)
    assert a["money"] == START_MONEY + 60 and g.offer is None
    a.update(job=JOBLESS, salary=0)
    g.choose("hop", 0)
    assert a["job"] in JOBS
    for key, (cost, *_) in CHOICES.items():  # không mời món quá túi tiền
        a["money"] = 0
        for _ in range(30):
            g.offer = None
            g.life()
            assert not g.offer or g.offer["cost"] == 0
            a["money"] = 0


def test_mutators():
    seen = {cls(4, random.Random(s)).mut for cls in MINIGAMES for s in range(30)}
    assert seen == {None, *MUTATORS}
    m = next(m for m in (MINIGAMES[5](2, random.Random(s)) for s in range(99)) if m.mut == "reverse")
    m.t, x = 0, m.bodies[0].x
    m.step(0.1, [(1, 0, False), (0, 0, False)])
    assert m.bodies[0].x < x


def plain(id, n=4):
    """Mini game đã bắt đầu, không biến tấu, trên địa hình đầu tiên (kim tự tháp, không xoay)."""
    cls = next(c for c in MINIGAMES if c.id == id)
    for s in range(999):
        m = cls(n, random.Random(s))
        if m.mut is None and (not cls.terrain or m.map is TERRAINS[0]):
            m.t, m.bomb_every = 1, 0
            return m


def test_terrain_layouts():
    for t in TERRAINS:
        hit = lambda x, z, r: any(abs(x - b[0]) < b[2] + r and abs(z - b[1]) < b[3] + r and b[4] < 1.5 for b in t["blocks"])
        for x, z in [(10.3, 10.3), *t["pads"], *t["portals"]]:
            assert not hit(x, z, 0.45), ("bị khối chặn", x, z)
        assert all(not hit(x, z, 0) for x, z in t["bushes"])
        assert all(abs(v) < 12 - PAD for p in t["pads"] + t["portals"] for v in p)
        assert all(abs(v) < 12 - BUSH + 0.1 for p in t["bushes"] for v in p)


def test_terrain_physics():
    m = plain("crown")
    b, still = m.bodies[0], (0, 0, False)

    def run(inp, secs):
        for _ in range(int(secs * 30)):
            m.step(1 / 30, [inp] + [still] * 3)

    b.x, b.z = 7.0, 0.0
    run((-1, 0, False), 2)  # chạy dưới gầm cầu, tới chân kim tự tháp thì bị chặn
    assert b.y == 0 and abs(b.x - 3.85) < 0.1
    b.z = 1.5  # ra khỏi gầm cầu, không thì cụng đầu
    run((-1, 0, True), 0.04)
    run((-1, 0, False), 0.7)
    assert b.y == 1.2 and m.holder is None  # nhảy lên được tầng 1
    run((-1, 0, True), 0.04)
    run((-1, 0, False), 0.4)
    b.z = 0.3
    run(still, 0.6)
    assert b.y == 2.4 and m.holder is b  # lên đỉnh lấy vương miện
    score = b.score
    run(still, 1)
    assert b.score > score
    m.fling(b, 1, 0, 13)
    assert m.holder is None and b.stun
    m.take(b)
    b.x, b.z, b.y, b.stun, b.vx, b.vz = 6.0, 4.9, 0.0, 0.0, 0.0, 0.0
    run(still, 0.2)
    score = b.score
    run(still, 1)
    assert b.hidden and b.score == score  # núp bụi thì không có điểm
    b.x, b.z = 0.0, 4.7
    run(still, 0.3)
    assert b.y > 2  # bệ nhún
    b.x, b.z, b.y, b.vy, b.port = 10.9, 0.0, 0.0, 0.0, 0.0
    run(still, 0.1)
    assert b.x < -10  # cổng dịch chuyển


def test_paint_bomb():
    m = plain("paint")
    m.cells = [0] * len(m.cells)
    m.on_blast(0, 0)
    assert 5 < m.cells.count(-1) < 40


def test_new_minigames():
    idle = (0, 0, False)
    m = plain("snowball")
    a, b = m.bodies[:2]
    a.x, a.z, a.fx, a.fz, b.x, b.z = -2.0, 10.0, 1, 0, 2.0, 10.0
    for k in range(15):
        m.step(1 / 30, [(0, 0, k == 0)] + [idle] * 3)
    assert a.score == 1 and b.stun and not m.balls

    m = plain("colors")
    m.target, m.cells, m.left = 2, [2] * 6 + [0] * 30, 0.01
    m.bodies[0].x = m.bodies[0].z = -8.0
    m.bodies[1].x = m.bodies[1].z = 5.0
    for _ in range(40):
        m.step(1 / 30, [idle] * 4)
    assert m.bodies[0].alive and not m.bodies[1].alive

    m = plain("walls")
    m.next, m.walls = 99, [[1, -5.0, 1, 2.4, [4.0], 1.5]]
    for k, b in enumerate(m.bodies):
        b.x, b.z = (4.0, 0.0) if k == 0 else (-6.0 + 2 * k, 0.0)
    for _ in range(90):
        m.step(1 / 30, [idle] * 4)
    assert [b.alive for b in m.bodies] == [True, False, False, False] and m.done

    m = plain("goals")
    m.next, m.balls = 99, [[-7.0, 2.5, -20.0, 0.0]]
    m.step(0.1, [idle] * 4)
    assert [b.score for b in m.bodies] == [4, 5, 5, 5]
    m.bodies[0].score, m.balls = 1, [[-7.0, 2.5, -20.0, 0.0]]
    m.step(0.1, [idle] * 4)
    assert not m.bodies[0].alive and m.places() == [3, 0, 0, 0]
    m.balls = [[-8.0, 2.5, -20.0, 0.0]]
    m.step(0.1, [idle] * 4)
    assert m.balls[0][2] > 0  # khung của người bị loại thành tường

    m = plain("balloon")
    a = m.bodies[0]
    a.x = a.z = 0.5
    for _ in range(12):  # 0.4 giây: 3 lần bơm, chưa tới ngưỡng nổ
        m.step(1 / 30, [(0, 0, True)] + [idle] * 3)
    assert m.size[0] == 3 and a.score == 0
    a.x, a.z = m.homes[0]
    m.step(1 / 30, [idle] * 4)
    assert a.score == 3 and m.size[0] == 0

    m = plain("moles")
    a = m.bodies[0]
    for kind, want in (("mole", 1), ("gold", 4), ("bad", 2)):
        m.next, m.up = 99, [[1, 0, 0, kind, 1.0]]
        a.x, a.z, a.y, a.vy, a.stun = 0.0, 0.0, 1.0, -2.0, 0.0
        m.step(1 / 30, [idle] * 4)
        assert a.score == want and not m.up

    m = plain("chicks")
    x, z = m.homes[0]
    m.flock = [[x * 9.0, z * 9.0, 0.0, 0.0, 9.0], [0.0, 0.0, 0.0, 0.0, 9.0]]
    m.step(1 / 30, [idle] * 4)
    assert [b.score for b in m.bodies] == [1, 0, 0, 0]
    m.bodies[0].x, m.bodies[0].z, far = -1.0, 0.0, m.flock[1][0]
    m.step(1 / 30, [idle] * 4)
    assert m.flock[1][0] > far  # gà chạy khỏi người

    m = plain("simon")
    m.cmd, m.left, m.held = "left", 9, [(-1, 0, False)] + [idle] * 3
    m.step(1 / 30, [(-1, 0, False), (-1, 0, False), (1, 0, False), idle])  # giữ sẵn phím thì không tính
    assert m.marks == [0, 1, -1, 0] and [b.score for b in m.bodies] == [0, 2, 0, 0]
    m.cmd, m.left, m.marks = "stop", 0.01, [0] * 4
    m.step(1 / 30, [(-1, 0, False), idle, (1, 0, False), idle])
    assert [b.score for b in m.bodies] == [1, 3, 1, 1]


def test_red_light():
    cls = next(c for c in MINIGAMES if c.id == "redlight")
    m = cls(3, random.Random(1))
    m.t, m.light, m.next, m.grace = 1, "red", 9, 0
    m.bodies[0].z = m.bodies[1].z = 0.0
    m.step(1 / 30, [(0, -1, False), (0, 0, False), (0, 0, False)])
    assert m.bodies[0].z == m.START and m.bodies[1].z == 0  # chỉ người còn chạy bị phạt
    m.light, m.bodies[1].z = "green", m.GOAL
    m.step(1 / 30, [(0, 0, False)] * 3)
    assert m.places()[1] == 0


def test_items():
    g = started()
    a, b, c = g.players

    def use(key, target=1):
        a["items"], g.used, g.phase = [key], False, "roll"
        g.use_item(0, target)
        return not a["items"]

    b["items"] = []
    b["pos"] = 2
    assert use("rocket") and b["pos"] == 49 and b["money"] == START_MONEY - 400
    assert g.phase == "show" and g.then == g.resume_roll
    b["pos"] = 52 + 18  # giữa tầng 2 rơi xuống giữa tầng 1
    assert use("punch") and b["pos"] == 26 and not b["skip"]
    assert use("punch") and b["pos"] == JAIL and b["skip"] == "jail"
    b["skip"] = ""
    assert use("ice") and b["skip"] == "freeze"
    assert use("magnet") and a["money"] == START_MONEY + 300
    x = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[x], g.level[x] = 1, 1
    assert use("hammer") and (g.owner[x], g.level[x]) == (1, 0)
    assert use("hammer") and g.owner[x] == -1
    assert use("hammer")  # hết đất: hụt, không lỗi
    b["items"], money = ["shield"], b["money"]
    assert use("magnet") and b["money"] == money and b["items"] == []  # khiên đỡ một lần
    for bad in (0, 9, -1, None, "1", True):  # tự bắn mình, sai mục tiêu
        assert bad is True or not use("rocket", bad)
    assert not use("shield")
    c["out"] = True
    assert not use("rocket", 2)
    c["out"] = False
    a["items"], g.used, g.phase = ["boost", "boost"], False, "roll"
    g.use_item(0, None)
    g.resume_roll()
    g.use_item(0, None)
    assert a["items"] == ["boost"]  # mỗi lần đổ chỉ một món
    a["pos"], g.doubles = 0, 0
    g.roll()
    assert a["pos"] == 2 * sum(g.dice) and not a["boost"]


def test_mine():
    g = started()
    a, b, _ = g.players
    a["items"], a["pos"], g.phase = ["mine"], 0, "roll"
    g.use_item(0, None)
    g.land()
    assert 0 in g.mines  # chủ đứng lên không nổ
    g.turn, b["pos"] = 1, 0
    g.land()
    assert b["money"] == START_MONEY - 400 and a["money"] == START_MONEY + 400 and not g.mines


def test_bag_limit():
    g = started()
    p = g.cur
    p["items"] = ["ice"] * BAG
    g.give(0)
    assert len(p["items"]) == BAG and p["money"] == START_MONEY + 100
    assert all(p["items"] and p["items"][0] in ITEMS for p in g.players)  # đầu ván ai cũng có một món


def test_gifts_never_reward_losing():
    g = started()

    def gifts(places):
        for p in g.players:
            p["items"] = []
        g.mini = type("M", (), {"places": lambda self: places})()
        g.end_mini()
        return [len(p["items"]) for p in g.players]

    assert gifts([2, 0, 1]) == [0, 1, 0]
    assert gifts([0, 0, 2]) == [1, 1, 0]
    assert gifts([0, 0, 0]) == [0, 0, 0]  # cùng đứng yên để hòa thì không được gì
    for p, money in zip(g.players, (5000, 100, 3000)):
        p.update(items=[], money=money, salary=0)
    g.payday()
    assert [len(p["items"]) for p in g.players] == [0, 1, 0]  # quà gỡ gạc cho người nghèo nhất


def test_winner_rolls_first():
    def after(g, places):
        g.mini = type("M", (), {"places": lambda self: places})()
        g.end_mini()
        g.after_mini()
        return g.turn, g.queue

    g = started(4)
    g.queue = [0, 1, 2, 3]  # vòng mới
    assert after(g, [3, 1, 0, 2]) == (2, [1, 3, 0]) and g.phase == "roll"  # cả vòng theo xếp hạng
    g.queue = [0, 3]  # giữa vòng, người 1 đã đi: thêm một lượt, rồi những người còn lại theo hạng
    assert after(g, [3, 0, 1, 2]) == (1, [3, 0])
    g.next_turn()
    assert g.turn == 3
    g.queue = [0, 1, 2, 3]
    assert {after(g, [0, 0, 2, 3])[0] for _ in range(40) if g.queue.clear() is None and g.queue.extend(range(4)) is None} == {0, 1}  # đồng hạng: bốc thăm
    g.queue = [0, 1, 2, 3]
    assert after(g, [0, 0, 0, 0]) == (0, [1, 2, 3])  # hòa cả bàn: thứ tự cũ
    g.players[1]["out"] = True
    g.queue = [0, 2, 3]
    assert after(g, [3, 0, 2, 1]) == (3, [2, 0])  # người phá sản thắng thì người sống cao hạng nhất đi trước
    seen = set()
    for _ in range(3):  # hết hàng đợi mới sang vòng
        r = g.round
        seen.add(g.turn)
        g.next_turn()
    assert seen == {0, 2, 3} and g.round == r + 1 and g.then == g.start_mini


def test_last_place_cannot_use_items():
    g = started()
    g.queue = [0, 1, 2]

    def finish(places):
        g.mini = type("M", (), {"places": lambda self: places})()
        g.end_mini()
        g.after_mini()
        for p in g.players:
            p["items"] = ["boost"]

    def can_use(pid):
        g.turn, g.phase, g.used = pid, "roll", False
        g.use_item(0, None)
        return not g.players[pid]["items"]

    finish([2, 0, 1])
    assert [can_use(i) for i in range(3)] == [False, True, True]
    g.queue = [0, 1, 2]
    finish([0, 1, 2])
    assert [can_use(i) for i in range(3)] == [True, True, False]  # mini game sau thì mở khóa
    g.queue = [0, 1, 2]
    finish([0, 0, 0])
    assert all(can_use(i) for i in range(3))


def test_treasure():
    g = started()
    p = g.cur
    p["pos"], g.treasure, g.pot = 49, 2, 900  # đi vòng qua ô 0
    g.walk(4)
    assert p["money"] == START_MONEY + 200  # dừng ngay trước rương: chưa được
    g.walk(3)
    assert p["money"] == START_MONEY + 200 + 900 and g.treasure not in (2, p["pos"])
    g.treasure, money = 60, p["money"]
    g.walk(12)
    assert p["money"] == money  # rương ở tầng khác
    g.fly(60)
    assert p["money"] > money


def test_awards():
    g = started()
    a, b, c = g.players
    for q in g.players:
        q["money"] = 1000
    b["stats"].update(jail=3, hits=2)
    c["stats"]["steps"] = 50
    g.finish()
    assert g.phase == "show" and g.prize == 350 and sorted(i for _, i in g.awards) == [1, 1, 2]
    while g.phase != "over":
        g.tick(g.deadline)
    assert (a["money"], b["money"], c["money"]) == (1000, 1700, 1350) and b["medals"] == 2
    g = started()
    g.players[1]["out"] = g.players[2]["out"] = True
    g.finish()
    assert g.phase == "over"  # chỉ còn một người: thắng luôn, không trao giải
    assert AWARD_COUNT == 3


def test_event_chain_stops():
    g = started()
    g.cur["pos"] = next(i for i, t in enumerate(g.tiles) if t["type"] == "ladder")
    g.chain = 3
    g.land()
    assert g.then == g.end_turn


def test_idle_minigames_end():
    for cls in MINIGAMES:
        for n in (2, 3, 4):
            m = cls(n, random.Random(n))
            while not m.done:
                m.step(1 / 30, [(0, 0, False)] * n)
                m.snapshot()
                assert m.t < m.dur + 1
            assert len(m.places()) == n and min(m.places()) == 0


def test_ties_share_place():
    m = MINIGAMES[2](4, random.Random(0))
    for b, s in zip(m.bodies, (5, 9, 5, 1)):
        b.score = s
    assert m.places() == [1, 0, 1, 3]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
