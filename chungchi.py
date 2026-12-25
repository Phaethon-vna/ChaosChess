"""Tự tạo chứng chỉ HTTPS cho phòng: trình duyệt chỉ cho dùng micro ở trang https hoặc localhost.
Chứng chỉ tự ký nên trình duyệt sẽ cảnh báo ở lần đầu; đường truyền vẫn được mã hóa. Chỉ dùng thư viện chuẩn, thay cho openssl mà máy Windows thường không có."""
import base64
import hashlib
import os
import secrets
import ssl
from datetime import datetime, timedelta, timezone
from pathlib import Path

FILE = Path(__file__).parent / "https.pem"  # khóa riêng và chứng chỉ; git bỏ qua và máy chủ không bao giờ gửi file này
# đường cong P-256
P = 2**256 - 2**224 + 2**192 + 2**96 - 1
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
G = 0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296, 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5


def add(a, b):
    if not a or not b:
        return a or b
    if a[0] == b[0] and (a[1] + b[1]) % P == 0:
        return None
    k = (3 * a[0] * a[0] - 3) * pow(2 * a[1], -1, P) if a == b else (b[1] - a[1]) * pow(b[0] - a[0], -1, P)
    x = (k * k - a[0] - b[0]) % P
    return x, (k * (a[0] - x) - a[1]) % P


def times(k, a=G):
    out = None
    while k:
        if k & 1:
            out = add(out, a)
        a, k = add(a, a), k >> 1
    return out


def der(tag, *parts):
    body = b"".join(parts)
    n = len(body)
    size = bytes([n]) if n < 128 else bytes([0x80 | (n.bit_length() + 7) // 8]) + n.to_bytes((n.bit_length() + 7) // 8)
    return bytes([tag]) + size + body


def whole(n):
    return der(2, n.to_bytes(n.bit_length() // 8 + 1))


def oid(text):
    a, b, *rest = map(int, text.split("."))
    out = bytes([40 * a + b])
    for n in rest:
        part = [n & 127]
        while n := n >> 7:
            part.append(n & 127 | 128)
        out += bytes(reversed(part))
    return der(6, out)


def pem(name, data):
    text = base64.encodebytes(data).decode().replace("\n", "")
    return f"-----BEGIN {name}-----\n" + "\n".join(text[i:i + 64] for i in range(0, len(text), 64)) + f"\n-----END {name}-----\n"


def make():
    key = secrets.randbelow(N - 1) + 1
    x, y = times(key)
    point = der(3, b"\0\4" + x.to_bytes(32) + y.to_bytes(32))
    curve, how = oid("1.2.840.10045.3.1.7"), der(0x30, oid("1.2.840.10045.4.3.2"))  # ecdsa-with-SHA256
    name = der(0x30, der(0x31, der(0x30, oid("2.5.4.3"), der(12, b"Chaos Chess"))))
    now = datetime.now(timezone.utc)
    dates = der(0x30, *(der(0x18, d.strftime("%Y%m%d%H%M%SZ").encode()) for d in (now - timedelta(days=1), now + timedelta(days=3650))))
    names = der(0x30, oid("2.5.29.17"), der(4, der(0x30, der(0x82, b"localhost"))))
    body = der(0x30, der(0xA0, whole(2)), whole(secrets.randbits(120)), how, name, dates, name, der(0x30, der(0x30, oid("1.2.840.10045.2.1"), curve), point), der(0xA3, der(0x30, names)))
    r = s = 0
    while not r or not s:
        k = secrets.randbelow(N - 1) + 1
        r = times(k)[0] % N
        s = pow(k, -1, N) * (int.from_bytes(hashlib.sha256(body).digest()) + r * key) % N
    cert = der(0x30, body, how, der(3, b"\0", der(0x30, whole(r), whole(s))))
    return pem("EC PRIVATE KEY", der(0x30, whole(1), der(4, key.to_bytes(32)), der(0xA0, curve), der(0xA1, point))) + pem("CERTIFICATE", cert)


def context(file=FILE):
    """Bộ mã hóa cho máy chủ HTTPS; lần đầu thì tạo khóa mới, các lần sau dùng lại để bạn bè khỏi phải bấm qua cảnh báo lần nữa."""
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    for fresh in (False, True):
        if fresh or not file.exists():
            with open(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="ascii") as f:
                f.write(make())
        try:
            tls.load_cert_chain(file)
            return tls
        except (ssl.SSLError, OSError):
            if fresh:
                raise
