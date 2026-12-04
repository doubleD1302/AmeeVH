#!/usr/bin/env python3
"""Giữ nguyên tên tiếng Anh gốc cho skill, tiềm năng và các tên mà client gửi lên máy chủ.

Vì sao: client gửi tên mặc định lấy từ bảng dữ liệu lên máy chủ (thiết lập tiềm năng,
gợi ý hệ thống, kế hoạch tự động thám hiểm). Máy chủ từ chối tên tiếng Việt có dấu
("Tên chứa ký tự không hợp lệ", ErrorCode 110202). Bản dịch sau đó từng ghi đè bản
sửa cũ, nên quy tắc này phải được kiểm tra sau mỗi lần build.

Lua đã đối chiếu (2.1.1):
  UIText.Potential_Preselection_Name_Init -> tạo/nhập/lưu thiết lập tiềm năng
  PotentialPreset.<id>.1                  -> lưu thiết lập hệ thống đề xuất
  UIText.AutoDecision_PlanDefaultName     -> lưu kế hoạch tự động thám hiểm

Cách dùng:
  python tools/keep_en_names.py                      # chỉ kiểm tra dist/
  python tools/keep_en_names.py --apply              # sửa dist/ tại chỗ (có backup)
  python tools/keep_en_names.py --target <data.arcx> # kiểm tra một gói khác
  thêm --official <data.arcx EN gốc> khi game cập nhật phiên bản mới.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from arcx_adapter import ArcxArchive, XXTEA_KEY, repack_archive, xxtea_decrypt, xxtea_encrypt  # noqa: E402

DEFAULT_TARGET = ROOT / "dist" / "data_patched_vi.arcx"
DEFAULT_OFFICIAL = ROOT / "work" / "official_220_2612041401" / "Tables" / "data.arcx"

# Hash bảng ngôn ngữ EN trong data.arcx
H = {
    "Item": 0xE60634348B826F41,
    "Potential": 0x02CE11ECA01B5FC8,
    "SoldierPotential": 0xF107F2772CF0EAC3,
    "TowerDefensePotential": 0x04C5E5BB1802886C,
    "Skill": 0x998F849A64309B25,
    "MainSkill": 0x57E760255C1D3B2D,
    "SecondarySkill": 0x31A8814A91313129,
    "SubNoteSkill": 0x422AA3341E17F720,
    "PotentialPreset": 0x01C03095EB011849,
    "UIText": 0x87CC29AC0DEFC2D9,
}

# Tên client tự gửi lên máy chủ: bắt buộc đúng bản EN gốc
SERVER_UITEXT = (
    "UIText.Potential_Preselection_Name_Init.1",
    "UIText.AutoDecision_PlanDefaultName.1",
    "UIText.AutoDecision_DefualtPresetName.1",
)

# Câu mô tả nhắc đích danh một tiềm năng: (key, chuỗi tiếng Việt cũ, tên EN)
REFERENCES = (
    ("LevelQuestTarget.11901012.1", "Sinh Trưởng Phong Bạo", "Growth Tempest"),
    ("Potential.513202.1", "Tối Hậu Thư", "Ultimatum"),
    ("Potential.513202.2", "Tối Hậu Thư", "Ultimatum"),
    ("Potential.513906.1", "Quét nhiều lần", "Multi Sweep"),
    ("Potential.513906.2", "Quét Nhiều Lần", "Multi Sweep"),
)


def read_tables(path: Path) -> dict[int, dict]:
    arc = ArcxArchive(path)
    raw = path.read_bytes()
    out: dict[int, dict] = {}
    for e in arc.entries:
        dec = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
        if dec[:1] != b"{":
            continue
        try:
            obj = json.loads(dec.decode("utf-8"))
        except ValueError:
            continue
        if obj:
            out[e["hash"]] = obj
    return out


def locked_names(official: dict[int, dict]) -> dict[int, dict[str, str]]:
    """{hash bảng: {key: tên EN bắt buộc}}"""
    want: dict[int, dict[str, str]] = {}

    def lock(table: str, key: str) -> None:
        want.setdefault(H[table], {})[key] = official[H[table]][key]

    for key in official[H["Potential"]]:
        pid = key.split(".")[1]
        lock("Item", f"Item.{pid}.1")  # tên thẻ tiềm năng nằm ở bảng Item
    for table in ("SoldierPotential", "TowerDefensePotential", "Skill", "MainSkill",
                  "SecondarySkill", "SubNoteSkill", "PotentialPreset"):
        for key in official[H[table]]:
            if key.endswith(".1"):
                lock(table, key)
    for key in SERVER_UITEXT:
        lock("UIText", key)
    return want


def find_problems(target: dict[int, dict], official: dict[int, dict]) -> tuple[dict[int, dict[str, str]], list[str]]:
    """Trả về (các giá trị cần ghi, lỗi không tự sửa được)."""
    fixes: dict[int, dict[str, str]] = {}
    errors: list[str] = []
    for h, rows in locked_names(official).items():
        for key, en in rows.items():
            cur = target.get(h, {}).get(key)
            if cur is None:
                errors.append(f"thiếu key {key}")
            elif cur != en:
                fixes.setdefault(h, {})[key] = en

    for key, old_vi, en in REFERENCES:
        # Bảng CN dùng cùng key, nên chọn bảng mà bản gốc chứa đúng tên EN
        h = next((h for h, d in official.items()
                  if en in str(d.get(key, "")) and key in target.get(h, {})), None)
        if h is None:
            errors.append(f"thiếu key tham chiếu {key}")
            continue
        text = target[h][key]
        if old_vi in text:
            fixes.setdefault(h, {})[key] = text.replace(old_vi, en)
        elif en not in text:
            errors.append(f"{key}: không thấy '{en}' trong câu, cần xem tay")
    return fixes, errors


def apply_fixes(target: Path, fixes: dict[int, dict[str, str]], out: Path) -> None:
    arc = ArcxArchive(target)
    with tempfile.TemporaryDirectory(prefix="keep_en_names_") as tmp:
        work = Path(tmp)
        arc.unpack_all(work, decrypt_payload=False)
        manifest = json.loads((work / "manifest.json").read_text(encoding="utf-8"))
        for item in manifest["entries"]:
            rows = fixes.get(item["hash"])
            if not rows:
                continue
            path = work / "entries" / item["filename"]
            table = json.loads(xxtea_decrypt(path.read_bytes(), XXTEA_KEY).decode("utf-8"))
            table.update(rows)
            blob = json.dumps(table, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            path.write_bytes(xxtea_encrypt(blob, XXTEA_KEY))
        repack_archive(work, out)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--target", type=Path, default=DEFAULT_TARGET)
    ap.add_argument("--official", type=Path, default=DEFAULT_OFFICIAL)
    ap.add_argument("--apply", action="store_true", help="ghi bản sửa vào --target (tạo backup trước)")
    args = ap.parse_args()

    official = read_tables(args.official)
    fixes, errors = find_problems(read_tables(args.target), official)
    count = sum(len(v) for v in fixes.values())
    for msg in errors:
        print(f"LỖI: {msg}")

    if not args.apply:
        if count or errors:
            sample = [f"{k} -> {v!r}"[:90] for rows in fixes.values() for k, v in list(rows.items())[:2]]
            print(f"FAIL: {count} giá trị chưa đúng tên EN trong {args.target}")
            print("\n".join(f"  {s}" for s in sample[:8]))
            return 1
        print(f"PASS: tên skill/tiềm năng/tên gửi máy chủ đều là bản EN trong {args.target}")
        return 0

    if errors:
        print("Dừng: chưa ghi gì.")
        return 1
    if not count:
        print("Không có gì cần sửa.")
        return 0

    stamp = time.strftime("%Y%m%d_%H%M%S")
    backup = ROOT / "backups" / f"keep_en_names_{stamp}" / args.target.name
    backup.parent.mkdir(parents=True)
    shutil.copy2(args.target, backup)
    before = hashlib.sha256(backup.read_bytes()).hexdigest()

    staged = backup.parent / f"staged_{args.target.name}"
    apply_fixes(args.target, fixes, staged)

    # Kiểm chứng gói mới: hết lỗi, và chỉ đúng các key dự kiến bị đổi
    old_t, new_t = read_tables(backup), read_tables(staged)
    left, errs = find_problems(new_t, official)
    changed = {(h, k) for h in old_t for k in old_t[h] if old_t[h][k] != new_t[h].get(k)}
    expected = {(h, k) for h, rows in fixes.items() for k in rows}
    same_keys = old_t.keys() == new_t.keys() and all(len(old_t[h]) == len(new_t[h]) for h in old_t)
    old_a, new_a = ArcxArchive(backup), ArcxArchive(staged)
    old_raw, new_raw = backup.read_bytes(), staged.read_bytes()
    untouched_ok = [e["hash"] for e in old_a.entries] == [e["hash"] for e in new_a.entries] and all(
        old_a.extract_entry(a, old_raw) == new_a.extract_entry(b, new_raw)
        for a, b in zip(old_a.entries, new_a.entries)
        if a["hash"] not in fixes
    )
    if left or errs or changed != expected or not same_keys or not untouched_ok:
        print("Dừng: gói staged không đạt kiểm chứng, giữ nguyên bản cũ.")
        return 1
    if hashlib.sha256(args.target.read_bytes()).hexdigest() != before:
        print("Dừng: gói đích vừa bị tiến trình khác thay đổi.")
        return 1

    shutil.move(str(staged), args.target)
    print(f"Đã sửa {count} giá trị. Backup: {backup}")
    print(f"SHA256 cũ: {before}")
    print(f"SHA256 mới: {hashlib.sha256(args.target.read_bytes()).hexdigest()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
