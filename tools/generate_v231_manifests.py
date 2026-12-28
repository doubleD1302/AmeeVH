#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate unified v2.3.1 manifests and SHA256SUMS.txt in dist/:
- patch_manifest.json (Windows, unified official edition)
- android_patch_manifest.json (Android, unified official edition)
- SHA256SUMS.txt (all 9 verifiable release payloads)
"""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
REPO = "doubleD1302/AmeeVH"
RELEASE_TAG = "v2.3.1"
VERSION = "2.3.1"
GAME_VER = "2.3.0"
RES_VER = (
    "2610201624, 2610211918, 2610211926, 2610291554, 2611131554, 2611141949, "
    "2611251756, 2611251801, 2612041342, 2612041401, 2612221800, 2612221810, *"
)


def sha256_and_size(path: Path) -> tuple[str, int]:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest(), path.stat().st_size


def dl_url(filename: str) -> str:
    return f"https://github.com/{REPO}/releases/download/{RELEASE_TAG}/{filename}"


def build_pc_manifest(base_pc: dict) -> dict:
    data_file = "data_patched_vi.arcx"
    lua_file = "lua_patched_vi.arcx"
    zip_name = "StellaSora_AssetBundles_VI.zip"
    data_sha, data_size = sha256_and_size(DIST / data_file)
    lua_sha, lua_size = sha256_and_size(DIST / lua_file)
    zip_sha, zip_size = sha256_and_size(DIST / zip_name)

    m = copy.deepcopy(base_pc)
    m["release_tag"] = RELEASE_TAG
    m["version"] = VERSION
    m["translation_variant"] = "default"
    m["client_game_version"] = GAME_VER
    m["resource_version"] = RES_VER
    m["platform"] = "windows"
    m["package_zip"] = {
        "filename": zip_name,
        "url": dl_url(zip_name),
        "size": zip_size,
        "sha256": zip_sha,
    }
    m["files"]["Persistent_Store/Tables/data.arcx"] = {
        "source": data_file,
        "url": dl_url(data_file),
        "sha256": data_sha,
        "size": data_size,
    }
    m["files"]["Persistent_Store/Scripts/lua.arcx"] = {
        "source": lua_file,
        "url": dl_url(lua_file),
        "sha256": lua_sha,
        "size": lua_size,
    }
    m["data_arcx"] = {
        "path": "Persistent_Store/Tables/data.arcx",
        "filename": data_file,
        "size_bytes": data_size,
        "sha256": data_sha,
    }
    m["lua_arcx"] = {
        "path": "Persistent_Store/Scripts/lua.arcx",
        "filename": lua_file,
        "size_bytes": lua_size,
        "sha256": lua_sha,
    }
    return m


def build_android_manifest(base_and: dict) -> dict:
    data_file = "data_patched_vi.arcx"
    lua_file = "lua_patched_vi.arcx"
    zip_name = "StellaSora_Android_AssetBundles_VI.zip"
    data_sha, data_size = sha256_and_size(DIST / data_file)
    lua_sha, lua_size = sha256_and_size(DIST / lua_file)
    zip_sha, zip_size = sha256_and_size(DIST / zip_name)

    m = copy.deepcopy(base_and)
    m["platform"] = "android"
    m["game_package"] = "com.YoStarEN.StellaSora"
    m["release_tag"] = RELEASE_TAG
    m["version"] = VERSION
    m["translation_variant"] = "default"
    m["client_game_version"] = GAME_VER
    m["resource_version"] = RES_VER
    m["package_zip"] = {
        "filename": zip_name,
        "url": dl_url(zip_name),
        "size": zip_size,
        "sha256": zip_sha,
    }
    new_files = []
    for entry in m["files"]:
        item = copy.deepcopy(entry)
        if item["path"] == "Persistent_Store/Tables/data.arcx":
            item = {
                "path": "Persistent_Store/Tables/data.arcx",
                "source": data_file,
                "size": data_size,
                "sha256": data_sha,
                "asset_platform": "android",
                "url": dl_url(data_file),
            }
        elif item["path"] == "Persistent_Store/Scripts/lua.arcx":
            item = {
                "path": "Persistent_Store/Scripts/lua.arcx",
                "source": lua_file,
                "size": lua_size,
                "sha256": lua_sha,
                "asset_platform": "android",
                "url": dl_url(lua_file),
            }
        new_files.append(item)
    m["files"] = new_files
    m["total_size"] = sum(int(x["size"]) for x in new_files)
    m["data_arcx"] = {
        "path": "Persistent_Store/Tables/data.arcx",
        "filename": data_file,
        "size_bytes": data_size,
        "sha256": data_sha,
    }
    m["lua_arcx"] = {
        "path": "Persistent_Store/Scripts/lua.arcx",
        "filename": lua_file,
        "size_bytes": lua_size,
        "sha256": lua_sha,
    }
    return m


def main() -> int:
    base_pc = json.loads((DIST / "patch_manifest.json").read_text(encoding="utf-8-sig"))
    base_and = json.loads((DIST / "android_patch_manifest.json").read_text(encoding="utf-8-sig"))

    pc_doc = build_pc_manifest(base_pc)
    and_doc = build_android_manifest(base_and)
    (DIST / "patch_manifest.json").write_text(json.dumps(pc_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DIST / "android_patch_manifest.json").write_text(
        json.dumps(and_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    sum_assets = [
        f"StellaSora-Windows_v{VERSION}.exe",
        f"StellaSora-Android_v{VERSION}.apk",
        "StellaSora_AssetBundles_VI.zip",
        "StellaSora_Android_AssetBundles_VI.zip",
        "data_patched_vi.arcx",
        "lua_patched_vi.arcx",
        "patch_manifest.json",
        "android_patch_manifest.json",
        "android_localadb_launcher.json",
    ]
    lines = []
    summary = {}
    for name in sum_assets:
        p = DIST / name
        assert p.is_file(), f"Missing release asset for SHA256SUMS: {p}"
        sha, size = sha256_and_size(p)
        lines.append(f"{sha}  {name}")
        summary[name] = {"size_bytes": size, "sha256": sha}
    (DIST / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
