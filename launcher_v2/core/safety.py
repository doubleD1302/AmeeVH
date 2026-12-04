"""Strict destination/manifest contracts shared by install, restore and download."""
from __future__ import annotations

import hashlib
import json
import os
import re
import stat
import time
import uuid
from pathlib import Path, PureWindowsPath


class InstallerError(Exception):
    def __init__(self, message, code="INSTALL_ERR"):
        super().__init__(message)
        self.code = code


def sha256_file(p):
    h = hashlib.sha256()
    with Path(p).open("rb") as f:
        for b in iter(lambda: f.read(1024 * 1024), b""):
            h.update(b)
    return h.hexdigest()


def _clear_hidden_or_readonly_json(path: Path):
    """Best-effort clear hidden/readonly attributes on an existing JSON metadata file."""
    if not path.exists() or path.suffix.lower() != ".json":
        return
    try:
        os.chmod(path, stat.S_IREAD | stat.S_IWRITE)
    except OSError:
        pass
    if os.name == "nt":
        try:
            import ctypes
            from ctypes import wintypes

            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel32.SetFileAttributesW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD]
            kernel32.SetFileAttributesW.restype = wintypes.BOOL
            kernel32.SetFileAttributesW(str(path), 0x80)  # FILE_ATTRIBUTE_NORMAL
        except Exception:
            pass


def atomic_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    t = path.with_name("." + path.name + "." + uuid.uuid4().hex + ".tmp")
    try:
        with t.open("x", encoding="utf8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
        for attempt in range(3):
            try:
                os.replace(t, path)
                break
            except OSError as exc:
                winerror = getattr(exc, "winerror", None)
                if winerror == 5 and path.exists():
                    _clear_hidden_or_readonly_json(path)
                if winerror in (5, 32, 33) and attempt < 2:
                    time.sleep((0.05, 0.15)[attempt])
                    continue
                raise
    finally:
        t.unlink(missing_ok=True)


def relative_name(name):
    if not isinstance(name, str) or not name or name != name.strip() or chr(0) in name:
        raise InstallerError("Đường dẫn trống hoặc không hợp lệ.", "PATH_TRAVERSAL")
    s = name.replace(chr(92), "/")
    if (
        PureWindowsPath(s).is_absolute()
        or ":" in s
        or s.startswith("/")
        or any(x in ("", "..", ".") or x.rstrip(" .") != x for x in s.split("/"))
    ):
        raise InstallerError("Đường dẫn vượt phạm vi: " + name, "PATH_TRAVERSAL")
    if any(re.match(r"(?i)^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)", x) for x in s.split("/")):
        raise InstallerError("Tên tệp Windows không hợp lệ.", "PATH_TRAVERSAL")
    return s


def _is_allowed_destination(rel: str) -> bool:
    return (
        rel in ("Persistent_Store/Scripts/lua.arcx", "Persistent_Store/Tables/data.arcx")
        or bool(re.fullmatch(r"Persistent_Store/AssetBundles/[A-Za-z0-9_.-]+[.]en[.]unity3d", rel))
        or bool(re.fullmatch(r'Persistent_Store/Videos/[^/<>:"|?*]+[.]srt', rel))
    )


def _is_allowed_official_restore_destination(rel: str) -> bool:
    """Allow-list for MD5-verified publisher files during OfficialRestoreEngine.

    Strictly narrower than arbitrary Persistent_Store writes, while allowing full recovery of
    all publisher resource types (AssetBundles, SoundBanks, Tables, Scripts/hotfix.arch/Hotfix.dll,
    and Videos) that can be half-patched, corrupted, or left behind by an aborted BinDiffPatch.
    """
    return (
        _is_allowed_destination(rel)
        or rel in ("Persistent_Store/Scripts/hotfix.arch", "Persistent_Store/Scripts/Hotfix.dll")
        or bool(re.fullmatch(r"Persistent_Store/AssetBundles/[A-Za-z0-9_. -]+[.]unity3d", rel))
        or bool(re.fullmatch(r'Persistent_Store/Videos/[^/<>:"|?*]+[.](mp4|config)', rel))
        or bool(re.fullmatch(r"Persistent_Store/SoundBanks/[A-Za-z0-9_. -]+[.](bnk|wem)", rel))
        or bool(
            re.fullmatch(
                r"Persistent_Store/SoundBanks/(Media|Chinese|English|Japanese)/[A-Za-z0-9_. -]+[.](bnk|wem)",
                rel,
            )
        )
    )


def safe_official_path(root, name) -> Path:
    dest = safe_path(root, name, destination=False)
    rel = relative_name(name)
    if not _is_allowed_official_restore_destination(rel):
        raise InstallerError("Tệp nằm ngoài danh sách tài nguyên khôi phục gốc được phép: " + rel, "PATH_NOT_ALLOWED")
    return dest


def safe_path(root, name, destination=False):
    rel = relative_name(name)
    root = Path(root).resolve()
    dest = root / rel
    cursor = dest
    while cursor != root:
        if cursor.is_symlink() or (hasattr(cursor, "is_junction") and cursor.is_junction()):
            raise InstallerError("Không cho phép liên kết/junction trong đường dẫn.", "PATH_ESCAPE")
        # Python 3.10 Windows: FILE_ATTRIBUTE_REPARSE_POINT also identifies junctions.
        try:
            if cursor.lstat().st_file_attributes & 0x400:
                raise InstallerError("Đường dẫn chứa reparse point.", "PATH_ESCAPE")
        except (FileNotFoundError, NotADirectoryError, AttributeError):
            pass
        cursor = cursor.parent
    try:
        dest.resolve().relative_to(root)
    except ValueError:
        raise InstallerError("Đường dẫn vượt thư mục đã chọn.", "PATH_ESCAPE")
    if destination and not _is_allowed_destination(rel):
        raise InstallerError("Tệp nằm ngoài danh sách tài nguyên được phép: " + rel, "PATH_NOT_ALLOWED")
    return dest


def normalize_manifest(raw):
    if not isinstance(raw, dict):
        raise InstallerError("Manifest phải là JSON object.", "MANIFEST_INVALID")
    m = dict(raw)
    version = m.get("version") or m.get("release_tag")
    if not isinstance(version, str) or not version:
        raise InstallerError("Manifest thiếu phiên bản bản dịch.", "MANIFEST_INVALID")
    game = m.get("client_game_version")
    res = m.get("resource_version")
    if not isinstance(game, str) or not game or isinstance(res, bool) or not isinstance(res, (str, int)) or not str(res):
        raise InstallerError("Manifest thiếu phiên bản game hoặc resource", "VERSION_MISSING")
    mapping = m.get("files")
    if mapping is None:
        bundles = m.get("bundles")
        if bundles is None:
            bundles = {}
        elif not isinstance(bundles, dict):
            raise InstallerError("Manifest không hợp lệ: trường 'bundles' phải là object", "MANIFEST_INVALID")
        lua_arcx = m.get("lua_arcx")
        if lua_arcx is not None and not isinstance(lua_arcx, dict):
            raise InstallerError("Manifest không hợp lệ: trường 'lua_arcx' phải là object", "MANIFEST_INVALID")
        data_arcx = m.get("data_arcx")
        if data_arcx is not None and not isinstance(data_arcx, dict):
            raise InstallerError("Manifest không hợp lệ: trường 'data_arcx' phải là object", "MANIFEST_INVALID")
        mapping = {
            f"Persistent_Store/AssetBundles/{n}": {
                "source": f"AssetBundles/{n}",
                "sha256": v.get("patched_sha256") or v.get("sha256"),
                "size": v.get("size_bytes") if v.get("size_bytes") is not None else v.get("size"),
            }
            for n, v in bundles.items()
            if isinstance(v, dict)
        }
        if isinstance(lua_arcx, dict):
            l = lua_arcx
            mapping["Persistent_Store/Scripts/lua.arcx"] = {
                "source": l.get("filename", "lua_patched_vi.arcx"),
                "sha256": l.get("sha256"),
                "size": l.get("size_bytes") if l.get("size_bytes") is not None else l.get("size"),
            }
        if isinstance(data_arcx, dict):
            d = data_arcx
            mapping["Persistent_Store/Tables/data.arcx"] = {
                "source": d.get("filename", "data_patched_vi.arcx"),
                "sha256": d.get("sha256"),
                "size": d.get("size_bytes") if d.get("size_bytes") is not None else d.get("size"),
            }
        if not mapping:
            raise InstallerError("Manifest không khai báo tệp được xác minh.", "EMPTY_MANIFEST")
    if not isinstance(mapping, dict) or not mapping:
        raise InstallerError("Danh sách tệp rỗng/không hợp lệ.", "EMPTY_MANIFEST")
    result = {}
    seen = set()
    for dest, meta in mapping.items():
        rel = relative_name(dest)
        if rel.casefold() in seen:
            raise InstallerError("Manifest trùng đường dẫn khác hoa/thường.", "MANIFEST_INVALID")
        seen.add(rel.casefold())
        if not _is_allowed_destination(rel):
            raise InstallerError("Tệp nằm ngoài danh sách tài nguyên được phép: " + rel, "PATH_NOT_ALLOWED")
        if not isinstance(meta, dict):
            raise InstallerError("Metadata tệp không hợp lệ.", "MANIFEST_INVALID")
        digest = meta.get("sha256")
        size = meta.get("size")
        if (
            not isinstance(digest, str)
            or not re.fullmatch("[0-9a-fA-F]{64}", digest)
            or not isinstance(size, int)
            or isinstance(size, bool)
            or size < 0
        ):
            raise InstallerError("Mỗi tệp phải có SHA256 và kích thước hợp lệ: " + rel, "MANIFEST_INVALID")
        src = relative_name(meta.get("source", rel))
        result[rel] = {"source": src, "sha256": digest.lower(), "size": size}
    if "translation_variant" in m:
        m["translation_variant"] = (
            "h2so4" if str(m.get("translation_variant") or "").strip().lower() == "h2so4" else "default"
        )
    return {**m, "version": version, "client_game_version": game, "resource_version": str(res), "files": result}


def manifest_sha256(manifest: dict) -> str:
    """Canonical SHA256 of normalized manifest excluding transient staging source_metadata."""
    m = normalize_manifest(manifest)
    clean = {k: v for k, v in m.items() if k != "source_metadata"}
    return hashlib.sha256(json.dumps(clean, sort_keys=True).encode("utf-8")).hexdigest()
