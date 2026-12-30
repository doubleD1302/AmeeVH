#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build unified official 2.3.2 archives (data_patched_vi.arcx, lua_patched_vi.arcx, Videos/*.srt)
and update manifests (patch_manifest.json, android_patch_manifest.json, SHA256SUMS.txt)
for release tag v2.3.1 (translation version 2.3.2; launchers remain v2.3.1).
"""
from __future__ import annotations

import argparse
import collections
import concurrent.futures
import copy
import json
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

from arcx_adapter import ArcxArchive, XXTEA_KEY, repack_archive, xxtea_decrypt, xxtea_encrypt  # noqa: E402
from build_h2so4_220 import VOICE_SUBTITLES_HASH, LuaLiteralParser  # noqa: E402
from build_unified_231 import _patch_one_lua_worker, sha256_file  # noqa: E402
from keep_en_names import H as KEEP_H, SERVER_UITEXT  # noqa: E402

REPO = "doubleD1302/AmeeVH"
RELEASE_TAG = "v2.3.1"
LAUNCHER_VERSION = "2.3.1"
TRANSLATION_VERSION = "2.3.2"
GAME_VER = "2.3.0"
RES_VER = (
    "2610201624, 2610211918, 2610211926, 2610291554, 2611131554, 2611141949, "
    "2611251756, 2611251801, 2612041342, 2612041401, 2612221800, 2612221810, *"
)


def dl_url(filename: str) -> str:
    return f"https://github.com/{REPO}/releases/download/{RELEASE_TAG}/{filename}"


def sha256_and_size(path: Path) -> tuple[str, int]:
    return sha256_file(path), path.stat().st_size


def build_unified_232(zip_path: Path, backup_tag: str) -> dict[str, Any]:
    off_data = ROOT / "work" / "official_230_2612221810" / "Tables" / "data.arcx"
    off_lua = ROOT / "work" / "official_230_2612221810" / "Scripts" / "lua.arcx"
    dist_dir = ROOT / "dist"
    out_data = dist_dir / "data_patched_vi.arcx"
    out_lua = dist_dir / "lua_patched_vi.arcx"
    dist_videos = dist_dir / "Videos"

    backup_dir = ROOT / "backups" / backup_tag
    if not (backup_dir / "data_patched_vi.arcx").is_file():
        backup_dir.mkdir(parents=True, exist_ok=True)
        for fname in (
            "data_patched_vi.arcx",
            "lua_patched_vi.arcx",
            "patch_manifest.json",
            "android_patch_manifest.json",
            "SHA256SUMS.txt",
        ):
            src = dist_dir / fname
            if src.is_file():
                shutil.copy2(src, backup_dir / fname)
        if dist_videos.is_dir():
            shutil.copytree(dist_videos, backup_dir / "Videos", dirs_exist_ok=True)

    fallback_data_base = backup_dir / "data_patched_vi.arcx"

    # Load 2.3.0 hash maps
    d220_inv = json.loads(
        (ROOT / "work" / "subagents" / "localize_220_20261205" / "catalog_data_220" / "data_220_inventory.json").read_text(
            encoding="utf-8"
        )
    )
    l220_inv = json.loads(
        (ROOT / "work" / "subagents" / "localize_220_20261205" / "catalog_lua_220" / "lua_220_inventory.json").read_text(
            encoding="utf-8"
        )
    )
    d230 = json.loads(
        (ROOT / "work" / "runs" / "update_230_inventory_20261223" / "data_arcx_diff_220_to_230.json").read_text(
            encoding="utf-8"
        )
    )
    l230 = json.loads(
        (ROOT / "work" / "runs" / "update_230_inventory_20261223" / "lua_arcx_diff_220_to_230.json").read_text(
            encoding="utf-8"
        )
    )

    en_hash_by_lower = {
        (x["table_name"] or "").lower(): x["hash_hex"].lower()
        for x in d220_inv["entries_220_manifest"]
        if x.get("is_json") and "en_us" in (x.get("resolved_path") or "").lower()
    }
    for x in d230["table_summaries"]:
        en_hash_by_lower[x["table"].lower()] = x["hash"].lower()
    assert len(en_hash_by_lower) == 262, f"Expected 262 EN tables, got {len(en_hash_by_lower)}"

    lua_hash_by_base: dict[str, int] = {}
    for x in l220_inv["all_entries_classification_220"]:
        if x.get("was_vi_in_dist") or x.get("subcategory") == "new_avg_story_translatable":
            lua_hash_by_base[Path(x["file"]).name.lower()] = int(x["hash_hex"], 16)
    for x in l230["new_avg_scenes"]:
        base = Path(x["file"]).name.lower()
        if not base.endswith(".lua"):
            base += ".lua"
        lua_hash_by_base[base] = int(x["hash"], 16)
    assert len(lua_hash_by_base) == 706, f"Expected 706 AVG/Preset Lua scripts, got {len(lua_hash_by_base)}"

    zip_en_tables: dict[str, dict[str, Any]] = {}
    zip_voice: dict[str, Any] | None = None
    zip_lua_tables: dict[int, tuple[str, dict[Any, Any]]] = {}
    srt_written: list[str] = []

    dist_videos.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            fn = info.filename
            raw = zf.read(fn)
            if fn == "stellasora_vi/bubble/_en/bubbledata.json":
                zip_voice = json.loads(raw.decode("utf-8-sig"))
            elif fn.startswith("stellasora_vi/en_us/") and fn.endswith(".json"):
                t_low = Path(fn).stem.lower()
                h = en_hash_by_lower[t_low]
                zip_en_tables[h] = json.loads(raw.decode("utf-8-sig"))
            elif fn.endswith(".lua"):
                b_low = Path(fn).name.lower()
                h_int = lua_hash_by_base[b_low]
                parsed_tbl = LuaLiteralParser(raw, fn).parse_chunk()
                zip_lua_tables[h_int] = (Path(fn).name, parsed_tbl)
            elif fn.startswith("stellasora_vi/Videos/") and fn.endswith(".srt"):
                srt_name = Path(fn).name
                (dist_videos / srt_name).write_bytes(raw)
                srt_written.append(srt_name)

    assert len(zip_en_tables) == 262, f"Expected 262 zip EN tables, got {len(zip_en_tables)}"
    assert zip_voice is not None, "Missing bubbledata.json in zip"
    assert len(zip_lua_tables) == 706, f"Expected 706 zip Lua tables, got {len(zip_lua_tables)}"
    assert len(srt_written) == 10, f"Expected 10 zip SRT files, got {len(srt_written)}"

    # 1. Build data_patched_vi.arcx
    data_stats: collections.Counter[str] = collections.Counter()
    d_off_arc = ArcxArchive(off_data)
    d_off_raw = off_data.read_bytes()
    d_fb_arc = ArcxArchive(fallback_data_base)
    d_fb_raw = fallback_data_base.read_bytes()
    fb_by_h = {e["hash_hex"].lower(): e for e in d_fb_arc.entries}

    with tempfile.TemporaryDirectory(prefix="build_unified_232_data_") as tmp_d:
        work_d = Path(tmp_d)
        ent_d = work_d / "entries"
        ent_d.mkdir()
        d_man = {
            "archive_name": "data.arcx",
            "version": d_off_arc.version,
            "flag": d_off_arc.flag,
            "entry_count": d_off_arc.entry_count,
            "payload_decrypted": False,
            "entries": [],
        }
        for e in d_off_arc.entries:
            h_hex = e["hash_hex"].lower()
            enc_orig = d_off_arc.extract_entry(e, d_off_raw)
            if h_hex in zip_en_tables:
                off_obj = json.loads(xxtea_decrypt(enc_orig, XXTEA_KEY).decode("utf-8"))
                fb_e = fb_by_h.get(h_hex)
                fb_obj = (
                    json.loads(xxtea_decrypt(d_fb_arc.extract_entry(fb_e, d_fb_raw), XXTEA_KEY).decode("utf-8"))
                    if fb_e
                    else {}
                )
                z_obj = zip_en_tables[h_hex]
                merged: dict[str, Any] = {}
                for k, off_val in off_obj.items():
                    if k in z_obj:
                        merged[k] = z_obj[k]
                        data_stats["en_keys_from_zip"] += 1
                    elif k in fb_obj:
                        merged[k] = fb_obj[k]
                        data_stats["en_keys_fallback_prev"] += 1
                    else:
                        merged[k] = off_val
                        data_stats["en_keys_fallback_official"] += 1
                if e["hash"] == KEEP_H["UIText"]:
                    for sk in SERVER_UITEXT:
                        assert merged[sk] == off_obj[sk], f"Server UIText {sk} must stay EN, got {merged[sk]!r}"
                elif e["hash"] == KEEP_H["PotentialPreset"]:
                    for pk, pv in off_obj.items():
                        if pk.endswith(".1"):
                            assert merged[pk] == pv, f"Server PotentialPreset {pk} must stay EN, got {merged[pk]!r}"

                plain = json.dumps(merged, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                payload = xxtea_encrypt(plain, XXTEA_KEY)
                data_stats["en_json_patched"] += 1
            elif h_hex == VOICE_SUBTITLES_HASH:
                off_v = json.loads(xxtea_decrypt(enc_orig, XXTEA_KEY).decode("utf-8"))
                fb_e = fb_by_h.get(h_hex)
                fb_v = (
                    json.loads(xxtea_decrypt(d_fb_arc.extract_entry(fb_e, d_fb_raw), XXTEA_KEY).decode("utf-8"))
                    if fb_e
                    else {}
                )
                merged_v = {**off_v, **fb_v, **zip_voice}
                plain = json.dumps(merged_v, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                payload = xxtea_encrypt(plain, XXTEA_KEY)
                data_stats["voice_patched"] += 1
                data_stats["voice_keys"] = len(merged_v)
            else:
                payload = enc_orig
                data_stats["official_preserved"] += 1

            fname = f"{e['index']:05d}_{e['hash_hex']}.bin"
            (ent_d / fname).write_bytes(payload)
            d_man["entries"].append(
                {
                    "index": e["index"],
                    "hash": e["hash"],
                    "hash_hex": e["hash_hex"],
                    "filename": fname,
                    "origin_size": len(payload),
                    "payload_size": len(payload),
                }
            )
        (work_d / "manifest.json").write_text(json.dumps(d_man, indent=2), encoding="utf-8")
        staged_data = dist_dir / "data_patched_vi.arcx.tmp"
        repack_archive(work_d, staged_data)
        staged_data.replace(out_data)

    print(f"[DATA] Built {out_data} ({out_data.stat().st_size:,} bytes): {dict(data_stats)}", flush=True)

    # 2. Build lua_patched_vi.arcx
    l_off_arc = ArcxArchive(off_lua)
    l_off_raw = off_lua.read_bytes()
    lua_stats: collections.Counter[str] = collections.Counter()
    tasks = []
    for e in l_off_arc.entries:
        h_int = e["hash"]
        if h_int in zip_lua_tables:
            sname, tgt_tbl = zip_lua_tables[h_int]
            tasks.append((h_int, sname, l_off_arc.extract_entry(e, l_off_raw), tgt_tbl))

    patched_payloads: dict[int, bytes] = {}
    with concurrent.futures.ProcessPoolExecutor(max_workers=6) as pool:
        for idx_done, (h_int, payload, res) in enumerate(pool.map(_patch_one_lua_worker, tasks, chunksize=8), 1):
            patched_payloads[h_int] = payload
            lua_stats["lua_patched_from_zip"] += 1
            lua_stats["consts_replaced"] += res["replaced"]
            lua_stats["consts_split"] += res["splits"]
            lua_stats["consts_rk_loads"] += res["rk_loads"]
            if idx_done % 100 == 0 or idx_done == len(tasks):
                print(f"  [LUA] Patched & verified {idx_done}/{len(tasks)} scripts...", flush=True)

    with tempfile.TemporaryDirectory(prefix="build_unified_232_lua_") as tmp_l:
        work_l = Path(tmp_l)
        ent_l = work_l / "entries"
        ent_l.mkdir()
        l_man = {
            "archive_name": "lua.arcx",
            "version": l_off_arc.version,
            "flag": l_off_arc.flag,
            "entry_count": l_off_arc.entry_count,
            "payload_decrypted": False,
            "entries": [],
        }
        for e in l_off_arc.entries:
            h_int = e["hash"]
            if h_int in patched_payloads:
                payload = patched_payloads[h_int]
            else:
                payload = l_off_arc.extract_entry(e, l_off_raw)
                lua_stats["official_preserved"] += 1

            fname = f"{e['index']:05d}_{e['hash_hex']}.bin"
            (ent_l / fname).write_bytes(payload)
            l_man["entries"].append(
                {
                    "index": e["index"],
                    "hash": e["hash"],
                    "hash_hex": e["hash_hex"],
                    "filename": fname,
                    "origin_size": len(payload),
                    "payload_size": len(payload),
                }
            )
        (work_l / "manifest.json").write_text(json.dumps(l_man, indent=2), encoding="utf-8")
        staged_lua = dist_dir / "lua_patched_vi.arcx.tmp"
        repack_archive(work_l, staged_lua)
        staged_lua.replace(out_lua)

    print(f"[LUA] Built {out_lua} ({out_lua.stat().st_size:,} bytes): {dict(lua_stats)}", flush=True)

    # 3. Update patch_manifest.json, android_patch_manifest.json, SHA256SUMS.txt
    data_sha, data_size = sha256_and_size(out_data)
    lua_sha, lua_size = sha256_and_size(out_lua)
    pc_zip_name = "StellaSora_AssetBundles_VI.zip"
    and_zip_name = "StellaSora_Android_AssetBundles_VI.zip"
    pc_zip_sha, pc_zip_size = sha256_and_size(dist_dir / pc_zip_name)
    and_zip_sha, and_zip_size = sha256_and_size(dist_dir / and_zip_name)

    base_pc = json.loads((dist_dir / "patch_manifest.json").read_text(encoding="utf-8-sig"))
    pc_doc = copy.deepcopy(base_pc)
    pc_doc["release_tag"] = RELEASE_TAG
    pc_doc["version"] = TRANSLATION_VERSION
    pc_doc["translation_variant"] = "default"
    pc_doc["client_game_version"] = GAME_VER
    pc_doc["resource_version"] = RES_VER
    pc_doc["platform"] = "windows"
    pc_doc["package_zip"] = {
        "filename": pc_zip_name,
        "url": dl_url(pc_zip_name),
        "size": pc_zip_size,
        "sha256": pc_zip_sha,
    }
    pc_doc["files"]["Persistent_Store/Tables/data.arcx"] = {
        "source": "data_patched_vi.arcx",
        "url": dl_url("data_patched_vi.arcx"),
        "sha256": data_sha,
        "size": data_size,
    }
    pc_doc["files"]["Persistent_Store/Scripts/lua.arcx"] = {
        "source": "lua_patched_vi.arcx",
        "url": dl_url("lua_patched_vi.arcx"),
        "sha256": lua_sha,
        "size": lua_size,
    }
    pc_doc["data_arcx"] = {
        "path": "Persistent_Store/Tables/data.arcx",
        "filename": "data_patched_vi.arcx",
        "size_bytes": data_size,
        "sha256": data_sha,
    }
    pc_doc["lua_arcx"] = {
        "path": "Persistent_Store/Scripts/lua.arcx",
        "filename": "lua_patched_vi.arcx",
        "size_bytes": lua_size,
        "sha256": lua_sha,
    }
    (dist_dir / "patch_manifest.json").write_text(json.dumps(pc_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    base_and = json.loads((dist_dir / "android_patch_manifest.json").read_text(encoding="utf-8-sig"))
    and_doc = copy.deepcopy(base_and)
    and_doc["platform"] = "android"
    and_doc["game_package"] = "com.YoStarEN.StellaSora"
    and_doc["release_tag"] = RELEASE_TAG
    and_doc["version"] = TRANSLATION_VERSION
    and_doc["translation_variant"] = "default"
    and_doc["client_game_version"] = GAME_VER
    and_doc["resource_version"] = RES_VER
    and_doc["package_zip"] = {
        "filename": and_zip_name,
        "url": dl_url(and_zip_name),
        "size": and_zip_size,
        "sha256": and_zip_sha,
    }
    new_files = []
    for entry in and_doc["files"]:
        item = copy.deepcopy(entry)
        if item["path"] == "Persistent_Store/Tables/data.arcx":
            item = {
                "path": "Persistent_Store/Tables/data.arcx",
                "source": "data_patched_vi.arcx",
                "size": data_size,
                "sha256": data_sha,
                "asset_platform": "android",
                "url": dl_url("data_patched_vi.arcx"),
            }
        elif item["path"] == "Persistent_Store/Scripts/lua.arcx":
            item = {
                "path": "Persistent_Store/Scripts/lua.arcx",
                "source": "lua_patched_vi.arcx",
                "size": lua_size,
                "sha256": lua_sha,
                "asset_platform": "android",
                "url": dl_url("lua_patched_vi.arcx"),
            }
        new_files.append(item)
    and_doc["files"] = new_files
    and_doc["total_size"] = sum(int(x["size"]) for x in new_files)
    and_doc["data_arcx"] = {
        "path": "Persistent_Store/Tables/data.arcx",
        "filename": "data_patched_vi.arcx",
        "size_bytes": data_size,
        "sha256": data_sha,
    }
    and_doc["lua_arcx"] = {
        "path": "Persistent_Store/Scripts/lua.arcx",
        "filename": "lua_patched_vi.arcx",
        "size_bytes": lua_size,
        "sha256": lua_sha,
    }
    (dist_dir / "android_patch_manifest.json").write_text(
        json.dumps(and_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    sum_assets = [
        f"StellaSora-Windows_v{LAUNCHER_VERSION}.exe",
        f"StellaSora-Android_v{LAUNCHER_VERSION}.apk",
        pc_zip_name,
        and_zip_name,
        "data_patched_vi.arcx",
        "lua_patched_vi.arcx",
        "patch_manifest.json",
        "android_patch_manifest.json",
        "android_localadb_launcher.json",
    ]
    sum_lines = []
    sum_meta = {}
    for name in sum_assets:
        p = dist_dir / name
        assert p.is_file(), f"Missing release asset for SHA256SUMS: {p}"
        sha, size = sha256_and_size(p)
        sum_lines.append(f"{sha}  {name}")
        sum_meta[name] = {"size_bytes": size, "sha256": sha}
    (dist_dir / "SHA256SUMS.txt").write_text("\n".join(sum_lines) + "\n", encoding="utf-8")

    summary = {
        "version": TRANSLATION_VERSION,
        "release_tag": RELEASE_TAG,
        "launcher_version": LAUNCHER_VERSION,
        "backup_dir": str(backup_dir),
        "zip_path": str(zip_path),
        "zip_sha256": sha256_file(zip_path),
        "data_patched_vi": {
            "path": str(out_data),
            "size_bytes": data_size,
            "sha256": data_sha,
            "stats": dict(data_stats),
        },
        "lua_patched_vi": {
            "path": str(out_lua),
            "size_bytes": lua_size,
            "sha256": lua_sha,
            "stats": dict(lua_stats),
        },
        "videos_srt_updated": sorted(srt_written),
        "checksums": sum_meta,
    }
    report_path = ROOT / "work" / "runs" / "update_unified_232_20261230" / "BUILD_UNIFIED_232_SUMMARY.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--zip", required=True, type=Path)
    ap.add_argument("--backup-tag", default="pre_unified_232_20261230")
    args = ap.parse_args()
    build_unified_232(args.zip, args.backup_tag)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
