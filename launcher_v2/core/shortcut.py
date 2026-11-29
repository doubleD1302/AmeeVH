"""Unicode-safe Windows .lnk shortcut creation, persistent icon sync & Desktop status checks."""
from __future__ import annotations

import base64
import ctypes
import hashlib
import html
import os
import re
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path
from typing import Any, Optional

if os.name == "nt":
    from ctypes import wintypes
else:  # pragma: no cover - non-Windows import guard
    wintypes = None  # type: ignore[assignment]

try:
    import winreg
except ImportError:
    winreg = None  # type: ignore[assignment]

PRIMARY_GUARD_SHORTCUT_NAME = "Chơi Stella VH"
LEGACY_SHORTCUT_NAMES: tuple[str, ...] = ("Stella Sora Việt Hóa",)


def get_desktop_path() -> Path:
    """Returns the true Windows Desktop directory, resolving OneDrive/localized folders."""
    if os.name == "nt":
        if winreg is not None:
            try:
                with winreg.OpenKey(
                    winreg.HKEY_CURRENT_USER,
                    r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders",
                ) as key:
                    val, _ = winreg.QueryValueEx(key, "Desktop")
                    p = Path(os.path.expandvars(val))
                    if p.is_dir():
                        return p
            except Exception:
                pass
        user_profile = os.environ.get("USERPROFILE")
        if user_profile:
            p = Path(user_profile) / "Desktop"
            if p.is_dir():
                return p
    return Path.home() / "Desktop"


def _default_icon_cache_dir() -> Path:
    base = Path(os.environ.get("LOCALAPPDATA") or os.environ.get("APPDATA") or Path.home())
    return base / "StellaSora_VietHoa_Launcher"


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _notify_shell_icon_refresh() -> None:
    """Tell Windows Explorer to refresh cached desktop shortcut icons cleanly."""
    if os.name != "nt":
        return
    try:
        import ctypes

        SHCNE_ASSOCCHANGED = 0x08000000
        SHCNF_IDLIST = 0x0000
        ctypes.windll.shell32.SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None)
    except Exception:
        pass


def ensure_persistent_shortcut_icon(
    *,
    resource_dir: Optional[Path] = None,
    icon_cache_dir: Optional[Path] = None,
) -> Optional[Path]:
    """Copy bundled `shortcut_vh_icon.ico` into a persistent non-temp path for Windows `.lnk` shortcuts.

    PyInstaller `--onefile` extracts `sys._MEIPASS` to a temporary directory deleted on exit,
    so `.lnk` IconLocation MUST point to a persistent location under app_data_dir/icons/.
    """
    candidates: list[Path] = []
    if resource_dir is not None:
        candidates.append(Path(resource_dir) / "branding" / "shortcut_vh_icon.ico")
    default_res = Path(__file__).resolve().parents[1] / "resources" / "branding" / "shortcut_vh_icon.ico"
    if default_res not in candidates:
        candidates.append(default_res)

    src_ico: Optional[Path] = next((p for p in candidates if p.is_file()), None)
    if src_ico is None:
        return None

    base_dir = Path(icon_cache_dir) if icon_cache_dir is not None else _default_icon_cache_dir()
    dst_dir = base_dir / "icons"
    dst_ico = dst_dir / "shortcut_vh_icon.ico"
    try:
        dst_dir.mkdir(parents=True, exist_ok=True)
        need_copy = not dst_ico.is_file()
        if not need_copy:
            need_copy = _file_sha256(src_ico) != _file_sha256(dst_ico)
        if need_copy:
            tmp_dst = dst_dir / f".shortcut_vh_icon.{os.getpid()}.tmp"
            shutil.copy2(src_ico, tmp_dst)
            os.replace(tmp_dst, dst_ico)
            _notify_shell_icon_refresh()
        return dst_ico.resolve()
    except OSError:
        return src_ico.resolve()


_CLSCTX_INPROC_SERVER = 0x1
_COINIT_APARTMENTTHREADED = 0x2
_S_OK = 0
_S_FALSE = 1
_RPC_E_CHANGED_MODE = -2147417850  # 0x80010106
_E_ACCESSDENIED = -2147024891  # 0x80070005


if os.name == "nt":
    class _GUID(ctypes.Structure):
        _fields_ = [
            ("Data1", wintypes.DWORD),
            ("Data2", wintypes.WORD),
            ("Data3", wintypes.WORD),
            ("Data4", ctypes.c_ubyte * 8),
        ]

    def _guid_from_str(guid_str: str) -> _GUID:
        return _GUID.from_buffer_copy(uuid.UUID(guid_str).bytes_le)

    _CLSID_SHELL_LINK = _guid_from_str("{00021401-0000-0000-C000-000000000046}")
    _IID_ISHELL_LINK_W = _guid_from_str("{000214F9-0000-0000-C000-000000000046}")
    _IID_IPERSIST_FILE = _guid_from_str("{0000010B-0000-0000-C000-000000000046}")


def _split_icon_location(icon_location: str) -> tuple[str, int]:
    """Split 'path,index' into (icon_path, icon_index) while tolerating commas in paths."""
    raw = str(icon_location or "").strip()
    if "," in raw:
        head, tail = raw.rsplit(",", 1)
        tail_s = tail.strip()
        if re.fullmatch(r"-?\d+", tail_s):
            return head.strip(), int(tail_s)
    return raw, 0


def _format_hresult(hr: int) -> str:
    return f"0x{hr & 0xFFFFFFFF:08X}"


def _com_vtable(ptr: ctypes.c_void_p) -> Any:
    return ctypes.cast(ptr, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents


def _com_release(ptr: ctypes.c_void_p) -> None:
    if not ptr.value:
        return
    try:
        vtbl = _com_vtable(ptr)
        release_fn = ctypes.WINFUNCTYPE(wintypes.ULONG, ctypes.c_void_p)(vtbl[2])
        release_fn(ptr)
    except Exception:
        pass


def _create_via_com_shell_link(
    lnk_path: Path,
    target_path: Path,
    work_dir: Path,
    icon: str,
    description: str,
    arguments: str = "",
) -> tuple[bool, str, int]:
    """Create a Windows .lnk via native Unicode COM (IShellLinkW + IPersistFile).

    Unlike WScript.Shell (wshom.ocx), IShellLinkW/IPersistFile pass UTF-16LE wide
    strings directly to Windows and never convert through CP_ACP, so Vietnamese
    shortcut names like `Chơi Stella VH.lnk` work on every Windows system locale
    (including English CP1252) with zero subprocesses.
    """
    if os.name != "nt":
        return False, "Chỉ hỗ trợ tạo lối tắt .lnk trên Windows.", -1

    ole32 = ctypes.WinDLL("ole32")
    co_init = ole32.CoInitializeEx
    co_init.argtypes = [ctypes.c_void_p, wintypes.DWORD]
    co_init.restype = ctypes.c_long

    co_uninit = ole32.CoUninitialize
    co_uninit.argtypes = []
    co_uninit.restype = None

    co_create = ole32.CoCreateInstance
    co_create.argtypes = [
        ctypes.POINTER(_GUID),
        ctypes.c_void_p,
        wintypes.DWORD,
        ctypes.POINTER(_GUID),
        ctypes.POINTER(ctypes.c_void_p),
    ]
    co_create.restype = ctypes.c_long

    hr_init = co_init(None, _COINIT_APARTMENTTHREADED)
    need_uninit = hr_init in (_S_OK, _S_FALSE)
    if hr_init < 0 and hr_init != _RPC_E_CHANGED_MODE:
        return False, f"Không khởi tạo được Windows COM ({_format_hresult(hr_init)}).", hr_init

    shell_link = ctypes.c_void_p()
    persist_file = ctypes.c_void_p()
    try:
        hr = co_create(
            ctypes.byref(_CLSID_SHELL_LINK),
            None,
            _CLSCTX_INPROC_SERVER,
            ctypes.byref(_IID_ISHELL_LINK_W),
            ctypes.byref(shell_link),
        )
        if hr < 0 or not shell_link.value:
            return False, f"Không tạo được IShellLinkW ({_format_hresult(hr)}).", hr

        vtbl = _com_vtable(shell_link)
        query_interface = ctypes.WINFUNCTYPE(
            ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(_GUID), ctypes.POINTER(ctypes.c_void_p)
        )(vtbl[0])
        set_description = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPCWSTR)(vtbl[7])
        set_workdir = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPCWSTR)(vtbl[9])
        set_arguments = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPCWSTR)(vtbl[11])
        set_icon = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPCWSTR, ctypes.c_int)(vtbl[17])
        set_path = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPCWSTR)(vtbl[20])

        hr = set_path(shell_link, str(target_path))
        if hr < 0:
            return False, f"Không gán được tệp đích lối tắt ({_format_hresult(hr)}).", hr

        if arguments:
            hr = set_arguments(shell_link, arguments)
            if hr < 0:
                return False, f"Không gán được tham số lối tắt ({_format_hresult(hr)}).", hr

        hr = set_workdir(shell_link, str(work_dir))
        if hr < 0:
            return False, f"Không gán được thư mục làm việc ({_format_hresult(hr)}).", hr

        icon_path, icon_index = _split_icon_location(icon)
        if icon_path:
            hr = set_icon(shell_link, icon_path, icon_index)
            if hr < 0:
                return False, f"Không gán được biểu tượng lối tắt ({_format_hresult(hr)}).", hr

        if description:
            hr = set_description(shell_link, description)
            if hr < 0:
                return False, f"Không gán được mô tả lối tắt ({_format_hresult(hr)}).", hr

        hr = query_interface(shell_link, ctypes.byref(_IID_IPERSIST_FILE), ctypes.byref(persist_file))
        if hr < 0 or not persist_file.value:
            return False, f"Không lấy được IPersistFile ({_format_hresult(hr)}).", hr

        pf_vtbl = _com_vtable(persist_file)
        pf_save = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPCWSTR, wintypes.BOOL)(pf_vtbl[6])
        hr = pf_save(persist_file, str(lnk_path), True)
        if hr < 0:
            if hr == _E_ACCESSDENIED:
                return (
                    False,
                    "Windows chặn quyền ghi tệp lên Desktop (Access Denied / Controlled Folder Access).",
                    hr,
                )
            return False, f"Không thể lưu tệp lối tắt ({_format_hresult(hr)}).", hr

        if lnk_path.is_file():
            return True, f"Đã tạo lối tắt thành công tại {lnk_path}", _S_OK
        return False, "Hệ thống báo lưu xong nhưng không thấy tệp lối tắt trên Desktop.", -1
    except Exception as exc:
        return False, f"Lỗi tạo lối tắt COM: {exc}", -1
    finally:
        _com_release(persist_file)
        _com_release(shell_link)
        if need_uninit:
            try:
                co_uninit()
            except Exception:
                pass


def _read_shortcut_via_com(lnk_path: Path) -> Optional[dict[str, Any]]:
    """Read back a Windows .lnk via native Unicode COM (IShellLinkW + IPersistFile)."""
    if os.name != "nt" or not Path(lnk_path).is_file():
        return None
    ole32 = ctypes.WinDLL("ole32")
    co_init = ole32.CoInitializeEx
    co_init.argtypes = [ctypes.c_void_p, wintypes.DWORD]
    co_init.restype = ctypes.c_long
    co_uninit = ole32.CoUninitialize
    co_uninit.argtypes = []
    co_uninit.restype = None
    co_create = ole32.CoCreateInstance
    co_create.argtypes = [
        ctypes.POINTER(_GUID),
        ctypes.c_void_p,
        wintypes.DWORD,
        ctypes.POINTER(_GUID),
        ctypes.POINTER(ctypes.c_void_p),
    ]
    co_create.restype = ctypes.c_long

    hr_init = co_init(None, _COINIT_APARTMENTTHREADED)
    need_uninit = hr_init in (_S_OK, _S_FALSE)
    if hr_init < 0 and hr_init != _RPC_E_CHANGED_MODE:
        return None

    shell_link = ctypes.c_void_p()
    persist_file = ctypes.c_void_p()
    try:
        hr = co_create(
            ctypes.byref(_CLSID_SHELL_LINK),
            None,
            _CLSCTX_INPROC_SERVER,
            ctypes.byref(_IID_ISHELL_LINK_W),
            ctypes.byref(shell_link),
        )
        if hr < 0 or not shell_link.value:
            return None
        vtbl = _com_vtable(shell_link)
        query_interface = ctypes.WINFUNCTYPE(
            ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(_GUID), ctypes.POINTER(ctypes.c_void_p)
        )(vtbl[0])
        hr = query_interface(shell_link, ctypes.byref(_IID_IPERSIST_FILE), ctypes.byref(persist_file))
        if hr < 0 or not persist_file.value:
            return None

        pf_vtbl = _com_vtable(persist_file)
        pf_load = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPCWSTR, wintypes.DWORD)(pf_vtbl[5])
        if pf_load(persist_file, str(Path(lnk_path)), 0) < 0:
            return None

        get_path = ctypes.WINFUNCTYPE(
            ctypes.c_long, ctypes.c_void_p, wintypes.LPWSTR, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD
        )(vtbl[3])
        get_desc = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPWSTR, ctypes.c_int)(vtbl[6])
        get_workdir = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPWSTR, ctypes.c_int)(vtbl[8])
        get_args = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.LPWSTR, ctypes.c_int)(vtbl[10])
        get_icon = ctypes.WINFUNCTYPE(
            ctypes.c_long, ctypes.c_void_p, wintypes.LPWSTR, ctypes.c_int, ctypes.POINTER(ctypes.c_int)
        )(vtbl[16])

        buf_path = ctypes.create_unicode_buffer(1024)
        get_path(shell_link, buf_path, len(buf_path), None, 4)  # SLGP_RAWPATH
        if not buf_path.value:
            get_path(shell_link, buf_path, len(buf_path), None, 0)
        buf_desc = ctypes.create_unicode_buffer(1024)
        get_desc(shell_link, buf_desc, len(buf_desc))
        buf_wd = ctypes.create_unicode_buffer(1024)
        get_workdir(shell_link, buf_wd, len(buf_wd))
        buf_args = ctypes.create_unicode_buffer(2048)
        get_args(shell_link, buf_args, len(buf_args))
        buf_icon = ctypes.create_unicode_buffer(1024)
        icon_idx = ctypes.c_int(0)
        get_icon(shell_link, buf_icon, len(buf_icon), ctypes.byref(icon_idx))
        return {
            "target_path": buf_path.value,
            "description": buf_desc.value,
            "working_directory": buf_wd.value,
            "arguments": buf_args.value,
            "icon_path": buf_icon.value,
            "icon_index": icon_idx.value,
        }
    except Exception:
        return None
    finally:
        _com_release(persist_file)
        _com_release(shell_link)
        if need_uninit:
            try:
                co_uninit()
            except Exception:
                pass


def _ps_quote(value: str | Path) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def _clean_powershell_error(raw: str) -> str:
    """Strip PowerShell `#< CLIXML` progress/error XML into a short human-readable string."""
    text = str(raw or "").strip()
    if not text:
        return ""
    if "#< CLIXML" in text or "<Objs " in text:
        err_parts = re.findall(r'<S\s+S="Error">(.*?)</S>', text, flags=re.DOTALL)
        if err_parts:
            decoded = "".join(html.unescape(part) for part in err_parts)
        else:
            decoded = re.sub(r"<[^>]+>", " ", text)
            decoded = html.unescape(decoded)
        decoded = decoded.replace("_x000D__x000A_", "\n").replace("_x000A_", "\n").replace("_x000D_", "\n")
        decoded = decoded.replace("#< CLIXML", "")
        useful = [
            line.strip()
            for line in decoded.splitlines()
            if line.strip()
            and not line.strip().startswith(("At line:", "+", "~", "CategoryInfo", "FullyQualifiedErrorId", "OperationStopped:"))
        ]
        text = " ".join(useful).strip() or decoded.strip()
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > 220:
        text = text[:217].rstrip() + "..."
    return text


def _pick_ascii_temp_lnk(preferred_dir: Path) -> Path:
    """Return a pure-ASCII temporary .lnk path so WScript.Shell never mangles non-ACP names."""
    token = f"stella_sc_{os.getpid()}_{uuid.uuid4().hex[:8]}.lnk"
    for cand_dir in (preferred_dir, Path(tempfile.gettempdir())):
        try:
            str(cand_dir).encode("ascii")
            if cand_dir.is_dir():
                return cand_dir / token
        except UnicodeEncodeError:
            continue
    return Path(tempfile.gettempdir()) / token


def _create_via_powershell(
    lnk_path: Path,
    target_path: Path,
    work_dir: Path,
    icon: str,
    description: str,
    arguments: str = "",
) -> tuple[bool, str]:
    # WScript.Shell (wshom.ocx) converts CreateShortcut(path) via CP_ACP (ANSI), turning
    # Vietnamese characters like 'ơ' into '?' on English Windows (CP1252). Write to a
    # pure-ASCII temp .lnk first, then atomically rename to the Unicode path in Python.
    tmp_lnk = _pick_ascii_temp_lnk(lnk_path.parent)
    arg_stmt = f"$s.Arguments = {_ps_quote(arguments)}; " if arguments else ""
    ps_script = (
        "$ProgressPreference = 'SilentlyContinue'; "
        "$ErrorActionPreference = 'Stop'; "
        "$ws = New-Object -ComObject WScript.Shell; "
        f"$s = $ws.CreateShortcut({_ps_quote(tmp_lnk)}); "
        f"$s.TargetPath = {_ps_quote(target_path)}; "
        f"{arg_stmt}"
        f"$s.WorkingDirectory = {_ps_quote(work_dir)}; "
        f"$s.IconLocation = {_ps_quote(icon)}; "
        f"$s.Description = {_ps_quote(description)}; "
        "$s.Save()"
    )
    encoded = base64.b64encode(ps_script.encode("utf-16-le")).decode("ascii")
    try:
        res = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-OutputFormat", "Text", "-EncodedCommand", encoded],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            timeout=15,
        )
        if res.returncode == 0 and tmp_lnk.is_file():
            try:
                os.replace(tmp_lnk, lnk_path)
            except OSError:
                shutil.move(str(tmp_lnk), str(lnk_path))
            if lnk_path.is_file():
                return True, f"Đã tạo lối tắt thành công tại {lnk_path}"
        raw_err = res.stderr.strip() or res.stdout.strip() or f"Mã thoát {res.returncode}"
        clean_err = _clean_powershell_error(raw_err) or f"Mã thoát {res.returncode}"
        return False, f"Lỗi tạo lối tắt: {clean_err}"
    except Exception as exc:
        return False, f"Lỗi tạo lối tắt: {exc}"
    finally:
        if tmp_lnk != lnk_path and tmp_lnk.exists():
            try:
                tmp_lnk.unlink()
            except OSError:
                pass


def create_desktop_shortcut(
    target_path: Path,
    shortcut_name: str,
    working_dir: Optional[Path] = None,
    icon_location: Optional[str] = None,
    description: str = "Chơi Stella Sora (Việt Hoá · Bảo vệ cập nhật)",
    desktop_dir: Optional[Path] = None,
    arguments: str = "",
) -> tuple[bool, str]:
    """Creates a Windows .lnk desktop shortcut with full Vietnamese Unicode support.

    Primary path uses native Windows Unicode COM (`IShellLinkW` + `IPersistFile`) via
    `ctypes` (zero subprocesses, immune to Windows CP_ACP / CP1252 codepage mangling).
    Falls back to PowerShell with a pure-ASCII temp `.lnk` + Python Unicode rename.
    """
    target_path = Path(target_path).resolve()
    if not target_path.exists():
        return False, f"Không tìm thấy tệp đích: {target_path}"

    clean_name = str(shortcut_name or "").strip()
    if not clean_name:
        return False, "Tên lối tắt không hợp lệ."
    if not clean_name.lower().endswith(".lnk"):
        clean_name += ".lnk"

    desktop = Path(desktop_dir) if desktop_dir is not None else get_desktop_path()
    if not desktop.is_dir():
        try:
            desktop.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            return False, f"Không thể tạo thư mục màn hình chính: {e}"

    lnk_path = desktop / clean_name
    work_dir = Path(working_dir).resolve() if working_dir else target_path.parent
    icon = str(icon_location) if icon_location else f"{target_path},0"
    clean_args = str(arguments or "").strip()

    # Tier 1: Native Windows Unicode COM (IShellLinkW + IPersistFile)
    ok_com, com_msg, com_hr = _create_via_com_shell_link(
        lnk_path,
        target_path,
        work_dir,
        icon,
        description,
        arguments=clean_args,
    )
    if ok_com:
        return True, com_msg
    if com_hr == _E_ACCESSDENIED:
        return False, com_msg

    # Tier 2: Hardened PowerShell fallback (ASCII temp .lnk + Unicode os.replace)
    ok_ps, ps_msg = _create_via_powershell(
        lnk_path,
        target_path,
        work_dir,
        icon,
        description,
        arguments=clean_args,
    )
    if ok_ps:
        return True, ps_msg
    return False, ps_msg or f"Lỗi tạo lối tắt: {com_msg}"


def _lnk_contains_token(raw: bytes, token: str) -> bool:
    if not raw or not token:
        return False
    low_ascii = token.lower().encode("ascii", errors="ignore")
    if low_ascii and low_ascii in raw.lower():
        return True
    try:
        u16_lo = token.lower().encode("utf-16-le")
        u16_raw = raw.decode("utf-16-le", errors="ignore").lower().encode("utf-16-le")
        if u16_lo in u16_raw:
            return True
    except Exception:
        pass
    return False


def check_guarded_shortcut_status(
    desktop_dir: Optional[Path] = None,
    *,
    expected_launcher: Optional[Path] = None,
) -> dict[str, Any]:
    """Inspect Desktop for the guarded `Chơi Stella VH.lnk` shortcut (zero subprocess overhead)."""
    desktop = Path(desktop_dir) if desktop_dir is not None else get_desktop_path()
    primary_lnk = desktop / f"{PRIMARY_GUARD_SHORTCUT_NAME}.lnk"
    legacy_paths = [desktop / f"{name}.lnk" for name in LEGACY_SHORTCUT_NAMES]
    legacy_found = next((p for p in legacy_paths if p.is_file()), None)

    exists = primary_lnk.is_file()
    guarded = False
    has_synced_icon = False
    target_matches = True

    if exists:
        try:
            raw = primary_lnk.read_bytes()
            guarded = _lnk_contains_token(raw, "--launch-game")
            has_synced_icon = _lnk_contains_token(raw, "shortcut_vh_icon.ico")
            if expected_launcher is not None:
                exp_name = Path(expected_launcher).name
                if exp_name:
                    target_matches = _lnk_contains_token(raw, exp_name)
        except OSError:
            exists = False

    return {
        "exists": exists,
        "guarded": guarded,
        "has_synced_icon": has_synced_icon,
        "target_matches": target_matches,
        "ready": bool(exists and (guarded or expected_launcher is None)),
        "path": str(primary_lnk),
        "desktop_dir": str(desktop),
        "legacy_exists": legacy_found is not None,
        "legacy_path": str(legacy_found) if legacy_found is not None else "",
    }


def create_game_shortcut(
    game_root: Path,
    shortcut_name: str = PRIMARY_GUARD_SHORTCUT_NAME,
    desktop_dir: Optional[Path] = None,
    *,
    launcher_exe: Optional[Path] = None,
    app_data_dir: Optional[Path] = None,
    resource_dir: Optional[Path] = None,
    icon_cache_dir: Optional[Path] = None,
    icon_location: Optional[str] = None,
) -> tuple[bool, str]:
    raw_str = str(game_root or "").strip()
    if not raw_str:
        return False, "Chưa xác định được thư mục cài đặt game."
    game_root = Path(raw_str).resolve()
    target_exe = game_root / "StellaSora.exe"
    if not target_exe.is_file():
        candidates = list(game_root.glob("**/StellaSora.exe"))
        if candidates:
            target_exe = candidates[0]
        else:
            return False, f"Không tìm thấy StellaSora.exe trong thư mục: {game_root}"

    resolved_icon = icon_location
    if not resolved_icon:
        persisted_ico = ensure_persistent_shortcut_icon(
            resource_dir=resource_dir,
            icon_cache_dir=icon_cache_dir or app_data_dir,
        )
        resolved_icon = f"{persisted_ico},0" if persisted_ico is not None else f"{target_exe},0"

    if launcher_exe is not None:
        lpath = Path(launcher_exe).resolve()
        if lpath.is_file():
            arg_str = "--launch-game"
            if app_data_dir is not None:
                arg_str += f' --app-data-dir "{Path(app_data_dir).resolve()}"'
            return create_desktop_shortcut(
                target_path=lpath,
                shortcut_name=shortcut_name,
                working_dir=lpath.parent,
                icon_location=resolved_icon,
                description="Chơi Stella Sora (Việt Hoá · Tự kiểm tra cập nhật an toàn)",
                desktop_dir=desktop_dir,
                arguments=arg_str,
            )

    return create_desktop_shortcut(
        target_path=target_exe,
        shortcut_name=shortcut_name,
        working_dir=target_exe.parent,
        icon_location=resolved_icon,
        description="Khởi động game Stella Sora Việt Hóa",
        desktop_dir=desktop_dir,
    )


def upgrade_existing_desktop_shortcuts(
    game_root: Path,
    *,
    desktop_dir: Optional[Path] = None,
    launcher_exe: Optional[Path] = None,
    app_data_dir: Optional[Path] = None,
    resource_dir: Optional[Path] = None,
    icon_cache_dir: Optional[Path] = None,
) -> bool:
    """Refresh persistent shortcut icon & upgrade existing Desktop shortcuts in-place on launcher startup."""
    ensure_persistent_shortcut_icon(
        resource_dir=resource_dir,
        icon_cache_dir=icon_cache_dir or app_data_dir,
    )
    status = check_guarded_shortcut_status(desktop_dir=desktop_dir, expected_launcher=launcher_exe)
    upgraded = False

    # Refresh primary "Chơi Stella VH.lnk" if missing synced icon, missing --launch-game, or pointing to an older exe
    if status["exists"] and (
        not status["has_synced_icon"]
        or (launcher_exe is not None and (not status["guarded"] or not status["target_matches"]))
    ):
        ok, _ = create_game_shortcut(
            game_root,
            shortcut_name=PRIMARY_GUARD_SHORTCUT_NAME,
            desktop_dir=desktop_dir,
            launcher_exe=launcher_exe,
            app_data_dir=app_data_dir,
            resource_dir=resource_dir,
            icon_cache_dir=icon_cache_dir,
        )
        upgraded = upgraded or ok

    # Also refresh legacy "Stella Sora Việt Hóa.lnk" icon & guard target if the user still keeps it on Desktop
    if status["legacy_exists"]:
        legacy_path = Path(status["legacy_path"])
        try:
            raw = legacy_path.read_bytes()
            need_legacy_upgrade = (
                not _lnk_contains_token(raw, "shortcut_vh_icon.ico")
                or (launcher_exe is not None and not _lnk_contains_token(raw, "--launch-game"))
                or (
                    launcher_exe is not None
                    and Path(launcher_exe).name
                    and not _lnk_contains_token(raw, Path(launcher_exe).name)
                )
            )
        except OSError:
            need_legacy_upgrade = False
        if need_legacy_upgrade:
            ok, _ = create_game_shortcut(
                game_root,
                shortcut_name=legacy_path.stem,
                desktop_dir=desktop_dir,
                launcher_exe=launcher_exe,
                app_data_dir=app_data_dir,
                resource_dir=resource_dir,
                icon_cache_dir=icon_cache_dir,
            )
            upgraded = upgraded or ok

    return upgraded
