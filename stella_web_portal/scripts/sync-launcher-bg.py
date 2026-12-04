#!/usr/bin/env python3
"""
Sync the hero cover with the official Stella Sora EN launcher background.

Browsers cannot read Yostar's launcher API (no CORS headers), so this runs at
build time (CI every 6 hours, see .github/workflows/deploy-pages.yml):

  1. GET https://api-launcher-en.yo-star.com/api/launcher/base/config, signed the
     same way as the official launcher (see launcher_v2/core/bg_sync.py).
  2. If `launcher_background_img_crc64` changed, download the image from the
     Yostar CDN and save it as public/assets/art/launcher-bg.webp.
  3. Write public/data/launcher-bg.json with the source URL, crc64 and size.

Any failure keeps the previous files and exits 0, so the build never breaks;
the web falls back to the bundled hero art when launcher-bg.webp is missing.
Usage: python scripts/sync-launcher-bg.py [--force]
"""
from __future__ import annotations

import hashlib
import io
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

WEB_ROOT = Path(__file__).resolve().parent.parent
OUT_IMAGE = WEB_ROOT / "public" / "assets" / "art" / "launcher-bg.webp"
OUT_META = WEB_ROOT / "public" / "data" / "launcher-bg.json"

CONFIG_URL = "https://api-launcher-en.yo-star.com/api/launcher/base/config"
AUTH_SALT = "DE7108E9B2842FD460F4777702727869"
LAUNCHER_VERSION = "1.6.0"
# the CDN answers 403 to urllib's default agent
USER_AGENT = "Mozilla/5.0 (StellaSora-VietHoa-Web-Portal)"
ALLOWED_HOST_SUFFIXES = ("yo-star.com", "stellasora.global")
MAX_BYTES = 25 * 1024 * 1024
MAX_WIDTH = 2048


def auth_header() -> str:
    head = {"game_tag": "StellaSora_EN", "time": int(time.time()), "version": LAUNCHER_VERSION}
    head_json = json.dumps(head, separators=(",", ":"), ensure_ascii=False)
    sign = hashlib.md5(f"{head_json}{AUTH_SALT}".encode("utf-8")).hexdigest()
    return json.dumps({"head": head, "sign": sign}, separators=(",", ":"), ensure_ascii=False)


def fetch(url: str, headers: dict[str, str], limit: int) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **headers})
    with urllib.request.urlopen(req, timeout=30) as res:
        data = res.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f"response larger than {limit} bytes")
    return data


def host_allowed(url: str) -> bool:
    parts = urllib.parse.urlsplit(url)
    host = (parts.hostname or "").lower()
    return parts.scheme == "https" and any(host == s or host.endswith("." + s) for s in ALLOWED_HOST_SUFFIXES)


def read_meta() -> dict:
    try:
        return json.loads(OUT_META.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main() -> int:
    force = "--force" in sys.argv
    config = json.loads(
        fetch(CONFIG_URL, {"Authorization": auth_header(), "Content-Type": "application/json;charset=UTF-8"}, 1024 * 1024)
    )
    if config.get("code") != 200:
        raise ValueError(f"launcher config returned code {config.get('code')}: {config.get('msg')}")
    data = config.get("data") or {}
    url = str(data.get("launcher_background_img") or "").strip()
    crc64 = str(data.get("launcher_background_img_crc64") or "").strip()
    if not url or not host_allowed(url):
        raise ValueError(f"unexpected background URL: {url!r}")

    current = read_meta()
    if not force and OUT_IMAGE.exists() and current.get("crc64") == crc64 and current.get("sourceUrl") == url:
        print(f"[launcher-bg] unchanged ({crc64})")
        return 0

    raw = fetch(url, {"Accept": "image/*"}, MAX_BYTES)
    with Image.open(io.BytesIO(raw)) as img:
        img.load()
        img = img.convert("RGB")
        if img.width < 800 or img.height < 450:
            raise ValueError(f"background too small: {img.width}x{img.height}")
        if img.width > MAX_WIDTH:
            img = img.resize((MAX_WIDTH, round(img.height * MAX_WIDTH / img.width)), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=84, method=6)
        width, height = img.size

    OUT_IMAGE.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT_IMAGE.with_suffix(".tmp")
    tmp.write_bytes(buf.getvalue())
    tmp.replace(OUT_IMAGE)

    meta = {
        "src": "./assets/art/launcher-bg.webp",
        "sourceUrl": url,
        "crc64": crc64,
        "width": width,
        "height": height,
        "bytes": len(buf.getvalue()),
        "syncedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    OUT_META.parent.mkdir(parents=True, exist_ok=True)
    OUT_META.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[launcher-bg] updated {crc64} -> {OUT_IMAGE.name} {width}x{height}, {len(buf.getvalue()) // 1024} KB")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # noqa: BLE001 - never break the build over the cover
        print(f"[launcher-bg] kept previous cover: {exc}", file=sys.stderr)
        sys.exit(0)
