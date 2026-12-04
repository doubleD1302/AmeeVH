#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build StellaSora-Android_v2.2.0.apk via android/build_candidate.py, verify permissions/cert, and update dist/android_localadb_launcher.json."""
from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

EXPECTED_SIGNING_CERT_SHA256 = "21a38b89d9a315aee7028d25324fe4fd30ff40c97d4708310ae43ba670d74cd2"


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    dist = root / "dist"
    rev = "r01_v220"

    res = subprocess.run(
        [sys.executable, str(root / "android" / "build_candidate.py"), "--revision", rev, "--overwrite"],
        cwd=root,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if res.returncode != 0:
        sys.stderr.write(res.stdout + "\n" + res.stderr + "\n")
        return res.returncode

    receipt = json.loads((root / f"reports/android_launcher_candidate_{rev}/BUILD_RECEIPT.json").read_text(encoding="utf-8"))
    badging_txt = (root / f"reports/android_launcher_candidate_{rev}/APK_METADATA.txt").read_text(encoding="utf-8")
    for forbidden in ("SYSTEM_ALERT_WINDOW", "BIND_ACCESSIBILITY_SERVICE"):
        if forbidden in badging_txt:
            sys.exit(f"Forbidden permission present in APK: {forbidden}")

    apk_name = "StellaSora-Android_v2.2.0.apk"
    apk_path = dist / apk_name
    assert apk_path.is_file(), f"Missing {apk_path}"
    apk_sha = hashlib.sha256(apk_path.read_bytes()).hexdigest()
    apk_size = apk_path.stat().st_size
    assert apk_sha == receipt["sha256"] and apk_size == receipt["bytes"]
    assert receipt["signature_cert_sha256_verified"] and receipt["badging_verified"]

    meta = {
        "platform": "android",
        "variant": "localadb",
        "application_id": "com.stellasora.viethoa.localadb",
        "version_name": "2.2.0",
        "version_code": 34,
        "apk_name": apk_name,
        "apk_url": f"https://github.com/doubleD1302/AmeeVH/releases/download/v2.2.0/{apk_name}",
        "size": apk_size,
        "sha256": apk_sha,
        "signing_cert_sha256": EXPECTED_SIGNING_CERT_SHA256,
    }
    (dist / "android_localadb_launcher.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Clean temporary Gradle work dir for rev
    shutil.rmtree(root / f"work/build_android_launcher_{rev}", ignore_errors=True)
    shutil.rmtree(root / "work/build_android_launcher_r04/gradle-output", ignore_errors=True)

    print(json.dumps(meta, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
