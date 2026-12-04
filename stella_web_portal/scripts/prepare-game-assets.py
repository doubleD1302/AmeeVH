"""Prepare authentic Stella Sora game & launcher assets for the Stella Sora Web Portal.

100% READ-ONLY against StellaSora_VietHoa curated assets (launcher_v2/resources,
android/app/src/main/assets, web/assets, dist/StellaSora_Gacha_Assets).
Never touches Persistent_Store, StellaSora_Data, Patch_Store, executables, or DLLs.
Generates ASSET_PROVENANCE.json with full source & output SHA-256 digests.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

WEB_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = WEB_ROOT.parent
PUBLIC_DIR = WEB_ROOT / "public"
ASSETS_OUT = PUBLIC_DIR / "assets"

LV2_RES = PROJECT_ROOT / "launcher_v2" / "resources"
ANDROID_UI = PROJECT_ROOT / "android" / "app" / "src" / "main" / "assets" / "ui"
LEGACY_WEB_ASSETS = PROJECT_ROOT / "web" / "assets"
GACHA_ASSETS = PROJECT_ROOT / "dist" / "StellaSora_Gacha_Assets"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes())


ART_WEBP_SPEC: list[tuple[Path, str, int, tuple[int, int] | None]] = [
    (
        LV2_RES / "branding" / "background_native_2048x1451.png",
        "art/hero-keyart.webp",
        90,
        None,
    ),
    (
        GACHA_ASSETS / "02_Gacha_Covers" / "cover_11110" / "bg_gacha_11110.png",
        "art/windows-nova.webp",
        88,
        None,
    ),
    (
        GACHA_ASSETS / "02_Gacha_Covers" / "cover_5" / "bg_gacha_02.png",
        "art/android-meadows.webp",
        88,
        None,
    ),
    (
        GACHA_ASSETS / "02_Gacha_Covers" / "cover_10139" / "bg_gacha_10139.png",
        "art/changelog-twilight.webp",
        86,
        None,
    ),
    (
        GACHA_ASSETS / "02_Gacha_Covers" / "cover_1" / "bg_gacha_01.png",
        "art/footer-avenue.webp",
        86,
        None,
    ),
]

ALPHA_BRAND_SPEC: list[tuple[Path, str, str, int, tuple[int, int] | None]] = [
    (
        LV2_RES / "branding" / "logo_ultrahd_2152x856.png",
        "brand/logo-stella-sora.webp",
        "WEBP",
        92,
        (1076, 428),
    ),
    (
        LEGACY_WEB_ASSETS / "Viet_Hoa_wordmark.png",
        "brand/viet-hoa-wordmark.webp",
        "WEBP",
        92,
        (760, 297),
    ),
    (
        LV2_RES / "branding" / "app_icon.png",
        "brand/app-icon.png",
        "PNG",
        0,
        (256, 256),
    ),
]

VERBATIM_COPY_SPEC: list[tuple[Path, str, str]] = [
    # Mobile 9:16 portrait key art
    (ANDROID_UI / "art" / "background.webp", "art/hero-portrait.webp", "android_keyart_webp"),
    # Brand & Tyrant / Trekker companions
    (LV2_RES / "branding" / "shortcut_vh_icon.png", "brand/shortcut-vh.png", "launcher_shortcut_badge"),
    (LV2_RES / "game" / "zs_sf_popup_head_1.png", "brand/companion-tyrant.png", "unity_sprite_png"),
    (LV2_RES / "game" / "playerhead_main_ccc.png", "brand/tyrant-wink.png", "tyrant_doodle_png"),
    (LV2_RES / "game" / "playerhead_main_bbb.png", "brand/tyrant-magnifier.png", "tyrant_doodle_png"),
    (LV2_RES / "chibis" / "chibi_103.webp", "brand/chibi-103.webp", "trekker_chibi_webp"),
    (LV2_RES / "chibis" / "chibi_114.webp", "brand/chibi-114.webp", "trekker_chibi_webp"),
    (LV2_RES / "chibis" / "chibi_119.webp", "brand/chibi-119.webp", "trekker_chibi_webp"),
    # Authentic Unity UI sprites & 9-slice ornaments
    (LV2_RES / "game" / "zs_common_star_l_1.png", "ui/star_gold.png", "unity_sprite_png"),
    (LV2_RES / "game" / "zs_common_star_l_2.png", "ui/star_cyan.png", "unity_sprite_png"),
    (LV2_RES / "game" / "zs_agent_logo_1.png", "ui/emblem_guild.png", "unity_sprite_png"),
    (LV2_RES / "game" / "zs_common_new_1.png", "ui/badge_new_vi.png", "localized_unity_sprite_png"),
    (LV2_RES / "game" / "btn_common_db_l_1.png", "ui/btn_faceted_cyan.png", "unity_sprite_png"),
    (LV2_RES / "game" / "btn_common_db_l_2.png", "ui/btn_faceted_ice.png", "unity_sprite_png"),
    (LV2_RES / "game" / "db_common_title_8.png", "ui/ribbon_navy.png", "unity_9slice_png"),
    (LV2_RES / "game" / "db_common_title_1.png", "ui/ribbon_cyan.png", "unity_9slice_png"),
    (LV2_RES / "game" / "db_menu_title.png", "ui/halftone_cyan.png", "unity_9slice_png"),
    (LV2_RES / "game" / "zs_common_pop_01.png", "ui/halftone_white.png", "unity_9slice_png"),
    (LV2_RES / "game" / "Common_Line_03.png", "ui/divider_luminous.png", "unity_sprite_png"),
    (LV2_RES / "game" / "zs_mail_bear_3.png", "ui/watermark_bear.png", "unity_sprite_png"),
    (LV2_RES / "game" / "zs_eventreminder_bird.png", "ui/watermark_bird.png", "unity_sprite_png"),
    (LV2_RES / "game" / "notification-8be8201c.png", "ui/notif_star_bg.png", "official_asar_png"),
    # Authentic Stella Sora Camper Van loading track sprites
    (LEGACY_WEB_ASSETS / "loading" / "Transition_Style_7_Car_01_trimmed.png", "loading/van_car.png", "unity_loading_sprite"),
    (LEGACY_WEB_ASSETS / "loading" / "star_yellow_ref.png", "loading/van_star.png", "unity_loading_sprite"),
    (LEGACY_WEB_ASSETS / "loading" / "smoke_ref.png", "loading/van_smoke.png", "unity_loading_sprite"),
    (LEGACY_WEB_ASSETS / "loading" / "Transition_Style_7_Point_01_trimmed.png", "loading/pin_point_1.png", "unity_loading_sprite"),
    (LEGACY_WEB_ASSETS / "loading" / "Transition_Style_7_Point_02_trimmed.png", "loading/pin_point_2.png", "unity_loading_sprite"),
    (LEGACY_WEB_ASSETS / "loading" / "Transition_Style_7_Sign_trimmed.png", "loading/pin_sign.png", "unity_loading_sprite"),
    # Bundled Be Vietnam Pro OFL Fonts
    (LV2_RES / "fonts" / "BeVietnamPro-Regular.ttf", "fonts/BeVietnamPro-Regular.ttf", "font_ofl_ttf"),
    (LV2_RES / "fonts" / "BeVietnamPro-Medium.ttf", "fonts/BeVietnamPro-Medium.ttf", "font_ofl_ttf"),
    (LV2_RES / "fonts" / "BeVietnamPro-SemiBold.ttf", "fonts/BeVietnamPro-SemiBold.ttf", "font_ofl_ttf"),
    (LV2_RES / "fonts" / "BeVietnamPro-Bold.ttf", "fonts/BeVietnamPro-Bold.ttf", "font_ofl_ttf"),
    (LV2_RES / "fonts" / "OFL.txt", "fonts/OFL.txt", "font_ofl_license"),
    # Compact Gacha celestial loop & launch BGM
    (GACHA_ASSETS / "01_Videos" / "Gacha_002_loop.mp4", "video/starlight-loop.mp4", "game_video_mp4"),
    (LEGACY_WEB_ASSETS / "audio" / "bgm_launch.m4a", "audio/bgm_launch.m4a", "game_bgm_m4a"),
]

ICON_SVG_NAMES = [
    "home.svg",
    "download.svg",
    "book.svg",
    "bell.svg",
    "help.svg",
    "check.svg",
    "copy.svg",
    "refresh.svg",
    "shield.svg",
    "wifi.svg",
    "sparkle.svg",
    "external_link.svg",
    "info.svg",
    "folder.svg",
    "restore.svg",
    "globe.svg",
]


def rel_to_project(path: Path) -> str:
    try:
        return path.relative_to(PROJECT_ROOT).as_posix()
    except ValueError:
        return path.as_posix()


def main() -> None:
    if ASSETS_OUT.exists():
        shutil.rmtree(ASSETS_OUT)
    ASSETS_OUT.mkdir(parents=True, exist_ok=True)

    provenance: list[dict] = []

    # 1. Convert landscape backgrounds to high-clarity WebP
    for src_path, rel_out, quality, target_size in ART_WEBP_SPEC:
        if not src_path.is_file():
            raise FileNotFoundError(f"Missing required art source: {src_path}")
        src_sha = sha256_file(src_path)
        with Image.open(src_path) as im:
            rgb = im.convert("RGB")
            if target_size is not None:
                rgb = rgb.resize(target_size, Image.Resampling.LANCZOS)
            dst = ASSETS_OUT / rel_out
            dst.parent.mkdir(parents=True, exist_ok=True)
            rgb.save(dst, format="WEBP", quality=quality, method=6)
            out_size = list(rgb.size)
        provenance.append(
            {
                "kind": "stella_art_webp",
                "source": rel_to_project(src_path),
                "source_sha256": src_sha,
                "transform": f"RGB WebP (q={quality})",
                "output": f"public/assets/{rel_out}",
                "size_px": out_size,
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )
        print(f"ART  -> {rel_out:36s} {out_size[0]}x{out_size[1]} ({dst.stat().st_size:,} B)")

    # 2. Alpha brand logos & icons (Lanczos HiDPI)
    for src_path, rel_out, fmt, quality, target_size in ALPHA_BRAND_SPEC:
        if not src_path.is_file():
            raise FileNotFoundError(f"Missing required brand source: {src_path}")
        src_sha = sha256_file(src_path)
        with Image.open(src_path) as im:
            rgba = im.convert("RGBA")
            if target_size is not None:
                # Preserve exact aspect ratio inside target_size box
                rgba.thumbnail(target_size, Image.Resampling.LANCZOS)
            dst = ASSETS_OUT / rel_out
            dst.parent.mkdir(parents=True, exist_ok=True)
            if fmt == "WEBP":
                rgba.save(dst, format="WEBP", quality=quality, method=6)
                transform_desc = f"RGBA Lanczos -> WebP (q={quality})"
            else:
                rgba.save(dst, format="PNG", optimize=True)
                transform_desc = "RGBA Lanczos -> PNG (optimize=True)"
            out_size = list(rgba.size)
        provenance.append(
            {
                "kind": "stella_brand_alpha",
                "source": rel_to_project(src_path),
                "source_sha256": src_sha,
                "transform": transform_desc,
                "output": f"public/assets/{rel_out}",
                "size_px": out_size,
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )
        print(f"LOGO -> {rel_out:36s} {out_size[0]}x{out_size[1]} ({dst.stat().st_size:,} B)")

    # 3. Verbatim curated game sprites, fonts, chibis, audio & video
    for src_path, rel_out, kind in VERBATIM_COPY_SPEC:
        if not src_path.is_file():
            raise FileNotFoundError(f"Missing required asset source: {src_path}")
        src_sha = sha256_file(src_path)
        dst = ASSETS_OUT / rel_out
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_path, dst)
        provenance.append(
            {
                "kind": kind,
                "source": rel_to_project(src_path),
                "source_sha256": src_sha,
                "transform": "verbatim copy (read-only)",
                "output": f"public/assets/{rel_out}",
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )
        print(f"COPY -> {rel_out:36s} ({dst.stat().st_size:,} B)")

    # 4. Crisp vector UI icons
    for icon_name in ICON_SVG_NAMES:
        src_path = ANDROID_UI / "icons" / icon_name
        if not src_path.is_file():
            raise FileNotFoundError(f"Missing required SVG icon: {src_path}")
        rel_out = f"ui/icons/{icon_name}"
        dst = ASSETS_OUT / rel_out
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_path, dst)
        provenance.append(
            {
                "kind": "ui_vector_svg",
                "source": rel_to_project(src_path),
                "source_sha256": sha256_file(src_path),
                "transform": "verbatim copy (read-only)",
                "output": f"public/assets/{rel_out}",
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )

    # 5. Root favicons
    for fav_name in ("favicon.ico", "favicon.png"):
        src_path = LEGACY_WEB_ASSETS / fav_name
        dst = PUBLIC_DIR / fav_name
        shutil.copy2(src_path, dst)
        provenance.append(
            {
                "kind": "favicon",
                "source": rel_to_project(src_path),
                "source_sha256": sha256_file(src_path),
                "transform": "verbatim copy (read-only)",
                "output": f"public/{fav_name}",
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )

    manifest_doc = {
        "schema": 1,
        "project": "Stella Sora Viet Hoa Web Portal",
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "read_only_guarantee": "100% read-only against StellaSora_VietHoa curated assets; zero live game files touched.",
        "total_assets": len(provenance),
        "assets": provenance,
    }

    prov_path = WEB_ROOT / "ASSET_PROVENANCE.json"
    prov_path.write_text(json.dumps(manifest_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\nWrote {prov_path} ({len(provenance)} verified assets).")


if __name__ == "__main__":
    main()
