"""Đăng nhập bằng Google theo kiểu nhập mã (OAuth cho thiết bị): kiểu thường đòi https và tên miền, còn phòng này mở bằng địa chỉ IP.
Cần google-dang-nhap.json (file JSON tải từ Google Cloud, loại "TVs and Limited Input devices"); thiếu file thì nút Google không hiện."""
import asyncio
import json
import os
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

FILE = Path(os.environ.get("GOOGLE_FILE") or Path(__file__).parent / "google-dang-nhap.json")
CODE, TOKEN, WHO = "https://oauth2.googleapis.com/device/code", "https://oauth2.googleapis.com/token", "https://openidconnect.googleapis.com/v1/userinfo"


class Refused(Exception):
    """Lý do để hiện cho người chơi."""


def keys():
    try:
        d = json.loads(FILE.read_text("utf-8-sig"))
        d = d.get("installed") or d.get("web") or d
        return d["client_id"], d["client_secret"]
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None


def call(url, token="", **form):
    """Gọi Google. Lỗi có JSON (chưa bấm đồng ý, mã hết hạn) thì trả về như thường."""
    req = Request(url, urlencode(form).encode() if form else None, {"Authorization": f"Bearer {token}"} if token else {})
    try:
        with urlopen(req, timeout=10) as r:
            return json.load(r)
    except HTTPError as e:
        return json.load(e)


async def ask(alive, show):
    """Xin mã, đưa cho show(mã, trang, số giây), chờ người chơi đồng ý. Trả về (mã số tài khoản, tên). Không giữ lại token nào của Google."""
    ids = keys()
    if not ids:
        raise Refused("Máy chủ này chưa bật đăng nhập Google")
    try:
        d = await asyncio.to_thread(call, CODE, client_id=ids[0], scope="openid profile")
        if "device_code" not in d:
            raise Refused(f"Google từ chối: {d.get('error', 'không rõ')}")
        show(d["user_code"], d["verification_url"], d["expires_in"])
        gap, until = d.get("interval", 5), time.monotonic() + d["expires_in"]
        while alive() and time.monotonic() < until:
            await asyncio.sleep(gap)
            r = await asyncio.to_thread(call, TOKEN, client_id=ids[0], client_secret=ids[1], device_code=d["device_code"], grant_type="urn:ietf:params:oauth:grant-type:device_code")
            if "access_token" in r:
                who = await asyncio.to_thread(call, WHO, r["access_token"])
                return str(who["sub"]), str(who.get("given_name") or who.get("name") or "")
            if r.get("error") == "slow_down":
                gap += 5
            elif r.get("error") != "authorization_pending":
                raise Refused("Bạn đã từ chối trên trang Google" if r.get("error") == "access_denied" else f"Google từ chối: {r.get('error', 'không rõ')}")
    except (OSError, ValueError, KeyError):
        raise Refused("Không gọi được Google, thử lại sau") from None
    raise Refused("Mã đã hết hạn, bấm lại để lấy mã mới")
