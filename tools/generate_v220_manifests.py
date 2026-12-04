#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate and verify all 4 Stella Sora v2.2.0 translation manifests in dist/:
- patch_manifest.json (Windows, variant="default")
- patch_manifest_h2so4.json (Windows, variant="h2so4")
- android_patch_manifest.json (Android, variant="default")
- android_patch_manifest_h2so4.json (Android, variant="h2so4")
"""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
REPO = "doubleD1302/AmeeVH"
RELEASE_TAG = "v2.2.0"
VERSION = "2.2.0"
GAME_VER = "2.2.0"
RES_VER = "2610201624, 2610211918, 2610211926, 2610291554, 2611131554, 2611141949, 2611251756, 2611251801, 2612041342, 2612041401, *"


def sha256_and_size(path: Path) -> tuple[str, int]:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest(), path.stat().st_size


def dl_url(filename: str) -> str:
    return f"https://github.com/{REPO}/releases/download/{RELEASE_TAG}/{filename}"


def build_pc_manifest(base_pc: dict, variant: str, data_file: str, lua_file: str) -> dict:
    data_sha, data_size = sha256_and_size(DIST / data_file)
    lua_sha, lua_size = sha256_and_size(DIST / lua_file)
    zip_name = "StellaSora_AssetBundles_VI.zip"
    zip_sha, zip_size = sha256_and_size(DIST / zip_name)

    m = copy.deepcopy(base_pc)
    m["release_tag"] = RELEASE_TAG
    m["version"] = VERSION
    m["translation_variant"] = variant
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


def build_android_manifest(base_and: dict, variant: str, data_file: str, lua_file: str) -> dict:
    data_sha, data_size = sha256_and_size(DIST / data_file)
    lua_sha, lua_size = sha256_and_size(DIST / lua_file)
    zip_name = "StellaSora_Android_AssetBundles_VI.zip"
    zip_sha, zip_size = sha256_and_size(DIST / zip_name)

    m = copy.deepcopy(base_and)
    m["platform"] = "android"
    m["game_package"] = "com.YoStarEN.StellaSora"
    m["release_tag"] = RELEASE_TAG
    m["version"] = VERSION
    m["translation_variant"] = variant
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

    outputs = {
        "patch_manifest.json": build_pc_manifest(base_pc, "default", "data_patched_vi.arcx", "lua_patched_vi.arcx"),
        "patch_manifest_h2so4.json": build_pc_manifest(base_pc, "h2so4", "data_h2so4_vi.arcx", "lua_h2so4_vi.arcx"),
        "android_patch_manifest.json": build_android_manifest(base_and, "default", "data_patched_vi.arcx", "lua_patched_vi.arcx"),
        "android_patch_manifest_h2so4.json": build_android_manifest(base_and, "h2so4", "data_h2so4_vi.arcx", "lua_h2so4_vi.arcx"),
    }

    summary = {}
    for name, doc in outputs.items():
        out_path = DIST / name
        out_path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        sha, size = sha256_and_size(out_path)
        summary[name] = {
            "variant": doc["translation_variant"],
            "files_count": len(doc["files"]),
            "size_bytes": size,
            "sha256": sha,
        }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
