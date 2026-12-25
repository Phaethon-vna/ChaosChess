"""Hồ sơ người chơi: tên và mật mã, ngoại hình, xúc xắc, danh hiệu, thành tích.
Nằm trong ho-so.json trên máy chủ phòng (git bỏ qua). Mật mã và phiên đăng nhập chỉ lưu bản băm."""
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from pathlib import Path

FILE = Path(os.environ.get("HOSO", Path(__file__).parent / "ho-so.json"))
MAX, DEVICES = 200, 6  # số hồ sơ nhiều nhất; mỗi hồ sơ nhớ đăng nhập trên chừng này máy
WORD = 4, 64  # độ dài mật mã
TRIES, LOCK = 5, 60  # sai chừng này lần liền thì tên đó phải chờ chừng này giây
STATS = "games", "wins", "solo", "minis", "orders"  # số ván; thắng bạn bè; thắng máy; nhất mini game; mật lệnh đã xong
TITLES = [("Dân thường", "games", 0), ("Khách quen", "games", 5), ("Lão làng", "games", 25), ("Hiệp sĩ", "wins", 1), ("Bá tước", "wins", 5),
          ("Vua một cõi", "wins", 15), ("Khắc tinh của máy", "solo", 3), ("Trùm mini game", "minis", 25), ("Tai mắt hoàng gia", "orders", 10),
          ("Proxy huyền thoại", "admin", 1)]  # cái cuối chỉ của chủ máy, xem crown
BOO = {"eous": None, "gloom": 10, "eggman": 20, "lucky": 30, "maid": 40, "mafia": 50}  # hình Bangboo và số ván phải chơi để mở, None là riêng chủ máy và người khác không thấy trong hàng chọn; tên, tác giả trong boo.js
BOO_AT = Path(__file__).parent / "bangboo"  # mô hình tải riêng, git bỏ qua; thiếu con nào thì con đó không hiện
MOTTO = 60  # độ dài câu châm ngôn
PHOTO = re.compile(r"data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}")
PHOTO_MAX = 30_000  # số ký tự; client đã thu ảnh còn 160 x 160
fails = {}


def load():
    try:
        return json.loads(FILE.read_text("utf8"))
    except FileNotFoundError:
        return {}
    except ValueError:  # file hỏng: cất sang bên, không ghi đè lên thứ còn cứu được
        FILE.replace(FILE.with_suffix(f".hong-{int(time.time())}"))
        return {}


book = load()


def save():
    tmp = FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(book, indent=1), "utf8")
    os.replace(tmp, FILE)


def digest(word, salt):  # shortcut: băm ngay trong vòng lặp game, khựng khoảng một khung hình; đông người đăng nhập thì đưa sang luồng khác
    return hashlib.scrypt(word.encode(), salt=bytes.fromhex(salt), n=2 ** 14, r=8, p=1).hex()


def seal(token):
    return hashlib.sha256(token.encode()).hexdigest()


def fresh(name, salt="", hash="", **more):
    key = name.casefold()
    book[key] = {"name": name, "salt": salt, "hash": hash, "tokens": [], "look": {}, "title": 0, **dict.fromkeys(STATS, 0), **more}
    save()
    return key


def sign_google(sub, name):
    """Hồ sơ của một tài khoản Google, chưa có thì tạo; chỉ lưu bản băm của mã số tài khoản. Tên đã có chủ thì thêm số."""
    mark = seal(f"google:{sub}")
    key = next((k for k, me in book.items() if me.get("google") == mark), "")
    if key:
        return key, ""
    if len(book) >= MAX:
        return "", "Máy chủ đã đầy hồ sơ"
    free, n = name, 1
    while free.casefold() in book:
        n += 1
        free = f"{name[:13 - len(str(n))]} {n}"
    return fresh(free, google=mark), ""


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
        return "", "Chưa có hồ sơ tên này, bấm Tạo hồ sơ"
    count, until = fails.get(key, (0, 0))
    if now < until:
        return "", f"Sai nhiều lần quá, chờ {int(until - now) + 1} giây"
    me = book[key]
    if not me["hash"]:
        return "", "Hồ sơ này đăng nhập bằng Google"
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
    save()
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
    save()
    return True


def forget(key, token):
    if isinstance(token, str) and len(token) < 100 and seal(token) in book[key]["tokens"]:
        book[key]["tokens"].remove(seal(token))
        save()


def dress(key, look):
    if book[key]["look"] != look:
        book[key]["look"] = look
        save()


def earned(key, k):
    return book[key].get(TITLES[k][1], 0) >= TITLES[k][2]


def wear(key, k):
    """Chọn danh hiệu, chỉ nhận cái đã đạt."""
    if type(k) is int and 0 <= k < len(TITLES) and earned(key, k):
        book[key]["title"] = k
        save()


def crown(key):
    """Trao danh hiệu chủ máy cho một hồ sơ, hồ sơ đang giữ thì mất. Cả máy chủ chỉ có một."""
    for me in book.values():
        if me.pop("admin", 0) and me["title"] == len(TITLES) - 1:
            me["title"] = 0
    book[key].update(admin=1, title=len(TITLES) - 1)
    save()


def claim(key):
    """Hồ sơ đầu tiên đăng nhập ngay trên máy chạy máy chủ là chủ máy."""
    if not any(me.get("admin") for me in book.values()):
        crown(key)


def has_boo(key, k):
    return earned(key, len(TITLES) - 1) if BOO[k] is None else book[key].get("games", 0) >= BOO[k]


def boo(key, k):
    """Hình Bangboo người này được dùng, không thì None."""
    return k if key and isinstance(k, str) and k in BOO and has_boo(key, k) and (BOO_AT / f"{k}.glb").exists() else None


def title(key):
    return TITLES[book[key]["title"]][0] if key else ""


def badge(key):
    """Phần cả bàn thấy: danh hiệu và khung đang đeo. Khách thì không có khung."""
    return {"title": title(key), "frame": book[key]["title"] if key else None}


def set_photo(key, data):
    """Đổi ảnh đại diện, None là xóa. Trả về có nhận hay không."""
    if data is not None and not (isinstance(data, str) and len(data) <= PHOTO_MAX and PHOTO.fullmatch(data)):
        return False
    book[key]["photo"] = data
    save()
    return True


def set_motto(key, text):
    if isinstance(text, str):
        book[key]["motto"] = " ".join(text.encode("utf8", "ignore").decode().split())[:MOTTO]
        save()


def show(key):
    """Phần ai cũng xem được khi bấm vào ghế ở phòng chờ."""
    return {"motto": book[key].get("motto", ""), "stats": {k: book[key][k] for k in STATS}}


def photo(key):
    return book[key].get("photo") if key else None


def add(key, **more):
    """Cộng thành tích sau một ván; trả về tên các danh hiệu vừa đạt."""
    had = [earned(key, k) for k in range(len(TITLES))]
    for stat, n in more.items():
        book[key][stat] += n
    save()
    return [TITLES[k][0] for k, old in enumerate(had) if not old and earned(key, k)]


def card(key):
    """Phần gửi cho chính chủ, không kèm mật mã hay mã nhớ."""
    me = book[key]
    return {"name": me["name"], "look": me["look"], "photo": photo(key), "title": me["title"], "stats": {k: me[k] for k in STATS},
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
