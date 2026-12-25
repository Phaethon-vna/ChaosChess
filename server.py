"""Server HTTP + WebSocket chỉ dùng thư viện chuẩn. Chạy: python server.py"""
import asyncio
import base64
import ctypes
import gzip
import hashlib
import json
import math
import os
import re
import secrets
import socket
import time
from collections import deque
from pathlib import Path
from urllib.parse import quote, unquote

import anhquoc
import chungchi
import hoso
from game import GENTLE, ITEMS, MEDALS, RULES, Game
from castlegames import CASTLE_GAMES
from minigames import MINIGAMES

HERE = Path(__file__).parent
MIME = {".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".opus": "audio/ogg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".flac": "audio/flac"}
FILES = {"/": ("index.html", "text/html"), **{f"/{js}.js": (f"{js}.js", "text/javascript") for js in ("client", "props", "chars", "sound", "dice", "frames", "boo", "stickers", "voice", "sky", "film", "lang", "en")},
         **{"/" + p.relative_to(HERE).as_posix(): (p.relative_to(HERE), MIME[p.suffix])
            for d in ("pets", "kit", "music", "bangboo", "nen") for p in (HERE / d).rglob("*.*") if p.suffix in MIME}}
NHAC = {"board": HERE / "nhac" / "ban-co", "castle": HERE / "nhac" / "trung-co", "mini": HERE / "nhac" / "mini-game", "theme": HERE / "nhac" / "chu-de"}  # nhạc chủ phòng tự thả vào cho cả phòng nghe; git bỏ qua thư mục này
TUNE = HERE / "nhac" / "soundcloud.txt"  # link SoundCloud chủ phòng dán lần cuối
PORT = int(os.environ.get("PORT", 8000))
SAFE = PORT + 443  # cổng https, cho ai muốn dùng micro: trình duyệt không cho trang http thu tiếng
MAX_MSG, MAX_PLAYERS, CHARS = 64_000, 4, len(list((HERE / "pets").glob("*.glb")))
COLORS, SKINS, HATS, GEARS, DICE = 6, 4, 18, 11, 8  # số màu đội và số bộ xúc xắc trong client.js; số kiểu lông, mũ, đồ đeo trong chars.js
SAYS, SAY_GAP = 20, 1.2  # số emoji và câu nhanh trong stickers.js; số giây tối thiểu giữa hai lần gửi của một người
TEXT_MAX, TEXT_GAP = 160, 0.5  # chat gõ chữ: số ký tự nhiều nhất, số giây tối thiểu giữa hai câu

BOTS = ["Merlin", "Robin Hood", "Morgan", "Arthur"]  # tên máy chơi

# shortcut: một server = một phòng, thêm mã phòng khi cần nhiều nhóm chơi cùng lúc
game = Game()
conns = set()
talk = deque(maxlen=60)  # các câu chat gần nhất, để ai vào sau hay tải lại trang vẫn đọc được; phòng trống thì xóa
safe = False  # cổng https có đang mở không


class Conn:
    def __init__(self, reader, writer):
        self.reader, self.writer, self.player, self.user = reader, writer, None, ""  # user: khóa hồ sơ đã đăng nhập
        self.board = None  # bàn cờ đã gửi cho máy này lần gần nhất
        peer, here = writer.get_extra_info("peername"), writer.get_extra_info("sockname")
        self.home = bool(peer and here) and peer[0] == here[0]  # mở trang ngay trên máy chạy máy chủ

    def send(self, obj):
        if self.writer.is_closing():
            return
        size = self.writer.transport.get_write_buffer_size()
        if size > 1_000_000:
            return self.writer.close()
        if size > 64_000 and obj["t"] == "mini":
            return  # mạng chậm: bỏ khung hình cũ
        data = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
        n = len(data)
        head = bytes([0x81, n]) if n < 126 else b"\x81\x7e" + n.to_bytes(2) if n < 65536 else b"\x81\x7f" + n.to_bytes(8)
        self.writer.write(head + data)

    async def messages(self):
        buf = b""
        while True:
            b0, b1 = await self.reader.readexactly(2)
            n = b1 & 127
            if n > 125:
                n = int.from_bytes(await self.reader.readexactly(2 if n == 126 else 8))
            if not b1 & 128 or len(buf) + n > MAX_MSG:
                return
            mask = await self.reader.readexactly(4)
            data = bytes(c ^ mask[i & 3] for i, c in enumerate(await self.reader.readexactly(n)))
            op = b0 & 15
            if op == 8:
                return
            if op == 9:
                self.writer.write(bytes([0x8A, n]) + data)
            elif op < 3:
                buf += data
                if b0 & 128:
                    yield json.loads(buf)
                    buf = b""


def songs(kind):
    """Các bài chủ phòng thả vào thư mục nhac: {đường dẫn trên web: (file, kiểu)}. Đọc lại mỗi lần nên thêm bài khỏi khởi động lại."""
    return {"/" + p.relative_to(HERE).as_posix(): (p.relative_to(HERE), MIME[p.suffix.lower()])
            for p in sorted(NHAC[kind].glob("*.*")) if MIME.get(p.suffix.lower(), "").startswith("audio/")}


packed = {}  # {file: (dấu phiên bản, bản nén)}


def fetch(name, mime, seen="", zips=True):
    """(dấu phiên bản, nội dung, đã nén chưa) của một file. Nội dung là None khi trình duyệt đã có đúng bản này (seen)."""
    path = HERE / name
    s = path.stat()
    tag = f'"{s.st_mtime_ns:x}-{s.st_size:x}"'
    if tag in seen:
        return tag, None, False
    if not zips or mime.startswith("audio"):  # nhạc vốn đã nén
        return tag, path.read_bytes(), False
    if packed.get(name, ("",))[0] != tag:
        packed[name] = tag, gzip.compress(path.read_bytes(), 6)
    return *packed[name], True


def soundcloud(text):
    """Link SoundCloud đã gọt sạch; không phải link SoundCloud thì trả về rỗng."""
    m = re.match(r"https?://(?:www\.|m\.)?soundcloud\.com((?:/[A-Za-z0-9_-]+){1,4})/?(?:[?#]|$)", text.strip()) if isinstance(text, str) else None
    return "https://soundcloud.com" + m[1] if m else ""


def tune():
    try:
        return soundcloud(TUNE.read_text("utf8"))
    except OSError:
        return ""


def broadcast(obj):
    for c in list(conns):
        c.send(obj)


def avatar_msg():
    return {"t": "avatars", "photo": {p["av"]: data for p in game.players if (data := hoso.photo(p.get("user")))},
            "card": {p["av"]: hoso.show(p["user"]) for p in game.players if p.get("user")}}


def send_state():
    state = {"t": "state", **game.public()}
    board = json.dumps(state["tiles"])  # bàn cờ chiếm bốn phần năm gói tin mà cả ván hầu như không đổi: chỉ gửi khi khác lần trước
    state["host"] = next((i for i, p in enumerate(game.players) if p["on"] and not p.get("bot")), 0)
    for c in list(conns):
        you = game.players.index(c.player) if c.player in game.players else -1
        same, c.board = getattr(c, "board", None) == board, board
        c.send({**state, "tiles": None if same else state["tiles"], "you": you, "mines": [i for i, o in game.mines.items() if o == you], "quest": game.secret(you)})  # mìn và mật lệnh chỉ chủ thấy


def num(v):
    return float(v) if isinstance(v, (int, float)) and math.isfinite(v) else 0.0


def attach(conn, p):
    if p["conn"] and p["conn"] is not conn:
        p["conn"].player = None
        p["conn"].writer.close()
    p.update(conn=conn, on=True, voice=None, input=[0.0, 0.0, False, False])
    conn.player, conn.user = p, p.get("user", "")
    conn.send({"t": "joined", "token": p["token"], "talk": list(talk)})
    broadcast(avatar_msg())
    game.dirty = True


def option(v, n):
    return v if type(v) is int and 0 <= v < n else 0


def free_color(want, me=None):
    """Màu đội không trùng nhau: màu muốn có đã bị chọn thì lấy màu trống kế tiếp."""
    taken = {p["color"] for p in game.players if p is not me}
    return next(c % COLORS for c in range(want, want + COLORS) if c % COLORS not in taken)


def clean_name(m, n):
    return " ".join(str(m.get("name", "")).encode("utf8", "ignore").decode().split())[:14] or f"Người chơi {n}"


def clean_text(v):
    """Câu chat đã gọt sạch: một dòng, bỏ ký tự điều khiển và ký tự đảo chiều chữ."""
    text = v.encode("utf8", "ignore").decode() if isinstance(v, str) else ""
    return " ".join(re.sub("[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]", " ", text).split())[:TEXT_MAX]


def speak(p, gap, **what):
    """Gửi một câu hoặc một emoji của p cho cả phòng, nói dồn dập quá thì bỏ."""
    now = time.monotonic()
    if now - p.get("said", -gap) < gap:
        return
    p["said"] = now
    talk.append({"t": "say", "i": game.players.index(p), "name": p["name"], "color": p["color"], **what})
    broadcast(talk[-1])


def looks(m, me=None, user=""):
    """Ngoại hình đã kiểm tra từ tin của client. av mới để mọi máy dựng lại hình."""
    return dict(char=option(m.get("char"), CHARS), skin=option(m.get("skin"), SKINS), hat=option(m.get("hat"), HATS), gear=option(m.get("gear"), GEARS), dice=option(m.get("dice"), DICE),
                color=free_color(option(m.get("color"), COLORS), me), boo=hoso.boo(user, m.get("boo")), av=secrets.token_hex(4))


def add_bot(**extra):
    name = next(n for n in BOTS if all(p["name"] != n for p in game.players))
    any_look = {k: secrets.randbelow(n) for k, n in (("char", CHARS), ("skin", SKINS), ("hat", HATS), ("gear", GEARS), ("color", COLORS), ("dice", DICE))}
    game.add_player(name, bot=True, **looks(any_look), token=secrets.token_hex(16), conn=None, input=[0.0, 0.0, False, False], **extra)


def drop_bot(k):
    if type(k) is int and 0 <= k < len(game.players) and game.players[k].get("bot"):
        game.players.pop(k)
        game.dirty = True


def account(conn, m):
    """Đăng nhập, tạo hồ sơ, nhớ máy, đăng xuất. Chỉ làm khi chưa ngồi vào phòng."""
    t, token = m["t"], None
    if t == "resume":
        conn.user = hoso.resume(m.get("token"))
        if not conn.user:
            return conn.send({"t": "me", "me": None})
    elif t == "ticket":
        user = hoso.use_ticket(m.get("token")) if conn.home else ""  # chỉ trên máy chạy máy chủ
        if not user:
            return conn.send({"t": "denied", "text": "Vé này sai, đã dùng hoặc hết hạn"})
        conn.user, token = user, hoso.remember(user)
    elif t == "signout":
        if conn.user:
            hoso.forget(conn.user, m.get("token"))
        conn.user = ""
        return conn.send({"t": "me", "me": None})
    else:
        name = clean_name(m, 0) if str(m.get("name", "")).strip() else ""
        user, bad = (hoso.sign_up if t == "signup" else hoso.sign_in)(name, m.get("word")) if name else ("", "Chưa nhập tên")
        if bad:
            return conn.send({"t": "denied", "text": bad})
        conn.user, token = user, hoso.remember(user)
    if conn.home:
        hoso.claim(conn.user)
    conn.send({"t": "me", "me": hoso.card(conn.user), "token": token})


def keep_look(p):
    if p.get("user"):
        hoso.dress(p["user"], {k: p[k] for k in ("char", "skin", "hat", "gear", "color", "dice", "hero", "boo")})


def score():
    """Ván thật vừa kết thúc: cộng thành tích vào hồ sơ những người đã đăng nhập, mỗi ván một lần."""
    if game.phase != "over" or game.drill or game.scored:
        return
    game.scored = True
    best = game.champ[0] if game.champ else game.leader()
    solo = sum(not p.get("bot") for p in game.players) < 2
    for k, p in enumerate(game.players):
        if p.get("user"):
            new = hoso.add(p["user"], p["titles"], games=1, minis=p["wins"], orders=p["orders"], **{"solo" if solo else "wins": int(k == best)})
            if p["conn"]:
                p["conn"].send({"t": "me", "me": hoso.card(p["user"]), "new": new})
    hoso.backup()
    broadcast(avatar_msg())


def join(conn, m):
    if conn.player:
        return
    user = getattr(conn, "user", "")
    seat = user and next((q for q in game.players if q.get("user") == user), None)
    if seat:  # hồ sơ này đang có chỗ: về đúng chỗ cũ, máy cũ phải vào lại từ đầu
        seat["token"] = secrets.token_hex(16)
        return attach(conn, seat)
    name = hoso.book[user]["name"] if user else clean_name(m, len(game.players) + 1)
    if not user and name.casefold() in hoso.book:
        return conn.send({"t": "error", "text": "Tên này là của một hồ sơ. Hãy đăng nhập, hoặc chọn tên khác"})
    if game.phase == "lobby" and len(game.players) >= MAX_PLAYERS:  # người thật tới thì một máy nhường ghế
        drop_bot(next((k for k in reversed(range(len(game.players))) if game.players[k].get("bot")), -1))
    gone = next((q for q in game.players if not q["on"] and q["name"].casefold() == name.casefold()), None)
    if game.phase != "lobby" and gone:  # lỡ đóng tab: nhập lại đúng tên cũ là chơi tiếp
        return attach(conn, gone)
    if game.phase != "lobby" or len(game.players) >= MAX_PLAYERS:
        return conn.send({"t": "error", "text": "Ván đang chơi. Nếu bạn vừa rớt mạng, nhập đúng tên cũ để vào lại" if game.phase != "lobby" else "Phòng đã đủ 4 người"})
    p = game.add_player(name, **looks(m, user=user), token=secrets.token_hex(16), conn=None, user=user, **hoso.badge(user))
    game.pick_hero(p, m.get("hero"))
    keep_look(p)
    attach(conn, p)


def handle(conn, m):
    t, p = m.get("t"), conn.player
    if t in ("signin", "signup", "resume", "signout", "ticket"):
        return None if p else account(conn, m)
    if t in ("title", "tag") and conn.user:
        (hoso.wear if t == "title" else hoso.set_tag)(conn.user, m.get("k"))
        if p:
            p.update(hoso.badge(conn.user))
            game.dirty = True
        return conn.send({"t": "me", "me": hoso.card(conn.user)})
    if t == "motto" and conn.user:
        hoso.set_motto(conn.user, m.get("text"))
        return broadcast(avatar_msg()) if p else None
    if t == "cover" and conn.user:
        hoso.set_cover(conn.user, m.get("k"))
        if p:
            broadcast(avatar_msg())
        return conn.send({"t": "me", "me": hoso.card(conn.user)})
    if t == "photo" and conn.user:
        if not hoso.set_photo(conn.user, m.get("data")):
            return conn.send({"t": "error", "text": "Ảnh này không dùng được"})
        if p:
            broadcast(avatar_msg())
            game.dirty = True
        return conn.send({"t": "me", "me": hoso.card(conn.user)})
    if t == "join":
        return join(conn, m)
    if t == "rejoin":
        old = next((q for q in game.players if q["token"] == m.get("token")), None)
        return attach(conn, old) if old and not p else conn.send({"t": "rejoin_failed"})
    if p not in game.players:
        return
    host = p is next(q for q in game.players if q["on"] and not q.get("bot"))
    mine = game.phase in ("roll", "buy", "fork") and game.cur is p
    if t == "pause" and host and game.phase not in ("lobby", "over"):
        return game.pause()
    if t == "say":  # k: mã emoji hoặc câu có sẵn; text: câu tự gõ
        k, text = m.get("k"), clean_text(m.get("text"))
        if type(k) is int and 0 <= k < SAYS:
            speak(p, SAY_GAP, k=k)
        elif text:
            speak(p, TEXT_GAP, text=text)
        return
    if t == "voice":  # vào hoặc rời kênh nói: mic đang nói, mute tắt mic, ear chỉ nghe. Mã mới thì các máy nối lại từ đầu
        mode, was = m.get("mode"), p.get("voice")
        if mode in ("mic", "mute", "ear"):
            p["voice"] = [was[0] if was and "ear" not in (mode, was[1]) else secrets.token_hex(4), mode]
        else:
            p["voice"] = None
        game.dirty = True
        return
    if t == "rtc":  # tiếng nói đi thẳng giữa hai máy, ở đây chỉ chuyển giùm lời mời kết nối
        to = next((q for q in game.players if q.get("voice") and q["voice"][0] == m.get("to")), None)
        if to and to is not p and to["conn"] and p.get("voice") and isinstance(m.get("d"), dict):
            to["conn"].send({"t": "rtc", "from": p["voice"][0], "d": m["d"]})
        return
    if t == "tune" and host:
        url = soundcloud(m.get("url"))
        if m.get("url") and not url:
            return conn.send({"t": "tune", "url": tune(), "bad": True})
        TUNE.write_text(url, "utf8")
        return broadcast({"t": "tune", "url": url, "bad": False})
    if game.paused and t != "in":
        return
    if t in ("in", "act", "dash", "tap") and p.get("out"):
        return  # người đã phá sản chỉ xem mini game
    if t == "in":
        p["input"][:2] = num(m.get("x")), num(m.get("z"))
    elif t in ("act", "dash"):
        p["input"][2 if t == "act" else 3] = True
    elif t == "tap" and game.phase == "mini" and isinstance(m.get("k"), str) and len(m["k"]) == 1:
        game.mini.tap(game.players.index(p), m["k"])
    elif t == "look" and game.phase == "lobby":  # đổi nhân vật khi đang chờ
        name = clean_name(m, game.players.index(p) + 1)
        p.update(looks(m, p, p.get("user")), name=p["name"] if p.get("user") or name.casefold() in hoso.book else name)  # có hồ sơ thì tên đi theo hồ sơ
        game.pick_hero(p, m.get("hero"))
        keep_look(p)
        broadcast(avatar_msg())
        game.dirty = True
    elif t == "start" and host and game.phase == "lobby" and len(game.players) >= 2:
        game.start(game.rules["rounds"], game.castle)
    elif t == "rule" and host:
        game.tune(m.get("k"), m.get("v"))
    elif t == "mode" and host and game.phase == "lobby":  # chọn bàn từ phòng chờ để cả phòng thấy; calm: Trung Cổ thong thả
        castle = m.get("castle") is True
        if castle is not game.castle:
            game.lay(castle)
        calm = m.get("calm") is True
        if castle and (calm or not any(game.rules[k] for k in GENTLE)):  # đang chỉnh riêng từng luật thì bấm Trung Cổ không xóa mất
            for k in GENTLE:
                game.tune(k, 0 if calm else RULES[k][1])
        game.dirty = True
    elif t == "hero":
        game.pick_hero(p, m.get("k"))
        p["boo"] = None  # chọn vai thì thôi hình Bangboo
        keep_look(p)
    elif t == "bot" and host and game.phase == "lobby":
        if "kick" in m:
            drop_bot(m["kick"])
        elif len(game.players) < MAX_PLAYERS:
            add_bot()
    elif t == "practice" and host and game.phase == "lobby":
        cls = next((c for c in (CASTLE_GAMES if game.castle else MINIGAMES) if c.id == m.get("id")), None)
        if cls:
            while len(game.players) < MAX_PLAYERS:  # thiếu người thì máy vào thế, tập xong tự rời phòng
                add_bot(extra=True)
            game.practice(cls)
    elif t == "roll" and game.phase == "order":
        game.first_roll(game.players.index(p))
    elif t == "roll" and mine and game.phase == "roll":
        game.roll()
    elif t == "skip" and (game.cur is p or game.cur.get("bot") and sum(q["on"] and not q.get("bot") for q in game.players) == 1):  # chơi một mình thì qua luôn được thẻ của máy
        game.skip()
    elif t == "fork" and mine:
        game.take(m.get("way"))
    elif t == "item" and mine:
        game.use_item(m.get("slot"), m.get("target"))
    elif t == "buy" and mine and game.phase == "buy":
        game.decide(m.get("yes") is True)
    elif t == "ask" and mine:
        game.ask_last(m.get("tile"), m.get("amount"))
    elif t == "reply":
        game.reply(game.players.index(p), m.get("yes") is True)
    elif t == "price":
        game.mark(game.players.index(p), m.get("add"))
    elif t == "bid":
        game.bid(game.players.index(p), m.get("amount"))
    elif t == "fold":
        game.fold(game.players.index(p))
    elif t == "vote":
        game.vote(game.players.index(p), m.get("k"))
    elif t == "rose":
        game.pluck(game.players.index(p), m.get("k"))
    elif t == "accuse" and mine:
        game.accuse(m.get("who"), m.get("k"))
    elif t == "build" and mine:
        game.build(m.get("tile"))
    elif t == "repay" and mine:
        game.repay()
    elif t == "job" and game.phase == "jobs":
        game.first_job(p, m.get("pick"))
    elif t == "job" and mine:
        game.pick_job(m.get("pick"))
    elif t == "ready" and game.phase == "intro":
        game.ready(p)
    elif t == "again" and host and game.phase == "over":
        game.reset()


async def client(reader, writer):
    conn = Conn(reader, writer)
    try:
        head = (await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 10)).decode("latin1")
        path = head.split(" ", 2)[1].split("?")[0]
        key = re.search(r"^sec-websocket-key:\s*(\S+)", head, re.I | re.M)
        if path == "/ws" and key:
            accept = base64.b64encode(hashlib.sha1((key[1] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest())
            writer.write(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                         b"Sec-WebSocket-Accept: " + accept + b"\r\n\r\n")
            conns.add(conn)
            ips = lan_ips()
            conn.send({"t": "hello", "items": [ITEMS, {k: (name, text or ITEMS[k][1], ITEMS[k][2]) for k, (name, text) in anhquoc.ITEMS.items()}], "minis": [[[c.id, c.name] for c in pool] for pool in (MINIGAMES, CASTLE_GAMES)],
                       "medals": [[k, *v] for k, v in MEDALS.items()], "tags": {**hoso.TAGS, hoso.TITLES[-1][0]: None}, "songs": {kind: [quote(path) for path in songs(kind)] for kind in NHAC}, "tune": tune(),
                       "safe": SAFE if safe else None, "url": f"http://{ips[0]}:{PORT}", "wifi": f"http://{ips[1]}:{PORT}" if conn.home and ips[1:] else None})  # wifi: Radmin không có trên điện thoại nên điện thoại vào bằng mạng nhà
            conn.send(avatar_msg())
            game.dirty = True
            async for m in conn.messages():
                if isinstance(m, dict):
                    handle(conn, m)
        else:
            name, mime = FILES.get(path) or next((s[unquote(path)] for s in map(songs, NHAC) if unquote(path) in s), None) or (None, "text/plain")
            asked = dict(re.findall(r"^(if-none-match|accept-encoding):\s*(.*?)\r?$", head.lower(), re.M))
            tag, body, zipped = "", b"404", False
            if name:  # luồng riêng: nén file lớn không làm khựng ván đang chơi
                tag, body, zipped = await asyncio.to_thread(fetch, name, mime, asked.get("if-none-match", ""), "gzip" in asked.get("accept-encoding", ""))
            status = "404 Not Found" if not name else "304 Not Modified" if body is None else "200 OK"
            lines = [f"HTTP/1.1 {status}", f"Content-Type: {mime}; charset=utf-8", "Cache-Control: no-cache", "Vary: Accept-Encoding", "Connection: close"]
            lines += [f"ETag: {tag}"] * bool(tag) + ["Content-Encoding: gzip"] * zipped
            if body is not None:
                lines.append(f"Content-Length: {len(body)}")
            writer.write("\r\n".join(lines).encode() + b"\r\n\r\n" + (body or b""))
            await writer.drain()
    except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, TimeoutError, OSError, ValueError, IndexError):
        pass  # kết nối đứt hoặc gửi dữ liệu hỏng
    finally:
        conns.discard(conn)
        p = conn.player
        if p and p["conn"] is conn:
            p.update(on=False, conn=None, voice=None, input=[0.0, 0.0, False, False])
            if game.phase == "lobby" and p in game.players:
                game.players.remove(p)
                if all(q.get("bot") for q in game.players):  # không để máy ngồi một mình giữ phòng
                    game.players.clear()
            game.dirty = True
        writer.close()


async def loop():
    if os.name == "nt":  # đồng hồ mặc định của Windows nhảy từng 15,6 ms, chờ 33 ms thành 47 ms: phím bị trễ
        ctypes.windll.winmm.timeBeginPeriod(1)
    due = last = empty_since = time.monotonic()
    while True:
        due = max(due + 1 / 30, time.monotonic())  # canh theo lịch để thời gian tính toán không làm chậm nhịp
        await asyncio.sleep(due - time.monotonic())
        now = time.monotonic()
        game.tick(now, min(0.05, now - last), [tuple(p["input"]) for p in game.players])
        last = now
        for p in game.players:
            p["input"][2:] = False, False
        if any(p["on"] and not p.get("bot") for p in game.players):
            empty_since = now
        elif game.phase != "lobby" and now - empty_since > 120:
            game.reset()
        score()
        if not game.players:
            talk.clear()
        if game.dirty:
            game.dirty = False
            send_state()
        if game.phase in ("intro", "mini"):
            frame = game.snapshot()
            for c in list(conns):
                c.send({**frame, "own": game.peek(game.players.index(c.player) if c.player in game.players else -1)})


def lan_ips():
    """Địa chỉ để mời bạn bè: của Radmin VPN (luôn là 26.x.x.x) nếu đang bật, rồi của mạng nhà."""
    try:
        radmin = [ip for ip in socket.gethostbyname_ex(socket.gethostname())[2] if ip.startswith("26.")]
    except OSError:
        radmin = []
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))  # UDP: không gửi gói nào, chỉ hỏi card mạng
            home = [s.getsockname()[0]]
        except OSError:
            home = []
    return [*radmin[:1], *(ip for ip in home if ip not in radmin)] or ["localhost"]


async def main():
    global safe
    for folder in NHAC.values():
        folder.mkdir(parents=True, exist_ok=True)
    hoso.backup()
    server = await asyncio.start_server(client, "0.0.0.0", PORT)
    try:
        await asyncio.start_server(client, "0.0.0.0", SAFE, ssl=chungchi.context())
        safe = True
    except OSError as e:  # cổng bị chiếm hoặc không ghi được file khóa: vẫn chơi bình thường, chỉ thiếu micro cho máy khác
        print(f"Không mở được cổng https {SAFE} nên bạn bè chưa dùng được micro: {e}")
    print(f"Máy này:          http://localhost:{PORT}\nBạn bè cùng mạng: {' hoặc '.join(f'http://{ip}:{PORT}' for ip in lan_ips())}\nCtrl+C để tắt.", flush=True)
    async with server:
        await loop()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
