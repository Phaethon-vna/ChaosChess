"""Hồ sơ người chơi: tên và mật mã, ngoại hình, xúc xắc, danh hiệu, thành tích.
Nằm trong cơ sở dữ liệu SQLite ho-so.db trên máy chủ phòng (git bỏ qua). Mật mã và phiên đăng nhập chỉ lưu bản băm."""
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sqlite3
import time
from contextlib import closing
from pathlib import Path

from game import MEDALS

FILE = Path(os.environ.get("HOSO", Path(__file__).parent / "ho-so.db"))
WHERE = FILE.with_name("ho-so-sao-luu.txt")  # một dòng: thư mục chứa bản sao; không có thì để cạnh thư mục game
SPARE = Path(WHERE.read_text("utf-8-sig").strip()) if WHERE.exists() else FILE.parent.with_name(FILE.parent.name + "-sao-luu")
TICKET, ADMIN = FILE.with_name("ho-so-ve.txt"), "Phaethon"  # tên hồ sơ Admin; vé vào hồ sơ đó: bản băm và hạn dùng
KEEP = 7  # mỗi ngày một file, giữ chừng này ngày gần nhất
MAX, DEVICES = 200, 6  # số hồ sơ nhiều nhất; mỗi hồ sơ nhớ đăng nhập trên chừng này máy
WORD = 4, 64  # độ dài mật mã
TRIES, LOCK = 5, 60  # sai chừng này lần liền thì tên đó phải chờ chừng này giây
STATS = "games", "wins", "solo", "minis", "orders"  # số ván; thắng bạn bè; thắng máy; nhất mini game; mật lệnh đã xong
TITLES = [("Dân thường", "games", 0), ("Khách quen", "games", 5), ("Lão làng", "games", 25), ("Hiệp sĩ", "wins", 1), ("Bá tước", "wins", 5),
          ("Vua một cõi", "wins", 15), ("Khắc tinh của máy", "solo", 3), ("Trùm mini game", "minis", 25), ("Tai mắt hoàng gia", "orders", 10),
          ("Proxy huyền thoại", "admin", 1)]  # cái cuối chỉ của chủ máy, xem crown
TAGS = {"Tân Binh": 0, "Dân Chơi": 0, "Đại Gia": 0, "Cú Đêm": 0, "Vui Là Chính": 0, "Bạch Nguyệt Quang": 2, "Vạn Người Mê": 5, "Kẻ Được Chọn": 8, "Quý Tộc Cuối Cùng": 12,
        "Nhất Dạ Đế Vương": 18, "Độc Cô Cầu Bại": 25, "Huyền Thoại Sống": 40, "Chủ Tiệm Random Play": None}  # tag đeo cạnh tên và số danh hiệu cuối ván phải gom để mở, None là riêng chủ máy
BOO = {"eous": None, "shark": None, "gloom": 10, "eggman": 20, "lucky": 30, "maid": 40, "mafia": 50}  # hình Bangboo và số ván phải chơi để mở, None là riêng chủ máy và người khác không thấy trong hàng chọn; tên, tác giả trong boo.js
COVERS = {"rung": ("Rừng khởi đầu", "games", 3), "bien": ("Biển nắng", "games", 10), "may": ("Ba tầng mây", "games", 20), "tuyet": ("Đỉnh tuyết đêm", "wins", 3), "domdom": ("Lâu đài đom đóm", "orders", 10),
          "bao": ("Rồng giữa bão", "minis", 30), "dong": ("Mùa đông của rồng", "games", 50), "proxy": ("Đường dây Proxy", "admin", 1)}  # ảnh nền hồ sơ trong thư mục nen: tên, thành tích và mức phải đạt để mở; cái cuối là riêng chủ máy
BOO_AT = Path(__file__).parent / "bangboo"  # mô hình tải riêng, git bỏ qua; thiếu con nào thì con đó không hiện
MOTTO = 60  # độ dài câu châm ngôn
PHOTO = re.compile(r"data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}")
PHOTO_MAX = 30_000  # số ký tự; client đã thu ảnh còn 160 x 160
fails = {}


COLS = "name", "salt", "hash", "title", "admin", "motto", "photo", "look", "awards", "tag", "cover", *STATS  # tag: tên trong TAGS hoặc khóa trong MEDALS, rỗng thì hiện danh hiệu của khung
JSON = "look", "awards"  # awards: {khóa trong game.MEDALS: số lần đạt}
TABLES = """
CREATE TABLE IF NOT EXISTS players (
    key TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
    title INTEGER NOT NULL, admin INTEGER NOT NULL, motto TEXT NOT NULL, photo TEXT, look TEXT NOT NULL,
    games INTEGER NOT NULL, wins INTEGER NOT NULL, solo INTEGER NOT NULL, minis INTEGER NOT NULL, orders INTEGER NOT NULL,
    awards TEXT NOT NULL DEFAULT '{}', tag TEXT NOT NULL DEFAULT '', cover TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS devices (token TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(key));
"""
db = None


def load():
    """Mở cơ sở dữ liệu và đọc hết vào bộ nhớ: game hỏi hồ sơ liên tục nên chỉ đọc bảng một lần lúc bật máy chủ."""
    global db
    if db:
        db.close()
    if not FILE.exists():
        restore()
    db = sqlite3.connect(FILE)
    try:
        db.executescript(TABLES)
        cols = [row[1] for row in db.execute("PRAGMA table_info(players)")]
        for col, start in ("awards", "{}"), ("tag", ""), ("cover", ""):  # file tạo trước khi có tủ danh hiệu, tag và ảnh nền
            if col not in cols:
                db.execute(f"ALTER TABLE players ADD COLUMN {col} TEXT NOT NULL DEFAULT '{start}'")
        people = {key: {**dict(zip(COLS, row)), "tokens": []} for key, *row in db.execute(f"SELECT key, {', '.join(COLS)} FROM players")}
        for player, token in db.execute("SELECT player, token FROM devices ORDER BY rowid"):
            people[player]["tokens"].append(token)
    except sqlite3.OperationalError:  # đang bị chương trình khác khóa, hết chỗ: không phải file hỏng
        raise
    except sqlite3.DatabaseError:  # file hỏng: cất sang bên, không ghi đè lên thứ còn cứu được
        db.close()
        FILE.replace(FILE.with_suffix(f".hong-{int(time.time())}"))
        return load()
    for me in people.values():
        me.update({c: json.loads(me[c]) for c in JSON})
    return people


def restore():
    """Mất file chính thì lấy bản sao mới nhất còn đọc được. Muốn bắt đầu lại từ đầu thì phải xóa cả bản sao."""
    for old in sorted(SPARE.glob("ho-so-*.db"), reverse=True):
        try:
            with closing(sqlite3.connect(old)) as d:
                d.execute("SELECT count(*) FROM players")
                if d.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                    continue
            FILE.with_name(FILE.name + "-journal").unlink(missing_ok=True)  # nhật ký ghi dở của file đã mất, áp vào bản sao là hỏng
            shutil.copy(old, FILE)
            return print(f"Không đọc được {FILE.name}, đã khôi phục hồ sơ từ {old}", flush=True)
        except (sqlite3.Error, OSError):
            continue


def backup():
    """Chép cơ sở dữ liệu sang thư mục sao lưu, trong ngày thì đè bản của ngày đó. Lỗi thì chỉ báo, không làm hỏng ván."""
    if not book:  # sổ trống không được đè lên bản sao còn tốt
        return
    tmp = SPARE / "dang-chep.tmp"
    try:
        SPARE.mkdir(parents=True, exist_ok=True)
        tmp.unlink(missing_ok=True)
        with closing(sqlite3.connect(tmp)) as to:
            db.backup(to)
        os.replace(tmp, SPARE / f"ho-so-{time.strftime('%Y-%m-%d')}.db")
        for old in sorted(SPARE.glob("ho-so-*.db"))[:-KEEP]:
            old.unlink()
    except (sqlite3.Error, OSError) as e:
        print(f"Chưa sao lưu được hồ sơ: {e}", flush=True)


book = load()


def save(*keys):
    """Ghi các hồ sơ này xuống bảng, cùng một giao dịch: hoặc xong hết, hoặc như chưa có gì."""
    with db:
        for key in keys:
            me = book[key]
            db.execute(f"INSERT OR REPLACE INTO players (key, {', '.join(COLS)}) VALUES (?{', ?' * len(COLS)})", [key, *(json.dumps(me[c]) if c in JSON else me[c] for c in COLS)])
            db.execute("DELETE FROM devices WHERE player = ?", [key])
            db.executemany("INSERT INTO devices (token, player) VALUES (?, ?)", [(token, key) for token in me["tokens"]])


def digest(word, salt):  # shortcut: băm ngay trong vòng lặp game, khựng khoảng một khung hình; đông người đăng nhập thì đưa sang luồng khác
    return hashlib.scrypt(word.encode(), salt=bytes.fromhex(salt), n=2 ** 14, r=8, p=1).hex()


def seal(token):
    return hashlib.sha256(token.encode()).hexdigest()


def fresh(name, salt="", hash=""):
    key = name.casefold()
    book[key] = {"name": name, "salt": salt, "hash": hash, "tokens": [], "look": {}, "awards": {}, "tag": "", "cover": "", "title": 0, "admin": 0, "motto": "", "photo": None, **dict.fromkeys(STATS, 0)}
    save(key)
    backup()
    return key


def ticket():
    """Phát vé vào hồ sơ Admin, dùng một lần trong hai phút. Hồ sơ này không có mật mã nên vé là cách duy nhất."""
    token = secrets.token_hex(24)
    TICKET.write_text(f"{seal(token)} {time.time() + 120}", "utf8")
    return token


def use_ticket(token):
    """Trả về khóa hồ sơ Admin nếu vé đúng và còn hạn, chưa có hồ sơ thì tạo. Vé dùng xong là hủy."""
    try:
        mark, until = TICKET.read_text("utf8").split()
        if not isinstance(token, str) or len(token) > 100 or time.time() > float(until) or not hmac.compare_digest(seal(token), mark):
            return ""
        TICKET.unlink()
    except (OSError, ValueError):
        return ""
    key = next((k for k, me in book.items() if not me["hash"]), "")
    if not key and ADMIN.casefold() not in book:
        key = fresh(ADMIN)
        crown(key)
    return key


def sign_up(name, word):
    """Tạo hồ sơ. Trả về (khóa, lỗi), một trong hai là rỗng."""
    key = name.casefold()
    if not isinstance(word, str) or not WORD[0] <= len(word) <= WORD[1]:
        return "", f"Mật mã dài từ {WORD[0]} tới {WORD[1]} ký tự"
    if key in book:
        return "", "Tên này đã có hồ sơ, hãy đăng nhập"
    if len(book) >= MAX:
        return "", "Máy chủ đã đầy hồ sơ"
    salt = secrets.token_hex(16)
    return fresh(name, salt, digest(word, salt)), ""


def sign_in(name, word):
    key, now = name.casefold(), time.monotonic()
    if key not in book:
        return "", "Chưa có hồ sơ tên này, hãy đăng ký"
    count, until = fails.get(key, (0, 0))
    if now < until:
        return "", f"Sai nhiều lần quá, chờ {int(until - now) + 1} giây"
    me = book[key]
    if not me["hash"]:
        return "", "Hồ sơ này không vào bằng mật mã"
    if not isinstance(word, str) or len(word) > WORD[1] or not hmac.compare_digest(digest(word, me["salt"]), me["hash"]):
        count += 1
        fails[key] = (0, now + LOCK) if count >= TRIES else (count, 0)
        return "", "Sai mật mã"
    fails.pop(key, None)
    return key, ""


def remember(key):
    """Cấp mã nhớ đăng nhập cho một máy."""
    token = secrets.token_hex(24)
    book[key]["tokens"] = [*book[key]["tokens"], seal(token)][-DEVICES:]
    save(key)
    return token


def resume(token):
    s = seal(token) if isinstance(token, str) and len(token) < 100 else ""
    return next((key for key, me in book.items() if s in me["tokens"]), "")


def reset(name, word):
    """Quên mật mã: chủ phòng đặt lại, mọi máy đang nhớ đăng nhập phải nhập lại."""
    key = name.casefold()
    if key not in book or not WORD[0] <= len(word) <= WORD[1]:
        return False
    salt = secrets.token_hex(16)
    book[key].update(salt=salt, hash=digest(word, salt), tokens=[])
    save(key)
    return True


def forget(key, token):
    if isinstance(token, str) and len(token) < 100 and seal(token) in book[key]["tokens"]:
        book[key]["tokens"].remove(seal(token))
        save(key)


def dress(key, look):
    if book[key]["look"] != look:
        book[key]["look"] = look
        save(key)


def earned(key, k):
    if not book[key]["hash"]:  # hồ sơ Admin mở sẵn mọi danh hiệu và khung
        return True
    return book[key].get(TITLES[k][1], 0) >= TITLES[k][2]


def wear(key, k):
    """Chọn danh hiệu, chỉ nhận cái đã đạt."""
    if type(k) is int and 0 <= k < len(TITLES) and earned(key, k):
        book[key]["title"] = k
        save(key)


def crown(key):
    """Trao danh hiệu chủ máy cho một hồ sơ, hồ sơ đang giữ thì mất. Cả máy chủ chỉ có một."""
    for me in book.values():
        if me["admin"] and me["title"] == len(TITLES) - 1:
            me["title"] = 0
        me["admin"] = 0
    book[key].update(admin=1, title=len(TITLES) - 1)
    save(*book)


def claim(key):
    """Hồ sơ đầu tiên đăng nhập ngay trên máy chạy máy chủ là chủ máy."""
    if not any(me.get("admin") for me in book.values()):
        crown(key)


def has_boo(key, k):
    return earned(key, len(TITLES) - 1) if BOO[k] is None else not book[key]["hash"] or book[key].get("games", 0) >= BOO[k]


def boo(key, k):
    """Hình Bangboo người này được dùng, không thì None."""
    return k if key and isinstance(k, str) and k in BOO and has_boo(key, k) and (BOO_AT / f"{k}.glb").exists() else None


def has_tag(key, tag):
    awards, need = book[key]["awards"], TAGS.get(tag, 0)
    if tag not in TAGS:
        return tag in MEDALS and awards.get(tag, 0) > 0
    return earned(key, len(TITLES) - 1) if need is None else not book[key]["hash"] or sum(awards.values()) >= need


def set_tag(key, tag):
    """Đeo tag, đeo lại cái đang đeo là tháo. Chỉ nhận cái đã mở."""
    if isinstance(tag, str) and has_tag(key, tag):
        book[key]["tag"] = "" if tag == book[key]["tag"] else tag
        save(key)


def has_cover(key, k):
    _, stat, need = COVERS[k]
    return earned(key, len(TITLES) - 1) if stat == "admin" else not book[key]["hash"] or book[key][stat] >= need


def set_cover(key, k):
    """Chọn ảnh nền hồ sơ, chọn lại cái đang dùng là bỏ. Chỉ nhận cái đã mở."""
    if isinstance(k, str) and k in COVERS and has_cover(key, k):
        book[key]["cover"] = "" if k == book[key]["cover"] else k
        save(key)


def cover(key):
    k = book[key]["cover"]
    return k if k in COVERS and has_cover(key, k) else ""


def title(key):
    """Chữ hiện cạnh tên: tag đang đeo, không đeo thì danh hiệu của khung."""
    if key and (tag := book[key]["tag"]) and has_tag(key, tag):
        return MEDALS[tag][0] if tag in MEDALS else tag
    return TITLES[book[key]["title"]][0] if key else ""


def badge(key):
    """Phần đi theo người chơi vào ván: danh hiệu và khung đang đeo, có phải chủ máy không. Khách thì không có khung."""
    return {"title": title(key), "frame": book[key]["title"] if key else None, "boss": bool(key) and earned(key, len(TITLES) - 1)}


def set_photo(key, data):
    """Đổi ảnh đại diện, None là xóa. Trả về có nhận hay không."""
    if data is not None and not (isinstance(data, str) and len(data) <= PHOTO_MAX and PHOTO.fullmatch(data)):
        return False
    book[key]["photo"] = data
    save(key)
    return True


def set_motto(key, text):
    if isinstance(text, str):
        book[key]["motto"] = " ".join(text.encode("utf8", "ignore").decode().split())[:MOTTO]
        save(key)


def show(key):
    """Phần ai cũng xem được khi bấm vào ghế ở phòng chờ."""
    return {"motto": book[key].get("motto", ""), "stats": {k: book[key][k] for k in STATS}, "awards": book[key]["awards"], "cover": cover(key)}


def photo(key):
    return book[key].get("photo") if key else None


def add(key, awards=(), **more):
    """Cộng thành tích và danh hiệu cuối ván; trả về tên các khung và ảnh nền vừa mở."""
    had, seen = [earned(key, k) for k in range(len(TITLES))], [has_cover(key, k) for k in COVERS]
    for stat, n in more.items():
        book[key][stat] += n
    for k in awards:
        book[key]["awards"][k] = book[key]["awards"].get(k, 0) + 1
    save(key)
    return [TITLES[k][0] for k, old in enumerate(had) if not old and earned(key, k)] + [COVERS[k][0] for k, old in zip(COVERS, seen) if not old and has_cover(key, k)]


def card(key):
    """Phần gửi cho chính chủ, không kèm mật mã hay mã nhớ."""
    me = book[key]
    return {"name": me["name"], "look": me["look"], "photo": photo(key), "title": me["title"], "stats": {k: me[k] for k in STATS}, "awards": me["awards"],
            "tag": me["tag"], "called": title(key), "tags": [[tag, need, has_tag(key, tag)] for tag, need in TAGS.items() if need is not None or has_tag(key, tag)],
            "cover": cover(key), "covers": [[k, name, stat, need, has_cover(key, k)] for k, (name, stat, need) in COVERS.items() if stat != "admin" or has_cover(key, k)],
            "titles": [[name, stat, need, earned(key, k)] for k, (name, stat, need) in enumerate(TITLES) if stat != "admin" or earned(key, k)],
            "boos": [[k, need, has_boo(key, k)] for k, need in BOO.items() if (need is not None or has_boo(key, k)) and (BOO_AT / f"{k}.glb").exists()]}


if __name__ == "__main__":  # tắt máy chủ trước, vì máy chủ đang chạy giữ bản riêng trong bộ nhớ
    import getpass
    who = input("Tên hồ sơ: ").strip()
    word = getpass.getpass("Mật mã mới (gõ không hiện chữ), bỏ trống nếu muốn trao khung chủ máy cho hồ sơ này: ")
    if not word and who.casefold() in book:
        crown(who.casefold())
        print("Đã trao khung chủ máy.")
    else:
        print("Xong." if reset(who, word) else f"Không được: chưa có hồ sơ tên này, hoặc mật mã không dài {WORD[0]}-{WORD[1]} ký tự.")
