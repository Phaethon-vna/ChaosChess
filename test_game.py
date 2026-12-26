"""Chạy: python test_game.py"""
import copy
import json
import math
import os
import random
import re
import tempfile
from pathlib import Path

os.environ["HOSO"] = os.path.join(tempfile.mkdtemp(), "ho-so.db")  # kiểm tra không được đụng vào hồ sơ thật

import anhquoc
import game

from game import CITIES, LINKS, ARENA, AWARD_COUNT, BAG, CARDS, CHOICES, EVENTS, FATES, GOJAIL, ITEMS, JAIL, JOBLESS, JOBS, RINGS, START_MONEY, Game, make_loop
from castlegames import CASTLE_GAMES
from minigames import BUSH, MINIGAMES, Mini, MUTATORS, PAD, TERRAINS

ALL_GAMES = MINIGAMES + CASTLE_GAMES  # ba đảo và Trung Cổ

game.AID = game.RICH_TAX = 0  # vặt lông đại gia và thuế người giàu có bài riêng
game.PROPERTY_TAX = 0, 0, 0
game.VOLATILITY = game.LITTER = game.SPENDING = 0  # giá đất, đồ rơi, thuế nhà đất và chi tiêu cũng vậy
game.MEET = 0  # chạm mặt là ngẫu nhiên, có bài kiểm tra riêng; các bài khác tắt đi cho dễ tính
RING_TILES = sum(n for _, n in RINGS)


def play(seed, n, money, rounds=10, castle=False, rules=()):
    rng = random.Random(seed)
    g = Game(rng)
    for i in range(n):
        g.add_player(f"P{i}")
    g.picked[castle].update(rules)
    g.start(rounds, castle)
    for p in g.players:
        p["money"] = money
    now, minis = 0.0, 0
    for _ in range(200_000):
        if g.phase == "over":
            break
        if g.phase == "roll":
            if g.sites() and rng.random() < 0.7:
                g.build(rng.choice(g.sites())[0])
            if rng.random() < 0.5 and not g.used:
                g.use_item(rng.randrange(3), rng.randrange(n))
            if g.phase == "roll":
                g.roll()
        elif g.phase == "buy":
            g.decide(rng.random() < 0.8)
        elif g.phase == "price":
            g.mark(g.offer["host"], rng.choice((0, 25, 50, 100)))
        elif g.phase == "bid":
            k = rng.choice(g.offer["can"])
            g.bid(k, g.offer["need"]) if rng.random() < 0.5 else g.fold(k)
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
    assert minis or money < START_MONEY or rules  # vốn thấp có thể phá sản ngay vòng đầu
    return any(p["out"] for p in g.players)


def test_full_games():
    assert any([play(s, 2 + s % 3, START_MONEY if s % 2 else 100) for s in range(40)]), "cần ít nhất một ván có phá sản"


def test_paths_are_roomy():
    for seed in range(8):
        for _, n in RINGS:
            path = make_loop(n, random.Random(seed))
            assert len(set(path)) == n
            for i, (x, y) in enumerate(path):  # hai nhánh đường luôn cách nhau ít nhất hai ô trống
                for j, (a, b) in enumerate(path):
                    assert max(abs(x - a), abs(y - b)) > 2 or min((i - j) % n, (j - i) % n) < 5


def test_rent_and_bankrupt():
    g = Game(random.Random(1))
    for n in "AB":
        g.add_player(n)
    g.start(10)
    a, b, c = sorted((i for i, t in enumerate(g.tiles) if t.get("group") == 0), key=lambda i: g.tiles[i]["price"])  # giá 60, 70, 80
    g.owner[a] = g.owner[b] = 0
    assert g.rent(a) == 270
    g.owner[c] = 0
    assert g.rent(a) == 540  # đủ bộ màu x2
    g.round = 3
    assert g.rent(a) == round(540 * (1 + game.PEAK * 2 / 9))  # vòng 3/10: tăng 2/9 chặng đường tới mức cuối ván
    g.players[0]["money"] = 10
    g.pay(0, 30, 1)  # thiếu 20: bán tháo ô rẻ nhất cho ngân hàng được 18, rồi tới ô kế được 21
    g.players[1]["on"] = False  # không ai đấu giá
    g.end_turn()
    assert g.players[0]["money"] == 19 and g.owner[a] == g.owner[b] == -1 and g.owner[c] == 0
    g.round = 8  # 1/3 cuối của ván 10 vòng
    g.pay(0, 999, 1)
    g.end_turn()
    assert g.players[0]["out"] and g.players[1]["money"] == START_MONEY + 30 + 19 + 24


def test_no_early_elimination():
    """Trước 1/3 cuối ván, vỡ nợ thì được cứu trợ và ghi nợ chứ không bị loại; tổng tài sản không tự nhiên tăng."""
    for rounds in (5, 10, 20, 40):
        g = started()
        g.rounds, a = rounds, g.players[0]
        for g.round in range(1, rounds + 1):
            if a["out"]:
                break
            a["money"], owed, rich = 100, a["debt"], g.players[1]["money"]
            g.pay(0, 5000, 1)
            assert g.players[1]["money"] == rich + 100
            if g.round <= rounds - min(6, round(rounds / 3)):
                assert not a["out"] and a["money"] == 1000 and a["debt"] == owed + 1000 and g.worth(0) == -owed
        assert a["out"] and g.round == rounds - min(6, round(rounds / 3)) + 2  # vòng đầu của 1/3 cuối bị loại, vòng sau nữa thì dừng
        g.round = rounds
        land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
        assert g.base_rent(land, 0) == g.tiles[land]["price"] * 4.5 * (1 + game.PEAK)  # vòng cuối ván nào cũng đắt như nhau


def test_debt_is_due():
    g = started()
    a = g.cur
    g.round, a["money"], a["salary"] = 2, 0, 0
    g.pay(0, 100)
    assert (a["money"], a["debt"], a["due"]) == (1000, 1000, 6)
    g.rounds = 40
    fined = lambda r: (setattr(g, "round", r), g.payday(), a["debt"])[2]  # payday chạy khi vòng r bắt đầu
    assert [fined(r) for r in (3, 6, 7, 8, 11)] == [1000, 1000, 1200, 1200, 1400] and not a["out"] and g.public()["players"][0]["lose"] == 15
    g.turn, g.phase, a["money"] = 0, "roll", 1150
    g.repay()
    assert (a["money"], a["debt"]) == (50, 300)  # trả được bao nhiêu hay bấy nhiêu, tròn $100
    g.repay()
    assert (a["money"], a["debt"]) == (50, 300)
    worth, a["money"] = g.worth(0) + 950, 1000
    g.repay()
    assert a["debt"] == 0 and g.worth(0) == worth  # trả nợ không làm đổi tổng tài sản
    assert fined(20) == 0
    g.phase, a["debt"] = "move", 500
    g.repay()
    assert a["debt"] == 500  # chỉ trả được lúc tới lượt, trước khi đổ xúc xắc


def test_debt_too_long_loses():
    for rounds, limit in ((5, 2), (10, 3), (15, 5), (20, 7)):
        g = started()
        a, g.rounds, g.round = g.players[0], rounds, 1
        g.owner[land := next(i for i, t in enumerate(g.tiles) if t["type"] == "land")] = 0
        g.lend(a)
        for g.round in range(2, limit + 2):
            g.payday()
            assert not a["out"], (rounds, g.round)
        g.round = limit + 2
        g.payday()
        assert not a["out"] and g.sales  # còn đất thì được bán tháo để trả nợ đã
        a["debt"] = g.sales[0][1] = 99999
        g.next_turn()
        while g.phase == "bid":
            g.then()
        assert a["out"] and a["money"] == a["debt"] == 0 and g.owner[land] == -1 and "PHÁ SẢN" in g.msg
    g = started(2)  # còn hai người: vỡ nợ là thua ngay, ván kết thúc
    g.round = 2
    g.pay(0, 99999, 1)
    assert g.players[0]["out"] and g.duel
    g.next_turn()
    assert g.phase == "over"
    g = started(2)  # cả hai cùng nợ quá lâu thì vẫn còn một người thắng
    for p in g.players:
        g.lend(p)
    g.round, g.queue = 8, []
    g.next_turn()
    assert sum(p["out"] for p in g.players) == 1 and not g.queue[1:]
    g.tick(g.deadline)
    assert g.phase == "over"


def test_revive_once():
    """Phá sản thì nghỉ hai vòng rồi quay lại với tiền nợ, mỗi người một lần; còn hai người thì thôi."""
    def rounds_on(n=1):
        for _ in range(n):
            g.queue = []
            g.next_turn()

    g = started(4)
    a, b, c, d = g.players
    g.round = 2
    g.bust(0)
    assert a["back"] == 4
    rounds_on()
    assert a["out"] and g.round == 3 and 0 not in g.queue
    rounds_on()
    assert not a["out"] and a["revived"] and a["money"] == a["debt"] == 1000 and 0 in g.queue and "HỒI SINH" in g.msg
    g.bust(0)
    assert a["back"] == 0
    rounds_on(3)
    assert a["out"]  # chỉ một lần
    g.bust(1)
    rounds_on(3)
    assert b["out"]  # chỉ còn c và d: không hồi sinh ai nữa
    g = started(4)
    g.round = 9
    g.bust(0)
    rounds_on(2)
    assert g.players[0]["out"] and g.round == 11  # hết ván rồi thì quay lại cũng không còn lượt


def test_bankrupt_only_watch():
    """Người phá sản không có mặt trong mini game: không ai thấy, chạm, hay bị họ phá; không phải bấm sẵn sàng; không ảnh hưởng thưởng."""
    import bots
    for cls in ALL_GAMES:
        for absent in ((0,), (3,)):
            m = cls(4, random.Random(2), absent)
            m.t, ghost = 0.0, absent[0]
            push = [(1, 0, True, True) if i == ghost else bots.play(m, i) for i in range(4)]
            while not m.done and m.t < 20:
                m.step(1 / 30, [push[i] if i == ghost else bots.play(m, i) for i in range(4)])
                assert not m.snapshot()["b"][ghost][3], cls.id
    g = started(4)
    g.round = 2
    g.bust(1)
    g.start_mini()
    assert g.mini.bodies[1].ghost and len(g.mini.alive) == 3
    for i in (0, 2, 3):
        g.ready(g.players[i])
    assert g.deadline == g.now
    g.mini.places = lambda: [2, 0, 1, 3]
    cash = [p["money"] for p in g.players]
    g.end_mini()
    assert [p["money"] - c for p, c in zip(g.players, cash)] == [200, 0, 300, 100] and [r["i"] for r in g.result] == [2, 0, 3]


def test_new_four():
    idle, dt = (0, 0, False), 1 / 30
    m = plain("lava")
    a, b = m.bodies[:2]
    a.x, a.z, a.y, b.x, b.z, b.y = 0.0, 0.0, 2.4, 10.0, 0.0, 0.0
    m.state, m.left = "lava", 1.0
    m.step(dt, [idle] * 4)
    assert a.score == 2 and b.score == 1 and b.stun and b.alive
    m.calm, b.y = [0.0] * 4, 0.0
    m.step(dt, [idle] * 4)
    assert not b.alive and a.alive

    m = plain("draw")
    m.state, m.word, m.left = "wait", 2, 5
    m.step(dt, [(0, 0, True)] + [idle] * 3)
    assert m.marks[0] == -1 and m.bodies[0].stun  # mắc lừa chữ giả
    m.state, m.word = "fire", 0
    m.step(dt, [idle, (0, 0, True), idle, idle])
    m.step(dt, [idle, idle, (0, 0, True), idle])
    assert [b.score for b in m.bodies] == [0, 3, 2, 0] and m.marks == [-1, 1, 2, 0]

    m = plain("glass")
    a = m.bodies[0]
    assert all(abs(x - y) < 2 for x, y in zip(m.safe, m.safe[1:]))
    a.x, a.z = m.spot(0, m.safe[0])
    for _ in range(10):
        m.step(dt, [idle] * 4)
    assert a.z < 8 and a.y == 0 and not any(m.holes)  # ô thật đứng được
    a.x, a.z = m.spot(0, (m.safe[0] + 1) % 3)
    for _ in range(60):
        m.step(dt, [idle] * 4)
    assert a.z == m.START and sum(h > 0 for h in m.holes) == 1 and a.score == 0
    a.z, a.y, a.stun = -8.3, 0.0, 0.0
    m.step(dt, [idle] * 4)
    assert a.score == 1 and a.z == m.START

    m = plain("spicy")
    m.hot = [0.1, 0.7, 0.999, 0.1]
    m.step(dt, [(0, 0, True)] * 3 + [idle])
    assert [b.score for b in m.bodies[:2]] == [1, 2] and m.bodies[2].stun and m.bodies[2].score == 0 and m.bodies[3].score == 0


def test_shields_are_rare():
    g = Game(random.Random(4))
    g.heat = lambda: 1  # đầu ván thiếu hai món đánh văng người
    got = [g.draw_item() for _ in range(4000)]
    assert set(got) == set(ITEMS) and 0.03 < got.count("shield") / 4000 < 0.07 and got.count("ice") / 4000 > 0.1


def test_every_character_has_its_model():
    import re
    import server
    source = (server.HERE / "chars.js").read_text("utf8")
    ids = re.findall(r'\["(\w+)", "', source.split("];")[0])
    assert len(ids) == len(set(ids)) == server.CHARS and all(f"/pets/animal-{k}.glb" in server.FILES for k in ids)
    skins, hats, gears = (re.search(rf"const {k} = \[(.*?)\];", source, re.S)[1].count("[") for k in ("SKINS", "HATS", "GEARS"))
    team = re.search(r"const TEAM = \[(.*)\];", (server.HERE / "client.js").read_text("utf8"))[1]
    assert (skins, hats, gears, team.count("[")) == (server.SKINS, server.HATS, server.GEARS, server.COLORS)
    kit = re.search(r"const KIT = \[(.*?)\];", (server.HERE / "props.js").read_text("utf8"), re.S)[1]
    assert all(f"/kit/{k}.glb" in server.FILES for k in re.findall(r'"([\w-]+)"', kit))
    assert all((server.HERE / name).is_file() for name, _ in server.FILES.values())


def test_every_event_has_its_sound():
    import re
    import game
    import minigames
    import server
    sounds = set(re.findall(r"^  (\w+): \(", (server.HERE / "sound.js").read_text("utf8"), re.M))
    used = set(re.findall(r'sfx\("(\w+)"', (server.HERE / "client.js").read_text("utf8")))
    need = {f"tw_{k}" for k in (*game.TWISTS, *game.ISLES)} | {f"box_{k}" for k in minigames.BOXES} | set(EVENTS) | {"ladder", "slide", "chance", "life", "job", "gift", "tax", "arena", "salary", "award"}
    assert not (used | need) - sounds
    tunes = re.findall(r'tune: "(.*?)"', (server.HERE / "sound.js").read_text("utf8"))
    assert len(tunes) == 7 and all(len(t.replace(" ", "")) == 64 and not set(t) - set("xyz1234567abcdefg. ") for t in tunes)
    songs, lists = re.findall(r"^  (\w+): \{ bpm", (server.HERE / "sound.js").read_text("utf8"), re.M), re.search(r"PLAYLIST = (\{.*?\});", (server.HERE / "sound.js").read_text("utf8"), re.S)[1]
    files = dict(re.findall(r'(\w+): "(music/[\w.-]+)"', (server.HERE / "sound.js").read_text("utf8")))
    assert len(files) == 17 and all(f"/{f}" in server.FILES for f in files.values())  # bài thu sẵn có thật và server gửi được
    assert set(re.findall(r'"(\w+)"', lists)) <= set(songs) | set(files) and all(set(b) <= set("13568.") for b in re.findall(r'bass: "(.*?)"', (server.HERE / "sound.js").read_text("utf8")))


def test_shared_music_folder():
    """Thư mục nhạc của chủ phòng: tên có dấu vẫn đúng, file không phải nhạc và đường dẫn đi ra ngoài thì không gửi."""
    import tempfile
    from pathlib import Path
    from urllib.parse import quote, unquote
    import server
    old = server.HERE, server.NHAC
    with tempfile.TemporaryDirectory() as d:
        try:
            server.HERE = Path(d)
            server.NHAC = {"board": server.HERE / "nhac" / "ban-co", "castle": server.HERE / "nhac" / "trung-co", "mini": server.HERE / "nhac" / "mini-game", "theme": server.HERE / "nhac" / "chu-de"}
            assert server.songs("board") == {}  # chưa có thư mục cũng không lỗi
            server.NHAC["board"].mkdir(parents=True)
            for name in ("Tiệc 100% vui.MP3", "ghi chú.txt"):
                (server.NHAC["board"] / name).write_bytes(b"x")
            (path, (file, mime)), = server.songs("board").items()
            assert unquote(quote(path)) == path and (server.HERE / file).read_bytes() == b"x" and mime == "audio/mpeg"
            assert "/nhac/ban-co/../../server.py" not in server.songs("board")
        finally:
            server.HERE, server.NHAC = old


def test_full_castle_game_of_four():
    play(0, 4, START_MONEY, 0, True)


def test_full_castle_game_of_three():  # tách riêng để hai ván chạy song song
    play(1, 3, START_MONEY, 0, True)


def test_castle_board():
    """Bàn Trung Cổ: một vòng vuông khép kín 52 ô xếp như cờ tỷ phú cổ điển; chơi lại ván thường thì về ba đảo."""
    g, seen = Game(random.Random(4)), set()
    brown = lambda i: g.tiles[i]["group"]
    for i in range(4):
        g.add_player(f"P{i}", on=True)
    for _ in range(50):
        g.start(0, True)
        seen.add(str(g.tiles))
        assert g.public()["castle"] and len(g.tiles) == len(g.owner) == len(g.level) == len(g.market) == 52 and 0 < g.treasure < 52
        assert [g.tiles[i]["type"] for i in (0, 13, 26, 39)] == ["go", "jail", "park", "gojail"] and g.jail == 13
        assert [i for i, t in enumerate(g.tiles) if t.get("kind") == "coach"] == [6, 19, 32, 45] and [i for i, t in enumerate(g.tiles) if t.get("kind") == "works"] == [15, 35]
        assert [i for i, t in enumerate(g.tiles) if t["type"] == "chance"] == [9, 22, 28, 48] and [i for i, t in enumerate(g.tiles) if t["type"] == "life"] == [2, 18, 33, 42]
        assert all(sum(t.get("group") == k for t in g.tiles) == 3 for k in range(10)) and brown(1) == brown(3) == brown(4) != brown(5) == brown(7) == brown(8) and brown(49) == brown(50) == brown(51)
        assert not [t for t in g.tiles if t["type"] == "tax"]
        at = [(t["x"], t["z"]) for t in g.tiles]
        assert len(set(at)) == 52
        for i, t in enumerate(g.tiles):
            j, = t["next"]
            assert j == (i + 1) % 52 and abs(at[i][0] - at[j][0]) + abs(at[i][1] - at[j][1]) == 1 and t["tier"] == 0
        lands = [t for t in g.tiles if "build" in t]
        assert len(lands) == 30 and [(t["name"], t["price"]) for t in lands] == [one for group in game.CASTLE for one in group]
        assert [t["price"] for t in lands] == sorted(t["price"] for t in lands)
        assert not any({"Phi công", "Nông dân", "Kế toán"} & set(p["pick"]) for p in g.players)
        for key in game.TWISTS:  # tình huống nói về đảo, tầng thì không bao giờ bốc trúng
            g.deck = [key]
            g.stir()
            assert g.twist not in game.NOT_CASTLE
    assert len(seen) == 1  # bàn cổ điển, ván nào cũng như nhau
    g.reset()
    g.start(10)
    assert not g.castle and g.jail == JAIL and len(g.tiles) == len(g.owner) > RING_TILES


def test_castle_eras():
    """Từ vòng 5, cứ 8 vòng một thời loạn, báo trước cho cả bàn và chỉ rút tình huống của thời đó; thời hai và thời bốn là thời căng; sau bốn thời thì Loạn luật tới hết ván."""
    used = [k for era in game.ERAS.values() for k in era[3]]
    own = [k for name, era in game.ERAS.items() if name not in game.TENSE for k in era[3]]  # thời căng mượn tình huống của các thời kia
    assert len(own) == len(set(own)) and all(len(set(e[3])) == len(e[3]) for e in game.ERAS.values()) and game.CASTLE_ONLY <= set(own) and set(used) <= set(game.TWISTS) - game.NOT_CASTLE and game.CASTLE_ONLY <= set(used)
    orders = set()
    for seed in range(40):
        g = Game(random.Random(seed))
        for i in range(3):
            g.add_player(f"P{i}")
        g.start(0, True)
        g.surprise()
        orders.add(tuple(g.eras))
        assert g.era is None and len(set(g.eras)) == game.ERA_MAX + 1 and g.eras[0] in ("war", "broke", "lost") and g.eras[-1] == "lawless" and [k in game.TENSE for k in g.eras] == [False, True, False, True, False]
        for g.round in range(2, 60):
            want = None if g.round < 5 else g.eras[min(4, (g.round - 5) // 8)]
            assert g.era == want
            g.queue, g.msg = [1, 2], "tin đầu vòng"
            g.surprise()
            fresh = g.round in (5, 13, 21, 29, 37)
            assert (g.icon == "era") == fresh
            if fresh:
                assert g.public()["era"] == [*game.ERAS[want][:3]] and ("hết ván" if g.round == 37 else f"vòng {g.round + 7}") in g.msg
                g.tick(g.deadline)
            assert g.icon == "twist" and g.twist in (game.ERAS[want][3] if want else game.MILD)
    assert len(orders) > 20  # ván nào cũng một kiểu khác
    g = started(3)
    for seed in range(200):
        g.rng, g.round = random.Random(seed), 1 + seed % 20
        g.stir()
        assert g.twist not in game.CASTLE_ONLY and g.public()["era"] is None  # bàn ba đảo không có


def test_castle_tense():
    """Bốn thời căng: tiền thuê dồn lên, lời tố phù thủy nhảy qua lại, cướp biển nhắm người giàu nhất, cả bàn giấu tay chọn hoa; hết thời là hết luật."""
    def scene(era, at=1, money=(4000, 6000, 1000)):
        g = castle_game(4000)
        g.eras, g.round = [era, "war", "fire", "broke", "lawless"], 4 + at
        for p, m in zip(g.players, money):
            p.update(money=m, items=[], married=False, kids=0, job="Shipper")
        g.players[0]["pos"], g.players[1]["pos"], g.players[2]["pos"] = 20, 24, 45
        g.owner[1], g.meet = 1, None
        g.rng.random = lambda: 0.99  # không chạm mặt
        g.msg = ""
        return g
    g = scene("steam")
    base = g.rent(1) / (1.15 * (1 + game.CASTLE_RISE * 4))
    for at in range(1, 9):
        g.round = 4 + at
        assert abs(g.rent(1) - base * (1 + 0.15 * at) * (1 + game.CASTLE_RISE * (3 + at))) <= 2 and g.public()["stake"] == [None, f"Tiền thuê đang +{15 * at}%"]
    g.round = 13
    assert g.public()["stake"] is None and g.rise == 1 + game.CASTLE_RISE * 12

    first = set()
    for seed in range(30):
        g = scene("witch")
        g.players[2]["out"], g.rng = True, random.Random(seed)
        g.surprise(True)
        assert g.accused == g.public()["stake"][0]
        first.add(g.accused)
    assert first == {0, 1}  # ai còn chơi cũng có thể bị tố đầu tiên
    g = scene("witch")
    g.surprise(True)
    g.accused = 1
    g.turn, g.twist, g.players[0]["pos"], g.players[1]["pos"] = 0, None, 20, 24
    g.walk(6)
    assert g.accused == 0 and "phù thủy" in g.msg  # đi ngang người bị tố thì dính
    g.players[0]["pos"], g.players[1]["pos"] = 20, 24
    g.walk(6)
    assert g.accused == 1  # đang bị tố mà đi ngang ai thì đẩy sang người đó
    g.players[0]["pos"], g.players[1]["pos"] = 20, 40
    g.walk(6)
    assert g.accused == 1  # xa quá thì thôi
    cash, pot = g.players[1]["money"], g.pot
    g.queue, g.sales, g.meet = [], [], None
    g.next_turn()
    assert g.public()["stake"] is None and g.icon == "verdict" and g.round == 5 and g.players[1]["money"] == cash - int(cash * 0.25) and g.pot == pot + int(cash * 0.25)
    g.tick(g.deadline)
    assert g.round == 6 and g.judged == 5  # phạt đúng một lần rồi mới sang vòng
    g.round = 13
    g.surprise(True)
    assert g.accused is None and g.public()["stake"] is None

    g = scene("pirates")
    g.owner[3] = 2
    assert g.leader() == 1 and g.owed(1) == g.rent(1) // 2 and g.owed(3) == g.rent(3)
    g.walk(6)
    assert g.players[1]["money"] == 4800 and g.players[0]["money"] == 5200 and "giấy phép" in g.msg
    g = scene("pirates", money=(9000, 4000, 1000))
    g.walk(6)
    assert [p["money"] for p in g.players] == [9000, 4000, 1000]  # chính người giàu nhất đi thì không ai cướp ai

    def roses(picks, at=2, out=(), money=(4000, 6000, 1000, 3000), thorn=1):
        g = scene("roses", at)
        g.add_player("P3", on=True)
        g.players[3].update({k: v for k, v in g.players[0].items() if k not in ("name", "color")}, pos=30)
        for i, (p, m) in enumerate(zip(g.players, money)):
            p.update(money=m, out=i in out)
        g.queue, g.thorn = [], thorn
        text = g.public()["stake"][1]
        g.next_turn()
        if g.phase == "rose":
            assert "Cuối vòng này" in text and g.public()["rose"] == {"bet": g.rose_bet(), "done": [], "shown": None}
            for k, c in enumerate(picks):
                g.pluck(k, 2), g.pluck(k, True), g.pluck(k, c)
                if g.phase == "rose":  # người khác chỉ biết ai đã chọn, không biết hoa nào
                    assert g.public()["rose"] == {"bet": g.rose_bet(), "done": list(range(k + 1)), "shown": None}
                    g.pluck(k, 1 - c)  # chọn rồi không đổi được
        return g, [p["money"] for p in g.players]
    bet = roses((0, 0, 0, 0))[0].rose["bet"]
    assert bet == roses((0,))[0].rose_bet() and bet < 1000
    g, cash = roses((0, 0, 1, 0))
    assert cash == [4000 - bet, 6000 - bet, 1000 + 3 * bet, 3000 - bet] and g.icon == "verdict" and g.public()["rose"]["shown"] == [0, 0, 1, 0] and "P2 phản cả bàn" in g.msg
    now = g.round
    g.tick(g.deadline)
    assert g.round == now + 1  # chọn đúng một lần
    g, cash = roses((0, 1, 1, 0))
    assert cash == [4000, 6000, 1000, 3000] and g.thorn == 2 and g.rose_bet() == 2 * bet and f"${2 * bet}" in g.msg
    assert roses((0, 1, 1, 0), thorn=4)[0].thorn == 4
    g, cash = roses((1, 1, 1, 1), thorn=2)
    assert cash == [m - min(m, 2 * bet) for m in (4000, 6000, 1000, 3000)]
    assert g.thorn == 1 and "rương" in g.msg
    g, cash = roses((0, 0, 1, 0), money=(50, 6000, 1000, 0))
    assert cash == [0, 6000 - bet, 1000 + bet + 50, 0] and not g.sales  # thiếu tiền thì góp hết túi, không thành nợ
    g, cash = roses((0, 1, 1), out=(3,))
    assert cash[0] == 4000 + 2 * bet  # ba người vẫn chơi được
    assert roses((0, 1), out=(2, 3))[0].rose is None  # hai người thì không có phe ít hơn
    assert roses((0, 0, 0, 0), at=1)[0].rose is None
    g, _ = roses((0, 0))  # có người không chọn: hết giờ thì bốc giùm rồi lật
    assert g.phase == "rose" and g.public()["rose"]["done"] == [0, 1]
    g.tick(g.deadline)
    assert g.icon == "verdict" and None not in g.public()["rose"]["shown"]
    g.pluck(0, 1)  # lật rồi thì thôi
    g, _ = roses((0, 0, 0))
    g.players[3]["on"] = False
    g.pluck(3, 0)
    assert g.icon == "verdict"

    g = scene("war")
    assert g.public()["stake"] is None and g.verdict() == ""


def test_castle_quests():
    """Mật lệnh: ai cũng có một việc riêng và năm dòng nghi vấn, chỉ mình biết dòng nào thật; mọi loại việc đều làm được đúng như lời."""
    g = castle_game()
    for i, k in ((1, 0), (3, 0), (4, 1), (5, 1), (8, 2)):
        g.owner[i] = k
    a, b, c = g.players
    b.update(married="Anne", kids=2, shop=50)
    g.enlist()
    for k, p in enumerate(g.players):
        assert len(p["hints"]) == game.HINTS == len({t for t, _ in p["hints"]}) and [p["quest"]["text"], False] in p["hints"]
        assert "quest" not in g.public()["players"][k] and g.secret(k)["text"] in [t for t, _ in g.public()["players"][k]["hints"]]
    assert g.secret(-1) is None and str(g.public()).count("'till'") == 0

    def scene(key, on=None):
        """Người 0 giữ mật lệnh key, còn thiếu đúng một lần là xong; hai người kia không giữ gì."""
        g = castle_game()
        g.enlist()
        a, b, c = g.players
        for p in (b, c):
            p["quest"] = None
        for i, k in ((3, 0), (4, 1), (5, 1), (8, 2)):
            g.owner[i] = k
        g.level[4] = 1
        b.update(married="Anne", kids=2, shop=50)
        for p in g.players:
            p.update(pos=0, items=["punch", "ice"])
        on = g.tiles[on]["name"] if key in ("visit", "own", "hold") else on
        a["quest"] = {"key": key, "on": on, "art": "", "text": "việc", "need": 1, "have": 0, "prize": 200, "till": 99}
        g.watch()
        g.counted, g.queue, a["quest"]["have"] = g.round, [1, 2], 0
        return g, a, b, c

    def visit(g, k, i, seize=False):
        g.turn, g.cur["pos"] = k, i
        g.land()
        if g.phase == "buy":
            g.decide(seize)
        if g.phase == "ask":
            g.reply(g.offer["host"], True)
    late = lambda g, *cash: ([p.update(money=m) for p, m in zip(g.players, cash)], setattr(g, "queue", []), setattr(g, "counted", 0))
    mini = lambda g, *places: (g.introduce(MINIGAMES[0]), setattr(g.mini, "places", lambda: list(places)), g.end_mini())
    jail = lambda g, k: (setattr(g, "turn", k), g.go_jail())
    do = {
        "rentfrom": (1, lambda g: visit(g, 1, 3)), "payto": (1, lambda g: visit(g, 0, 4)), "hit": (1, lambda g: g.use_item(1, 1)), "seize": (1, lambda g: visit(g, 0, 4, True)),
        "beat": (1, lambda g: mini(g, 1, 2, 0)), "meet": (1, lambda g: (setattr(g, "meet", 1), g.greet())), "above": (1, lambda g: late(g, 500, 400, 900)), "block": (1, lambda g: (g.owner.__setitem__(1, 1), g.owner.__setitem__(4, 1), late(g, 1, 1, 1))),
        "broke": (1, lambda g: g.lend(g.players[1])), "cell": (1, lambda g: jail(g, 1)), "mate": (1, lambda g: g.players[1].update(married=False)), "kid": (1, lambda g: g.players[1].update(kids=1)), "pub": (1, lambda g: g.players[1].update(shop=0)),
        "land": (1, lambda g: g.owner.__setitem__(5, -1)), "wall": (1, lambda g: g.level.__setitem__(4, 0)),
        "visit": (10, lambda g: visit(g, 0, 10)), "own": (10, lambda g: g.owner.__setitem__(10, 0)), "hold": (3, lambda g: late(g, 1, 1, 1)), "build": (None, lambda g: (g.owner.__setitem__(1, 0), g.owner.__setitem__(4, 0), g.level.__setitem__(4, 0), g.build(1))),
        "refuse": (None, lambda g: (setattr(g, "turn", 0), g.players[0].update(pos=10), g.land(), g.decide(False))),
        "chest": (None, lambda g: g.loot()), "jailed": (None, lambda g: jail(g, 0)), "double": (None, lambda g: (setattr(g.rng, "randint", lambda a, b: 2), g.roll())), "win": (None, lambda g: mini(g, 0, 1, 2)), "last": (None, lambda g: mini(g, 2, 1, 0)),
        "poorest": (None, lambda g: late(g, 1, 5, 9)), "richest": (None, lambda g: late(g, 9, 5, 1)), "framed": (None, lambda g: (setattr(g, "turn", 1), g.accuse(0, next(k for k, h in enumerate(g.players[0]["hints"]) if h[0] != "việc")))),
        "snitch": (None, lambda g: (g.players[1].update(quest=dict(g.players[0]["quest"], text="x", key="?"), hints=[["x", False]]), g.accuse(1, 0))),
    }
    assert list(do) == list(game.QUESTS)
    for key, (on, act) in do.items():
        g, a, b, c = scene(key, on)
        g.watch()
        assert not a["quest"]["have"], key  # chưa làm thì chưa tính
        act(g)
        g.watch()
        assert a["quest"]["have"] >= 1, key
        was, news = a["money"], g.report()
        assert a["money"] == was + g.scaled(200) and a["quest"] is None and a["orders"] == 1 and "việc" in news and not g.report(), key
    g = scene("broke", 1)[0]
    g.players[0]["quest"]["have"] = 1
    g.next_turn()
    assert g.phase == "show" and g.icon == "quest" and g.queue == [1, 2]  # báo cho cả bàn rồi mới tới lượt sau
    g.tick(g.deadline)
    assert g.turn == 1 and g.players[0]["quest"] is None
    g.enlist()
    assert g.players[0]["quest"] and g.players[0]["quest"]["have"] == 0
    first = [p["quest"] for p in g.players]
    g.enlist()
    assert [p["quest"] for p in g.players] == first  # chưa xong thì giữ nguyên
    g.round += game.QUEST_LIFE
    g.enlist()
    assert all(p["quest"]["key"] != q["key"] for p, q in zip(g.players, first))  # để quá lâu thì đổi việc khác
    g.players[1].update(quest={**g.players[1]["quest"], "key": "cell", "on": 2, "till": 99})
    g.players[2]["out"] = True
    g.enlist()
    assert g.players[1]["quest"]["on"] != 2 and g.players[2]["quest"] is None


def test_castle_minigames():
    """Bàn Trung Cổ có bộ mini game riêng, không trò nào chung với ba đảo; mỗi trò đúng luật đã ghi."""
    assert len(CASTLE_GAMES) >= 23 and not {c.id for c in MINIGAMES} & {c.id for c in CASTLE_GAMES}
    for castle, pool in ((True, CASTLE_GAMES), (False, MINIGAMES)):
        g, seen = started(4), set()
        g.lay(castle)
        for _ in pool:
            g.start_mini(forced=True)
            seen.add(type(g.mini))
        assert seen == set(pool)
        line = []
        for _ in range(2 * len(pool)):
            g.start_mini(forced=True)
            line.append(type(g.mini))
        assert line[:len(pool)] == line[len(pool):]  # gặp lại một trò thì phải cách trọn một bộ
    still = [(0, 0, False)] * 4
    # Hang rồng: vàng đang ôm chỉ tính khi ra khỏi vòng, gặp lửa thì mất
    m = plain("dragon")
    a, b, *_ = m.bodies
    m.left, m.purse[0], m.purse[1] = 9, 7.0, 7.0
    a.x, a.z, b.x, b.z = 8, 0, -3, 0
    m.step(1 / 30, still)
    assert a.score == 7 and b.score == 0 and m.purse[1] > 7
    m.state, m.left = "fire", 1
    m.step(1 / 30, still)
    assert m.purse[1] == 0 and b.score == 0 and b.stun and a.score == 7
    # Mê cung: ô nào cũng tới được, tường không đi xuyên được, chạm hoa thì được 1 điểm và hoa đổi chỗ
    for seed in range(30):
        m = next(c for c in CASTLE_GAMES if c.id == "maze")(4, random.Random(seed))
        assert len(m.far(0)) == m.CELLS ** 2
    m = plain("maze")
    was = m.rose
    m.bodies[2].x, m.bodies[2].z = m.spot(was)
    m.step(1 / 30, still)
    assert [b.score for b in m.bodies] == [0, 0, 1, 0] and m.rose != was
    # Trộm bánh: lính thấy thì mất 2 bánh và về góc, sau lưng lính thì không sao
    m = plain("tarts")
    m.tarts, m.next = [], 9
    m.guards = [[0.0, 0.0, 0.0, 9.0, 0.0]]
    a, b, *_ = m.bodies
    for k, x in ((a, 3), (b, -3)):
        k.x, k.z, k.score, k.safe = x, 0, 5, 0
    m.step(1 / 30, still)
    assert (a.score, b.score) == (3, 5) and abs(a.x) > 9 and b.x == -3
    # Mưa tên: núp sau ụ gỗ thì sống, đứng trống thì mất một mạng; cùng trụ tới cuối thì ai nhiều mạng hơn thì hơn
    m = plain("volley")
    a, b, c, d = m.bodies
    (sx, sz), m.dir, m.state, m.left = m.spots[0], 0, "aim", 0.01
    a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z = sx + 2, sz, sx - 2, sz, -9, 0.5, 9, -9
    m.step(1 / 30, still)
    assert [k.score for k in m.bodies] == [3, 2, 2, 2] and m.places() == [0, 1, 1, 1]
    # Dịch hạch: chạm là lây, người lây được 4 điểm; ai cũng bệnh thì chữa khỏi rồi tới lượt người khác
    m = plain("plague")
    m.state, m.left, m.sick = "run", 9, [True, False, False, False]
    m.touch(m.bodies[0], m.bodies[1])
    m.touch(m.bodies[2], m.bodies[3])
    assert m.sick == [True, True, False, False] and m.given[0] == 1
    m.touch(m.bodies[1], m.bodies[2])
    assert not m.sick[2]  # vừa nhiễm còn choáng thì chưa lây được cho ai
    m.bodies[1].stun = 0
    m.touch(m.bodies[1], m.bodies[2]), m.touch(m.bodies[1], m.bodies[3])
    m.step(1 / 30, still)
    assert m.state == "rest" and not any(m.sick) and [b.score for b in m.bodies] == [4, 8, 0, 0]
    # Bắn cung: trúng bia được điểm, trúng Sheriff bị trừ, không xuống dưới 0
    m = plain("archery")
    m.wait_for = dict.fromkeys(m.ROWS, 99)
    for kind, points, want in (("far", 4, 4), ("sheriff", -3, 1), ("sheriff", -3, 0)):
        a = m.bodies[0]
        m.marks, a.cool = [[99, a.x, 1.5, kind, 0, points, 1.0]], 0
        for k in range(20):
            m.step(1 / 30, [(0, 0, k == 0)] + still[1:])
        assert a.score == want and not m.marks, kind
    # Đua ngựa: phải bấm luân phiên hai phím; không nhảy thì vấp rào
    m = plain("derby")
    for _ in range(9):
        m.tap(0, "l")
    m.tap(1, "l"), m.tap(1, "r"), m.tap(1, "l")
    assert m.pace[1] > 2.9 * m.pace[0]
    m.run[0], m.pace[0] = m.W + m.HEDGES[0] - 0.05, 9
    m.step(1 / 30, still)
    assert m.trips[0] == 1 and m.bodies[0].stun
    # Bàn Tròn: chia đều, một kẻ cướp ôm trọn, hai kẻ cướp trắng tay còn người chia được đền
    m = plain("table")
    for keys, want in (("llll", [3, 3, 3, 3]), ("rlll", [12, 0, 0, 0]), ("rrll", [0, 0, 3, 3]), ("rrrl", [0, 0, 0, 6]), ("rrrr", [0, 0, 0, 0])):
        m.state, m.picks, m.round = "pick", [None] * 4, 1
        for i, k in enumerate(keys):
            m.tap(i, k), m.tap(i, "l")  # chọn rồi thì không đổi được
        assert m.extra()[5] is None  # chưa ai được biết ai chọn gì
        assert m.share() == want, keys


def test_castle_minigames_three():
    """Bảy trò cho đủ 70 vòng: thuốc súng, mỏ thiếc, ném bi, kho báu, rào đất, vũ hội, vách đá."""
    still = [(0, 0, False)] * 4
    press = lambda *who: [(0, 0, k in who) for k in range(4)]
    # Thuốc súng: cột đá chặn lửa, thùng gỗ đầu tiên cháy; trúng người khác 3 điểm, trúng mình mất 2
    m = plain("powder")
    a, b, *_ = m.bodies
    m.crates, m.fresh = {2}, 99
    m.build()
    assert m.reach(0, 4) == {0, 1, 2, 9, 18, 27, 36} and m.reach(1, 4) == {0, 1, 2}
    m.step(1 / 30, press(0))
    assert len(m.kegs) == 1 and m.kegs[0][1] == 0
    m.step(1 / 30, press(0))
    assert len(m.kegs) == 1  # mỗi người mới có một thùng
    b.x, b.z = m.spot(9)
    m.kegs[0][2] = 0.01
    m.step(1 / 30, still)
    assert not m.crates and not m.kegs and b.stun and a.stun and a.score == 2  # thùng gỗ 1, trúng người 3, tự nổ mình trừ 2
    # Mỏ thiếc: móc trúng món gần nhất, kéo lên mới có điểm; thuốc súng thì mất 2
    m = plain("tin")
    a = m.bodies[0]
    m.beat, m.fresh = [0.0] * 4, 99
    m.lode = [[1, "gem", a.x, 0], [2, "stone", a.x, -5]]
    m.step(1 / 30, press(0))
    for _ in range(60):
        m.step(1 / 30, still)
    assert a.score == 6 and [q[0] for q in m.lode] == [2] and m.hook[0] is None
    m.lode, m.beat[0] = [[3, "keg", a.x, 4]], 0.0
    for k in range(60):
        m.step(1 / 30, press(0) if k == 0 else still)
    assert a.score == 4
    # Ném bi: viên gần bi trắng nhất ăn 5, sát rạt thêm 2, húc trúng thì bi kia lăn đi, ra rìa thì mất
    m = plain("bowls")
    m.balls = [[0, -1, 0, 0, 0.0, 0.0], [1, 0, 1.3, 0, 0.0, 0.0], [2, 1, 3, 0, 0.0, 0.0], [3, 2, 0, 5, 0.0, 0.0], [4, 0, 9, 9, 0.0, 0.0]]
    assert m.grade() == [7, 3, 1, 0]
    m.balls = [[0, -1, 0, -9, 0.0, 0.0], [1, 0, 0, 5, 0.0, 0.0], [2, 1, 0, 8, 0.0, -12.0]]
    for _ in range(90):
        m.roll(1 / 30)
    assert m.balls[1][3] < 2 and m.balls[2][3] > m.balls[1][3]
    m.balls.append([3, 3, 10, 0, 9.0, 0.0])
    m.roll(0.2)
    assert len(m.balls) == 3
    # Kho báu: vàng chia đều, rút lui thì giữ được, điềm xấu lần thứ hai thì ai còn ở trong trắng tay
    m = plain("barrow")
    assert not m.cards  # màn diễn mẫu không xem trước được bài
    m.step(1 / 30, still)
    m.cards, m.left = ["ghost", 9, "ghost", 13], 0.01
    m.step(1 / 30, still)
    assert m.purse == [3] * 4 and m.rest == 1
    m.left = 0.01
    m.step(1 / 30, still)
    assert m.state == "think"
    m.step(1 / 30, press(1))
    assert m.secret(1) and not m.secret(0)
    m.left = 0.01
    m.step(1 / 30, still)
    assert m.bodies[1].score == 4 and m.inside == {0, 2, 3} and m.path[-1] == "ghost" and m.purse[0] == 3
    for want in ("think", "show", "think", "bust"):
        m.left = 0.01
        m.step(1 / 30, still)
        assert m.state == want
    assert m.purse == [0] * 4 and [b.score for b in m.bodies] == [0, 4, 0, 0]
    # Lá vừa lật là bấm rút được ngay, và ai cũng rút rồi thì khỏi đợi hết giờ
    m = plain("barrow")
    m.step(1 / 30, still)
    m.cards, m.left = [9, 8], 0.01
    m.step(1 / 30, still)
    assert m.state == "show"
    m.step(1 / 30, [(0, 0, True, False)] * 4)
    assert all(m.pick)
    m.left = 0.01
    m.step(1 / 30, still)
    m.step(1 / 30, still)
    assert m.state == "home" and [b.score for b in m.bodies] == [2] * 4
    # Rào đất: đi một vòng về nhà thì được cả phần bên trong; giẫm rào người khác thì họ mất rào
    m = plain("fence")
    a, b, *_ = m.bodies
    m.land, m.trail[0] = [-1] * 484, {5 * 22 + c for c in range(5, 10)} | {r * 22 + 9 for r in range(5, 10)} | {9 * 22 + c for c in range(5, 10)}
    for r in range(5, 10):
        m.land[r * 22 + 5] = 0
    m.close(0)
    assert m.land.count(0) == 25 and not m.trail[0]
    m.trail[1] = {300}
    a.x, a.z = m.spot(300)
    m.land[0] = 1
    m.step(1 / 30, still)
    assert not m.trail[1] and b.stun and m.cell(b.x, b.z) == 0 and all(i in m.land for i in range(4))
    # Vũ hội: lột đúng người chơi 4 điểm và cả hai biến vào đám đông, nhầm khách thì mất 1
    m = plain("masque")
    a, b, *_ = m.bodies
    for g in m.guests:
        g.update(x=-9, z=-9, left=99, way=(0, 0))
    a.score, b.score, a.fx, a.fz = 3, 3, 1, 0
    a.x, a.z, b.x, b.z = 4, 0, 5, 0
    assert len({m.secret(i) for i in range(4)}) == 4 and all(m.order[m.secret(i)] == i for i in range(4))
    m.step(1 / 30, press(0))
    assert (a.score, b.score) == (7, 1) and m.told[2] == 1 and b.x == -9 and a.x == -9 and sorted(m.order) == list(range(28))
    a.cool = b.cool = 0
    b.x, b.z = 8, 8
    m.last, a.score = [0] * 4, 0
    m.step(1 / 30, press(0))
    assert m.told[0] == 2 and m.told[2] == 0 and a.cool and a.score == -1  # quanh đó toàn khách thật
    # Vách đá: ghìm rồi còn trượt, dừng sát mép thì nhiều điểm, quá mép thì trắng tay
    m = plain("dover")
    m.state, m.turf, m.v = "run", 1, [10.0] * 4
    for k, b in enumerate(m.bodies):
        b.z = (-1.2, 0, 3, -5)[k]
    for k in range(60):
        m.step(1 / 30, press(0, 1, 2, 3) if k == 0 else still)
    assert m.state == "show" and m.gait == ["stop"] * 3 + ["fall"] and m.gap[0] < 0.6 and m.gain == [7, 3, 1, 0], (m.gap, m.gain)


def test_castle_minigames_two():
    """Tám trò thêm sau: đấu giá, đếm thầm, xếp tháp, bắn đá, gia huy, hành hương, nhảy thuyền, chữa cháy."""
    still = [(0, 0, False)] * 4
    press = lambda i: [(0, 0, k == i) for k in range(4)]
    # Đấu giá: giá chỉ tăng, không tự nâng giá mình, không trả quá số tiền đang có; chỉ người đó biết món mình hé thấy
    m = plain("auction")
    assert m.secret(0) is None  # chưa vào trận thì rương còn trống, màn diễn mẫu không lộ gì
    m.fund([1000, 1000, 250, 1000], 100)
    m.goods, m.state, m.left = ["crown", "gift", "toilet", "tomb"], "bid", 5
    assert [m.secret(i) for i in range(4)] == [["crown", 1200], ["gift", 0], ["toilet", -300], ["tomb", -200]] and m.extra()[6] is None
    for i, want in ((0, (0, 200)), (0, (0, 200)), (1, (1, 300)), (2, (1, 300)), (0, (0, 400))):
        m.step(1 / 30, still), m.step(1 / 30, press(i))
        assert (m.leader, m.price) == want
    m.left = 0.01
    m.step(1 / 30, still)
    assert m.state == "show" and m.bodies[0].score == 300 and m.gifts == [0] and m.secret(0) is None
    m.wallet, m.leader, m.price, m.goods, m.state, m.left = [100] * 4, 3, 100, ["toilet"] * 4, "bid", 0.01
    m.step(1 / 30, still)
    assert m.bodies[3].score == -100  # lỗ nhiều nhất là hết tiền đang có
    g = started(4)
    g.lay(True)
    g.introduce(type(m))
    assert g.mini.wallet == [START_MONEY] * 4 and g.mini.unit == g.scaled(50)
    g.phase, g.mini.bodies[0].score, g.mini.bodies[1].score, g.mini.gifts = "mini", 500, -99999, [2]
    money, bag = [p["money"] for p in g.players], len(g.players[2]["items"])
    g.end_mini()
    gain = {r["i"]: r["gain"] for r in g.result}
    assert g.players[0]["money"] == money[0] + gain[0] and gain[0] > 500 and g.players[1]["money"] == 0 and len(g.players[2]["items"]) == bag + 1
    # Đếm thầm: càng sát càng nhiều điểm, sát nhất thêm 2, mỗi vòng một lần kéo, bấm sớm lúc đọc đề không tính
    m = plain("bell")
    m.step(1 / 30, press(0))
    m.state, m.target = "count", 10
    m.step(1 / 30, still)
    assert m.pulls == [None] * 4
    m.pulls = [10.1, 9.6, 12.5, None]
    assert m.grade() == [7, 3, 0, 0]
    m.pulls, m.clock = [None] * 4, 10.0
    m.step(1 / 30, press(1))
    first = m.pulls[1]
    m.step(1 / 30, still), m.step(1 / 30, press(1))
    assert first and m.pulls[1] == first and m.extra()[4] is None
    # Xây tháp: lệch bao nhiêu gọt bấy nhiêu, trượt thì mất 2 tầng nhưng còn nguyên móng
    m = plain("tower")
    m.swing = lambda i: 0.8
    m.drop(0)
    assert m.floors[0][-1] == (0.4, m.W - 0.8) and m.told[0] == [1, "ok"]
    m.swing = lambda i: 0.4
    m.drop(0)
    assert m.told[0][1] == "fit" and m.floors[0][-1][1] > m.W - 0.8
    m.swing = lambda i: 9
    m.drop(0), m.drop(0)
    assert len(m.floors[0]) == 1 and m.bodies[0].stun
    # Bắn đá: rơi ở nấc lực cộng gió; trúng giữa 5, sát cạnh 2, xa hơn thì không
    for power, points in ((9, 5), (8, 2), (6, 0)):
        m = plain("siege")
        m.power[0], m.wind[0], m.keep[0] = 5, 3, 12
        for _ in range(power - 5):
            m.tap(0, "u")
        for k in range(40):
            m.step(1 / 30, press(0) if k == 0 else still)
        assert m.bodies[0].score == points and (m.keep[0] == 12) == (points == 0), power
    # Gia huy: đúng thì được điểm và đổi hình cần tìm, nhầm thì choáng
    m = plain("crest")
    a, b, *_ = m.bodies
    a.x, a.z = m.spot(m.signs.index(m.want[0]))
    old = m.want[0]
    m.step(1 / 30, press(0))
    assert a.score == 1 and m.want[0] != old and len(set(m.want)) == 4 and sorted(m.signs) == list(range(30))
    b.x, b.z = m.spot(m.signs.index(m.want[2]))
    m.step(1 / 30, press(1))
    assert b.score == 0 and b.stun
    # Hành hương: gom người thì đuôi dài ra, đâm vào đuôi người khác thì mất nửa đoàn
    m = plain("pilgrims")
    a, b, *_ = m.bodies
    m.lost = [[99, a.x, a.z]]
    m.step(1 / 30, still)
    assert a.score == 1 and len(m.tail(0)) == 1
    a.score, m.path[0] = 5, [(x * 0.5 - 8, 0.0) for x in range(20)]
    b.score, b.x, b.z, a.x, a.z = 5, *m.tail(0)[3], 1.5, 0.0
    m.step(1 / 30, still)
    assert b.score == 2 and b.stun and a.score == 5
    # Nhảy thuyền: đứng trên thuyền thì trôi theo, rớt nước thì về bờ cũ, tới bờ kia được 1 điểm rồi đổi bờ
    m = plain("thames")
    a, b, c, _ = m.bodies
    boat = m.boats[1]
    a.x, a.z, was = boat[1], m.ROWS[0], boat[1]
    c.z = -9
    b.x, b.z = 0, 3.55  # khe nước giữa hai hàng thuyền
    for _ in range(30):
        m.step(1 / 30, still)
    assert a.y == 0 and abs((a.x - was) - (boat[1] - was)) < 0.3 and abs(a.x - was) > 0.5
    assert m.falls[1] == 1 and b.z > m.BANK and c.score == 1 and m.side[2] == 1
    # Chữa cháy: hết nước thì phải ra giếng, lửa lớn 2 điểm, cháy rụi thì nhà sập
    m = plain("blaze")
    a = m.bodies[0]
    m.fire, m.spark = [0.0] * 12, 99
    m.fire[0], m.water[0] = 1.2, 1
    x, z = m.HOUSES[0]
    a.x, a.z = x, z - 1.8
    m.step(1 / 30, still)
    assert a.score == 2 and m.fire[0] == 0 and m.water[0] == 0
    m.fire[0] = 0.5
    m.step(1 / 30, still)
    assert a.score == 2 and m.fire[0] > 0.5
    a.x, a.z = m.WELLS[0]
    m.fire[0] = 1.999
    m.step(1 / 30, still)
    assert m.water[0] == m.PAIL and m.fire[0] < 0 and sum(f > 0 for f in m.fire) == 1


def test_castle_accuse():
    g = castle_game()
    g.enlist()
    a, b, c = g.players
    b.update(quest={**b["quest"], "text": "thật", "prize": 300}, hints=[["giả", False], ["thật", False]])
    fine = g.fine
    for who, k in ((0, 0), (3, 0), (-1, 0), (True, 0), (1, 2), (1, -1), (1, True), (1, None), ("1", 0)):
        g.accuse(who, k)
    a["money"] = fine - 1
    g.accuse(1, 0)  # không đủ tiền đền thì không được tố bừa
    assert g.phase == "roll" and not a["told"] and not b["hints"][0][1]
    a["money"] = 5000
    g.accuse(1, 0)
    assert (a["money"], b["money"]) == (5000 - fine, 5000 + fine) and b["hints"][0][1] and b["quest"] and g.icon == "quest" and "tố oan" in g.msg
    g.tick(g.deadline)
    assert g.phase == "roll" and g.turn == 0 and g.public()["told"]
    g.accuse(1, 1)
    assert g.phase == "roll" and b["quest"]  # mỗi vòng một lần
    a["told"] = 0
    g.accuse(1, 0)
    assert g.phase == "roll"  # dòng đã loại thì thôi
    g.accuse(1, 1)
    assert a["money"] == 5000 - fine + g.scaled(300) and b["quest"] is None and not b["hints"] and "tố giác đúng" in g.msg
    g = castle_game()
    g.picked[True]["quests"] = 0
    g.enlist()
    assert not any(p["quest"] or p["hints"] for p in g.players)
    g = started()
    g.enlist()
    assert not any(p["quest"] for p in g.players)  # Ba đảo không có mật lệnh


def test_castle_wreckers():
    """Chín tình huống riêng của Trung Cổ phá đúng thứ chúng nói."""
    g = castle_game()
    a, b, c = g.players
    for i in (1, 3, 4, 8):
        g.owner[i] = 0
    g.level[1] = 1
    g.stir("enclose")
    assert [i for i in (1, 3, 4, 8) if g.owner[i] < 0] == [8] and "Bị rào" in g.msg
    g.owner[21] = 1
    g.stir("partition")  # bộ gần xong nhất của P0 mất một ô về tay người ít đất nhất
    assert sum(g.owner[i] == 0 for i in (1, 3, 4)) == 2 and [i for i in (1, 3, 4) if g.owner[i] == 2] and g.owner[21] == 1
    a["money"], b["money"], c["money"] = 11000, 5000, 100
    g.stir("recoin")
    assert [p["money"] for p in g.players] == [8000, 5000, 100]
    a.update(married=True, kids=1, shop=100)
    b.update(kids=1)
    left = lambda p: bool(p["married"]) + p["kids"] + bool(p["shop"])
    g.stir("plague")
    assert left(a) == 2 and left(b) == 1
    a.update(married=True, kids=2, shop=100)
    g.stir("annul")
    assert not a["married"] and a["shop"] and a["kids"] == 2
    g.stir("changeling")
    assert [p["kids"] for p in g.players] == [0, 2, 1]
    b["money"], c["money"], g.pot = 900, 700, 0
    g.stir("draft")
    assert (b["kids"], b["money"], c["kids"], c["money"], g.pot) == (1, 100, 0, 700, 800)
    for key in game.CASTLE_ONLY - {"jungle", "breach", "enclose", "partition", "danegeld", "magna", "polltax", "beerflood"}:  # chưa ai có gì để mất thì không vỡ
        g = castle_game()
        for p in g.players:
            p["items"] = []
        g.stir(key)
        assert g.msg and [p["money"] for p in g.players] == [5000] * 3
    for _ in range(12):  # thuốc súng rải nhiều lần, bàn hết chỗ thì thôi
        g.stir("mines")
    assert len(g.mines) >= 45

    def visit(twist, own):
        g = castle_game()
        for i in own:
            g.owner[i] = 1
        g.players[0]["pos"], g.twist = 5, twist
        g.land()
        return g
    assert visit("jungle", (5,)).offer["cost"] == 200 and visit("jungle", (5, 7, 8)).offer is None
    assert visit("breach", (5, 7, 8)).offer["cost"] == 400 and visit(None, (5, 7, 8)).offer is None


def test_castle_history():
    """Mười sáu sự kiện lịch sử nước Anh làm đúng điều ghi trên thẻ; tình huống nào của bàn này cũng có năm."""
    assert {k for era in game.ERAS.values() for k in era[3]} <= set(anhquoc.YEARS) <= set(game.TWISTS) and all(880 < y < 2027 for y in anhquoc.YEARS.values())
    assert set(game.OPENING) & set(anhquoc.YEARS)

    def play(key, own=(), level=(), money=(5000, 5000, 5000), seed=1, **who):
        g = castle_game()
        g.rng = random.Random(seed)
        for i, k in own:
            g.owner[i] = k
        for i, n in level:
            g.level[i] = n
        for p, m in zip(g.players, money):
            p.update(money=m, items=[])
        g.players[0].update(who)
        g.pot = 0
        g.stir(key)
        assert g.public()["year"] == anhquoc.YEARS[key] and g.twist == key
        return g
    cash = lambda g: [p["money"] for p in g.players]
    lands = [(1, 0), (3, 0), (4, 1), (5, 1), (8, 2), (10, 2)]
    for seed in range(8):
        g = play("hastings", lands, seed=seed)
        w = max(range(3), key=g.owner.count)
        assert g.owner.count(w) == 4 and sorted(map(g.owner.count, range(3))) == [1, 1, 4]
        g = play("waterloo", [(51, 0), (49, 1), (1, 2)], seed=seed)
        assert g.owner[1] == 2 and g.owner[49] == g.owner[51] in (0, 1)
    g = play("monasteries", [(1, 0), (3, 0), (4, 0), (5, 1), (7, 1), (8, 1)], [(1, 1), (3, 2), (4, 1), (5, 1)])
    assert sum(g.level) == 3 and g.level[5] == 1 and cash(g) == [5000, 5300, 5300]
    g = play("blitz", [(1, 0), (3, 0), (4, 0)], [(1, 3), (3, 3), (4, 3)])
    assert sum(g.level) == 4 and g.owner[1] == 0
    g = play("luddite", [(15, 0), (35, 1), (6, 2), (1, 0)])
    assert (g.owner[15], g.owner[35], g.owner[6], g.owner[1]) == (-1, -1, 2, 0)
    g = play("beeching", [(6, 0), (19, 1), (15, 1), (1, 0)])
    assert (g.owner[6], g.owner[19], g.owner[15], g.owner[1]) == (-1, -1, 1, 0)
    assert cash(play("magna", money=(9000, 100, 200))) == [7800, 700, 800]
    g = play("danegeld", [(1, 0), (3, 0), (5, 1)], money=(5000, 50, 700))
    assert cash(g) == [4800, 0, 700] and g.pot == 250
    g = play("ration", items=["ice", "rocket", "magnet"])
    assert g.players[0]["items"] == ["ice"] and cash(g) == [5200, 5000, 5000]
    g = play("trainrob", [(6, 0), (19, 0), (32, 1)], money=(5000, 300, 900))
    assert sum(cash(g)) == 6200 and sorted(cash(g)) in ([0, 900, 5300], [0, 2000, 4200], [900, 1100, 4200])
    g = play("abdicate", [(1, 0), (51, 0)], money=(9000, 100, 100))
    assert g.players[0]["married"] and g.owner[51] == -1 and g.owner[1] == 0
    assert not play("abdicate").players[0]["married"]
    g = play("beerflood", shop=100, money=(5000, 150, 200))
    assert not g.players[0]["shop"] and cash(g) == [4800, 0, 0] and g.pot == 550
    g = play("stink")
    assert g.market[34] == g.market[35] == 0.5 and g.market[1] == g.market[45] == 1
    assert [p["pos"] for p in play("calendar").players] == [11, 11, 11]
    g = play("polltax", money=(5000, 499, 500))
    assert cash(g) == [4500, 499, 0] and g.pot == 1000 and g.players[1]["skip"] == "jail" and not g.players[2]["skip"]
    for ban in (True, False):
        g = castle_game()
        g.players[0]["items"], g.twist = ["magnet"], "puritan" if ban else None
        g.use_item(0, 1)
        assert bool(g.players[0]["items"]) == ban


def test_castle_life_deck():
    """Bộ bài Cuộc đời: lá nào cũng làm đổi tiến độ đúng như lời, không ra lá vô ích, tiến độ 100% đúng lúc đủ năm mốc."""
    fresh = castle_game(4000)  # dựng bàn chậm nên dựng một lần rồi chép
    def scene(key, push=False, **me):
        g = copy.deepcopy(fresh)
        for p in g.players:
            p.update(items=[], married=False, kids=0, shop=0)
        g.players[0].update(me)
        g.players[1].update(married=True, kids=1, shop=90)
        for i in (1, 3, 4):
            g.owner[i] = 0
        for i in (5, 7, 8):
            g.owner[i] = 1
        g.level[1], g.level[5] = 2, 3
        g.tales = [key] if key else []
        was = g.lives()
        g.tell(push)
        return g, was, g.lives()
    home = lambda p: (bool(p["married"]), p["kids"], bool(p["shop"]))
    full = dict(married=True, kids=1, shop=80)
    hands = {"match": ({}, (True, 0, False)), "foundling": ({}, (False, 1, False)), "twins": ({"married": True}, (True, 2, False)), "pub": ({}, (False, 0, True)), "mason": ({}, (False, 0, False)), "hoard": ({}, (False, 0, False)),
             "kin": (full, (False, 1, True)), "school": (full, (True, 0, True)), "rats": (full, (True, 1, False)), "beam": (full, (True, 1, True)), "debt": (full, (True, 1, True)),
             "elope": ({}, (True, 0, False)), "nanny": ({}, (False, 1, False)), "takeover": ({}, (False, 0, True)), "inspector": ({}, (False, 0, False)), "chest": ({}, (False, 0, False)), "register": ({}, (True, 1, True)), "rumor": ({}, (False, 0, False)),
             "sellpub": (full, (True, 1, False)), "indenture": (full, (True, 0, True)), "widow": ({}, (True, 1, False)),
             **{k: (full, (True, 0, True)) for k in ("fever", "mother", "debtors", "evac")}, **{k: (full, (False, 1, True)) for k in ("sea", "letter", "forget", "somme", "eloped")}, "pudding": (full, (True, 1, False)),
             **{k: (full, (True, 1, True)) for k in ("doctor", "ransom", "physic", "romeo", "lifeboat")}, "solomon": (full, (True, 2, True))}
    assert set(hands) == set(game.LIFE_DECK) and game.GAINS < set(hands)
    steal, down = {"elope", "nanny", "takeover", "inspector", "chest", "register", "rumor", "eloped", "physic", "solomon", "lifeboat"}, {"kin", "school", "rats", "beam", "debt", "fever", "mother", "debtors", "evac", "sea", "letter", "forget", "somme", "pudding", "eloped", "doctor", "ransom"}
    for key, (me, want) in hands.items():
        g, was, now = scene(key, **me)
        a, b, c = g.players
        assert g.tale == game.LIFE_DECK[key][1] == g.public()["tale"] and key not in g.tales, key
        if g.offer:
            assert g.offer["life"] == key and was == now and "{" not in g.offer["text"] and "None" not in g.offer["text"]
            assert g.phase == ("ask" if key in game.PLEAS else "buy") and (key not in game.PLEAS or g.offer["host"] == 1 and g.public()["offer"]["plea"])
            g.reply(1, True) if key in game.PLEAS else g.decide(True)
            now = g.lives()
        assert home(a) == want, (key, home(a))
        assert (now[1] < was[1]) == (key in steal | {"match"}), (key, was, now)  # bà mối: cả bàn góp tiền mừng
        assert (now[0] < was[0]) == (key in down) or key in ("sellpub", "indenture"), (key, was, now)
        assert now[0] == was[0] or f"P0 {was[0]}% → {now[0]}%" in g.msg, (key, g.msg)
        assert "{" not in g.msg and "None" not in g.msg and "False" not in g.msg and all(p["money"] >= 0 and p["kids"] >= 0 for p in g.players), (key, g.msg)
    def no(key, seed=1):
        """Từ chối lá key; trả về ván, người rút, người quyết."""
        g, _, _ = scene(key, **full)
        g.rng = random.Random(seed)
        g.reply(0, False), g.reply(2, False)  # chỉ người bị hỏi mới quyết được
        assert g.phase == ("ask" if key in game.PLEAS else "buy")
        g.reply(1, False) if key in game.PLEAS else g.decide(False)
        assert g.phase == "show" and "None" not in g.msg
        return g, *g.players[:2]
    assert {home(no("doctor", s)[1])[1] for s in range(9)} == {0, 1}  # chờ trời sáng thì may rủi
    assert home(no("ransom")[1]) == (False, 1, True)
    for key, a_want, b_want in (("physic", (True, 0, True), (True, 1, True)), ("romeo", (True, 0, True), (True, 1, True)), ("solomon", (True, 1, True), (True, 1, True)), ("lifeboat", (False, 1, True), (True, 1, True))):
        g, a, b = no(key)
        assert (home(a), home(b)) == (a_want, b_want) and a["money"] == b["money"] == 4000, key
    g, _, _ = scene("lifeboat", **full)
    g.reply(1, True)
    assert not g.players[1]["married"] and g.players[1]["money"] == 4000 + g.scaled(700)

    def wait(key, seed=0, **me):
        """Rút lá có hồi kết rồi tua tới đúng vòng đó."""
        g, _, _ = scene(key, **full)
        if g.offer:
            g.reply(1, True)
        g.players[0].update(me)
        g.rng, held = random.Random(seed), copy.deepcopy(g.players)
        g.round += game.AWAY[key] - 1
        assert g.comeback() == "" and g.players == held
        g.round += 1
        news = g.comeback()
        assert not g.later and g.comeback() == ""
        return g, news
    g, news = wait("evac")
    assert g.players[0]["kids"] == 1 and "tàu về ga" in news
    assert wait("evac", out=True)[1] == ""
    g, news = wait("physic")
    n = scene("physic", **full)[0].offer["plea"]
    assert [p["money"] for p in g.players[:2]] == [4000 - 2 * n, 4000 + n]
    assert [p["money"] for p in wait("physic", money=70)[0].players[:2]] == [0, 4000 - n + 70]  # thiếu thì trả được bao nhiêu hay bấy nhiêu
    ends = {(bool(g.players[0]["married"]), "trở về!" in news) for g, news in (wait("somme", s) for s in range(9))}
    assert ends == {(True, True), (False, False)}
    assert {wait("somme", s, married="Jane")[0].players[0]["married"] for s in range(9)} == {"Jane"}  # đã đi bước nữa thì người cũ lặng lẽ quay đi
    for me in (dict(married=True), dict(kids=1), dict(shop=80), {}):  # ô Cáo thị: chỉ ai có gì để mất mới nhận tin buồn
        seen = set()
        for seed in range(30):
            g = copy.deepcopy(fresh)
            g.rng = random.Random(seed)
            g.players[0].update({"married": False, "kids": 0, "shop": 0, **me})
            g.card()
            seen.add(g.tale)
        assert seen <= {"", *(game.LIFE_DECK[k][1] for k in game.SORROWS)} and (len(seen) > 1) == bool(me), (me, seen)
    g, _, _ = scene("debtors", **full)
    assert g.players[0]["skip"] == "jail" and g.players[0]["pos"] == g.jail
    g, _, _ = scene("mason")
    assert g.level[1] == 4
    g, _, _ = scene("hoard")
    assert g.players[0]["money"] == 5500
    g, _, _ = scene("widow")
    cost = g.offer["cost"]
    g.decide(False)
    assert home(g.players[0]) == (False, 0, False) and g.players[0]["money"] == 4000 and cost
    for seed in range(60):  # lá tiến thì chỉ ra mốc còn thiếu; đủ ba mốc nhà rồi thì tới khách sạn và tiền
        g, was, now = scene("", push=True, married=True, kids=seed % 2 * 2, shop=80)
        g.decide(True) if g.offer else None
        assert g.tale in {game.LIFE_DECK[k][1] for k in (("mason", "hoard") if seed % 2 else ("foundling", "twins", "nanny"))}, g.tale
    g = castle_game(10000)
    g.owner[1], g.level[1] = 0, game.HOTEL
    a = g.players[0]
    a.update(married=True, kids=2, shop=90)
    assert g.progress(0) == 100 == g.public()["players"][0]["life"] and all(g.goals(0))
    for change in ({"money": 9999}, {"kids": 1}, {"shop": 0}, {"married": False}):
        old = dict(a)
        a.update(change)
        assert g.progress(0) < 100 and not all(g.goals(0))
        a.update(old)
    assert started(3).public()["players"][0]["life"] is None  # bàn ba đảo vẫn tính theo mốc
    g = Game(random.Random(1))  # phòng chờ: người chơi chưa có hôn nhân, con, quán; chọn bàn này rồi vẫn gửi được trạng thái
    g.add_player("A", on=True)
    g.lay(True)
    assert g.public()["players"][0]["life"] is None
    for seed in range(300):  # không ai có gì để mất hay để giành thì vẫn có lá để rút
        g = copy.deepcopy(fresh)
        for p in g.players:
            p["money"] = (0, 900, 20000)[seed % 3]
        g.rng, g.round = random.Random(seed), 1 + seed % 40
        g.life()
        assert (g.offer or g.msg) and all(p["money"] >= 0 for p in g.players)


def test_castle_spouse_names():
    """Trung Cổ: cưới thì có tên bạn đời, không trùng nhau, theo người bỏ trốn và đổi chỗ khi ghi nhầm sổ; bàn kia không có tên."""
    g = castle_game(20000)
    a, b, c = g.players
    for p in g.players:
        p.update(items=[], married=False, kids=0, shop=0)
        g.turn = g.players.index(p)
        g.choose("marry", 0)
        assert p["married"] in anhquoc.BRIDES and p["married"] in g.msg
    assert len({p["married"] for p in g.players}) == 3 == len(set(anhquoc.BRIDES)) - 17
    assert g.goals(0)[0] is True and g.public()["players"][0]["married"] == a["married"] and type(g.worth(0)) is int
    g.turn, a["married"], c["married"], name = 0, False, False, b["married"]
    g.tales = ["elope"]
    g.tell()
    assert a["married"] == name and b["married"] is False and g.msg.startswith(f"{name} bỏ P1, trốn theo P0")
    b.update(kids=2, shop=90, married="Godiva")
    g.tales = ["register"]
    g.tell()
    assert (a["married"], b["married"]) == ("Godiva", name)
    g.tales = ["kin"]
    g.tell()
    assert not a["married"] and "Godiva" in g.msg
    for key in ("plague", "annul", "abdicate"):
        for seed in range(12):
            for p in g.players:
                p.update(married=False, kids=0, shop=0)
            b["married"], g.owner[1], g.rng = "Anne", 0, random.Random(seed)
            g.stir(key)
            assert (key == "abdicate") == (b["married"] == "Anne") and ("Anne" in g.msg) == (key != "abdicate"), (key, g.msg)
    g = started(3)
    g.choose("marry", 0)
    assert g.cur["married"] is True and "với" not in g.msg


def test_castle_words():
    """Lời của bàn Trung Cổ: đủ khóa, đúng số tiền và đúng luật như bản gốc, chữ đổi rồi không đổi lần nữa."""
    import re
    from collections import Counter
    from string import Formatter
    cash = lambda text: re.findall(r"\$\d+", text)
    g = castle_game()
    assert Counter(c[1:3] for c in anhquoc.CARDS) == Counter(c[1:3] for c in CARDS if c[1:3] != ("goto", ARENA))
    assert all(cash(text) == ([f"${abs(v)}"] if kind in ("money", "each") else []) for text, kind, v, _ in anhquoc.CARDS)
    assert Counter(m[1:3] for m in anhquoc.MEETS) == Counter(m[1:3] for m in game.MEETS)
    for text, kind, *_ in anhquoc.MEETS:
        assert ("{n}" in text) == (kind in ("duel", "to_a", "to_b", "both", "lose_b")) and (kind != "duel" or "{w}" in text), text
    assert set(anhquoc.FATES) == set(game.FATES) and all(cash(anhquoc.FATES[k]) == [f"${abs(n)}"] for k, (n, _) in game.FATES.items())
    fields = lambda text: {f for _, f, *_ in Formatter().parse(text) if f}
    assert set(anhquoc.CHOICES) == set(game.CHOICES) and all(not new[1] or fields(new[1]) == fields(game.CHOICES[k][2]) for k, new in anhquoc.CHOICES.items())
    assert set(anhquoc.TWISTS) <= set(game.TWISTS) - game.NOT_CASTLE and all(cash(t[1]) == cash(game.TWISTS[k][2]) for k, t in anhquoc.TWISTS.items())
    assert set(anhquoc.JOBS) == {*g.jobs(), game.JOBLESS} and set(anhquoc.ITEMS) == set(game.ITEMS) and all(anhquoc.WORDS[game.ITEMS[k][0]] == name for k, (name, _) in anhquoc.ITEMS.items())
    texts = [[c[1:] for c in game.LIFE_DECK.values()], anhquoc.CARDS, anhquoc.MEETS, anhquoc.FATES, anhquoc.CHOICES, anhquoc.TWISTS, anhquoc.GOSSIP, anhquoc.ITEMS, list(anhquoc.WORDS.values()), [t["name"] for t in g.tiles]]
    assert anhquoc.say(texts) == [anhquoc.say(t) for t in texts] and str(anhquoc.say(texts)).replace("[", "(").replace("]", ")") == str(texts).replace("[", "(").replace("]", ")")
    source = (Path(game.__file__)).read_text("utf8")
    assert not [old for old in anhquoc.WORDS if old not in source]  # sửa câu trong game.py thì phải sửa cả bảng đổi chữ
    g.players[0].update(job="Shipper", items=["shield"])
    g.msg = f"P0 {g.give(0)}, bị bắt vào tù! P1 thành Công an"
    out = g.public()
    assert out["players"][0]["job"] == "Phu xe ngựa" and "Khiên" not in out["msg"].replace("Khiên Bàn Tròn", "") and out["msg"].endswith("bị bắt vào ngục! P1 thành Cận vệ Hoàng gia")
    g.reset()
    g.castle = False
    g.msg = "bị bắt vào tù"
    assert g.public()["msg"] == "bị bắt vào tù"


def test_castle_mini_rhythm():
    """Bàn Trung Cổ ba vòng mới có một mini game; vòng không có thì giữ thứ tự đi cũ, không khóa túi, không vặt tiền ai."""
    g, seen = castle_game(), []
    g.introduce = lambda cls: (seen.append(g.round), g.wait("intro", 1, None))
    g.order, g.locked = [2, 0, 1], 1
    for g.round in range(1, 10):
        g.queue, before = [], len(seen)
        g.next_turn()
        assert g.phase == "show"
        bets = g.bets
        g.tick(g.deadline)
        if len(seen) == before:
            assert [g.turn, *g.queue] == [2, 0, 1] == g.order and g.locked is None and not bets and g.icon == "twist"
        g.offer, g.sales = None, []
    assert seen == [4, 7, 10]


def castle_game(money=5000):
    g = Game(random.Random(7))
    for i in range(3):
        g.add_player(f"P{i}", on=True)
    g.start(0, True)
    g.offer = None
    for p in g.players:
        p.update(pick=None, job="Ca sĩ phòng trà", money=money)
    g.turn, g.twist, g.chain = 0, None, 0
    g.begin_roll()
    return g


def test_castle_build():
    """Đủ bộ mới được xây, xây từ xa và đều tay, bốn nhà rồi tới khách sạn; dừng ở đất mình thì không xây."""
    g = castle_game()
    g.owner[1] = g.owner[4] = 0
    assert g.sites() == []  # còn thiếu một ô
    g.owner[3], g.players[0]["pos"] = 0, 26
    assert g.sites() == [[1, 100], [3, 100], [4, 100]]
    g.build(1)
    assert g.level[1] == 1 and g.players[0]["money"] == 4900 and g.phase == "roll" and g.sites() == [[3, 100], [4, 100]]
    for bad in (1, 5, 6, None, "3", True, -1):
        g.build(bad)
    assert sum(g.level) == 1 and g.players[0]["money"] == 4900
    for _ in range(14):
        g.build(g.sites()[0][0])
    assert g.level[1] == g.level[3] == g.level[4] == game.HOTEL and g.sites() == [] and "khách sạn" in g.msg and g.players[0]["money"] == 3500
    assert g.value(1) == 120 + 5 * 100
    g.owner[3], g.level[1], g.level[3], g.level[4] = 1, 0, 0, 0
    assert g.sites() == []
    g.owner[3] = 0
    g.players[0]["money"] = 99
    assert g.sites() == []
    g.players[0].update(money=5000, job="Thợ xây")
    assert g.sites()[0][1] == 50
    g.turn = 1
    assert g.sites() == []  # đất của người khác
    g.turn = 0
    g.players[0]["pos"] = 1
    g.land()
    assert g.phase == "show" and g.offer is None  # về đất mình không còn hỏi nâng cấp
    g.owner = [0 if t.get("kind") else -1 for t in g.tiles]
    g.begin_roll()
    assert g.sites() == []  # bến xe và công xưởng thì không xây được


def test_ladder():
    """Bảng tiền thuê trên thẻ mua và bảng xây nhà khớp với tiền thuê thật, và xem bảng thì không làm đổi ván."""
    for g in (started(), castle_game()):
        lands = [i for i, t in enumerate(g.tiles) if t.get("group") == next(t["group"] for t in g.tiles if t["type"] == "land" and "kind" not in t)]
        g.turn, i = 0, lands[0]
        for j in lands[1:]:
            g.owner[j] = 0
        g.twist = "strike"  # tình huống của vòng này không tính vào bảng
        before = g.owner[:], g.level[:], g.twist
        table = g.ladder(i)
        assert (g.owner, g.level, g.twist) == before
        g.owner[i], g.twist = 0, None
        for k, rent in enumerate(table):
            g.level[i] = k
            assert g.rent(i) == rent
        g.level[i], g.phase, g.players[0]["money"] = 0, "roll", 9000
        assert [i, *table[:2]] in [[s[0], *s[2:]] for s in g.public()["sites"]]


def test_inputs_accept_typing():
    """onkeydown viết kiểu (e) => a && b sẽ trả về false và trình duyệt chặn mọi chữ gõ vào ô; phải có ngoặc nhọn."""
    text = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "client.js"), encoding="utf8").read()
    assert not re.findall(r"onkeydown: ?\(?\w*\)? => [^{\s].*", text)


def test_castle_rent():
    """Thuê theo số nhà, đất trống đủ bộ gấp đôi; bến xe gấp đôi theo số bến; công xưởng theo xúc xắc; không giảm cho người nghèo, không thuế nhập cảnh."""
    g = castle_game()
    g.owner[49] = 1
    assert g.rent(49) == round(880 * game.CASTLE_RENT[0])
    g.owner[50] = g.owner[51] = 1
    assert g.rent(49) == 2 * round(880 * game.CASTLE_RENT[0])
    for level in range(1, game.HOTEL + 1):
        g.level[49] = level
        assert g.rent(49) == round(880 * game.CASTLE_RENT[level])
    for n, i in enumerate((6, 19, 32, 45)):
        g.owner[i] = 1
        assert g.rent(6) == game.COACH_RENT * 2 ** n
    g.owner[15], g.dice = 1, [3, 4]
    assert g.rent(15) == 7 * game.WORKS_RENT[0]
    g.owner[35] = 1
    assert g.rent(15) == 7 * game.WORKS_RENT[1]
    full = {i: g.rent(i) for i in (6, 15, 49)}
    g.round = 21  # thêm 5% mỗi vòng: vòng 21 gấp đôi vòng đầu, bến xe và công xưởng cũng vậy
    assert all(g.rent(i) == 2 * v for i, v in full.items()) and g.public()["times"] == [2 * k for k in game.WORKS_RENT]
    assert f"Thuê ${2 * round(120 * game.CASTLE_RENT[0])}," in g.pitch(1, 1)
    g.round = 1
    g.players[0]["money"] = 100
    assert g.discount(0, 1) == 1 and g.toll(51) == 0 and g.land_tax(1) == 0


def test_castle_jail():
    """Trong ngục: nộp tiền thì đổ xúc xắc như thường, đổ đôi thì ra luôn, hụt ba lần thì được thả, không đủ tiền thì chỉ còn cách đổ."""
    def jailed(money=5000):
        g = castle_game(money)
        g.go_jail()
        g.begin_roll()
        return g, g.players[0]
    g, p = jailed()
    assert g.phase == "buy" and g.offer["bail"] and p["pos"] == g.jail
    g.decide(True)
    assert g.phase == "roll" and p["money"] == 5000 - game.BAIL and p["skip"] == ""
    g, p = jailed()
    g.rng.randint = lambda a, b: 2
    g.decide(False)
    assert g.phase not in ("roll", "buy") and p["skip"] == "" and p["money"] >= 5000 and "thoát ngục" in g.msg
    g, p = jailed()
    for n in range(game.JAIL_TURNS):
        rolls = iter((1, 2))
        g.rng.randint = lambda a, b: next(rolls)
        assert p["skip"] == "jail" and p["tries"] == n
        g.decide(False)
        assert p["pos"] == g.jail and p["money"] == 5000
        if n < game.JAIL_TURNS - 1:
            g.turn = 0
            g.begin_roll()
    assert p["skip"] == "" and p["tries"] == 0
    g, p = jailed(game.BAIL - 1)
    assert g.phase != "buy" and g.offer is None  # không đủ tiền thì tự đổ


def test_castle_squat():
    """Dừng ở đất người khác: trả thuê rồi đòi chiếm với giá gấp đôi, chủ bán thì nhận tiền, giữ thì nộp nửa giá đất vào rương. Đủ bộ, đang được yên, giới nghiêm hay thiếu tiền thì chỉ trả thuê."""
    def at(money=5000, twist=None, own=(5,), level=0, job="Ca sĩ phòng trà"):
        g = castle_game(money)
        for i in own:
            g.owner[i], g.level[i] = 1, level
        g.players[0].update(pos=5, job=job)
        g.twist = twist
        g.land()
        return g, g.players[0], g.players[1]
    rent, value = round(200 * game.CASTLE_RENT[0]), 200
    g, p, boss = at()
    assert g.phase == "buy" and g.offer["cost"] == 2 * value and g.offer["rent"] == rent
    g.decide(True)
    assert g.phase == "ask" and g.offer["host"] == 1 and g.owner[5] == 1 and p["money"] == boss["money"] == 5000  # chủ trả lời xong tiền mới đi
    g.reply(0, True)
    assert g.phase == "ask"  # không phải chủ đất thì không trả lời thay được
    g.reply(1, True)
    assert g.phase == "show" and g.owner[5] == 0 and p["money"] == 5000 - rent - 2 * value and boss["money"] == 5000 + rent + 2 * value and f"với giá ${2 * value}" in g.msg
    g.turn, g.players[2]["pos"] = 2, 5
    g.land()
    assert g.phase == "show" and g.offer is None and "được yên" in g.msg and g.owner[5] == 0
    g.round += game.CALM + 1
    g.land()
    assert g.phase == "buy" and g.offer["cost"] == 2 * value  # hết hạn yên thì lại chiếm được
    g, p, boss = at()
    g.decide(False)
    assert g.owner[5] == 1 and p["money"] == 5000 - rent
    g, p, boss = at()
    g.decide(True)
    pot = g.pot
    g.reply(1, False)  # giữ đất: tiền vào rương, người đòi không được gì
    assert g.phase == "show" and g.owner[5] == 1 and p["money"] == 5000 - rent and boss["money"] == 5000 + rent - value // 2 and g.pot == pot + value // 2 and "để giữ" in g.msg
    g.land()
    assert g.phase == "show" and "được yên" in g.msg  # giữ xong thì yên, không bị đòi liền
    g, p, boss = at()
    g.decide(True)
    g.then()
    assert g.owner[5] == 0  # chủ không trả lời thì coi như bán
    g, p, boss = at()
    boss["money"] = value // 2 - 1
    g.land()
    g.decide(True)
    assert g.phase == "show" and g.owner[5] == 0  # chủ không đủ tiền giữ thì mất luôn
    g, p, boss = at(level=1)
    assert g.offer["cost"] == 2 * (value + 100) and g.offer["fee"] == (value + 100) // 2
    g.decide(True)
    g.reply(1, True)
    assert g.owner[5] == 0 and g.level[5] == 1  # lấy cả nhà
    for case, word in (dict(own=(5, 7, 8)), "đủ màu"), (dict(twist="blackout"), "giới nghiêm"), (dict(money=2 * value + rent - 1), ""):
        g, p, boss = at(**case)
        assert g.phase == "show" and g.offer is None and g.owner[5] == 1 and word in g.msg and p["money"] < case.get("money", 5000)
    assert at(money=2 * value + rent)[0].phase == "buy" and at(job="Môi giới nhà đất")[0].offer["cost"] == 2 * value * 3 // 4
    g, p, boss = at(twist="mirror")
    boss["money"] = 0
    g.land()
    g.decide(True)
    assert g.owner[5] == 0 and p["money"] == 5000 - 2 * value + rent and boss["money"] == 2 * value - rent and not g.sales  # gương thần: chủ đất trả ngược


def test_castle_owner_paid():
    """Người dẫm vào vỡ nợ thì chủ đất vẫn nhận đủ tiền thuê: trước vòng 30 thì được cứu trợ và phần thiếu ghi vào nợ, từ vòng 30 thì bị loại hẳn và nhà vua chịu. Bàn khác thì chủ đất mất phần thiếu."""
    for late, land in ((False, False), (False, True), (True, False), (True, True)):
        g = castle_game()
        p, boss, buyer = g.players
        g.owner[49], g.level[49] = 1, game.HOTEL
        p.update(money=1000, pos=49)
        buyer["money"] = 0  # không ai mua nổi đất bán tháo
        if land:
            g.owner[1] = 0
        g.round = game.CASTLE_LATE - (not late)
        rent = g.rent(49)
        g.land()
        while g.sales or g.phase == "bid":  # chờ bán tháo xong
            g.tick(g.deadline)
        scrap = int(game.SCRAP * 120) if land else 0
        miss = rent - 1000 - scrap
        assert boss["money"] == 5000 + rent and miss > 0, (late, land)
        assert p["out"] == late == ("bị loại hẳn" in g.msg) and not p["back"] and p["debt"] == (0 if late else game.RESCUE + miss) and (late or p["money"] == game.RESCUE)
    g = castle_game()
    g.round = game.CASTLE_LATE - 1
    g.bust(0)
    assert g.players[0]["back"] == g.round + game.REST  # phá sản trước mốc thì vẫn được quay lại
    g.queue = []
    g.next_turn()
    assert g.round == game.CASTLE_LATE and "hết hồi sinh" in g.msg
    g = castle_game()
    g.castle = False
    g.players[0]["money"] = 0
    g.pay(0, 500, 1)
    assert g.players[1]["money"] == 5000 and g.players[0]["debt"] == game.RESCUE


def test_castle_two_sets():
    """Vừa đủ hai bộ màu là thắng ngay, không cần nhà; bến xe không tính. Thiếu một ô thì cả bàn được báo."""
    g = castle_game()
    group = lambda k: [i for i, t in enumerate(g.tiles) if t.get("group") == k]
    for i in group(0) + group(len(game.CASTLE)):
        g.owner[i] = 0
    assert g.solid(0) == 1 == g.public()["players"][0]["solid"] and g.victor() is None and g.threats() == []
    last = group(2)[0]
    for i in group(2)[1:]:
        g.owner[i] = 0
    assert g.victor() is None and g.threats() == [[0, f"thêm {g.tiles[last]['name']} là đủ 2 bộ màu, thắng"]]
    g.owner[last], g.turn = 0, 1
    g.begin_roll()  # mua bán trong lượt người khác cũng thắng luôn
    assert g.champ[0] == 0 and "2 bộ màu" in g.msg
    g.tick(g.deadline)
    while g.icon == "award" and g.phase == "show":  # lễ trao danh hiệu rồi mới lên bục
        g.tick(g.deadline)
    assert g.phase == "over" and g.champ[0] == 0


def test_custom_rules():
    """Chủ phòng chỉnh luật ở phòng chờ: chỉ nhận mức có sẵn, mỗi bàn nhớ riêng, giữ qua ván sau, vào ván rồi thì khóa."""
    import server
    class Conn:
        player = writer = None
        def send(self, _): ...
    a, b = Conn(), Conn()
    g = server.game = Game(random.Random(3))
    for c, name in ((a, "A"), (b, "B")):
        server.handle(c, {"t": "join", "name": name})
    rule = lambda c, k, v: server.handle(c, {"t": "rule", "k": k, "v": v})
    base = dict(g.rules)
    assert all(v in g.public()["levels"][k][1:] for k, v in base.items()) and "sets" not in base
    rule(b, "money", 5000)  # không phải chủ phòng
    for k, v in (("money", 1), ("money", True), ("money", "5000"), ("money", None), ("sets", 1), ("x", 1), ([], 1)):
        rule(a, k, v)
    assert g.rules == base
    rule(a, "money", 5000)
    server.handle(a, {"t": "mode", "castle": True})
    assert g.rules["money"] == START_MONEY and g.rules["sets"] == 2
    for k, v in (("rounds", 30), ("money", 1000), ("time", 60), ("mini", 0), ("sets", 3), ("eras", 0)):
        rule(a, k, v)
    server.handle(a, {"t": "start"})
    rule(a, "money", 7000)
    assert g.endless and g.limit == 30 and g.rules["money"] == 1000 == g.players[0]["money"] and g.public()["levels"] is None
    assert g.total == 72 and "không có mini game" in g.job("Ca sĩ phòng trà")[2]
    g.wait("roll", 25, None)
    assert g.total == 60
    g.wait("roll", 1.5, None)  # máy và người vắng mặt không bị kéo dài
    assert g.total == 1.5
    g.wait("intro", 25, None)
    assert g.total == 25
    g.reset()
    assert g.rules["sets"] == 3
    server.handle(a, {"t": "rule"})
    assert g.rules == {k: r[1] for k, r in game.RULES.items()}
    server.handle(a, {"t": "mode", "castle": True, "calm": True})  # Trung Cổ thong thả
    assert g.castle and not any(g.rules[k] for k in game.GENTLE) and g.rules["quests"]
    server.handle(a, {"t": "mode", "castle": True, "calm": False})
    assert g.castle and g.rules == {k: r[1] for k, r in game.RULES.items()}
    rule(a, "mini", 0)
    server.handle(a, {"t": "mode", "castle": True, "calm": False})
    assert g.rules["mini"] == 0  # bấm lại nút đang chọn không xóa số đã chỉnh
    server.handle(a, {"t": "mode", "castle": True, "calm": True})
    server.handle(a, {"t": "mode", "castle": False, "calm": False})
    assert g.rules["money"] == 5000 and all(g.rules[k] for k in game.GENTLE) and not g.castle
    server.game = Game()


def test_parliament():
    """Trung Cổ không mini game: cứ VOTE_GAP vòng cả bàn chọn một trong hai tình huống; phiếu kín tới lúc đếm, mỗi người một phiếu."""
    def open_house(at=6, mini=0, era="war"):
        g = castle_game()
        g.rules.update(mini=mini)
        g.eras, g.round, g.turn, g.queue = [era, "war", "fire", "broke", "lawless"], at, 0, [1, 2]
        g.surprise(True)
        return g
    assert open_house().phase == "vote" and open_house(7).phase == open_house(mini=3).phase == open_house(era="roses").phase == "show"
    for picks, want in (((0, 0, 1), 0), ((1, 0, 1), 1), ((None, 1, None), 1), ((0, 1, None), None), ((None,) * 3, None)):
        g = open_house()
        a, b = keys = g.motion["keys"]
        assert a != b and {a, b} <= set(game.ERAS["war"][3])
        for k, c in enumerate(picks):
            for bad in (2, "0", True, None):
                g.vote(k, bad)
            if c is not None:
                g.vote(k, c)
                g.vote(k, 1 - c)  # đã bỏ thì không đổi được
                assert g.public()["motion"]["done"][-1] == k and not g.public()["motion"]["shown"]
        assert g.motion["picks"] == {k: c for k, c in enumerate(picks) if c is not None}
        g.tick(g.now if None not in picks else g.deadline)
        assert g.phase == "show" and g.icon == "twist" and g.twist in (keys if want is None else [keys[want]]) and g.twist not in g.deck
        shown = g.public()["motion"]["shown"]
        assert ("bốc thăm" in shown) == (want is None) and all((f"P{k}" in shown) == (c is not None) for k, c in enumerate(picks))
    g = open_house()
    g.players[2]["out"] = True
    g.vote(2, 0)
    assert not g.motion["picks"]


def test_calm_castle():
    """Trung Cổ thong thả: hết ván không ai có món đồ nào, không mini game, không Thuế người giàu, thứ tự đi giữ nguyên, không có tình huống nói về túi đồ."""
    for seed in range(6):
        g, seen, orders = Game(random.Random(seed)), set(), []
        g.lay(True)
        for k in game.GENTLE:
            g.tune(k, 0)
        for i in range(4):
            g.add_player(f"P{i}", bot=True)
        g.start(40, True)
        for _ in range(60000):
            if g.phase == "over":
                break
            seen.add(g.twist)
            assert g.tribute is None and g.phase not in ("intro", "mini") and not any(p["items"] for p in g.players)
            if g.phase == "roll" and g.order and g.order not in orders[-1:]:
                orders.append(g.order)
            g.tick(g.deadline)
        assert g.phase == "over" and not seen & game.BAGGY
        assert not any(k in ("bare", "used") for k, _ in g.awards)
        alive = [o for o in orders if len(o) == 4]
        assert all(o == alive[0] for o in alive)
        assert "$200" in g.job("Ảo thuật gia")[2] and not g.brief(0, "hit")


def test_custom_rules_in_play():
    """Trung Cổ có giới hạn vòng thì hết vòng là xong, thắng theo số bộ đã chọn, tắt được thời loạn và mini game; Đấu trường vẫn mở trận khi mini game thưa."""
    g = castle_game()
    g.cap, g.rules["sets"], g.rules["eras"] = 12, 3, 0
    group = lambda k: [i for i, t in enumerate(g.tiles) if t.get("group") == k]
    for i in group(0) + group(1):
        g.owner[i] = 0
    assert g.victor() is None and g.public()["limit"] == 12
    for i in group(2):
        g.owner[i] = 0
    assert "3 bộ màu" in g.victor()[1]
    g.owner, g.round = [-1] * len(g.tiles), 1
    g.surprise()
    assert g.eras == [] and g.era is None
    g.round = 13
    g.after_mini()
    assert g.icon == "award" and g.champ is None and g.public()["round"] == 12  # quá vòng cuối thì trao giải rồi chốt hạng
    g = started()
    seen = []
    g.introduce = lambda cls: seen.append(g.round)
    for forced in (False, True):
        g.rules["mini"], g.round, g.queue = 3, 2, [1, 2]
        g.next_turn(force_mini=forced)
    assert seen == [2]
    g.rules["mini"], g.queue, g.order = 3, [], [0, 1, 2]  # Đấu trường ở lượt cuối vòng: vòng mới bắt đầu bằng mini game
    g.next_turn(force_mini=True)
    g.tick(g.deadline)
    assert seen == [2, 3]
    g.rules["mini"], g.cur["pos"] = 0, ARENA  # tắt mini game thì Đấu trường chỉ là ô nghỉ
    g.land()
    assert "không có mini game" in g.msg and g.then == g.end_turn


def test_custom_full_castle_games():
    """Ván chỉnh luật tới mức gắt vẫn chơi được tới hết."""
    for rules in (dict(rounds=20, money=1000, mini=0, sets=1, eras=0), dict(rounds=20, money=10000, mini=5, sets=4)):
        play(5, 4, rules["money"], rules["rounds"], True, rules)


def test_custom_full_island_games():
    for rules in (dict(rounds=10, money=1000, mini=0), dict(rounds=10, money=10000, mini=3)):
        play(5, 4, rules["money"], rules["rounds"], False, rules)


def test_castle_heroes():
    """Phòng chờ: mỗi người một vai, không chọn trùng; chủ phòng chọn bàn thì cả phòng thấy, ván sau vẫn giữ."""
    g = Game()
    a, b = g.add_player("An"), g.add_player("Bình")
    assert (a["hero"], b["hero"]) == (0, 1)
    for bad in (1, -1, game.HEROES, True, None, "2"):
        g.pick_hero(a, bad)
        assert a["hero"] == 0
    g.pick_hero(a, 4)
    assert a["hero"] == 4 and g.public()["players"][0]["hero"] == 4 and g.add_player("Chi")["hero"] == 0
    g.lay(True)
    g.start(0, True)
    g.pick_hero(a, 2)
    assert a["hero"] == 4  # vào ván rồi thì thôi
    g.reset()
    assert g.castle and len(g.tiles) == 52


def test_castle_family():
    """Gia đình hạnh phúc đòi nhiều hơn chế độ Vô hạn: hai con, quán còn mở, khách sạn và nhiều tiền mặt."""
    g = castle_game(game.CASTLE_SAVINGS)
    p, g.round = g.players[1], 10
    p.update(married=True, kids=1, shop=1, opened=True)
    g.owner[1], g.level[1] = 1, game.HOTEL
    assert g.victor() is None and g.threats() == [[1, "thiếu 2 con là thắng"]]
    p["kids"] = game.KIDS_WIN
    for key, bad in (("shop", 0), ("money", game.CASTLE_SAVINGS - 1), ("married", False)):
        good, p[key] = p[key], bad
        assert g.victor() is None
        p[key] = good
    g.level[1] = game.HOTEL - 1
    assert g.victor() is None and g.threats() == [[1, "thiếu khách sạn là thắng"]]
    g.level[1] = game.HOTEL
    g.end_turn()
    assert g.champ[0] == 1 and "Gia đình hạnh phúc" in g.msg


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
        assert len({t["name"] for t in lands}) == 3 * sum(CITIES)
        assert all(sum(t["group"] == k for t in lands) == 3 for k in range(sum(CITIES)))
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
        assert [kinds.count(k) for k in ((0, "ladder"), (1, "ladder"), (1, "slide"), (2, "slide"))] == [LINKS[0][0], LINKS[1][0], LINKS[0][1], LINKS[1][1]]
        ends = {t["to"] for t in g.tiles if "to" in t}
        assert not {t["type"] for t in g.tiles[1:13]} & {"event", "tax", "gojail"}  # lượt đầu cả bàn đổ ra từ một chỗ, chưa ai phải dính ô xấu
        assert {i for i, t in enumerate(g.tiles) if t["type"] == "station"} == ends and len(ends) == sum(map(sum, LINKS))  # đầu cáp treo, cầu trượt nào cũng là khu chung, không ai mua được
    assert len(seen) == 50


def started(n=3):
    g = Game(random.Random(5))
    for i in range(n):
        g.add_player(f"P{i}")
    g.start(10)
    g.open()
    g.then()
    g.then()
    g.turn, g.queue = 0, list(range(1, n))  # các bài khác cần người 0 đi trước
    for p in g.players:
        g.employ(p, "Lập trình viên")  # nghề không có tài lẻ, để các bài khác khỏi bị lệch số
    g.chain, g.treasure = 0, -100  # cất kho báu để các test tiền không bị ảnh hưởng
    for t in g.tiles:
        t["next"] = t["next"][:1]  # bỏ ngã rẽ cho dễ tính
    return g


def test_walk_stays_on_tier():
    g = started()
    p = g.cur
    p["pos"] = RINGS[0][1] - 2
    g.walk(5)
    assert p["pos"] == 3 and p["money"] == START_MONEY + 200
    p["pos"] = top = RINGS[2][0] + 12
    g.walk(RINGS[2][1])  # đúng một vòng tầng đỉnh
    assert p["pos"] == top and p["money"] == START_MONEY + 200 + 300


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
    assert (a["money"], b["money"]) == (2100, 2400)  # 20% của $3000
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
    g.offer = {"life": "marry", "cost": 200}
    g.decide(True)
    assert a["married"] and a["money"] == START_MONEY - 200 + 2 * g.scaled(100) and b["money"] == START_MONEY - g.scaled(100)
    g.choose("child", 0)
    assert a["kids"] in (1, 2) and g.worth(0) == a["money"] + 500 + 400 * a["kids"]
    a.update(job="Shipper", salary=100, kids=1, money=START_MONEY)
    g.levy = lambda: ""  # chín đứa con làm a giàu hẳn lên; quỹ chung có bài riêng
    g.give = lambda i: ""  # đồ con mang về có bài riêng
    spouse = g.scaled(game.SPOUSE)
    g.payday()
    assert a["money"] == START_MONEY + 60 + spouse  # vợ/chồng đi làm cũng mang tiền về
    a["kids"] = 9
    g.payday()
    assert a["money"] == START_MONEY + 60 + 2 * spouse  # tiền nuôi con không làm âm lương
    g.offer = {"life": "invest", "cost": 400}
    g.decide(False)
    assert a["money"] == START_MONEY + 60 + 2 * spouse and g.offer is None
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


def test_every_life_event():
    """Ép ra từng chuyện một: không lỗi, không ai âm tiền, tiền chuyển qua lại giữa người chơi không sinh thêm."""
    seen = set()
    for key in [*CHOICES, *FATES, "promote", "fired", "divorce", "bonus", "birthday", "reunion", "repair"]:
        for money in (30, 500, 3000):
            for seed in range(6):
                g = started()
                a = g.cur
                for p in g.players:
                    p.update(money=money, items=[])
                a.update(married=key in ("child", "divorce"), kids=1)
                land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
                g.owner[land] = g.turn
                g.rng = random.Random(seed)
                choice, g.rng.choice = g.rng.choice, lambda seq, real=g.rng.choice: key if key in seq else real(seq)
                a["job"] = JOBLESS if key == "hop" else "Shipper"
                g.life()
                if key in CHOICES and (not g.offer or g.offer.get("life") != key):
                    assert key == "house" or g.choice_cost(key) > money  # đất của người quen bốc ngẫu nhiên nên giá cũng ngẫu nhiên
                    continue
                if g.offer:
                    g.decide(True)
                seen.add(key)
                assert g.phase == "show" and g.msg and all(p["money"] >= 0 for p in g.players), (key, g.msg)
                if key in ("poker", "birthday", "reunion") and g.owner[land] == g.turn:
                    assert sum(p["money"] for p in g.players) == 3 * money, key
                assert g.level[land] == (key == "repair")
    assert len(seen) == len(CHOICES) + len(FATES) + 7


def test_life_matters():
    """Chuyện Cuộc đời lớn dần theo ván và có hệ quả kéo dài: quán, vợ/chồng, con, đất mua qua người quen."""
    g = started()
    a = g.cur
    assert g.scaled(100) == 150
    g.round = g.rounds
    assert g.scaled(100) == 400 and g.choice_cost("invest") == 1600
    key, real = "inherit", g.rng.choice
    g.rng.choice = lambda seq: key if key in seq else real(seq)
    g.life()
    assert a["money"] == START_MONEY + 1600 and "$1600" in g.msg  # thừa kế $400 thành $1600 ở vòng cuối
    g = started()
    a, b = g.players[:2]
    g.levy, g.give = (lambda: ""), (lambda i: "")
    g.choose("shop", 500)
    assert a["shop"] == g.scaled(game.SHOP) and a["money"] == START_MONEY - 500
    opened = 0
    for _ in range(200):
        a.update(shop=game.SHOP, money=0, salary=0)
        g.payday()
        opened += a["shop"] > 0
        assert a["money"] == (game.SHOP if a["shop"] else 0)
    assert 140 < opened < 195  # khoảng 15% số vòng ế phải đóng cửa
    land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    cost = g.choice_cost("house", land)
    assert cost == g.price(land) * 6 // 5
    g.choose("house", cost, land)
    assert g.owner[land] == 0
    g = started()
    a = g.cur
    a.update(kids=3, items=[], salary=0)
    g.levy = lambda: ""
    for _ in range(30):
        g.payday()
    assert len(a["items"]) == BAG  # con nhặt đồ chơi về tới khi đầy túi


def test_job_tile():
    g = started()
    assert {t["tier"] for t in g.tiles if t["type"] == "job"} == {0, 1, 2}
    for k in (0, 1, 2, None):  # None: để hết giờ
        a, old = g.cur, g.cur["job"]
        a["pos"] = next(i for i, t in enumerate(g.tiles) if t["type"] == "job")
        g.land()
        jobs = g.offer["jobs"]
        assert g.phase == "buy" and len({j[0] for j in jobs[:2]} | {old}) == 3 and jobs[2] is None
        for bad in (3, -1, True, "0"):
            g.pick_job(bad)
            assert g.offer
        g.decide(False) if k is None else g.pick_job(k)
        assert a["job"] != old and a["salary"] == JOBS[a["job"]][0] and g.offer is None and g.phase == "show"
        assert k not in (0, 1) or a["job"] == jobs[k][0]
        assert k != 2 or a["job"] not in (jobs[0][0], jobs[1][0])


def on_sale(percent=50):
    """Người 0 đòi mua đất có 2 nhà của người 1, chủ đã cộng thêm phần trăm."""
    g = started()
    g.discount = lambda *_: 1
    i = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[i], g.level[i], g.players[0]["pos"] = 1, 2, i
    for p in g.players:
        p.update(money=50_000, job="Shipper")
    g.land()
    g.decide(True)
    assert g.phase == "price" and g.owner[i] == 1
    g.mark(0, 0)  # không phải chủ đất thì không được ra giá
    g.mark(1, 33)
    assert g.phase == "price"
    g.mark(1, percent)
    return g, i, g.rent(i)


def test_auction():
    # người khác trả cao hơn thì lấy đất; người đòi mua vẫn trả thuê cho chủ cũ
    g, i, rent = on_sale()
    a, b, c = g.players
    ask = g.offer["ask"]
    assert g.phase == "bid" and ask == g.offer["cost"] * 150 // 100
    for k, amount in ((1, ask), (0, ask - 1), (0, 60_000), (0, "1"), (0, True)):
        g.bid(k, amount)
    assert g.offer["top"] is None
    g.bid(0, ask)
    g.bid(0, g.offer["need"])  # đang dẫn đầu thì không tự nâng giá
    assert g.offer["top"] == [0, ask] and g.offer["can"] == [2]
    g.now = g.deadline - 1
    top = g.offer["need"]
    g.bid(2, top)
    assert g.deadline - g.now == 5
    g.fold(0)  # không còn ai đấu thì gõ búa ngay
    assert g.phase == "show" and g.offer is None and (g.owner[i], g.level[i]) == (2, 2)
    assert (a["money"], b["money"], c["money"]) == (50_000 - rent, 50_000 + top + rent, 50_000 - top)
    # không ai mua: chủ nộp 1/4 phần cộng thêm, ô đó được yên 2 vòng
    g, i, rent = on_sale()
    a, b, c = g.players
    fee, pot = (g.offer["ask"] - g.offer["cost"]) // 4, g.pot
    g.then()
    assert g.owner[i] == 1 and b["money"] == 50_000 + rent - fee and g.pot == pot + fee and a["money"] == 50_000 - rent
    for later, phase in ((2, "show"), (3, "buy")):
        g.round, g.offer = 1 + later, None
        a["pos"] = i
        g.land()
        assert g.phase == phase, later
    # ô trong bộ đủ màu: giá sàn gấp ba
    g.offer = None
    for j, t in enumerate(g.tiles):
        if t.get("group") == g.tiles[i]["group"]:
            g.owner[j] = 1
    g.land()
    assert g.offer["cost"] == int(max(3 * g.value(i), 1.5 * g.rent(i)))
    # chủ đất rớt mạng hoặc để hết giờ: tự cộng 25%
    g.decide(True)
    cost = g.offer["cost"]
    g.then()
    assert g.phase == "bid" and g.offer["ask"] == cost * 125 // 100
    # không ai đủ tiền thì khỏi chờ
    g.offer = None
    a["pos"] = i
    g.land()
    g.decide(True)
    a["money"] = g.offer["cost"]
    c["money"] = 0
    g.mark(1, 100)
    assert g.phase == "show" and g.owner[i] == 1


def test_land_tax_grows_with_sets():
    g = started()
    group = next(t["group"] for t in g.tiles if t["type"] == "land")
    lands = [i for i, t in enumerate(g.tiles) if t.get("group") == group]
    other = next(i for i, t in enumerate(g.tiles) if t["type"] == "land" and t["group"] != group)
    game.PROPERTY_TAX = 0.05, 0.1, 0.25
    try:
        g.owner[other] = 1
        for n, (i, rate) in enumerate(zip(lands, (0.05, 0.1, 0.25)), 1):
            g.owner[i] = 1
            assert g.land_tax(1) == int(0.05 * g.value(other) + rate * sum(map(g.value, lands[:n])))
        assert g.land_tax(0) == 0
    finally:
        game.PROPERTY_TAX = 0, 0, 0


def test_rent_or_buy_out():
    """Dừng ở đất người khác: trả thuê hoặc đòi mua cả nhà, tiền về chủ cũ; không đủ tiền mua thì trả thuê luôn."""
    for pick in (True, False, None, "nghèo"):
        g = started()
        a, b, c = g.players
        g.discount = lambda *_: 1
        i = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
        g.owner[i], g.level[i], a["pos"] = 1, 2, i
        rent, cost = g.rent(i), int(max(2 * g.value(i), 1.5 * g.rent(i)))
        assert cost > rent
        a["money"] = money = cost - 1 if pick == "nghèo" else 9000
        g.land()
        if pick == "nghèo":
            assert g.phase == "show" and g.offer is None
        else:
            assert g.phase == "buy" and (g.offer["cost"], g.offer["rent"]) == (cost, rent) and a["money"] == money
            g.then() if pick is None else g.decide(pick)  # None: để hết giờ thì coi như trả thuê
            if pick:
                g.mark(1, 0)
                g.bid(0, cost)
                g.fold(2)
        paid = cost if pick is True else rent
        assert a["money"] == money - paid and b["money"] == START_MONEY + paid
        assert g.owner[i] == (0 if pick is True else 1) and g.level[i] == 2 and g.phase == "show" and g.offer is None


def test_toll():
    """Đi ngang đất người khác thì đóng một phần tiền thuê; đất mình, đất trống, ô dừng thì không; không ai vỡ nợ vì phí."""
    for job, cash, part in (("Shipper", 9000, 1), ("Luật sư", 9000, 0.75), ("Kế toán", 9000, 0), ("Shipper", 5, None)):
        g = started()
        a, b, c = g.players
        g.employ(a, job)
        g.discount = lambda *_: 1
        lands = [i for i, t in enumerate(g.tiles[:RINGS[0][1]]) if t["type"] == "land"][:4]
        for i, o in zip(lands, (1, 0, 2, 1)):
            g.owner[i] = o
        a["pos"], a["money"], g.meet = 0, cash, None
        fees = [int(g.rent(i) * game.TOLL * (1 if part is None else part)) for i in lands]
        g.walk(lands[3])
        if part == 0:
            assert [p["money"] for p in g.players] == [cash, START_MONEY, START_MONEY]
        elif part:
            assert fees[0] and b["money"] == START_MONEY + fees[0] and c["money"] == START_MONEY + fees[2]
            assert a["money"] == cash - fees[0] - fees[2] and f"thuế nhập cảnh ${fees[0] + fees[2]}" in g.msg
        else:
            assert a["money"] == 0 and b["money"] == START_MONEY + 5 and not a["debt"] and not a["out"]


def test_poor_plucks_rich():
    """Người nghèo nhất nhận một món đồ; phải xếp trên người giàu nhất ở mini game cuối vòng mới ẵm 10% phần tiền mặt chênh lệch."""
    game.AID = 0.1
    try:
        for full, places, take in ((False, [0, 2, 1], 850), (True, [1, 0, 2], 850), (True, [2, 0, 1], 0), (True, [1, 0, 1], 0)):
            g = started()
            a, b, c = g.players
            g.levy = lambda: ""
            for p, money in zip(g.players, (500, 4000, 9000)):
                p.update(money=money, salary=0, items=["rocket"] * BAG if full else [])
            g.payday()
            assert [p["money"] for p in g.players] == [500, 4000, 9000] and g.bets == [[0, 2, 0.1, 0]]
            assert len(a["items"]) == (BAG if full else 1) and len(b["items"]) == (BAG if full else 0)
            g.mini = type("M", (), {"stake": False, "places": lambda self: places})()
            g.end_mini()
            prize = [game.REWARDS[k] for k in places]
            assert g.bets == [[0, 2, 0.1, take]] and [a["money"], c["money"]] == [500 + take + prize[0], 9000 - take + prize[2]]
            g.after_mini()
            assert g.bets == []  # mini game ở ô Đấu trường thì không có kèo
        b["out"] = c["out"] = True
        g.payday()
        assert g.bets == []
        g = started(4)  # đủ 4 người: hạng 3 vặt hạng 2, mức 5%; hai người giữa bằng nhau thì thôi
        g.levy = lambda: ""
        for p, money in zip(g.players, (4000, 9000, 500, 2000)):
            p.update(money=money, salary=0)
        g.payday()
        assert g.bets == [[2, 1, 0.1, 0], [3, 0, 0.05, 0]]
        g.mini = type("M", (), {"stake": False, "places": lambda self: [3, 0, 2, 1]})()
        g.end_mini()
        assert [b[3] for b in g.bets] == [0, 100] and [p["money"] for p in g.players] == [3900, 9300, 600, 2300]
        g.players[0]["money"] = g.players[3]["money"] = 2000
        g.payday()
        assert g.bets == [[2, 1, 0.1, 0]]
    finally:
        game.AID = 0


def test_rich_tax():
    """Đầu mỗi vòng, người giàu nhất nộp người nghèo nhất 5% phần tiền mặt chênh lệch; ai cũng bằng nhau thì thôi."""
    old, game.RICH_TAX = game.RICH_TAX, 0.05
    try:
        g = started(4)
        for p, money in zip(g.players, (4000, 9000, 500, 100)):
            p.update(money=money)
        g.players[3]["out"] = True
        assert g.tax_rich() == [1, 2, 425] and [p["money"] for p in g.players] == [4000, 8575, 925, 100]
        for p in g.players:
            p["money"] = 1000
        assert g.tax_rich() is None
        g.players[0]["money"], g.round, g.msg = 3000, 3, ""
        g.surprise()
        assert g.tribute[0] == 0 and g.tribute[2] == 100
        g.tick(999), g.tick(9999)
        assert "Thuế người giàu" in g.msg or g.phase != "roll"
    finally:
        game.RICH_TAX = old


def test_islands_take_from_the_gap():
    """Ba đảo: thuế người giàu và vặt lông tính trên phần tiền mặt chênh lệch, ván dài hay Vô hạn cũng vậy; Trung Cổ tính trên cả ví."""
    game.AID, game.RICH_TAX = 0.1, 0.05
    try:
        for castle, endless, tax, take in ((True, False, 450, 900), (False, False, 400, 800), (False, True, 400, 800)):
            g = started()
            g.castle, g.endless, g.levy = castle, endless, lambda: ""
            cash = lambda *m: [p.update(money=k, salary=0) for p, k in zip(g.players, m)]
            cash(1000, 4000, 9000)
            assert g.tax_rich() == [2, 0, tax] and [p["money"] for p in g.players] == [1000 + tax, 4000, 9000 - tax]
            cash(1000, 4000, 9000)
            g.payday()
            assert ("chênh lệch" in g.msg) == (not castle)
            g.mini = type("M", (), {"stake": False, "places": lambda self: [0, 2, 1]})()
            g.end_mini()
            assert g.bets == [[0, 2, 0.1, take]]
        cash(2000, 2500, 1000)  # người giàu nhất nhờ đất mà ít tiền mặt hơn thì không có gì để lấy
        g.players[2]["kids"] = 9
        g.payday()
        assert g.tax_rich() is None and g.bets == []
    finally:
        game.AID = game.RICH_TAX = 0


def test_first_order():
    """Đầu ván ai cũng đổ một lần, không ai trùng tổng, cao nhất đi trước; người rớt mạng được đổ giùm."""
    tops, g = [0] * 4, started(4)
    g.players[3]["on"] = False
    for _ in range(400):
        g.open()
        assert g.phase == "order" and g.first[3] and not any(g.first[:3])
        g.first_roll(1)
        kept = g.first[1]
        g.first_roll(1)
        assert g.first[1] is kept and g.phase == "order"
        g.then()  # hết giờ
        sums = [sum(g.first[i]) for i in (g.turn, *g.queue)]
        assert sums == sorted(set(sums), reverse=True) and len(sums) == 4
        tops[g.turn] += 1
        g.then()
        assert g.phase == "count"
    assert min(tops) > 70, tops


def test_mini_winner_perks():
    """Thưởng mini game tăng theo nhịp ván; người nhất khỏi trả tiền thuê và nhập cảnh đúng một lượt."""
    g = started()
    a, b, _ = g.players
    land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[land] = 1
    for pace, times in enumerate(game.PRIZE):
        g.heat = lambda: pace
        for p in g.players:
            p.update(money=5000, items=[])
        g.mini, g.queue = type("M", (), {"stake": False, "places": lambda self: [0, 1, 2]})(), [0, 1, 2]
        g.end_mini()
        assert [p["money"] - 5000 for p in g.players] == [int(r * times) for r in game.REWARDS[:3]]
    g.fresh = False
    g.after_mini()
    assert g.turn == g.vip == 0 and g.owed(land) == 0 and g.toll(land) == 0
    g.pay_rent(land)
    assert a["money"] == 5000 + 600 and "miễn phí" in g.msg
    g.twist = "mirror"
    assert g.owed(land) > 0  # gương thần thì chủ đất trả ngược, không mất phần đó
    g.twist = None
    g.next_turn()
    g.turn = 0
    assert g.vip is None and g.owed(land) > 0 and g.toll(land) > 0


def test_event_every_round():
    for seed in range(6):
        g = Game(random.Random(seed))
        for i in range(3):
            g.add_player(f"P{i}")
        g.start(10)
        g.open()
        g.then()  # không ai bấm: đổ giùm cả bàn
        g.then()
        assert g.phase == "count"
        first = g.turn
        g.then()
        assert g.phase == "show" and g.icon == "twist" and g.twist in game.OPENING and all(p["pos"] == 0 for p in g.players)
        g.then()
        assert g.phase == "roll" and g.round == 1 and g.turn == first
        for _ in range(3):  # các vòng sau: xong mini game là có chuyện mới
            g.queue, was = [], g.round
            g.next_turn()
            g.mini, g.ranking = None, []
            g.after_mini()
            assert g.round == was + 1 and g.phase == "show" and g.icon == "twist" and g.twist


def test_job_perks():
    def fresh(job):
        g = started()
        g.employ(g.cur, job)
        g.levy = lambda: ""
        return g, g.cur, g.players[1]

    def at(g, kind):
        g.cur["pos"] = next(i for i, t in enumerate(g.tiles) if t.get("key", t["type"]) == kind)
        return g.cur["pos"]

    g = started()
    g.start(10)
    g.players[2]["on"] = False  # người rớt mạng không bắt cả bàn chờ
    g.first_job(g.players[0], 0)
    g.first_job(g.players[1], 3)
    assert g.phase == "order" and all(p["job"] in JOBS and p["pick"] is None for p in g.players)
    for job, skip in (("Công an", "jail"), ("Bán kem", "freeze")):
        for who, phase in ((job, "roll"), ("Shipper", "show")):
            g, a, b = fresh(who)
            a["skip"] = skip
            g.begin_roll()
            assert g.phase == phase and not a["skip"]
    g, a, b = fresh("Shipper")
    b["job"], b["money"] = "Công an", 9000  # trộm chừa mặt công an
    g.event("thief")
    assert b["money"] == 9000 and g.players[2]["money"] < START_MONEY
    for job, kind, diff in (("Kế toán", "tax", 0), ("Shipper", "tax", -150), ("Kế toán", "rich", 0), ("Phi công", "ladder", 200), ("Phi công", "slide", 200)):
        g, a, b = fresh(job)
        at(g, kind)
        g.land()
        assert a["money"] == START_MONEY + diff, (job, kind)
    for job, part in (("Luật sư", 0.75), ("Shipper", 1)):
        g, a, b = fresh(job)
        i = at(g, "land")
        g.owner[i] = 1
        g.discount = lambda *_: 1
        g.land()
        if g.offer:
            g.decide(False)  # trả thuê chứ không mua lại
        assert a["money"] == START_MONEY - int(g.rent(i) * part)
    for job, mine, quarters in (("Môi giới nhà đất", False, 3), ("Thợ xây", False, 4), ("Thợ xây", True, 1), ("Shipper", True, 2)):
        g, a, b = fresh(job)
        i = at(g, "land")
        g.owner[i] = 0 if mine else -1
        g.land()
        assert g.offer["cost"] == g.tiles[i]["price"] * quarters // 4, job
    g, a, b = fresh("Shipper")
    a["pos"] = RINGS[0][1] - 1
    g.walk(1)
    assert a["money"] == START_MONEY + 500
    g, a, b = fresh("Thợ săn kho báu")
    g.pot = 700
    g.loot()
    assert a["money"] == START_MONEY + 1400
    g, a, b = fresh("Bán trà đá")
    g.meet, was = 1, game.MEETS[:]
    game.MEETS[:] = [m for m in was if m[1] == "hug"]
    g.greet()
    game.MEETS[:] = was
    assert a["money"] == START_MONEY + 150 and b["money"] == START_MONEY
    g, a, b = fresh("Ăn bám")
    b["money"] = 30  # xin không làm ai âm tiền
    g.payday()
    assert a["money"] == START_MONEY + 130 and b["money"] == b["salary"]
    g, a, b = fresh("Giáo viên")
    g.payday()
    g.payday()
    assert a["money"] == START_MONEY + 2 * JOBS["Giáo viên"][0] + 15
    for job, most in (("Streamer", 400), ("Bán vé số", 1500)):
        g, a, b = fresh(job)
        g.give, got = lambda i: "", []  # quà của người nghèo nhất không tính vào đây
        for _ in range(80):
            was = a["money"]
            g.payday()
            got.append(a["money"] - was - a["salary"])
        assert min(got) < 60 and most * 0.8 <= max(got) <= most
    g, a, b = fresh("Nông dân")
    i = at(g, "land")
    g.owner[i] = 0
    g.payday()
    assert a["money"] == START_MONEY + a["salary"] + int(g.tiles[i]["price"] * game.INCOME * 1.5)
    g, a, b = fresh("Ảo thuật gia")
    a["items"] = []
    for _ in range(60):
        g.payday()
    assert len(a["items"]) == BAG


def test_sudden_death():
    """Màn có vòng sinh tử thì câu giờ không được: luôn phân thắng bại trước khi hết giờ, kể cả khi ai cũng né giỏi."""
    assert {c.id for c in ALL_GAMES if c.sudden} == {"meteors", "bulls", "storm"}
    for cls in ALL_GAMES:
        m = cls(2, random.Random(1))
        assert m.zone is None
        m.t = m.dur * 0.75
        assert (m.zone is not None) == m.sudden, cls.id
        if not m.sudden:
            continue
        m.t, m.move, m.update, m.lucky, m.bomb_every = 0.0, lambda *_: None, lambda dt: None, False, 0  # không gì khác giết được
        a, b = m.bodies
        (a.x, a.z), (b.x, b.z) = (2, 0), (5, 0)
        a.shield = True
        while not m.done:
            m.step(1 / 30, [(0, 0, False)] * 2)
        assert m.t < m.dur and a.alive and not b.alive, cls.id


def test_mutators():
    seen = {cls(4, random.Random(s)).mut for cls in ALL_GAMES for s in range(200)}
    assert seen == {None, *MUTATORS}
    m = next(m for m in (MINIGAMES[5](2, random.Random(s)) for s in range(99)) if m.mut == "reverse")
    m.t, (a, b) = 0, m.bodies[:2]
    x, z = a.x, b.z
    m.step(0.1, [(1, 0, False), (0, 1, False)])
    assert a.x < x and b.z < z  # đảo cả bốn hướng
    m = next(m for m in (MINIGAMES[5](2, random.Random(s)) for s in range(99)) if m.mut == "wind")
    m.t, a = 0, m.bodies[0]
    x, z = a.x, a.z
    for _ in range(30):
        m.step(1 / 30, [(0, 0, False)] * 2)
    assert math.hypot(a.x - x, a.z - z) > 0.2  # đứng im cũng bị gió đẩy


def plain(id, n=4):
    """Mini game đã bắt đầu, không biến tấu, trên địa hình đầu tiên (kim tự tháp, không xoay)."""
    cls = next(c for c in ALL_GAMES if c.id == id)
    for s in range(999):
        m = cls(n, random.Random(s))
        if m.mut is None and (not cls.terrain or m.map is TERRAINS[0]):
            m.t, m.bomb_every, m.lucky = 1, 0, False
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


def test_bots_play_every_minigame():
    """Máy diễn mẫu phải chơi cho ra trò: có điểm, hoặc trụ lâu hơn người đứng im."""
    import bots
    for cls in ALL_GAMES:
        scored, lived, idle, kept = 0, 0, 0, 0
        for seed in range(6):
            for smart in (True, False):
                m = cls(4, random.Random(seed))
                m.t = 0.0
                while not m.done and m.t < 14:
                    m.step(1 / 30, [bots.play(m, i) if smart else bots.IDLE for i in range(4)])
                    m.snapshot()
                total = sum(min(b.died, 14) for b in m.bodies)
                if smart:
                    lived += total
                    scored += sum(b.score for b in m.bodies)
                else:
                    idle += total
        duel = cls.id in ("sumo", "bomb", "toilet", "tug", "auction")  # đối kháng: không ai chơi thì chẳng ai bị loại; kéo co thì bên này được bên kia mất, cộng lại luôn bằng 0; đấu giá thì điểm là tiền lời lỗ

        if cls.id == "lights":  # chưa ai hết 3 mạng trong 14 giây: so số mạng còn lại
            assert scored > kept, (scored, kept)
            continue
        assert duel or (lived > idle if cls.elimination else scored > 0), (cls.id, lived, idle, scored)


def test_intro_demo_and_practice():
    g = Game(random.Random(1))
    g.add_player("A")
    g.add_player("Máy", bot=True, extra=True)
    g.practice(next(c for c in MINIGAMES if c.id == "coins"))
    assert g.phase == "intro" and g.players[1]["ready"]
    now = 0.0
    for _ in range(60):
        now += 1 / 30
        g.tick(now, 1 / 30)
    assert g.snapshot()["keys"] and g.demo.t > 1 and g.mini.t == -5 and not g.mini.items  # diễn mẫu không đụng tới trận thật
    g.ready(g.players[0])
    while g.phase != "lobby":
        now += 1 / 30
        g.tick(now, 1 / 30)
        g.public()
    assert [p["name"] for p in g.players] == ["A"] and not g.drill  # tập xong máy rời phòng


def test_boxes():
    idle = [(0, 0, False)] * 4
    m = plain("coins")
    a, b, c, d = m.bodies
    m.open_box(a, "points")
    assert a.score == m.prize
    m.open_box(a, "freeze")
    assert not a.stun and all(o.stun for o in (b, c, d))
    b.stun = c.stun = d.stun = 0
    spots = [(o.x, o.z) for o in m.bodies]
    m.open_box(a, "swap")
    assert (a.x, a.z) != spots[0] and sorted((o.x, o.z) for o in m.bodies) == sorted(spots)
    for id in ("hill", "crown", "paint", "goals"):  # điểm thưởng phải còn nguyên sau khi game tự tính lại điểm
        m = plain(id)
        was = m.bodies[0].score
        m.open_box(m.bodies[0], "points")
        m.step(1 / 30, idle)
        assert m.bodies[0].score > was, id
    m = plain("pinball")
    a = m.bodies[0]
    m.open_box(a, "shield")
    m.kill(a)
    m.kill(a)  # đang bất tử
    assert a.alive and not a.shield
    a.safe = 0
    m.kill(a)
    assert not a.alive
    m = plain("storm")  # rơi khỏi sân mà có khiên thì được đưa về sân
    a = m.bodies[0]
    a.shield, a.x, a.z, a.y = True, 30.0, 0.0, -7.0
    m.step(1 / 30, idle)
    assert a.alive and m.floor(a.x, a.z) and a.y > 0
    m = plain("pinball")
    m.lucky, m.next, m.box_next = True, 99, 99
    a = m.bodies[0]
    m.boxes = [[1, a.x, a.z]]
    m.step(1 / 30, idle)
    assert m.opened[1] == 0 and not m.boxes and m.snapshot()["opened"]


def test_pause_and_skip():
    g = started()
    g.tick(5.0)
    g.wait("show", 10, g.end_turn)
    g.at = 3
    g.pause()
    g.tick(100.0)  # dừng 95 giây
    assert g.phase == "show" and g.public()["left"] == 15
    g.pause()
    g.tick(101.0)
    assert g.phase == "show" and g.public()["left"] == 14
    g.skip()
    g.tick(101.1)
    assert g.phase == "roll"
    left = g.deadline
    g.skip()  # ngoài lúc hiện thẻ thì không có tác dụng
    assert g.deadline == left
    g.wait("show", 10, g.end_turn)
    g.at = -1  # lĩnh lương, trao giải: cả bàn cùng xem, không ai được bỏ qua
    g.skip()
    assert g.deadline == g.now + 15
    g.quick(3, g.end_turn)  # thẻ thường ngày nhanh hơn thẻ đặc biệt một phần ba
    assert abs(g.total - 3) < 1e-9
    g.wait("show", 3, g.end_turn)
    assert g.total == 4.5


def test_quick_chat():
    """Chat nhanh: đúng mã mới phát cho cả phòng, không spam được, lúc tạm dừng vẫn chat được."""
    import re
    import server

    class Conn:
        player = writer = None

        def __init__(self):
            self.got = []

        def send(self, m):
            if m["t"] == "say":
                self.got.append((m["i"], m["k"]))

    source = (server.HERE / "stickers.js").read_text("utf8")
    faces = len(re.findall(r'^  \["', source, re.M))
    phrases = re.search(r"PHRASES = \[(.*)\];", source)[1].count('", "') + 1
    for table in ("EYE", "MOUTH"):  # thêm con vật mới thì phải canh mắt miệng cho nó
        assert len(re.search(rf"const {table} = \[(.*)\];", source)[1].split(",")) == server.CHARS
    assert faces + phrases == server.SAYS and "/stickers.js" in server.FILES
    a, b, guest = Conn(), Conn(), Conn()
    server.game, old = Game(random.Random(1)), server.conns
    server.conns = {a, b, guest}
    for c, name in ((a, "A"), (b, "B")):
        server.handle(c, {"t": "join", "name": name})
    server.handle(b, {"t": "say", "k": 3})
    assert a.got == b.got == guest.got == [(1, 3)]
    server.handle(b, {"t": "say", "k": 4})  # gửi dồn dập thì bỏ
    server.handle(guest, {"t": "say", "k": 4})  # chưa vào phòng thì không nói được
    for bad in (-1, server.SAYS, "1", True, None, 2.0):
        server.handle(a, {"t": "say", "k": bad})
    assert len(a.got) == 1
    b.player["said"] -= server.SAY_GAP
    server.game.paused = True
    server.handle(b, {"t": "say", "k": server.SAYS - 1})
    assert a.got[-1] == (1, server.SAYS - 1)
    server.game, server.conns = Game(), old
    server.talk.clear()


def test_say_text():
    """Chat gõ chữ: cắt dài, gọt ký tự lạ, bỏ câu rỗng; người vào sau nhận lại các câu cũ; phòng trống thì xóa."""
    import server
    assert server.clean_text("  chào\n\x00 cả\u202e nhà ") == "chào cả nhà" and len(server.clean_text("a" * 999)) == server.TEXT_MAX
    assert [server.clean_text(v) for v in (None, 5, ["x"], "\ud800", " \n ")] == [""] * 5
    a, b = Guest(), Guest()
    server.game, old = Game(random.Random(1)), server.conns
    server.conns = {a, b}
    server.talk.clear()
    try:
        server.handle(a, {"t": "join", "name": "A"})
        for text in ("<b>chào</b>", "dồn dập", " "):
            server.handle(a, {"t": "say", "text": text})
        said = [m for m in b.got if m["t"] == "say"]
        assert [(m["i"], m["name"], m["text"]) for m in said] == [(0, "A", "<b>chào</b>")]
        server.handle(b, {"t": "join", "name": "B"})
        assert [m for m in b.got if m["t"] == "joined"][-1]["talk"] == said
    finally:
        server.game, server.conns = Game(), old
        server.talk.clear()


def test_voice_relay():
    """Kênh nói: chỉ chuyển lời mời giữa hai người cùng trong kênh; tắt mic giữ mã cũ, đổi giữa nghe và nói thì đổi mã."""
    import server
    a, b, c = Guest(), Guest(), Guest()
    server.game, old = Game(random.Random(1)), server.conns
    server.conns = {a, b, c}
    try:
        for k, name in ((a, "A"), (b, "B"), (c, "C")):
            server.handle(k, {"t": "join", "name": name})
        for k, mode in ((a, "mic"), (b, "ear")):
            server.handle(k, {"t": "voice", "mode": mode})
        va, vb = a.player["voice"], b.player["voice"]
        assert [va[1], vb[1], c.player.get("voice")] == ["mic", "ear", None] and server.game.public()["players"][0]["voice"] == va
        heard = lambda k: [m for m in k.got if m["t"] == "rtc"]
        server.handle(a, {"t": "rtc", "to": vb[0], "d": {"ice": 1}})
        assert heard(b) == [{"t": "rtc", "from": va[0], "d": {"ice": 1}}]
        server.handle(c, {"t": "rtc", "to": vb[0], "d": {}})  # đứng ngoài kênh
        server.handle(a, {"t": "rtc", "to": va[0], "d": {}})  # tự gọi mình
        server.handle(a, {"t": "rtc", "to": vb[0], "d": "x"})
        server.handle(a, {"t": "rtc", "to": ["x"], "d": {}})
        assert len(heard(b)) == 1 and not heard(a) and not heard(c)
        server.handle(a, {"t": "voice", "mode": "mute"})
        server.handle(b, {"t": "voice", "mode": "mic"})
        assert a.player["voice"] == [va[0], "mute"] and b.player["voice"][0] != vb[0]
        server.handle(a, {"t": "voice", "mode": ""})
        assert a.player["voice"] is None
    finally:
        server.game, server.conns = Game(), old


def test_board_sent_once():
    """Bàn cờ chỉ gửi khi khác lần trước, người mới vào thì vẫn nhận đủ."""
    import server
    a, b = Guest(), Guest()
    server.game, old = Game(random.Random(1)), server.conns
    server.conns = {a}
    boards = lambda k: [bool(m["tiles"]) for m in k.got if m["t"] == "state"]
    try:
        server.send_state(), server.send_state()
        server.conns.add(b)
        server.send_state()
        assert boards(a) == [True, False, False] and boards(b) == [True]
        server.game.tiles[1]["name"] = "Nơi khác"
        server.send_state()
        assert boards(a)[-1] and boards(b)[-1]
    finally:
        server.game, server.conns = Game(), old


def test_build_from_afar():
    """Ba đảo: tới lượt xây được một căn ở ô bất kỳ của mình, tối đa căn thứ 2, đắt gấp đôi đứng tại chỗ."""
    g = started()
    mine = [i for i, t in enumerate(g.tiles) if t["type"] == "land"][:4]
    for i, level in zip(mine, (0, 1, 2, 0)):
        g.owner[i], g.level[i] = 0, level
    g.owner[mine[3]] = 1
    g.turn, g.players[0]["money"] = 0, 50000
    g.begin_roll()
    g.twist = None
    assert sorted(g.sites()) == sorted([i, g.price(i)] for i in mine[:2])
    for bad in (mine[2], mine[3], -1, "1", None):
        g.build(bad)
    assert g.players[0]["money"] == 50000
    cost = g.price(mine[1])
    g.build(mine[1])
    assert g.level[mine[1]] == 2 and g.players[0]["money"] == 50000 - cost and g.sites() == []
    g.begin_roll()
    g.twist = "blackout"
    assert g.sites() == []
    g.twist = None
    assert [i for i, _ in g.sites()] == [mine[0]]


def english():
    """Từ điển trong en.js."""
    import re
    return {json.loads(m[1]): json.loads(m[2]) for m in re.finditer(r'^  ("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*"),\r?$', Path("en.js").read_text("utf8"), re.M)}


def test_english_covers_everything():
    """Câu tiếng Việt nào hiện ra màn hình cũng có bản tiếng Anh, và đủ chỗ điền."""
    import ast
    import re
    en, vi, found = english(), re.compile("[À-ÖØ-ỹ]"), set()
    hidden = {"Aấ$", "Tiếng Việt", ")(?! Bàn Tròn)"}  # không phải câu để đọc
    for f in ("game", "anhquoc", "minigames", "castlegames", "bots", "hoso", "server"):
        tree, skip = ast.parse(Path(f + ".py").read_text("utf8")), set()
        for n in ast.walk(tree):
            body = getattr(n, "body", None)
            if isinstance(body, list) and body and isinstance(body[0], ast.Expr):
                skip.add(id(body[0].value))  # chú thích đầu hàm
            if isinstance(n, ast.Call) and getattr(n.func, "id", "") in ("print", "getpass", "input"):
                skip |= {id(k) for k in ast.walk(n)}  # chữ ở cửa sổ máy chủ
            if isinstance(n, ast.JoinedStr) and id(n) not in skip:
                skip |= {id(v) for v in n.values}
                found.add("".join(v.value if isinstance(v, ast.Constant) else "{}" for v in n.values))
        found |= {n.value for n in ast.walk(tree) if isinstance(n, ast.Constant) and isinstance(n.value, str) and id(n) not in skip}
        if f == "game":
            found |= {anhquoc.say(x) for x in found if "{}" in x}  # bàn Trung Cổ đổi chữ
    for f in ("client", "stickers", "dice", "voice", "chars"):
        code = re.sub(r"/\*.*?\*/|(^|\s)//[^\n]*", " ", Path(f + ".js").read_text("utf8"), flags=re.S)
        found |= set(re.findall(r'"([^"\n\\]*)"', code))
    lost = sorted(x for x in {re.sub("^· ", "", x.strip()) for x in found if vi.search(x)} - hidden if x not in en and not x.startswith("Mật mã mới"))
    assert not lost, lost[:20]
    hole = re.compile(r"\{\d*\}")
    bad = [k for k, v in en.items() if sorted(hole.sub("{}", x) for x in re.findall(r"\{\w*\}", k)) != sorted(hole.sub("{}", x) for x in re.findall(r"\{\w*\}", v)) and "Titanic" not in k]
    assert not bad, bad[:9]


def test_self_signed_certificate():
    """Chứng chỉ https tự tạo dùng được, mở lại thì dùng tiếp file cũ, file hỏng thì tạo lại."""
    import pathlib
    import tempfile
    import chungchi
    with tempfile.TemporaryDirectory() as d:
        file = pathlib.Path(d) / "https.pem"
        assert chungchi.context(file).cert_store_stats() and file.exists()
        first = file.read_bytes()
        chungchi.context(file)
        assert file.read_bytes() == first
        file.write_text("hỏng", "utf8")
        chungchi.context(file)
        assert b"PRIVATE KEY" in file.read_bytes()
    import server
    assert "/https.pem" not in server.FILES


class Guest:
    """Kết nối giả: nhớ mọi tin máy chủ gửi về."""
    def __init__(self):
        self.player = self.writer = None
        self.user, self.got, self.home = "", [], False

    def send(self, m):
        self.got.append(m)

    def last(self, t):
        return next(m for m in reversed(self.got) if m["t"] == t)


def test_bots_play_whole_match():
    """Một người với ba máy: máy tự quyết mọi việc trên bàn, không lượt nào của máy hết giờ, ván nào cũng tới đích."""
    import bots
    thinking = {"jobs", "order", "roll", "fork", "buy", "price", "bid", "ask", "rose", "vote"}
    for castle in (True, False):
        g = Game(random.Random(7))
        for i in range(4):
            g.add_player(f"M{i}", bot=True)
        g.start(12, castle)
        g.rules["mini"] = 0  # bàn cờ thôi, mini game có bài riêng
        now, seen = 0.0, set()
        for _ in range(200_000):
            if g.phase == "over":
                break
            now += 0.25
            if g.phase in thinking and g.total > 5 and not (g.phase == "order" and all(g.first)):
                assert now < g.deadline, g.phase
                seen.add(g.phase)
            g.tick(now, 0.25)
        assert g.phase == "over" and {"jobs", "order", "roll", "buy"} <= seen
    g = Game(random.Random(1))
    g.add_player("Người")
    g.add_player("Máy", bot=True)
    g.start(10, True)
    g.tick(5, 0.1)
    assert g.players[0]["pick"] and not g.players[1]["pick"]  # máy chọn phần máy, không chọn giùm người
    assert bots.PACE < 2


def test_bots_in_lobby():
    """Chủ phòng thêm bớt máy; người thật tới thì máy nhường ghế và nhường vai; hết người thì máy cũng về."""
    import server
    was, server.game = server.game, Game(random.Random(1))
    g = server.game
    a, b = Guest(), Guest()
    server.handle(a, {"t": "join", "name": "An", "color": 0})
    server.handle(a, {"t": "start"})
    assert g.phase == "lobby"  # một mình thì chưa chơi được
    for _ in range(5):
        server.handle(a, {"t": "bot"})
    assert len(g.players) == 4 and len({p["color"] for p in g.players}) == len({p["name"] for p in g.players}) == 4
    held = g.players[1]["hero"]
    server.handle(a, {"t": "hero", "k": held})
    assert a.player["hero"] == held and len({p["hero"] for p in g.players}) == 4
    for bad in (0, 9, -1, "1", True, None):  # không đuổi được người, số lạ thì bỏ qua
        server.handle(a, {"t": "bot", "kick": bad})
    assert len(g.players) == 4
    server.handle(a, {"t": "bot", "kick": 2})
    assert len(g.players) == 3
    server.handle(a, {"t": "bot"})
    server.handle(b, {"t": "join", "name": "Bình"})
    assert len(g.players) == 4 and b.player in g.players and sum(bool(p.get("bot")) for p in g.players) == 2
    server.handle(b, {"t": "bot", "kick": 1})  # không phải chủ phòng
    assert len(g.players) == 4
    server.handle(a, {"t": "practice", "id": "coins"})
    assert g.phase == "intro"
    g.reset()
    assert len(g.players) == 4  # máy của phòng ở lại sau ván
    a.player["on"] = b.player["on"] = False
    g.reset()
    assert g.players == []
    server.game = was


def test_files_cached_and_packed():
    """Trang gửi bản nén, lần sau chưa đổi thì chỉ báo 304, sửa file là có bản mới ngay."""
    import asyncio
    import gzip
    import server

    async def ask(port, path, *headers):
        r, w = await asyncio.open_connection("127.0.0.1", port)
        w.write("\r\n".join([f"GET {path} HTTP/1.1", "Host: x", *headers, "", ""]).encode())
        head, _, body = (await r.read()).partition(b"\r\n\r\n")
        w.close()
        first, *rest = head.decode().split("\r\n")
        return int(first.split()[1]), dict(x.split(": ", 1) for x in rest), body

    async def run():
        s = await asyncio.start_server(server.client, "127.0.0.1", 0)
        port, zips = s.sockets[0].getsockname()[1], "Accept-Encoding: gzip, br"
        async with s:
            for path in ("/", "/client.js", "/pets/animal-cat.glb"):
                raw = (server.HERE / server.FILES[path][0]).read_bytes()
                code, h, body = await ask(port, path, zips)
                assert code == 200 and h["Content-Encoding"] == "gzip" and gzip.decompress(body) == raw and int(h["Content-Length"]) == len(body) < len(raw) / 1.4
                assert (await ask(port, path))[2] == raw  # nơi không biết giải nén vẫn nhận bản thường
                code, again, body = await ask(port, path, zips, f"If-None-Match: {h['ETag']}")
                assert code == 304 and body == b"" and again["ETag"] == h["ETag"]
                assert (await ask(port, path, zips, 'If-None-Match: "cu"'))[0] == 200
            song = next(p for p in server.FILES if p.startswith("/music/"))
            code, h, body = await ask(port, song, zips)
            assert code == 200 and "Content-Encoding" not in h and body == (server.HERE / server.FILES[song][0]).read_bytes()
            for path in ("/server.py", "/ho-so.db", "/../server.py", "/khong-co"):
                assert (await ask(port, path, zips))[0] == 404

    asyncio.run(run())
    with tempfile.TemporaryDirectory() as d:
        page = Path(d) / "a.js"  # đường dẫn đầy đủ thắng HERE khi ghép
        page.write_text("một", "utf8")
        old, body, _ = server.fetch(page, "text/javascript")
        page.write_text("hai hai", "utf8")
        new, fresh, _ = server.fetch(page, "text/javascript", old)
        assert new != old and gzip.decompress(body).decode() == "một" and gzip.decompress(fresh).decode() == "hai hai"


def test_invite_address():
    """Đang bật Radmin thì link mời dùng địa chỉ Radmin; tắt hoặc máy không tra được tên mình thì vẫn có địa chỉ."""
    from unittest.mock import patch
    import server
    for found, want in ((["192.168.1.5", "26.1.2.3"], "26.1.2.3"), (["192.168.1.26"], None), (OSError(), None)):
        with patch("socket.gethostbyname_ex", **({"side_effect": found} if isinstance(found, OSError) else {"return_value": ("may", [], found)})):
            ips = server.lan_ips()
        assert ips[0] == want if want else ips[0] and not ips[0].startswith("26.")
        assert len(ips) == len(set(ips)) and all(not ip.startswith("26.") for ip in ips[1:])  # sau Radmin là địa chỉ mạng nhà cho điện thoại


def test_admin_ticket():
    """Hồ sơ Admin không có mật mã: chỉ vào bằng vé, một lần, còn hạn, ngay trên máy chủ."""
    import hoso
    import server
    was, hoso.book = server.game, {}
    server.game = Game(random.Random(1))
    try:
        def use(token, home=True):
            c = Guest()
            c.home = home
            server.handle(c, {"t": "ticket", "token": token})
            return c
        assert not use("x" * 48).user and not hoso.book  # chưa ai phát vé
        old, token = hoso.ticket(), hoso.ticket()
        assert token not in hoso.TICKET.read_text("utf8")
        for bad in (old, "", None, 5, "x" * 500, token[:-1]):
            assert not use(bad).user
        assert not use(token, home=False).user and not hoso.book  # máy khác có vé cũng không vào được
        a = use(token)
        assert a.user == "phaethon" and hoso.book["phaethon"]["admin"] and a.last("me")["token"] and a.last("me")["me"]["title"] == len(hoso.TITLES) - 1
        assert not use(token).user and not hoso.TICKET.exists()  # vé dùng một lần
        assert all(t[3] for t in a.last("me")["me"]["titles"]) and all(hoso.has_boo("phaethon", k) for k in hoso.BOO)  # mở sẵn mọi khung, mọi Bangboo
        server.handle(a, {"t": "title", "k": 5})
        assert hoso.badge("phaethon")["frame"] == 5 and hoso.add("phaethon", games=1) == []
        for word in ("", "abcd", None):
            assert hoso.sign_in("PHAETHON", word)[0] == ""
        assert hoso.sign_up("phaethon", "abcd")[1]
        late = hoso.ticket()
        hoso.TICKET.write_text(hoso.TICKET.read_text("utf8").split()[0] + " 1", "utf8")
        assert not use(late).user  # hết hạn
        assert use(hoso.ticket()).user == "phaethon" and len(hoso.book) == 1  # lần sau vào đúng hồ sơ cũ
        b = Guest()
        b.home = True
        server.handle(b, {"t": "signup", "name": "An", "word": "thu-mot-hai"})
        assert b.user == "an" and not hoso.book["an"]["admin"] and not hoso.earned("an", 5) and not hoso.has_boo("an", "gloom")  # có Admin rồi thì hồ sơ khác không được trao quyền
    finally:
        server.game, hoso.book = was, {}
        hoso.TICKET.unlink(missing_ok=True)


def test_accounts():
    """Hồ sơ: mật mã chỉ lưu bản băm, tên có chủ thì khách không mượn được, nhớ máy, thành tích, danh hiệu."""
    import hoso
    import server
    was, server.game, hoso.book = server.game, Game(random.Random(1)), {}
    say = lambda c, t, **m: server.handle(c, {"t": t, **m})
    a, b = Guest(), Guest()
    for word in ("abc", "x" * 65, None, 12345):
        say(a, "signup", name="An", word=word)
        assert a.got.pop()["t"] == "denied" and not hoso.book
    say(a, "signup", name=" An ", word="thu-mot-hai")
    token, me = a.last("me")["token"], a.last("me")["me"]
    raw = "\n".join(hoso.db.iterdump())
    assert me["name"] == "An" and "thu-mot-hai" not in raw and token not in raw and not {"hash", "salt", "tokens"} & set(me)
    say(b, "signup", name="AN", word="khac-han")
    assert b.last("denied")
    say(b, "join", name="an")  # khách mượn tên có chủ
    assert b.player is None and b.last("error")
    for _ in range(hoso.TRIES):
        say(b, "signin", name="An", word="sai-roi")
    say(b, "signin", name="An", word="thu-mot-hai")  # sai nhiều lần thì đúng cũng phải chờ
    assert b.user == "" and "chờ" in b.last("denied")["text"]
    hoso.fails.clear()
    say(a, "join", name="Tên khác", char=3, dice=2, hero=4)
    assert a.player["name"] == "An" and a.player["title"] == "Dân thường" and (a.player["dice"], a.player["hero"]) == (2, 4)
    say(a, "look", name="Đổi", char=5, dice=99)
    assert a.player["name"] == "An" and hoso.load()["an"]["look"]["char"] == 5 and a.player["dice"] == 0
    say(a, "title", k=3)  # chưa thắng ván nào
    assert a.player["title"] == "Dân thường"
    for bad in ("", "x", None, 5, "y" * 200):
        c = Guest()
        say(c, "resume", token=bad)
        assert c.user == "" and c.last("me")["me"] is None
    say(b, "resume", token=token)
    assert b.last("me")["me"]["look"]["char"] == 5
    old = a.player
    a.writer = type("W", (), {"close": lambda self: None})()
    say(b, "join")  # cùng hồ sơ vào từ máy khác: về đúng chỗ cũ
    assert b.player is old and a.player is None and len(server.game.players) == 1
    say(b, "bot")
    g = server.game
    g.start(10)
    g.drill, g.phase = True, "over"
    server.score()
    assert hoso.book["an"]["games"] == 0  # tập mini game không tính
    g.drill, g.champ, b.player["wins"], b.player["orders"], b.player["titles"] = False, [0, ""], 2, 1, ["steps", "spy"]
    server.score()
    server.score()
    assert [hoso.book["an"][k] for k in hoso.STATS] == [1, 0, 1, 2, 1]  # thắng máy đếm riêng, mỗi ván một lần
    g.scored, g.players[1]["bot"] = False, False
    server.score()
    assert hoso.load()["an"]["awards"] == {"steps": 2, "spy": 2} == b.last("me")["me"]["awards"] == server.avatar_msg()["card"][b.player["av"]]["awards"]  # đếm số lần
    assert hoso.book["an"]["wins"] == 1 and b.last("me")["new"] == ["Hiệp sĩ"]
    for k, got in (("Kẻ Được Chọn", "Khách quen"), ("Chủ Tiệm Random Play", "Khách quen"), ("hits", "Khách quen"), (["spy"], "Khách quen"), ("spy", "Bậc thầy mật lệnh"), ("Bạch Nguyệt Quang", "Bạch Nguyệt Quang"), ("Bạch Nguyệt Quang", "Khách quen")):
        hoso.book["an"].update(title=1)
        say(b, "tag", k=k)  # chỉ đeo được cái đã mở, bấm lại thì tháo
        assert b.player["title"] == got == b.last("me")["me"]["called"], (k, b.player["title"])
    assert "Chủ Tiệm Random Play" not in [t[0] for t in b.last("me")["me"]["tags"]]
    say(b, "title", k=3)
    assert b.player["title"] == "Hiệp sĩ" == g.public()["players"][0]["title"]
    shot = "data:image/jpeg;base64,/9j/4AAQ"
    for bad in ("", 5, True, "https://x.y/a.png", "data:image/svg+xml;base64,PHN2Zz4=", shot + '" onerror="x', shot + "A" * hoso.PHOTO_MAX):
        say(b, "photo", data=bad)
        assert b.last("error") and hoso.photo("an") is None
    say(b, "photo", data=shot)
    assert b.last("me")["me"]["photo"] == shot and server.avatar_msg()["photo"] == {b.player["av"]: shot} and g.public()["players"][0]["frame"] == 3
    say(b, "photo", data=None)
    assert server.avatar_msg()["photo"] == {}
    say(b, "motto", text="  Chậm\n mà \ud800 chắc " + "a" * 99)
    say(b, "motto", text=5)
    shown = server.avatar_msg()["card"][b.player["av"]]
    assert shown["motto"].startswith("Chậm mà chắc a") and len(shown["motto"]) == hoso.MOTTO and set(shown) == {"motto", "stats", "awards", "cover"} and set(shown["stats"]) == set(hoso.STATS)
    for games, k, got in (2, "rung", ""), (3, "rung", "rung"), (3, "bien", "rung"), (3, "proxy", "rung"), (3, ["rung"], "rung"), (3, "rung", ""), (10, "bien", "bien"):
        hoso.book["an"]["games"] = games
        say(b, "cover", k=k)  # ảnh nền: đủ thành tích mới nhận, bấm lại thì bỏ
        assert b.last("me")["me"]["cover"] == got == server.avatar_msg()["card"][b.player["av"]]["cover"], (games, k)
    assert "proxy" not in [c[0] for c in b.last("me")["me"]["covers"]] and hoso.load()["an"]["cover"] == "bien"
    hoso.book["an"]["games"] = 9
    assert hoso.add("an", games=1) == [hoso.COVERS["bien"][0]]
    assert all(f"/nen/{k}.svg" in server.FILES for k in hoso.COVERS)
    boss, last = len(hoso.TITLES) - 1, hoso.TITLES[-1][0]  # khung chủ máy: chỉ hồ sơ đầu tiên đăng nhập ngay trên máy chủ
    say(b, "title", k=boss)
    assert g.public()["players"][0]["frame"] == 3 and last not in json.dumps(hoso.card("an"), ensure_ascii=False)
    c, d = Guest(), Guest()
    c.home = d.home = True
    say(c, "signup", name="Chủ", word="thu-mot-hai")
    say(d, "signup", name="Sau", word="thu-mot-hai")
    assert c.last("me")["me"]["title"] == boss and hoso.badge("chủ") == {"title": last, "frame": boss, "boss": True} and not hoso.badge("sau")["boss"] and not hoso.earned("sau", boss)
    hoso.crown("sau")
    assert hoso.badge("chủ")["frame"] == 0 and not hoso.earned("chủ", boss) and hoso.badge("sau")["frame"] == boss
    g.phase = "lobby"
    hoso.BOO_AT = hoso.FILE.parent  # Bangboo: chỉ con có file và đã chơi đủ ván mới dùng được, ở cả hai bàn
    hoso.book["an"]["games"] = 10
    for k in ("eous", "shark", "maid", "gloom"):
        (hoso.BOO_AT / f"{k}.glb").write_bytes(b"")
    assert hoso.card("an")["boos"] == [["gloom", 10, True], ["maid", 40, False]] and hoso.card("sau")["boos"][:2] == [["eous", None, True], ["shark", None, True]]
    for k, got in (("gloom", "gloom"), ("maid", None), ("eous", None), ("shark", None), ("mafia", None), ("../x", None), (["maid"], None), (None, None)):
        say(b, "look", boo=k)
        assert b.player["boo"] == got == g.public()["players"][0]["boo"] == hoso.book["an"]["look"]["boo"]
    assert hoso.boo("sau", "eous") == "eous" and hoso.boo("sau", "gloom") is None  # chủ máy có Eous, con khác vẫn phải chơi đủ ván
    say(b, "look", boo="gloom")
    say(b, "hero", k=1)
    assert b.player["boo"] is None and server.looks({"boo": "gloom"})["boo"] is None
    source = (server.HERE / "boo.js").read_text("utf8")
    assert all(f"  {k}: {{ name:" in source for k in hoso.BOO)  # con nào cũng có tên và tác giả
    say(Guest(), "photo", data=shot)  # khách không có hồ sơ để cất ảnh
    source = (server.HERE / "frames.js").read_text("utf8")
    assert source.count("\n  // ") == len(hoso.TITLES) and all(f"// {name}:" in source for name, *_ in hoso.TITLES)  # danh hiệu nào cũng có khung
    assert not any(k in json.dumps(g.public()) for k in ("tokens", "salt", hoso.book["an"]["hash"]))
    b.player = None
    say(b, "signout", token=token)
    assert b.user == "" and hoso.resume(token) == ""
    token = hoso.remember("an")
    assert not hoso.reset("Lạ", "moi-tinh") and not hoso.reset("An", "x") and hoso.reset("An", "moi-tinh")
    assert hoso.resume(token) == "" and hoso.sign_in("An", "thu-mot-hai")[0] == "" and hoso.sign_in("an", "moi-tinh")[0] == "an"
    assert hoso.load() == hoso.book and len(hoso.book) > 1  # bảng khớp hệt bộ nhớ sau cả loạt thay đổi
    hoso.book["an"].update(name="Dở dang", games=99)
    hoso.book["sau"]["name"] = None  # hồ sơ thứ hai ghi lỗi thì hồ sơ đầu cũng không được đổi
    try:
        hoso.save("an", "sau")
        raise SystemExit("phải báo lỗi")
    except hoso.sqlite3.IntegrityError:
        assert hoso.load()["an"]["name"] == "An"
    hoso.db.execute("ALTER TABLE players DROP COLUMN tag")
    hoso.db.execute("ALTER TABLE players DROP COLUMN awards")  # file tạo trước khi có tủ danh hiệu: mở lên tự thêm cột, không mất gì
    hoso.db.commit()
    hoso.db.close()
    old = hoso.load()
    assert old["an"]["name"] == "An" and old["an"]["games"] and all(p["awards"] == {} for p in old.values())
    hoso.db.close()
    hoso.FILE.write_text("{hỏng" * 300, "utf8")
    assert hoso.load()["an"]["name"] == "An" and list(hoso.FILE.parent.glob("ho-so.hong-*"))  # file hỏng được cất lại, lấy bản sao
    hoso.book = hoso.load()
    for k in range(9):
        (hoso.SPARE / f"ho-so-2020-01-0{k + 1}.db").write_bytes(b"")
    hoso.set_motto("an", "mới nhất")
    hoso.backup()
    names = sorted(p.name for p in hoso.SPARE.iterdir())
    assert len(names) == hoso.KEEP and names[0] == "ho-so-2020-01-04.db"  # chỉ giữ mấy ngày gần nhất
    (hoso.SPARE / "ho-so-2999-01-01.db").write_text("{hỏng" * 300, "utf8")  # bản mới nhất hỏng thì lấy bản kế
    hoso.db.close()
    hoso.FILE.unlink()
    assert hoso.load()["an"]["motto"] == "mới nhất"
    hoso.book, size = {}, [p.stat().st_size for p in sorted(hoso.SPARE.iterdir())]
    hoso.backup()
    assert size == [p.stat().st_size for p in sorted(hoso.SPARE.iterdir())]  # sổ trống không đè bản sao
    hoso.db.close()
    hoso.FILE.unlink()
    for p in hoso.SPARE.iterdir():
        p.unlink()
    assert hoso.load() == {}
    server.game, hoso.book = was, {}


def test_change_look_in_lobby():
    """Đổi nhân vật khi đang chờ: giữ nguyên chỗ, không cướp được màu của người khác, vào ván rồi thì thôi."""
    import server
    class Conn:
        player = None
        def send(self, _): ...
    a, b = Conn(), Conn()
    server.game = Game(random.Random(1))
    for c, color in ((a, 0), (b, 1)):
        c.writer = None
        server.handle(c, {"t": "join", "name": f"N{color}", "color": color})
    old = a.player["av"]
    server.handle(a, {"t": "look", "name": " Mới ", "char": 5, "hat": 99, "color": 0})
    assert server.game.players[0] is a.player and (a.player["name"], a.player["char"], a.player["hat"], a.player["color"]) == ("Mới", 5, 0, 0)
    assert a.player["av"] != old
    server.handle(a, {"t": "look", "name": "Mới", "color": 1})
    assert a.player["color"] == 2 and b.player["color"] == 1
    for want, got in ((3, 3), (1, 3), (None, 3), (9, 3), (True, 3)):  # vai Trung Cổ: b đang giữ vai 1, giá trị lạ thì giữ vai cũ
        server.handle(a, {"t": "look", "name": "Mới", "color": 2, "hero": want})
        assert a.player["hero"] == got and b.player["hero"] == 1
    c = Conn()
    c.writer = None
    server.handle(c, {"t": "join", "name": "C", "hero": 4})  # vào phòng là có ngay vai đã chọn
    assert c.player["hero"] == 4
    server.game.start(10)
    server.handle(a, {"t": "look", "name": "Khác", "char": 7})
    assert a.player["name"] == "Mới"
    server.game = Game()


def test_rejoin_by_name():
    import server

    class Conn:
        player = None
        def __init__(self): self.got = []
        def send(self, m): self.got.append(m)

    was, server.game = server.game, Game(random.Random(1))
    try:
        a, b, c, d = Conn(), Conn(), Conn(), Conn()
        server.join(a, {"name": "An"})
        server.join(b, {"name": "Bình", "color": 0, "skin": 99, "hat": 3, "gear": -1, "char": "x"})  # màu 0 đã có An lấy, số lạ thì về mặc định
        assert [(p["color"], p["skin"], p["hat"], p["gear"], p["char"]) for p in server.game.players] == [(0, 0, 0, 0, 0), (1, 0, 3, 0, 0)]
        server.game.start(5)
        server.handle(a, {"t": "roll"})
        assert server.game.phase == "jobs"  # đang chọn nghề thì chưa đổ được
        picks = [p["pick"] for p in server.game.players]
        assert len({*picks[0], *picks[1]}) == 2 * game.PICKS  # không ai trùng nghề
        for bad in (game.PICKS, -1, True, None):
            server.handle(b, {"t": "job", "pick": bad})
        assert b.player["pick"]
        server.handle(b, {"t": "job", "pick": 2})  # không cần tới lượt, ai cũng chọn cùng lúc
        assert b.player["job"] == picks[1][2] and b.player["salary"] == JOBS[picks[1][2]][0] and server.game.phase == "jobs"
        server.handle(a, {"t": "job", "pick": 0})
        assert a.player["job"] == picks[0][0] and server.game.phase == "order"  # chọn đủ thì đổ xúc xắc chọn thứ tự
        server.handle(b, {"t": "roll"})
        assert server.game.first[0] is None and server.game.first[1] and server.game.phase == "order"
        server.handle(a, {"t": "roll"})
        server.game.then()
        assert server.game.phase == "count"
        server.game.then()
        server.game.then()  # chuyện bất ngờ đầu vòng 1
        old = b.player
        server.join(c, {"name": "Bình"})  # còn đang chơi thì không cướp được chỗ
        assert c.player is None and c.got[-1]["t"] == "error"
        old.update(on=False, conn=None)
        server.join(c, {"name": "Người lạ"})
        assert c.player is None
        server.join(d, {"name": " bình "})
        assert d.player is old and old["on"] and len(server.game.players) == 2
        server.handle(d, {"t": "pause"})  # không phải chủ phòng
        assert not server.game.paused
        server.handle(a, {"t": "pause"})
        assert server.game.paused
        server.handle(a, {"t": "roll"})
        assert server.game.phase == "roll"  # đang dừng thì không đổ được
    finally:
        server.game = was


def test_early_press_counts():
    """Bấm nhảy ngay trước khi chạm đất, bấm lao ngay trước khi hồi xong thì vẫn được tính; bấm quá sớm thì không."""
    for early, again in ((0.1, True), (0.4, False)):
        m = Mini(1, random.Random(1))
        m.t, b = 0, m.bodies[0]
        b.ground, b.y = True, 0.0
        m.move(b, 1 / 30, 0, 0, True)
        assert b.vy > 0 and not b.act, "một lần bấm chỉ nhảy một lần"
        air = 1
        while not b.ground:
            m.move(b, 1 / 30, 0, 0, False)
            air += 1
        b.ground, b.y = True, 0.0
        press = air - round(early * 30)
        for k in range(air + 3):
            m.move(b, 1 / 30, 0, 0, k in (0, press))
        assert (not b.ground) == again, (early, air, b.y)
        b.ground, b.y, b.vy, b.cool, m.dash, b.act = True, 0.0, 0.0, early, True, 0.0
        m.move(b, 1 / 30, 1, 0, False, True)
        for _ in range(14):
            m.move(b, 1 / 30, 1, 0, False)
        assert (b.cool > 0) == again


def test_relief():
    from minigames import STEP, make_relief
    for kind in {k for cls in ALL_GAMES for k in cls.relief}:
        for n in {cls.N for cls in ALL_GAMES if kind in cls.relief}:
            for seed in range(4):
                h = make_relief(kind, n, random.Random(seed))
                assert max(h) >= 1 and min(h) == 0
                for i, v in enumerate(h):  # bước sang ô kề không bao giờ quá một bậc, nên không ai bị kẹt
                    assert (i % n == n - 1 or abs(v - h[i + 1]) <= 1) and (i + n >= n * n or abs(v - h[i + n]) <= 1), (kind, n)
    m = plain("meteors")
    m.next, m.hills = 99, make_relief("hill", m.N, random.Random(0))
    b = m.bodies[0]
    b.x, b.z, b.y = -10.0, 0.4, 0.0
    tops = set()
    for _ in range(90):
        m.step(1 / 30, [(1, 0, False)] + [(0, 0, False)] * 3)
        assert b.ground and abs(b.y - m.ground(b.x, b.z)) < 1e-6  # đi bộ lên rồi xuống đồi, chân luôn chạm đất
        tops.add(round(b.y / STEP))
    assert b.x > 8 and tops == {0, 1, 2, 3, 4}


def test_minigames_get_harder():
    m = plain("pinball")
    early = m.heat
    m.t = m.dur
    late = m.heat
    m.level = 1
    assert early < 1.1 < late < m.heat
    g = Game(random.Random(1))
    g.add_player("A")
    g.add_player("B")
    g.start(10)
    levels = []
    for g.round in (2, 6, 11):
        g.start_mini()
        levels.append(g.mini.level)
    assert levels[0] == 0 < levels[1] < levels[2] == 1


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
    for _ in range(130):
        m.step(1 / 30, [idle] * 4)
    assert [b.alive for b in m.bodies] == [True, False, False, False] and m.done

    m = plain("goals")
    m.next, m.balls = 99, [[-9.0, 3.0, -20.0, 0.0]]
    m.step(0.1, [idle] * 4)
    assert [b.score for b in m.bodies] == [4, 5, 5, 5]
    m.bodies[0].score, m.balls = 1, [[-9.0, 3.0, -20.0, 0.0]]
    m.step(0.1, [idle] * 4)
    assert not m.bodies[0].alive and m.places() == [3, 0, 0, 0]
    m.balls = [[-9.5, 3.0, -20.0, 0.0]]
    m.step(0.1, [idle] * 4)
    assert m.balls[0][2] > 0  # khung của người bị loại thành tường

    m = plain("balloon")
    a = m.bodies[0]
    a.x = a.z = 0.5
    a.y = m.height(a.x, a.z)
    assert a.y == 2.0  # chỗ bơm nằm trên đỉnh đồi
    for _ in range(12):  # 0.4 giây: 3 lần bơm, chưa tới ngưỡng nổ
        m.step(1 / 30, [(0, 0, True)] + [idle] * 3)
    assert m.size[0] == 3 and a.score == 0
    a.x, a.z = m.homes[0]
    m.step(1 / 30, [idle] * 4)
    assert a.score == 3 and m.size[0] == 0

    m = plain("moles")
    a = m.bodies[0]
    for kind, want in (("mole", 1), ("gold", 4), ("bad", 2)):
        m.next, m.up = 99, [[1, 0, 0, kind, 1.0, 2.0]]
        a.x, a.z, a.y, a.vy, a.stun, a.ground = 0.0, 0.0, 1.0, -2.0, 0.0, False
        m.step(1 / 30, [idle] * 4)
        assert a.score == want and not m.up

    m = plain("chicks")
    x, z = m.homes[0]
    m.flock = [[x * 11.0, z * 11.0, 0.0, 0.0, 9.0], [0.0, 0.0, 0.0, 0.0, 9.0]]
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


def test_key_and_memory_minigames():
    idle, dt = (0, 0, False), 1 / 30
    m = plain("dance")
    m.seq = "uR"  # chữ hoa: mũi tên đỏ, bấm ngược lại
    m.tap(0, "u"), m.tap(0, "l"), m.tap(1, "u"), m.tap(1, "r"), m.tap(2, "?")
    assert m.spot == [2, 0, 0, 0]  # sai một phím thì làm lại từ đầu dãy
    m.at = m.GOAL * m.span - dt
    m.step(dt, [(0, 0, True)] * 2 + [idle] * 2)
    assert m.bodies[0].score == 4 and m.bodies[1].score == 0 and m.over == [True, True, False, False]

    m = plain("beat")
    m.next, m.notes = 99, [[1, "u", 0.05, set()], [2, "x", 0.1, set()]]
    m.tap(0, "u"), m.tap(1, "d"), m.tap(0, "u")
    assert m.said[0] == [2, 0] and m.notes[0][3] == {0} and 0 in m.notes[1][3] and 1 in m.notes[1][3]
    for _ in range(12):
        m.step(dt, [idle] * 4)
    assert m.said[2] == [1, 0] and not m.notes  # bỏ lỡ phím thì trượt, bỏ qua đầu lâu thì không sao

    m = plain("echo")
    m.tap(0, m.seq[0])
    assert m.spot[0] == 0  # đang cho xem thì chưa nhận phím
    while m.state != "play":
        assert m.extra()[6] == ""
        m.step(dt, [idle] * 4)
    assert m.extra()[3] == m.extra()[6] == ""  # lúc phải nhớ thì không để lộ đáp án
    for k in m.seq:
        m.tap(0, k)
    m.tap(1, next(k for k in "udlr" if k != m.seq[0]))
    assert m.marks == [1, -1, 0, 0] and m.bodies[0].score == len(m.seq) + 4 and m.bodies[1].score == 0

    m = plain("recall")
    while m.look > 0:
        assert m.extra()[1] == -1
        m.step(dt, [idle] * 4)
    assert set(m.extra()[0]) == {"4"} and m.extra()[1] == m.target

    m = plain("pairs")
    a, one = m.bodies[0], m.cards.index(0)
    two, other = m.cards.index(0, one + 1), m.cards.index(1)
    for k, score in ((one, 0), (two, 3)):
        a.x, a.z = m.spot(k)
        assert m.extra()[0][k] == -1
        m.step(dt, [(0, 0, True)] + [idle] * 3)
        m.step(dt, [idle] * 4)
        assert a.score == score
    assert m.gone == {one, two} and m.extra()[0][other] == -1

    m = plain("ghosts")
    while m.state != "pick":
        assert m.extra()[2:4] == [[], -1]
        m.step(dt, [idle] * 4)
    for b, k in zip(m.bodies, (m.options.index(m.count), m.options.index(m.count) - 1)):
        b.x, b.z = m.SPOTS[k], 3.5
    m.left = 0
    m.step(dt, [idle] * 4)
    assert m.bodies[0].score == 3 and m.bodies[1].score == 0 and m.bodies[1].stun


def test_cooking():
    idle, dt = (0, 0, False), 1 / 30
    m = plain("cook")
    m.crates, (a, b) = [(k * 3.0 - 7, 0.0) for k in range(6)], m.bodies[:2]
    m.need[0] = [2]
    a.x, a.z = m.crates[2]
    m.step(dt, [(0, 0, True)] + [idle] * 3)
    assert m.hands[0] == 2
    a.x, a.z = m.homes[0]
    m.step(dt, [idle] * 4)
    assert m.hands[0] == -1 and m.fire[0] == 0
    b.x, b.z = m.homes[0]
    a.x = a.z = 0.0
    m.step(dt, [idle, (0, 0, True), idle, idle])
    assert b.score == 0  # vạc nhà khác chưa chín thì không trộm được
    m.fire[0] = m.RAW + 0.1
    b.act = 0.0
    m.step(dt, [idle, (0, 0, True), idle, idle])
    assert b.score == 4 and m.said[1][1] == 5 and m.fire[0] == -1 and m.need[0]
    m.fire[0] = m.BURN
    m.step(dt, [idle] * 4)
    assert m.said[0][1] == 0 and b.stun and b.score == 4  # để quá lửa thì nổ, ai đứng gần đều văng


def test_silly_minigames():
    idle, dt = (0, 0, False), 1 / 30
    m = plain("chop")
    m.phase, m.spots = 0.0, [0.1, 0.25, -0.9, 0.1]
    m.step(dt, [(0, 0, True)] * 3 + [idle])
    assert [b.score for b in m.bodies] == [3, 1, 0, 0] and m.bodies[2].stun and not m.bodies[3].stun
    x = m.bodies[0].x
    for _ in range(20):
        m.step(dt, [(1, 0, False)] * 4)
    assert m.bodies[0].x == x  # đứng tại chỗ

    m = plain("shells")
    assert m.extra()[2] == m.gift
    while m.state != "pick":
        m.step(dt, [idle] * 4)
        assert m.state == "show" or m.extra()[2] == -1  # không để lộ đáp án
    assert sorted(round(x, 3) for x in m.cups) == [-7.6, -3.8, 0.0, 3.8, 7.6]
    a, b = m.bodies[:2]
    a.x, a.z, b.x, b.z, m.left = m.cups[m.gift], m.Z + 2.5, m.cups[(m.gift + 1) % 5], m.Z + 2.5, dt / 2
    m.step(dt, [idle] * 4)
    assert (a.score, b.score) == (3, 0) and b.stun and not a.stun

    m = plain("dizzy")
    a = m.bodies[0]
    a.x, a.z = 2.5, 4.0
    for _ in range(40):
        m.step(dt, [idle] * 4)
    assert a.z > 8 and a.score == 0 and a.alive  # hụt cầu: làm lại từ đầu
    a.z, a.y, a.vy, a.stun = -8.7, 0.0, 0.0, 0.0
    m.step(dt, [idle] * 4)
    assert a.score == 1 and a.z > 8

    m = plain("snowroll")
    a, b = m.bodies[:2]
    m.size[:2], a.x, a.z, a.fx, a.fz, b.x, b.z = [1.2, 0.8], -5.0, 0.0, 1, 0, -2.8, 0.0
    m.balls[0] = [-3.2, 0.0]
    m.step(dt, [idle] * 4)
    assert b.stun and abs(m.size[1] - 0.45) < 0.01 and not a.stun and m.places()[0] == 0

    m = plain("gifts")
    a, b = m.bodies[:2]
    m.next, m.loose = 99, []
    (hx, hz), (tx, tz) = m.homes[:2]
    a.x, a.z = tx, tz
    b.x = b.z = 0.0
    m.step(dt, [idle] * 4)
    assert m.stash[:2] == [2, 1] and m.hands[0]
    a.x, a.z = hx, hz
    m.step(dt, [idle] * 4)
    assert m.stash[:2] == [3, 1] and a.score == 3
    m.hands[0], a.x, a.z, b.x, b.z, b.cool = True, 0.0, 0.0, 1.0, 0.0, 1.2
    m.touch(a, b)
    assert a.stun and not m.hands[0] and len(m.loose) == 1  # bị húc thì rơi quà

    m = plain("toilet")
    m.left = 0
    m.step(dt, [idle] * 4)
    assert m.state == "rush" and len(m.seats) == 3
    for b, s in zip(m.bodies, m.seats):
        b.x, b.z = s[:2]
    m.bodies[3].x = m.bodies[3].z = 10.5
    m.step(dt, [idle] * 4)
    assert m.state == "flush" and [b.score for b in m.bodies] == [2, 2, 2, 1]
    while not m.done:
        m.step(dt, [idle] * 4)
    assert m.t < m.dur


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
        a["items"], g.used, g.phase, b["immune"] = [key], False, "roll", False
        g.use_item(0, target)
        return not a["items"]

    b["items"] = []
    b["pos"] = 2
    assert use("rocket") and b["pos"] == RINGS[0][1] - 3 and b["money"] == START_MONEY - g.scaled(game.ROCKET) == START_MONEY - 500 and a["money"] == START_MONEY + 500
    a["money"], b["money"] = START_MONEY, START_MONEY - 400
    assert g.phase == "show" and g.then == g.resume_roll
    b["pos"] = RINGS[1][0] + RINGS[1][1] // 2  # giữa tầng 2 rơi xuống giữa tầng 1
    assert use("punch") and b["pos"] == RINGS[0][1] // 2 and not b["skip"] and a["money"] - START_MONEY == START_MONEY - 400 - b["money"] == g.scaled(game.WALLET)
    a["money"], b["money"] = START_MONEY, START_MONEY - 400
    assert use("punch") and b["pos"] == JAIL and b["skip"] == "jail" and a["money"] == START_MONEY + g.scaled(game.WALLET)
    a["money"], b["money"] = START_MONEY, START_MONEY - 400
    b["skip"] = ""
    assert use("ice") and b["skip"] == "freeze"
    assert use("magnet") and a["money"] == START_MONEY + 400  # ít nhất $400
    b["money"] = 10000
    assert use("magnet") and b["money"] == 8800  # giàu thì mất 12%
    x = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[x], g.level[x] = 1, 3
    assert use("hammer") and (g.owner[x], g.level[x]) == (1, 1)  # mỗi búa hai căn
    assert use("hammer") and (g.owner[x], g.level[x]) == (1, 0)
    money = b["money"]
    assert use("hammer") and g.owner[x] == 1 and b["money"] == money - g.scaled(game.FENCE)  # chưa có nhà thì đền tiền, không mất đất
    g.owner[x] = -1
    assert use("hammer")  # hết đất: hụt, không lỗi
    b["items"], money = ["shield"], b["money"]
    assert use("magnet") and b["money"] == money and b["items"] == ["magnet"]  # khiên đỡ một lần rồi giữ luôn món đó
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
    g.owner[x], g.vip = 1, None
    assert g.free and g.owed(x) == 0 and g.toll(x) == 0  # đi bằng xúc xắc đôi thì khỏi trả tiền thuê
    g.next_turn()
    assert not g.free and g.owed(x) > 0


def test_no_ganging_up():
    """Bị đánh rồi thì được miễn đòn, ai cố đánh thêm thì mất trắng món đồ, tới khi người đó thật sự được đi."""
    g = started()
    a, b, c = g.players

    def hit(who, target, key="ice"):
        g.turn, g.used, g.phase, g.players[who]["items"] = who, False, "roll", [key]
        g.use_item(0, target)
        return not g.players[who]["items"]

    b["items"] = []
    assert hit(0, 1) and b["immune"] and g.public()["players"][1]["immune"]
    b["items"], b["skip"], pos, money, hits = ["shield"], "", b["pos"], b["money"], b["stats"]["hits"]
    for key in ("ice", "rocket", "punch", "magnet"):
        assert hit(2, 1, key) and g.used and g.fx["blocked"] and "mất trắng" in g.msg
    assert (b["skip"], b["pos"], b["money"], b["stats"]["hits"], b["items"]) == ("", pos, money, hits, ["shield"]) and b["immune"]
    b["items"], b["skip"] = [], "freeze"
    g.turn = 1
    g.begin_roll()  # b đang đóng băng: mất lượt thì vẫn còn miễn
    assert g.phase == "show" and b["immune"]
    g.turn = 1
    g.begin_roll()
    g.roll()
    assert not b["immune"] and hit(2, 1)
    assert hit(2, None, "boost") and not c["immune"]  # tự dùng cho mình thì không tính là bị đánh
    a["items"], a["immune"] = ["shield"], False
    g.turn, g.used, g.phase, c["items"] = 2, False, "roll", ["rocket"]
    g.use_item(0, 0)
    assert a["items"] == ["rocket"] and a["immune"]  # đỡ bằng khiên cũng tính


def test_mine():
    g = started()
    a, b, _ = g.players
    a["items"], a["pos"], g.phase = ["mine"], 0, "roll"
    g.use_item(0, None)
    g.land()
    assert set(g.mines) == {0, 1, 2}  # ô đang đứng và hai ô phía trước; chủ đứng lên không nổ
    g.turn, b["pos"] = 1, 0
    g.land()
    assert b["money"] == START_MONEY - 400 and a["money"] == START_MONEY + 400 and set(g.mines) == {1, 2}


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
        g.mini = type("M", (), {"stake": False, "places": lambda self: places})()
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
        g.mini = type("M", (), {"stake": False, "places": lambda self: places})()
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


def test_soundcloud_link():
    """Chỉ chủ phòng đổi được playlist, chỉ nhận link SoundCloud, và link được nhớ cho lần sau."""
    import tempfile
    from pathlib import Path
    import server
    ok = "https://soundcloud.com/forss/sets/soulhack"
    for text, want in ((ok, ok), (f"  {ok}?si=abc&utm=1 ", ok), ("http://m.soundcloud.com/forss", "https://soundcloud.com/forss"), (ok + "/s-AbC1", ok + "/s-AbC1"),
                       ("https://evil.com/soundcloud.com/a/b", ""), ("https://soundcloud.com.evil.com/a", ""), ("javascript:alert(1)", ""), ("https://soundcloud.com/", ""), ("", ""), (None, ""), (5, "")):
        assert server.soundcloud(text) == want, text

    class Conn:
        def __init__(self):
            self.player, self.got = None, []

        def send(self, m):
            if m["t"] == "tune":
                self.got.append((m["url"], m["bad"]))

    a, b = Conn(), Conn()
    old = server.game, server.conns, server.TUNE
    server.game, server.conns = Game(random.Random(1)), {a, b}
    with tempfile.TemporaryDirectory() as d:
        try:
            server.TUNE = Path(d) / "soundcloud.txt"
            assert server.tune() == ""
            for c, name in ((a, "A"), (b, "B")):
                server.handle(c, {"t": "join", "name": name})
            server.handle(b, {"t": "tune", "url": ok})  # không phải chủ phòng
            assert not a.got and not b.got
            server.handle(a, {"t": "tune", "url": ok})
            assert a.got == b.got == [(ok, False)] and server.tune() == ok
            server.handle(a, {"t": "tune", "url": "https://youtu.be/x"})  # link sai: giữ link cũ, chỉ báo cho chủ phòng
            assert a.got[-1] == (ok, True) and len(b.got) == 1 and server.tune() == ok
            server.handle(a, {"t": "tune", "url": ""})
            assert b.got[-1] == ("", False) and server.tune() == ""
        finally:
            server.game, server.conns, server.TUNE = old


def test_last_place_cannot_use_items():
    g = started()
    g.queue = [0, 1, 2]

    def finish(places):
        g.mini = type("M", (), {"stake": False, "places": lambda self: places})()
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


def test_looks_match_client():
    """Số mũ, đồ đeo máy chủ cho phép phải khớp danh sách trong chars.js, món nào cũng có hình."""
    import re
    import server
    chars, props = ((server.HERE / f).read_text("utf8") for f in ("chars.js", "props.js"))
    made = set(re.findall(r"^  (\w+)\(", props, re.M))
    assert {m[3] for m in game.MEETS} <= made
    for name, count in (("HATS", server.HATS), ("GEARS", server.GEARS)):
        items = re.findall(r'\["[^"]+"(?:, "(\w+)")?', re.search(rf"export const {name} = (.*?);\r?\n", chars, re.S)[1])
        assert len(items) == count and set(items[1:]) <= made, name
    city = set(re.findall(r'"([^"]+)": \[', props))
    assert {c[3] for c in CARDS} <= made and {c[3] for c in anhquoc.CARDS + anhquoc.MEETS} | {t[2] for t in anhquoc.TWISTS.values() if len(t) > 2} <= made | city | {"London"}
    client = (server.HERE / "client.js").read_text("utf8")
    shown = re.search(r"const RULES = \{.*?\n(.*?)\r?\n\};", client, re.S)[1]
    assert re.findall(r"^  (\w+): \[", shown, re.M) == list(game.RULES)  # luật nào chỉnh được thì client phải có tên
    assert {t["name"] for t in game.make_castle() if t["type"] == "land"} <= city  # đổi tên đất thì phải đổi cả tên hình
    heroes = re.findall(r'\["(\w+)", ', re.search(r"export const HEROES = (.*?);", chars)[1])
    assert len(heroes) == game.HEROES > server.MAX_PLAYERS and all((server.HERE / "kit" / "cast" / f"{h}.glb").exists() for h in heroes)


def test_every_card():
    for card in CARDS:
        for seed in range(4):
            g = started()
            g.rng = random.Random(seed)
            real = g.rng.choice
            g.rng.choice = lambda seq: card if seq is CARDS else real(seq)
            g.cur["items"] = []
            before = sum(p["money"] for p in g.players)
            g.card()
            assert g.phase == "show" and g.public()["art"] == card[3] and all(p["money"] >= 0 for p in g.players)
            if card[1] in ("each", "share", "freeze"):
                assert sum(p["money"] for p in g.players) == before
            if card[1] == "freeze":
                assert g.cur["skip"] == "freeze"
            if card[1] == "prank":  # người khác bị đá đi, mình đứng yên
                assert g.cur["pos"] == 0 and sum(p["pos"] != 0 for p in g.players) == 1
            if card[1] == "sleepy":
                assert not g.cur["skip"] and sum(p["skip"] == "freeze" for p in g.players) == 1
            if card[1] == "item":
                assert len(g.cur["items"]) == 1
            if card[1] == "gamble":
                assert abs(g.cur["money"] - START_MONEY) == card[2]


def test_gap_closers():
    """Cướp theo độ giàu, nghèo thì trả thuê ít hơn, giàu vượt trội thì góp quỹ chung. Tiền chỉ chuyển tay, không tự sinh ra."""
    g = started(4)
    a, b, c, d = g.players
    for cash, got in ((0, 0), (300, 300), (1000, 400), (6000, 1200)):
        b["money"], c["money"] = cash, 50
        assert g.steal(b, c, 400) == got and (b["money"], c["money"]) == (cash - got, 50 + got)

    for p, cash in zip(g.players, (1000, 4000, 2000, 2000)):
        p["money"] = cash
    assert [g.discount(i, 1) for i in (0, 2)] == [0.5, 0.5] and g.discount(1, 0) == 1  # nghèo hơn giảm tối đa một nửa; giàu hơn trả đủ
    c["money"] = 3000
    assert g.discount(2, 1) == 0.75
    a["debt"] = 5000
    assert g.discount(0, 1) == 0.5 and g.discount(1, 0) == 1  # tài sản âm không làm hỏng phép tính
    a["debt"] = 0

    for p, cash in zip(g.players, (9000, 1000, 1000, 1000)):
        p["money"] = cash
    news = g.levy()  # trung bình 3000, mốc 3600, a vượt 5400, thu 1/4 là 1350
    assert [p["money"] for p in g.players] == [7650, 1450, 1450, 1450] and "quỹ chung" in news
    for p in g.players:
        p["money"] = 2000
    assert g.levy() == "" and all(p["money"] == 2000 for p in g.players)  # ngang nhau thì không ai góp
    land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[land], g.level[land], a["money"], d["out"], d["money"] = 0, 3, 40, True, 0
    g.tiles[land]["price"] = 4000
    g.levy()
    assert a["money"] >= 0 and d["money"] == 0 and sum(p["money"] for p in g.players) == 4040  # chỉ góp tiền mặt đang có; người đã thua không được chia


def test_meeting_on_the_road():
    """Chạm mặt: chỉ xảy ra với người trên đường đi, không làm ai âm tiền hay vỡ nợ, xong thì vẫn tới ô đích."""
    for k, (_, kind, n, art) in enumerate(game.MEETS):
        for cash in (0, 50, 3000):
            g = started(3)
            a, b, c = g.players
            for p in g.players:
                p.update(money=cash, items=["ice"] if kind in ("gift", "swap") else [])
            a["pos"], b["pos"], c["pos"], b["items"] = 1, 4, 30, b["items"] and ["rocket"]
            b.update(job="Shipper", salary=7)
            g.heat = lambda: 1  # đầu ván không có chuyện đổi chỗ
            g.rng = random.Random(k)
            real, pick = g.rng.choice, game.MEETS[k]
            g.rng.choice = lambda seq: pick if seq is game.MEETS else real(seq)
            game.MEET = 1
            g.walk(5)
            game.MEET = 0
            assert g.meet == 1 and g.then == g.greet and a["pos"] == 6
            g.then()
            assert g.phase == "show" and g.icon == "meet" and g.art == art and "{" not in g.msg and a["name"] in g.msg and b["name"] in g.msg
            assert min(a["money"], b["money"]) >= 0 and c["money"] == cash and not any(p["out"] or p["debt"] for p in g.players)
            if kind in ("duel", "to_a", "to_b"):
                assert a["money"] + b["money"] == 2 * cash and abs(a["money"] - b["money"]) == 2 * min(n, cash)
            if kind == "gift":
                assert (a["items"], b["items"]) == (["ice", "rocket"], [])
            if kind == "swap":
                assert (a["items"], b["items"]) == (["rocket"], ["ice"])
            if kind == "job":
                assert (a["job"], a["salary"], b["job"], b["salary"]) == ("Shipper", 7, "Lập trình viên", 500)
            g.then()
            assert g.meet is None and g.at == (4 if kind == "place" else 6) and (kind != "place" or b["pos"] == 6)  # va nhau đổi chỗ thì dừng ở chỗ cũ của người kia
    g = started(2)
    g.players[0]["pos"], g.players[1]["pos"], game.MEET = 1, 12, 1
    g.walk(5)
    game.MEET = 0
    assert g.meet is None and g.then == g.land


def test_land_market():
    """Giá đất lên xuống mỗi vòng trong khung cho phép; mọi khoản tiền về đất đều theo giá mới; giá gốc trong bản đồ không đổi."""
    game.VOLATILITY = 0.16
    g = started()
    lands = [i for i, t in enumerate(g.tiles) if t["type"] == "land"]
    base, seen = [t.get("price") for t in g.tiles], []
    assert all(g.price(i) == base[i] and g.trend(i) == 0 for i in lands)
    for _ in range(60):
        old = {i: g.price(i) for i in lands}
        g.trade()
        assert all(0.39 * base[i] <= g.price(i) <= 2.51 * base[i] and g.trend(i) == round(100 * (g.price(i) / old[i] - 1)) for i in lands)
        seen.append(sum(g.market[i] for i in lands) / len(lands))
    assert [t.get("price") for t in g.tiles] == base and 0.8 < sum(seen) / len(seen) < 1.35  # không trôi mãi một chiều
    assert len(g.history) == 40 and g.public()["index"][-1] == g.index() and 40 <= min(g.history) and max(g.history) <= 250  # bảng kinh tế giữ 40 vòng gần nhất
    ups = [g.trend(i) > 0 for i in lands]
    assert any(ups) and not all(ups) and g.public()["price"][lands[0]] == g.price(lands[0])
    game.VOLATILITY = 0
    i = lands[0]
    g.market[i], g.owner[i], g.level[i] = 2.0, 0, 1
    assert g.price(i) == 2 * base[i] and g.value(i) == 3 * base[i] and g.base_rent(i, 0) == 2 * base[i] * game.RENT[0]
    g.market[i], g.owner[i], g.level[i], g.cur["pos"] = 0.5, -1, 0, i
    g.land()
    assert g.offer["cost"] == g.price(i) == round(base[i] * 0.5)
    for key, check in (("bubble", lambda b, n: {1.5, 1.0} == {round(y / x, 2) for x, y in zip(b, n)}), ("crash", lambda b, n: all(y < x for x, y in zip(b, n))), ("rumor", lambda b, n: sum(x != y for x, y in zip(b, n)) == 2)):
        g = started()
        b = [g.market[i] for i in lands]
        g.stir(key)
        assert check(b, [g.market[i] for i in lands]), key


def test_property_tax():
    """Cuối vòng chủ đất nộp một phần giá trị đất và nhà; chỉ lấy tiền đang có; Kế toán miễn."""
    game.PROPERTY_TAX = 0.05, 0.1, 0.25
    try:
        for job, cash in (("Shipper", 9000), ("Kế toán", 9000), ("Shipper", 10)):
            g = started(2)
            a, b = g.players
            g.employ(a, job)
            g.levy, g.give = (lambda: ""), (lambda i: "")
            lands = [i for i, t in enumerate(g.tiles) if t["type"] == "land"][:3]
            for i in lands:
                g.owner[i] = 0
            g.level[lands[0]] = 2
            for p in g.players:
                p.update(salary=0)
            a["money"], due = cash, g.land_tax(0)
            income = sum(int(g.price(i) * game.INCOME * (1 + g.level[i])) for i in lands)
            g.payday()
            paid = 0 if job == "Kế toán" else min(cash + income, due)
            assert a["money"] == cash + income - paid and b["money"] == START_MONEY and not a["debt"]
    finally:
        game.PROPERTY_TAX = 0, 0, 0


def test_spending():
    """Cuối vòng tiêu một phần tiền mặt vượt mức sàn; dưới mức sàn thì không mất gì."""
    game.SPENDING = 0.15
    try:
        g = started(3)
        g.levy, g.give = (lambda: ""), (lambda i: "")
        for p, cash in zip(g.players, (12000, 2500, 900)):
            p.update(money=cash, salary=0)
        g.payday()
        assert [p["money"] for p in g.players] == [12000 - 1500, 2500 - 75, 900] and "sinh hoạt $1575" in g.msg
    finally:
        game.SPENDING = 0


def test_no_monopoly_win():
    """Gom bao nhiêu bộ màu hay giàu tới đâu cũng không tự thắng; chế độ Vô hạn cũng vậy."""
    g = started(3)
    g.owner = [1 if t["type"] == "land" else -1 for t in g.tiles]
    g.round, g.players[0]["money"] = 9, 999999
    for g.endless in (False, True):
        assert g.victor() is None and g.threats() == []


def near_set():
    """Người 0 có 2/3 ô của một bộ, người 1 giữ ô còn lại."""
    g = started()
    group = next(t["group"] for t in g.tiles if t["type"] == "land")
    x, y, z = (i for i, t in enumerate(g.tiles) if t.get("group") == group)
    g.owner[x] = g.owner[y] = 0
    g.owner[z] = 1
    for p in g.players:
        p.update(money=50_000, job="Shipper")
    g.turn, g.phase = 0, "roll"
    return g, z, game.LAST * g.value(z)


def test_ask_last_piece():
    assert Game(random.Random(1)).public()["wish"] == []  # phòng chờ trống không được lỗi
    g, z, floor = near_set()
    a, b, _ = g.players
    assert g.public()["wish"] == [[z, floor]]
    for tile, amount in ((z, floor - 1), (z, 50_001), (z, True), (z, "9"), (z + 1, floor), (True, floor), ([], floor), (None, floor)):
        g.ask_last(tile, amount)
    assert g.phase == "roll"
    g.used = True
    g.ask_last(z, floor + 5)
    assert g.phase == "ask"
    g.reply(0, True)  # không phải chủ đất
    g.reply(1, True)
    assert g.owner[z] == 0 and (a["money"], b["money"]) == (50_000 - floor - 5, 50_000 + floor + 5)
    g.then()
    assert g.phase == "roll" and g.used and g.turn == 0  # vẫn được đổ, nhưng không được dùng thêm món đồ
    g.owner[z] = 1
    assert g.wishes() == []  # mỗi người mua được một lần
    # từ chối hoặc hết giờ: không ai mất gì, chờ 5 vòng
    g, z, floor = near_set()
    g.ask_last(z, floor)
    g.then()
    assert g.owner[z] == 1 and all(p["money"] == 50_000 for p in g.players)
    g.then()
    for g.round, n in ((g.round, 0), (g.round + 4, 0), (g.round + 5, 1)):
        assert len(g.wishes()) == n
    g.players[0]["money"] = floor - 1
    assert g.wishes() == []


def broke(owe, lands=2, to=2, **kw):
    """Người 0 chỉ có đất, phải trả owe cho người to."""
    g = started(**kw)
    mine = [i for i, t in enumerate(g.tiles) if t["type"] == "land"][:lands]
    for i in mine:
        g.owner[i], g.level[i] = 0, 1
    for p in g.players:
        p.update(money=50_000)
    g.players[0]["money"] = 0
    g.turn, g.round = 0, 2
    g.pay(0, owe, to)
    assert g.sales == [[0, owe, to]] and not g.players[0]["out"]
    return g, sorted(mine, key=g.value)


def test_fire_sale():
    # có người mua: chỉ bán vừa đủ ô, đất giữ nguyên nhà, tiền thừa về người bán
    g, (cheap, dear) = broke(10)
    a, b, c = g.players
    g.end_turn()
    ask = int(1.5 * g.value(cheap))
    assert g.phase == "bid" and g.offer["fire"] == [cheap] and g.offer["ask"] == ask and g.offer["can"] == [1, 2]
    g.bid(0, ask)
    g.bid(1, ask - 1)
    assert g.offer["top"] is None
    g.bid(1, ask)
    g.fold(2)
    assert (g.owner[cheap], g.level[cheap], g.owner[dear]) == (1, 1, 0) and g.phase == "show" and not g.sales
    assert (a["money"], b["money"], c["money"], a["debt"]) == (ask - 10, 50_000 - ask, 50_010, 0)
    json.dumps(g.public())
    g.then()
    assert g.turn != 0 or g.phase != "show"
    # không ai mua: ngân hàng lấy 30%, thiếu thì vỡ nợ và được cứu trợ, chủ nợ nhận được bấy nhiêu
    g, mine = broke(5000)
    bank = sum(int(0.3 * g.value(i)) for i in mine)
    g.end_turn()
    g.then()
    a, b, c = g.players
    assert all(g.owner[i] == -1 for i in mine) and c["money"] == 50_000 + bank and (a["money"], a["debt"]) == (1000, 1000)
    # cuối ván: bán đủ thì thoát, không đủ thì phá sản
    for owe, out in ((10, False), (99_999, True)):
        g, mine = broke(owe)
        g.round = g.rounds
        g.end_turn()
        g.then()
        assert g.players[0]["out"] == out
    # nợ hai chỗ gộp một lần bán; trong lúc chờ mà có tiền thì khỏi bán
    g, mine = broke(10)
    g.pay(0, 10)
    g.players[0]["money"] = 25
    g.next_turn()
    assert g.phase == "show" and g.players[0]["money"] == 5 and all(g.owner[i] == 0 for i in mine) and not g.sales
    # phá sản đầu vòng, còn một người: ván phải kết thúc chứ không tới lượt người đã bị loại
    g, mine = broke(99_999, to=1, n=2)
    g.begin_roll()
    for _ in range(20):
        if g.phase == "over":
            break
        g.then()
    assert g.phase == "over" and g.players[0]["out"]


def test_tug_and_lights():
    """Kéo co: ai bấm nhiều thì nút về phía người đó, qua vạch là thắng ngay. Đèn pha: đứng trong vùng sáng lâu là mất mạng."""
    m = MINIGAMES[[c.id for c in MINIGAMES].index("tug")](4, random.Random(1))
    m.t = 0.0
    while not m.done:
        m.step(1 / 30, [(0, 0, k == 2) for k in range(4)])  # chỉ người thứ 3 bấm
    assert m.places()[2] == 0 and m.bodies[2].score >= 42 and m.t >= m.dur
    m = MINIGAMES[[c.id for c in MINIGAMES].index("lights")](2, random.Random(1))
    m.t = 1.0
    a, b = m.bodies
    for _ in range(90):
        a.x, a.z = m.beams[0][:2]  # người đầu đứng lì dưới đèn, đèn chỉ trôi chút ít mỗi khung hình
        b.x, b.z = m.beams[0][0] + 12, m.beams[0][1] + 12
        m.step(1 / 30, [(0, 0, False)] * 2)
    assert a.score < 2 and b.score == 2 and m.places() == [1, 0]


def test_new_tiles_and_twists():
    """5 ô sự kiện mới và 6 tình huống mới: chạy được, không ai âm tiền, tiền đi đúng chỗ."""
    for key in ("casino", "tunnel", "police", "wallet", "fiesta"):
        for seed in range(6):
            g = started(3)
            g.rng = random.Random(seed)
            a, b, c = g.players
            for p, cash in zip(g.players, (1000, 3000, 5000)):
                p["money"] = cash
            pot, total = g.pot, sum(p["money"] for p in g.players)
            g.event(key)
            g.then()
            assert all(p["money"] >= 0 for p in g.players) and g.msg, key
            if key == "casino":
                assert a["money"] in (800, 1200)
            if key == "police":
                assert a["money"] == 900 and g.pot == pot + 100
            if key == "wallet":
                assert a["money"] in (3000, 5000) and sum(p["money"] for p in g.players) == total
            if key == "tunnel":
                assert a["fly"] and a["pos"] != 0
            if key == "fiesta":
                assert sum(p["money"] for p in g.players) == total and a["money"] > 1000
    for key in ("taxman", "robbers", "zoo", "itemrain", "flash", "tailwind"):
        g = started(3)
        for k, p in enumerate(g.players):
            p.update(money=1000 * (k + 1), pos=20 + k, items=[])
        pot = g.pot
        g.stir(key)
        ps = g.players
        assert g.icon == "twist" and all(p["money"] >= 0 for p in ps) and "{" not in g.msg, key
        if key == "taxman":
            assert ps[2]["money"] == 2400 and g.pot == pot + 600
        if key == "robbers":
            assert [p["money"] for p in ps] == [900, 1800, 2700] and list(g.litter.values()).count("cash") >= 3
        if key == "zoo":
            assert all(p["fly"] and p["pos"] < 20 + k for k, p in enumerate(ps))
        if key == "itemrain":
            assert all(len(p["items"]) == 2 for p in ps)
        if key == "flash":
            i = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
            g.cur["pos"], g.cur["money"] = i, 9999
            g.land()
            assert g.offer["cost"] == g.price(i) // 2
        if key == "tailwind":
            g.cur["pos"], g.phase = 0, "roll"
            g.roll()
            assert len(g.path["tiles"]) == sum(g.dice) + 3


def test_litter():
    g = started(2)
    a = g.cur
    a["pos"], g.litter = 0, {2: "cash", 4: "cash", 5: "peel", 9: "cash"}
    g.walk(5)
    assert a["money"] == START_MONEY + 300 and g.litter == {5: "peel", 9: "cash"} and "nhặt $300" in g.msg  # đi ngang nhặt tiền, vỏ chuối còn nguyên
    g.then()
    assert g.icon == "peel" and g.phase == "show" and g.litter == {9: "cash"}
    g.then()
    assert a["fly"] and 7 <= a["pos"] <= 11  # trượt thêm 2 tới 6 ô
    g = started(2)
    g.cur["pos"], g.litter, g.chain = 5, {5: "peel"}, 3
    g.land()
    assert g.icon != "peel"  # bị hất qua lại đủ rồi thì thôi
    g.litter = {}
    for _ in range(9):
        g.drop("cash", 5)
        g.drop("peel", 5)
    assert len(g.litter) <= 30 and g.treasure not in g.litter and not {p["pos"] for p in g.players} & set(g.litter)
    for castle in (False, True):  # sang vòng mới thì chuối cũ được dọn, không dồn lại đầy bàn
        g = castle_game() if castle else started(2)
        g.litter = dict.fromkeys(range(20, 32), "peel")
        g.surprise(True)
        assert sum(k == "peel" for k in g.litter.values()) <= game.PEELS


def test_map_chaos():
    for seed in range(8):
        for key in ("coins", "peels", "gather", "kaiju", "ufo", "drunk"):
            g = started(3)
            g.rng = random.Random(seed)
            lands = [i for i, t in enumerate(g.tiles) if t["type"] == "land"][:5]
            for k, p in enumerate(g.players):
                p["pos"] = k * 9
            for i in lands:
                g.owner[i] = int(i in lands[:2])
            g.stir(key)
            at = [p["pos"] for p in g.players]
            assert g.icon == "twist" and "{" not in g.msg
            if key in ("coins", "peels"):
                assert list(g.litter.values()) == ["cash"] * 14 if key == "coins" else ["peel"] * game.SPILL and g.spot == -1
            if key == "gather":
                assert at == [g.spot] * 3 and g.spot in (0, 9, 18)
            if key == "kaiju":
                assert [sum(o == k for o in g.owner) for k in (0, 1)] == [2, 1] and g.spot in lands  # mỗi người mất đúng một
            if key == "ufo":
                assert sum(p != k * 9 for k, p in enumerate(at)) == 1 and g.spot in at
            if key == "drunk":
                ways = set()
                for _ in range(30):
                    g.cur["pos"], g.doubles, g.phase = 20, 0, "roll"
                    g.roll()
                    ways.add(g.cur["pos"] < 20)
                    assert ("giật lùi" in g.msg) == g.tipsy
                assert ways == {True, False}


def test_full_games_with_market():
    game.VOLATILITY, game.LITTER, game.MEET, game.AID, game.RICH_TAX = 0.16, 2, 0.75, 0.1, 0.05
    try:
        for s in range(20):
            play(s, 2 + s % 3, START_MONEY)
    finally:
        game.VOLATILITY = game.LITTER = game.MEET = game.AID = game.RICH_TAX = 0


def test_chaos_twists():
    """Tình huống gây loạn: chỉ xáo trộn đồ đang có, người đã thua không dính, không ai âm tiền."""
    for seed in range(5):
        for key in ("jobswap", "wallets", "chairs", "sneeze", "builders", "deeds", "gossip", "lotto"):
            for cash in (0, 60, 3000):
                g = started(4)
                g.rng = random.Random(seed)
                lands = [i for i, t in enumerate(g.tiles) if t["type"] == "land"][:6]
                for k, (p, job) in enumerate(zip(g.players, JOBS)):
                    p.update(job=job, salary=k, money=cash + k, pos=k * 5)
                gone = g.players[3]
                gone.update(out=True, money=0)
                for k, i in enumerate(lands):
                    g.owner[i] = k % 3
                was = [dict(p) for p in g.players]
                g.stir(key)
                now, ps, old = g.players, g.players[:3], was[:3]
                assert gone == was[3] and all(p["money"] >= 0 for p in now) and g.icon == "twist" and "{" not in g.msg
                money = sum(p["money"] for p in ps) - sum(p["money"] for p in old)
                assert money == (500 if key == "lotto" else 0)
                if key == "jobswap":
                    assert [(p["job"], p["salary"]) for p in ps] == [(old[k - 1]["job"], old[k - 1]["salary"]) for k in range(3)]
                if key == "wallets":
                    assert sorted(p["money"] for p in ps) == sorted(p["money"] for p in old) and sum(p["money"] != q["money"] for p, q in zip(ps, old)) == 2
                if key == "chairs":
                    assert [p["pos"] for p in ps] == [old[k - 1]["pos"] for k in range(3)]
                if key == "sneeze":
                    assert all(p["pos"] != q["pos"] for p, q in zip(ps, old))
                if key == "deeds":
                    assert sorted(g.owner[i] for i in lands) == [0, 0, 1, 1, 2, 2]
                if key == "builders":
                    assert sum(g.level) == 3 and all(sum(g.level[i] for i in lands if g.owner[i] == k) == 1 for k in range(3))
    for key in ("builders", "deeds"):  # chưa ai có đất
        g = started()
        g.stir(key)
        assert sum(g.level) == 0 and set(g.owner) == {-1}
    g = started(2)
    i = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[i], g.discount = 1, lambda *_: 1
    usual = g.toll(i)
    g.twist = "customs"
    assert usual and abs(g.toll(i) - 5 * usual) <= 5
    g = started(2)
    g.players[0]["pos"], g.players[1]["pos"], g.twist = 1, 14, "party"  # đứng xa tám ô vẫn đụng mặt
    g.walk(5)
    assert g.meet == 1


def test_land_earns():
    g = started(2)
    land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[land], g.level[land], g.levy = 1, 2, lambda: ""
    for p in g.players:
        p["salary"] = 0
    before = g.players[1]["money"]
    g.payday()
    assert g.players[1]["money"] == before + int(g.tiles[land]["price"] * game.INCOME * 3) and g.players[0]["money"] == START_MONEY


def test_heat():
    g = started(3)
    g.rounds, g.treasure = 20, 1  # Đua kho báu cần rương nằm trên bàn
    for r, want in ((1, 0), (6, 0), (7, 1), (14, 1), (15, 2), (20, 2)):
        g.round = r
        assert g.heat() == want
        g.stir()
        assert game.strength(g.twist) in game.HEAT[want][2]  # đầu ván chỉ tình huống nhẹ, cuối ván toàn loại vừa và mạnh


def test_calm_start():
    """Đầu ván không ai bị ném đi; về sau hai lần ném cả bàn cách nhau ít nhất TOSS_GAP vòng."""
    assert game.TOSS <= {*game.TWISTS, *game.ISLES}
    g = Game(random.Random(5))  # bàn thật, còn đủ ngã rẽ
    for i in range(3):
        g.add_player(f"P{i}")
    g.start(20)
    for seed in range(60):
        g.rng, g.round = random.Random(seed), 1 + seed % 6
        g.stir()
        assert g.twist not in game.TOSS and g.draw_item() not in ("rocket", "punch")
        g.isle_event()
        assert g.twist not in game.TOSS
    last, tosses, g.deck = 0, 0, []
    for g.round in range(7, 400):
        for draw in (g.stir, g.isle_event, lambda: g.stir(instant=True)):
            draw()
            if g.twist in game.TOSS:
                assert g.round - last >= game.TOSS_GAP
                last, tosses = g.round, tosses + 1
    assert tosses > 20


def test_new_chaos():
    g = Game(random.Random(5))  # bàn thật, còn đủ ngã rẽ
    for i in range(4):
        g.add_player(f"P{i}")
    g.start(10)
    g.open()
    cash = lambda: sum(p["money"] for p in g.players)
    for seed in range(12):
        g.rng = random.Random(seed)
        for key in game.TWISTS:
            g.stir(key)
            lands = [i for i, t in enumerate(g.tiles) if t["type"] == "land"]  # có tình huống xáo cả bàn
            assert all(p["money"] >= 0 and len(p["items"]) <= game.BAG and 0 <= p["pos"] < len(g.tiles) for p in g.players), key
            assert all(g.level[i] == 0 or g.owner[i] >= 0 for i in lands) and max(g.level) <= game.MAX_LEVEL, key
            for i in lands[:12]:
                g.owner[i], g.level[i] = i % 4, i % 3
    for key in ("tea", "masquerade", "donate", "plot"):  # chỉ chuyển tay, không sinh thêm tiền
        was = cash()
        g.stir(key)
        assert cash() == was, key
    g.deck = []
    g.round = g.rounds
    for _ in range(80):
        g.stir(instant=True)
        assert not game.TWISTS[g.twist][3]
    g = started(4)
    g.treasure, g.twist = 1, None
    g.rng.random = lambda: 0.99  # không có tình huống thứ hai
    g.round = g.rounds
    g.surprise()
    first = g.twist
    g.tick(99)
    assert g.phase == "roll" and g.twist == first
    g.rng.random = lambda: 0.3  # quá mức của đảo, dưới mức của tình huống thứ hai
    g.surprise()
    first = g.twist
    g.tick(999)
    assert g.phase == "show" and g.again
    g.tick(9999)
    assert g.phase == "roll" and g.twist == first and not g.again


def test_endless():
    g = started(3)
    g.start(0)
    assert g.endless and g.rounds == game.HORIZON
    g.round = 80
    assert g.done() == 1 and g.heat() == 2  # quá mốc thì giữ ở mức cao nhất, không lỗi
    g.round = 5
    p, land = g.players[1], next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    p.update(married=True, kids=1, opened=True, money=game.SAVINGS)
    assert g.victor() is None and g.threats() == [[1, "thiếu có nhà là viên mãn"]]
    g.owner[land], g.level[land] = 1, 1
    assert g.victor()[0] == 1
    g.endless = False
    assert g.victor() is None  # chế độ thường không thắng bằng Cuộc đời
    assert g.public()["players"][1]["goals"] is None


def test_shuffle():
    g = started(3)
    lands = [i for i, t in enumerate(g.tiles) if t["type"] == "land"]
    g.owner[lands[0]], g.level[lands[0]], g.market[lands[0]] = 2, 2, 1.7
    name, before = g.tiles[lands[0]]["name"], [(t["type"], t["x"], t["z"], t["next"]) for t in g.tiles]
    g.players[1]["pos"] = 7
    g.stir("shuffle")
    j = next(i for i, t in enumerate(g.tiles) if t.get("name") == name)
    assert (g.owner[j], g.level[j], g.market[j]) == (2, 2, 1.7)  # đất đi cùng chủ, nhà và giá
    assert sorted(b[0] for b in before) == sorted(t["type"] for t in g.tiles) and g.players[1]["pos"] == 7
    assert all((t["x"], t["z"], t["next"]) == b[1:] for t, b in zip(g.tiles, before))  # đường đi giữ nguyên
    assert all(t["type"] == b[0] for t, b in zip(g.tiles, before) if b[0] in ("go", "jail", "gojail", "ladder", "slide", "station", "arena"))
    assert all(t["tier"] == g.tiles[i]["tier"] for i, t in enumerate(g.tiles))


def test_new_twists():
    for key in ("karaoke", "tiktok", "lixi", "elevator", "bill", "ghost", "slowmo"):
        g = started(3)
        land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
        g.owner[land], g.level[land] = 0, 2
        pot, total, tiers = g.pot, sum(p["money"] for p in g.players), [g.tiles[p["pos"]]["tier"] for p in g.players]
        g.stir(key)
        money = sum(p["money"] for p in g.players)
        assert g.msg and all(p["money"] >= 0 for p in g.players), key
        if key == "bill":
            assert g.pot == pot + 120 and money == total - 120
        if key == "ghost":
            assert g.level[land] == 1 and money == total + 200
        if key == "elevator":
            assert all(g.tiles[p["pos"]]["type"] == "go" and g.tiles[p["pos"]]["tier"] != t for p, t in zip(g.players, tiers))
        if key == "tiktok":
            assert money == total + 200
    g = started(2)
    g.stir("slowmo")
    p = g.cur
    g.roll()
    assert g.doubles == 3 or p["pos"] == (sum(g.dice) + 1) // 2 or g.tiles[p["pos"]]["type"] in ("jail", "slide", "ladder")

def test_wild_twists():
    """9 tình huống mới: chạy được, không ai âm tiền, tiền đi đúng chỗ."""
    for key in ("commune", "soulswap", "giveaway", "raid", "wedding", "football", "dice3", "mirror", "blackout"):
        g = started(3)
        g.players[0]["money"], g.players[2]["money"] = 3000, 100
        total, pot, empty = sum(p["money"] for p in g.players), g.pot, g.owner.count(-1)
        g.stir(key)
        money = sum(p["money"] for p in g.players)
        assert g.msg and all(p["money"] >= 0 for p in g.players), key
        if key == "commune":
            assert len({p["money"] for p in g.players}) == 1 and money > total - 3
        if key == "soulswap":
            assert sorted(p["money"] for p in g.players) == sorted([3000, 100, START_MONEY]) and g.players[2]["money"] == 3000
        if key == "giveaway":
            assert g.owner.count(-1) == empty - 3 and all(g.owner.count(i) == 1 for i in range(3))
        if key == "raid":
            assert g.players[0]["pos"] == JAIL and g.players[0]["skip"] == "jail"
        if key in ("wedding", "football"):
            assert money + g.pot - pot >= total
    g = started(2)
    land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    g.owner[land], g.cur["pos"] = 1, land
    g.stir("mirror")
    a, b = g.players[g.turn]["money"], g.players[1 - g.turn]["money"]
    g.owner[land] = 1 - g.turn
    g.pay_rent(land)
    assert g.players[g.turn]["money"] > a and g.players[1 - g.turn]["money"] < b  # chủ đất trả ngược
    g = started(2)
    g.stir("blackout")
    g.cur["pos"] = land
    g.owner[land] = -1
    g.land()
    assert g.phase != "buy" and "mất điện" in g.msg



def test_twists():
    def stirred(key):
        g = started(3)
        g.stir(key)
        return g, g.cur

    g, p = stirred("speed")
    g.roll()
    assert p["pos"] == 2 * sum(g.dice)
    g, p = stirred("reverse")
    g.tiles[5]["next"].append(RING_TILES)  # đi lùi thì ngã rẽ không chặn lại
    p["pos"] = 6
    g.walk(4)
    assert p["pos"] == 2 and g.then == g.land
    land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
    for key, k in (("storm", 1), ("boom", 2), ("strike", 0)):
        g, p = stirred(key)
        land = next(i for i, t in enumerate(g.tiles) if t["type"] == "land")
        g.owner[land], p["pos"] = 1, land
        assert g.rent(land) == round(k * g.base_rent(land, 0))
        due = int(g.rent(land) * g.discount(0, 1))
        g.land()
        if g.offer:
            g.decide(False)
        assert p["money"] == START_MONEY - due and due <= g.rent(land)
    g = started(3)
    g.players[1]["money"], g.players[1]["pos"] = 9000, 20
    g.stir("chase")
    assert g.wanted == 1 and all(13 <= g.players[i]["pos"] <= 18 for i in (0, 2))
    g.walk(8)
    g.walk(1)
    assert g.players[1]["money"] == 8300 and g.cur["money"] >= START_MONEY + 700 and g.hunters == {2}
    g, p = stirred("mines")
    assert len(g.mines) == 10
    p["pos"] = next(iter(g.mines))
    g.land()
    assert p["money"] == START_MONEY - 400 and len(g.mines) == 9 and sum(q["money"] for q in g.players) == 3 * START_MONEY - 400
    g = started(3)
    g.owner[land], g.level[land] = 0, 1
    g.stir("quake")
    assert (g.owner[land], g.level[land]) == (0, 0)
    g.stir("quake")
    assert g.owner[land] == -1
    for q, bag in zip(g.players, (["ice"], [], ["mine"])):
        q["items"] = bag
    g.stir("bags")
    assert [q["items"] for q in g.players] == [["mine"], ["ice"], []]
    g.stir("butler")
    assert [len(q["items"]) for q in g.players] == [2, 2, 1]
    g.players[1]["money"] = 9000
    g.stir("karma")
    assert g.players[1]["money"] == 8700 and g.players[0]["money"] == g.players[2]["money"]
    for q in g.players:
        q["money"] = START_MONEY
    g.stir("stock")
    assert all(abs(q["money"] / START_MONEY - 1) >= 0.19 for q in g.players)
    g.twist, g.queue = "boom", []
    g.next_turn()  # hết vòng thì tình huống cũ hết hiệu lực, sau mini game mới rút cái mới
    assert g.twist is None
    g.start_mini()
    g.after_mini()
    assert g.twist and g.phase == "show" and g.icon == "twist"
    g.then()
    assert g.phase in ("roll", "show") and g.icon != "twist"


def test_isle_events():
    """Chỉ người đang đứng trên đảo bị ảnh hưởng, và không bốc trúng đảo vắng người."""
    from game import ISLES
    assert [v[4] for v in ISLES.values()] == [0, 0, 1, 1, 2, 2]

    def at(tier, key):
        g = started(3)
        a, b, c = g.players
        a["pos"], b["pos"], c["pos"] = RINGS[tier][0] + 5, RINGS[tier][0] + 6, RINGS[(tier + 1) % 3][0] + 5
        a["items"], b["items"], c["items"] = ["ice"], [], ["mine"]
        far = dict(c)
        g.isle_event(key)
        assert c == far and g.icon == "twist" and g.msg and g.public()["twist"][:1] + g.public()["twist"][5:] == [key, tier]
        return g, a, b

    g, a, b = at(0, "monkeys")
    assert a["items"] == [] and a["money"] == START_MONEY and b["money"] == START_MONEY - 150
    g, a, b = at(0, "fruit")
    assert a["money"] == b["money"] == START_MONEY + 250
    g, a, b = at(1, "wave")
    assert all(g.tiles[p["pos"]]["tier"] == 0 and p["fly"] for p in (a, b))
    g, a, b = at(1, "chest")
    assert g.tiles[g.treasure]["tier"] == 1 and g.pot == 1000 and g.treasure not in (a["pos"], b["pos"])
    g, a, b = at(2, "blizzard")
    assert a["skip"] == b["skip"] == "freeze"
    g, a, b = at(2, "aurora")
    assert a["money"] == START_MONEY + 200 and len(a["items"]) == 2 and len(b["items"]) == 1
    g = started(2)  # mọi người ở đảo rừng
    for _ in range(30):
        g.isle_event()
        assert ISLES[g.twist][4] in {g.tiles[p["pos"]]["tier"] for p in g.players}
        assert all(p["pos"] == 0 for p in g.players)


def test_ride_fee_and_stations():
    """Đi cáp treo, cầu trượt thì đóng phí vào rương chung rồi dừng ở ga; ga không ai mua được, không ai thu thuê."""
    for kind, fee in (("ladder", 100), ("slide", 50)):
        for cash, paid in ((3000, fee), (20, 20)):
            g = started()
            a = g.cur
            i = next(i for i, t in enumerate(g.tiles) if t["type"] == kind)
            a["pos"], a["money"], pot = i, cash, g.pot
            g.land()
            assert a["money"] == cash - paid and g.pot == pot + paid and not a["debt"]  # không đủ tiền thì đóng bấy nhiêu, không vỡ nợ
            g.then()
            g.then()
            assert a["pos"] == g.tiles[i]["to"] and g.tiles[a["pos"]]["type"] == "station"
            assert g.phase == "show" and g.offer is None and g.owner[a["pos"]] == -1 and a["money"] == cash - paid


def test_treasure():
    g = started()
    p = g.cur
    p["pos"], g.treasure, g.pot = RINGS[0][1] - 3, 2, 900  # đi vòng qua ô 0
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
    assert g.phase == "show" and sorted(i for _, i in g.awards) == [1, 1, 2]
    while g.phase != "over":
        g.tick(g.deadline)
    assert (a["money"], b["money"], c["money"]) == (1000, 1000, 1000) and len(b["titles"]) == 2 and not a["titles"]  # chỉ có danh hiệu, không có tiền
    g = started()
    g.players[1]["out"] = g.players[2]["out"] = True
    g.finish()
    assert g.phase == "over"  # chỉ còn một người: thắng luôn, không làm lễ
    assert g.players[0]["titles"] == ["blitz"]  # nhưng danh hiệu vẫn tính
    def feats(champ=0, **more):
        g = started()
        for q in g.players:
            q.update(money=1000)
            q["stats"]["used"] = 1
        g.round, g.champ = 30, [champ, "x"]
        g.players[0].update({k: v for k, v in more.items() if k in {**g.players[0], "boss": 0}})
        g.players[0]["stats"].update({k: v for k, v in more.items() if k in g.players[0]["stats"]})
        g.round = more.get("round", 30)
        return sorted(k for k, i in g.feats() if i == 0)
    assert feats() == [] and feats(wins=4) == ["arena"] and feats(wins=3) == []
    assert feats(low=10) == ["comeback"] and feats(low=9) == [] and feats(1, low=10) == []
    assert feats(money=3100) == ["empire"] and feats(money=2900) == [] and feats(orders=6) == ["spy"]
    assert feats(used=0) == ["bare"] and feats(round=20) == ["blitz"] and feats(1, round=20) == []
    assert feats(boss=True, orders=4, round=50) == ["commission", "night", "proxy"] and feats(orders=4, round=50) == []  # độc quyền: chỉ chủ máy
    g = started()
    g.win(1, "thử")
    g.tick(g.deadline)
    assert g.icon == "award"  # thắng sớm cũng trao danh hiệu
    assert AWARD_COUNT == 3


def test_event_chain_stops():
    g = started()
    g.cur["pos"] = next(i for i, t in enumerate(g.tiles) if t["type"] == "ladder")
    g.chain = 3
    g.land()
    assert g.then == g.end_turn


def test_idle_minigames_end():
    for cls in ALL_GAMES:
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

def test_lives_never_go_negative():
    for id in ("goals", "toilet", "lava", "lights"):
        m = next(c for c in MINIGAMES if c.id == id)(2, random.Random(1))
        a = m.bodies[0]
        a.score, a.shield = 1, True
        assert m.lose_life(a) and a.alive and a.score == 1  # khiên đỡ: còn đúng 1 mạng
        assert not m.lose_life(a) and a.score == 1  # vừa được khiên cứu thì miễn đòn
        a.safe = 0
        assert m.lose_life(a) and not a.alive and a.score == 0
        assert not m.lose_life(a) and a.score == 0


def test_shield_wears_out():
    g = started()
    a, b = g.players[:2]
    a["items"], b["items"] = ["shield", "ice"], ["ice"]
    for r in range(game.SHIELD_LIFE - 1):
        g.payday()
        assert "shield" in a["items"]
    g.payday()
    assert "shield" not in a["items"] and "ice" in a["items"] and a["worn"] == 0



if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
