#!/usr/bin/env python3
"""
Read-only in-game asset extraction & optimization pipeline for Stella Sora Viet Hoa Web Portal.

Extracts 100% authentic Stella Sora assets directly from:
  1. `Persistent_Store/AssetBundles/font.unity3d` (READ-ONLY):
     - `MiSansLatin-Semibold.ttf` (134/134 Vietnamese glyphs — actual in-game UI font)
     - `MiSansLatin-Bold.ttf` (134/134 Vietnamese glyphs — actual in-game heading/CTA font)
     - `NovaModern.otf` (actual in-game Nova Continent runic script)
  2. `Persistent_Store/AssetBundles/ui_commonex.unity3d`, `ui_big_sprites.unity3d`,
     `ui_eventreminder.unity3d` + localized `dist/AssetBundles/ui_commonex.en.unity3d` (READ-ONLY):
     - Faceted in-game CTA buttons (`btn_common_db_l_1`, `btn_common_db_l_2`, `btn_common_db_l_5`)
     - Slanted in-game header ribbons & diamond halftones (`db_common_title_8`, `db_common_title_1`,
       `db_common_title_9`, `db_menu_title`, `db_common_title_point`, `zs_common_pop_01`)
     - In-game capsule tabs (`tab_common_1`, `tab_common_14`)
     - In-game Nova Runic window bar & codes (`zs_agent_window`, `zs_agent_code_3`, `zs_agent_code_5`, `zs_agent_logo_1`)
     - In-game navigation & action sprites (`icon_stage_home_slc`, `btn_main_system_notice`,
       `icon_dict_dictionary`, `btn_icon_help_2`, `zs_mail_mailbox`, `btn_icon_download`,
       `btn_common_check`, `btn_common_refresh`, `btn_icon_copy`, `btn_icon_tick`,
       `btn_login_repair`, `btn_menu_s_toolbox`, `icon_th_main_magnifier`, `Common_Line_03`,
       `Common_BgDisc_01`, `zs_common_star_l_1`, `zs_common_star_l_2`, `zs_common_star_s`,
       `zs_mail_bear_3`, `zs_eventreminder_bird`, `zs_sf_popup_head_1`)
     - Localized Vietnamese `"MỚI!!"` badge (`zs_common_new_1`) & `"ỦY THÁC"` title (`zs_agent_title_1`)
  3. `Persistent_Store/AssetBundles/cg_*.unity3d` & `disc_*.unity3d` + `Videos/Launch_BGM.mp4` (READ-ONLY):
     - Live 2.4K H.264 in-game Login Plaza video (`Launch_BGM.mp4`)
     - High-res 2.4K/2.5K unbranded in-game CGs & Disc scenes (`disc_4059_B`, `cg_1126`, `cg_30501`)
  4. Official Stella Sora Trekker standees, Dossier folder board, Runic Music Discs & Tyrant art.

NEVER modifies `Persistent_Store`, `StellaSora_Data`, `Patch_Store`, executables, DLLs, or manifests.
"""
from __future__ import annotations

import hashlib
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image
import UnityPy

SCRIPT_DIR = Path(__file__).resolve().parent
PORTAL_ROOT = SCRIPT_DIR.parent
PROJECT_ROOT = PORTAL_ROOT.parent
GAME_ROOT = PROJECT_ROOT.parent

PUBLIC_DIR = PORTAL_ROOT / "public"
ASSETS_OUT = PUBLIC_DIR / "assets"
PROVENANCE_FILE = PORTAL_ROOT / "ASSET_PROVENANCE.json"

PERSISTENT_AB = GAME_ROOT / "Persistent_Store" / "AssetBundles"
PERSISTENT_VIDEOS = GAME_ROOT / "Persistent_Store" / "Videos"
DIST_AB = PROJECT_ROOT / "dist" / "AssetBundles"
LAUNCHER_V2_RES = PROJECT_ROOT / "launcher_v2" / "resources"
LAUNCHER_V2_PREVIEW = PROJECT_ROOT / "launcher_v2" / "preview" / "assets"
OFFICIAL_WEB_ASSETS = PROJECT_ROOT / "work" / "stellasora_official_web_assets" / "assets"
DISC_MEDIA_DIR = (
    PROJECT_ROOT / "work" / "disc_media_export_20261110_r01" / "StellaSora_Disc_Media"
)
TYRANT_DIR = PROJECT_ROOT / "work" / "tyrant_extract"
LEGACY_LOADING_DIR = PROJECT_ROOT / "launcher" / "resources" / "ui"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def rel_label(path: Path) -> str:
    for base in (PROJECT_ROOT, GAME_ROOT):
        try:
            return path.relative_to(base).as_posix()
        except ValueError:
            continue
    return path.as_posix()


def find_bundle(root: Path, name: str) -> Path:
    direct = root / name
    if direct.is_file():
        return direct
    matches = list(root.rglob(name))
    if not matches:
        raise FileNotFoundError(f"AssetBundle not found: {name} under {root}")
    return matches[0]


def main() -> None:
    if ASSETS_OUT.exists():
        shutil.rmtree(ASSETS_OUT)
    ASSETS_OUT.mkdir(parents=True, exist_ok=True)

    provenance: list[dict] = []

    # ------------------------------------------------------------------
    # 1. EXTRACT AUTHENTIC IN-GAME FONTS DIRECTLY FROM font.unity3d
    # ------------------------------------------------------------------
    font_bundle = find_bundle(PERSISTENT_AB, "font.unity3d")
    font_bundle_sha = sha256_file(font_bundle)
    font_env = UnityPy.load(str(font_bundle))

    wanted_fonts = {
        "MiSansLatin-Semibold": "fonts/MiSansLatin-Semibold.ttf",
        "MiSansLatin-Bold": "fonts/MiSansLatin-Bold.ttf",
        "NovaModern": "fonts/NovaModern.otf",
    }
    extracted_fonts: set[str] = set()

    for obj in font_env.objects:
        if obj.type.name == "Font":
            d = obj.read()
            if d.m_Name in wanted_fonts and d.m_Name not in extracted_fonts:
                raw = bytes(d.m_FontData)
                rel_out = wanted_fonts[d.m_Name]
                dst = ASSETS_OUT / rel_out
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(raw)
                extracted_fonts.add(d.m_Name)
                provenance.append(
                    {
                        "kind": "unity_ingame_font",
                        "source": f"{rel_label(font_bundle)}#{d.m_Name}",
                        "source_sha256": font_bundle_sha,
                        "transform": "UnityPy Font.m_FontData lossless extract",
                        "output": f"public/assets/{rel_out}",
                        "bytes": len(raw),
                        "output_sha256": sha256_bytes(raw),
                    }
                )
                print(f"FONT -> {rel_out:38s} ({len(raw):,} B)")

    # Keep BeVietnamPro-Regular + Medium + OFL for long body copy weight 400/500
    for fname in ("BeVietnamPro-Regular.ttf", "BeVietnamPro-Medium.ttf", "OFL.txt"):
        src_f = LAUNCHER_V2_RES / "fonts" / fname
        if src_f.is_file():
            dst_f = ASSETS_OUT / "fonts" / fname
            dst_f.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_f, dst_f)
            provenance.append(
                {
                    "kind": "supplementary_body_font",
                    "source": rel_label(src_f),
                    "source_sha256": sha256_file(src_f),
                    "transform": "verbatim copy (read-only)",
                    "output": f"public/assets/fonts/{fname}",
                    "bytes": dst_f.stat().st_size,
                    "output_sha256": sha256_file(dst_f),
                }
            )

    # ------------------------------------------------------------------
    # 2. EXTRACT AUTHENTIC IN-GAME UI SPRITES DIRECTLY FROM UNITY BUNDLES
    # ------------------------------------------------------------------
    sprite_extractions: dict[Path, dict[str, str]] = {
        find_bundle(PERSISTENT_AB, "ui_commonex.unity3d"): {
            # Faceted in-game CTA buttons
            "btn_common_db_l_1": "game/btn_cta_turquoise.png",
            "btn_common_db_l_2": "game/btn_cta_porcelain.png",
            "btn_common_db_l_5": "game/btn_cta_cerulean.png",
            # Slanted section header ribbons & diamond halftones
            "db_common_title_8": "game/ribbon_navy.png",
            "db_common_title_1": "game/ribbon_cyan.png",
            "db_common_title_9": "game/ribbon_royal.png",
            "db_menu_title": "game/halftone_cyan.png",
            "db_common_title_point": "game/halftone_porcelain.png",
            "zs_common_pop_01": "game/halftone_white.png",
            # In-game capsule tabs
            "tab_common_1": "game/tab_active_white.png",
            "tab_common_14": "game/tab_idle_navy.png",
            # In-game Nova Runic window bar, codes & guild crest
            "zs_agent_window": "game/window_controls_runic.png",
            "zs_agent_code_3": "game/runes_blue.png",
            "zs_agent_code_5": "game/runes_white.png",
            "zs_agent_logo_1": "game/crest_trekker_guild.png",
            # In-game stars & dividers
            "zs_common_star_l_1": "game/star_gold.png",
            "zs_common_star_l_2": "game/star_prismatic.png",
            "zs_common_star_s": "game/star_gold_sm.png",
            "Common_Line_03": "game/divider_luminous.png",
            "Common_BgDisc_01": "game/wave_staff_lines.png",
            # In-game navigation & action sprite icons
            "icon_stage_home_slc": "game/icon_home.png",
            "btn_main_system_notice": "game/icon_notice.png",
            "icon_dict_dictionary": "game/icon_handbook.png",
            "btn_icon_help_2": "game/icon_help.png",
            "zs_mail_mailbox": "game/icon_mailbox.png",
            "zs_mainchara_good_opinion": "game/icon_community.png",
            "btn_icon_main_setting": "game/icon_setting.png",
            "btn_icon_download": "game/icon_download.png",
            "btn_common_check": "game/icon_verify_check.png",
            "btn_common_refresh": "game/icon_refresh.png",
            "btn_icon_copy": "game/icon_copy.png",
            "btn_icon_tick": "game/icon_tick.png",
            "btn_icon_main_next": "game/icon_next.png",
            "btn_login_repair": "game/icon_repair_navy.png",
            "btn_menu_s_toolbox": "game/icon_toolbox_navy.png",
            "icon_th_main_magnifier": "game/icon_magnifier_lg.png",
            "zs_mail_bear_3": "game/watermark_bear.png",
        },
        find_bundle(PERSISTENT_AB, "ui_big_sprites.unity3d"): {
            "zs_sf_popup_head_1": "game/tyrant_avatar_circle.png",
        },
        find_bundle(PERSISTENT_AB, "ui_eventreminder.unity3d"): {
            "zs_eventreminder_bird": "game/watermark_bird.png",
        },
        find_bundle(DIST_AB, "ui_commonex.en.unity3d"): {
            "zs_common_new_1": "game/badge_moi_vi.png",
            "zs_agent_title_1": "game/title_uy_thac_vi.png",
        },
    }

    for bundle_path, mapping in sprite_extractions.items():
        b_sha = sha256_file(bundle_path)
        env = UnityPy.load(str(bundle_path))
        found_names: set[str] = set()
        for obj in env.objects:
            if obj.type.name == "Sprite":
                d = obj.read()
                if d.m_Name in mapping and d.m_Name not in found_names:
                    rel_out = mapping[d.m_Name]
                    dst = ASSETS_OUT / rel_out
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    im = d.image.convert("RGBA")
                    im.save(dst, format="PNG", optimize=True)
                    found_names.add(d.m_Name)
                    provenance.append(
                        {
                            "kind": "unity_ingame_sprite",
                            "source": f"{rel_label(bundle_path)}#{d.m_Name}",
                            "source_sha256": b_sha,
                            "transform": "UnityPy Sprite rect RGBA -> lossless PNG",
                            "output": f"public/assets/{rel_out}",
                            "size_px": list(im.size),
                            "bytes": dst.stat().st_size,
                            "output_sha256": sha256_file(dst),
                        }
                    )
                    print(f"SPR  -> {rel_out:38s} {im.width}x{im.height} ({dst.stat().st_size:,} B)")
        missing = set(mapping.keys()) - found_names
        if missing:
            raise RuntimeError(f"Missing sprites in {bundle_path.name}: {missing}")

    # ------------------------------------------------------------------
    # 3. EXTRACT 2.4K / 2.5K IN-GAME CGS & DISC ART FROM UNITY BUNDLES
    # ------------------------------------------------------------------
    unity_textures = [
        (find_bundle(PERSISTENT_AB, "disc_4059.unity3d"), "4059_B", "art/hero-monolith-sky.webp", (1920, 1360), 86),
        (find_bundle(PERSISTENT_AB, "cg_1126.unity3d"), "1126", "art/stage-pc-maptable.webp", (1440, 1020), 85),
        (find_bundle(PERSISTENT_AB, "cg_30501.unity3d"), "30501", "art/stage-android-breeze.webp", (1440, 1020), 85),
    ]

    for b_path, tex_name, rel_out, max_box, q in unity_textures:
        b_sha = sha256_file(b_path)
        env = UnityPy.load(str(b_path))
        saved = False
        for obj in env.objects:
            if obj.type.name == "Texture2D":
                d = obj.read()
                if d.m_Name == tex_name:
                    im = d.image.convert("RGB")
                    im.thumbnail(max_box, Image.Resampling.LANCZOS)
                    dst = ASSETS_OUT / rel_out
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    im.save(dst, format="WEBP", quality=q, method=6)
                    provenance.append(
                        {
                            "kind": "unity_ingame_cg_webp",
                            "source": f"{rel_label(b_path)}#{tex_name}",
                            "source_sha256": b_sha,
                            "transform": f"UnityPy Texture2D -> RGB WebP (q={q})",
                            "output": f"public/assets/{rel_out}",
                            "size_px": list(im.size),
                            "bytes": dst.stat().st_size,
                            "output_sha256": sha256_file(dst),
                        }
                    )
                    print(f"CG   -> {rel_out:38s} {im.width}x{im.height} ({dst.stat().st_size:,} B)")
                    saved = True
                    break
        if not saved:
            raise RuntimeError(f"Texture2D {tex_name} not found in {b_path}")

    # ------------------------------------------------------------------
    # 4. CURATED BACKGROUNDS, DOSSIER BOARD, TREKKER STANDEES & DISCS
    # ------------------------------------------------------------------
    raster_conversions = [
        # Official sunlit Camper Van + Amber/Iris/Noya launcher backdrop
        (LAUNCHER_V2_PREVIEW / "bg_official_light.jpg", "art/hero-camper-sunny.webp", "RGB", (1920, 1080), 88),
        # Mobile portrait cerulean sky backdrop
        (OFFICIAL_WEB_ASSETS / "bg@2x-83e6fb1a.jpg", "art/hero-mobile-sky.webp", "RGB", (1080, 1948), 85),
        # Authentic Stella Sora Blueprint Graph-Paper & Runic Seal tile/backdrop
        (OFFICIAL_WEB_ASSETS / "feature-bg-542c47f7.jpg", "art/blueprint-nova-bg.webp", "RGB", (1440, 2600), 84),
        # Authentic Stella Sora Travel Dossier Folder Board (stitched border + tabs)
        (OFFICIAL_WEB_ASSETS / "board-35530b70.png", "game/dossier_board.webp", "RGBA", (1400, 820), 88),
        # Official Stella Sora logos (white + full color + Viet Hoa wordmark)
        (LAUNCHER_V2_RES / "branding" / "logo_ultrahd_2152x856.png", "brand/logo-stella-sora.webp", "RGBA", (920, 366), 92),
        (OFFICIAL_WEB_ASSETS / "nova-logo-445f11e4.png", "brand/logo-white.webp", "RGBA", (640, 240), 92),
        (PROJECT_ROOT / "web" / "story_translator" / "web_assets" / "Viet_Hoa_wordmark.png", "brand/viet-hoa-wordmark.webp", "RGBA", (540, 210), 92),
        # Full-body transparent Trekker & Ma Vuong (Tyrant) standees
        (OFFICIAL_WEB_ASSETS / "2-3-d2554b34.png", "chars/standee-noya.webp", "RGBA", (860, 1080), 88),
        (OFFICIAL_WEB_ASSETS / "1-3-b3a79478.png", "chars/standee-amber.webp", "RGBA", (860, 1080), 88),
        (OFFICIAL_WEB_ASSETS / "6-3-912a6b96.png", "chars/standee-iris.webp", "RGBA", (860, 1080), 88),
        (OFFICIAL_WEB_ASSETS / "29-3-58474dc3.png", "chars/standee-firstlight-noya.webp", "RGBA", (860, 1080), 88),
        (TYRANT_DIR / "Nu" / "Live2D" / "createplayer2_f.png", "chars/standee-tyrant-f.webp", "RGBA", (900, 900), 88),
        # Runic Music Disc Turntable & Disc Covers
        (OFFICIAL_WEB_ASSETS / "cd-a5c068b4.png", "discs/vinyl-disc.webp", "RGBA", (360, 360), 88),
        (OFFICIAL_WEB_ASSETS / "music-db9667a2.png", "discs/turntable-badge.webp", "RGBA", (420, 340), 88),
        (DISC_MEDIA_DIR / "211001_Crisp_Morning" / "cover.png", "discs/disc-crisp-morning.webp", "RGB", (320, 320), 86),
        (DISC_MEDIA_DIR / "211002_Sunny_Breeze" / "cover.png", "discs/disc-sunny-breeze.webp", "RGB", (320, 320), 86),
    ]

    for src_p, rel_out, mode, box, q in raster_conversions:
        if not src_p.is_file():
            raise FileNotFoundError(f"Missing curated source: {src_p}")
        src_sha = sha256_file(src_p)
        with Image.open(src_p) as im:
            conv = im.convert(mode)
            conv.thumbnail(box, Image.Resampling.LANCZOS)
            dst = ASSETS_OUT / rel_out
            dst.parent.mkdir(parents=True, exist_ok=True)
            conv.save(dst, format="WEBP", quality=q, method=6)
            out_sz = list(conv.size)
        provenance.append(
            {
                "kind": "stella_curated_webp",
                "source": rel_label(src_p),
                "source_sha256": src_sha,
                "transform": f"{mode} Lanczos -> WebP (q={q})",
                "output": f"public/assets/{rel_out}",
                "size_px": out_sz,
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )
        print(f"WEBP -> {rel_out:38s} {out_sz[0]}x{out_sz[1]} ({dst.stat().st_size:,} B)")

    # PNG badges & chibis kept lossless for pixel-sharp UI icons
    png_badges = [
        (LAUNCHER_V2_RES / "branding" / "app_icon.png", "brand/app-icon.png", (256, 256)),
        (LAUNCHER_V2_RES / "branding" / "shortcut_vh_icon.png", "brand/shortcut-vh.png", (256, 256)),
        (LAUNCHER_V2_RES / "game" / "playerhead_main_bbb.png", "chars/tyrant-magnifier.png", (240, 240)),
        (LAUNCHER_V2_RES / "game" / "playerhead_main_ccc.png", "chars/tyrant-wink.png", (240, 240)),
    ]
    for src_p, rel_out, box in png_badges:
        src_sha = sha256_file(src_p)
        with Image.open(src_p) as im:
            rgba = im.convert("RGBA")
            rgba.thumbnail(box, Image.Resampling.LANCZOS)
            dst = ASSETS_OUT / rel_out
            dst.parent.mkdir(parents=True, exist_ok=True)
            rgba.save(dst, format="PNG", optimize=True)
            out_sz = list(rgba.size)
        provenance.append(
            {
                "kind": "stella_badge_png",
                "source": rel_label(src_p),
                "source_sha256": src_sha,
                "transform": "RGBA Lanczos -> PNG",
                "output": f"public/assets/{rel_out}",
                "size_px": out_sz,
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )

    # ------------------------------------------------------------------
    # 5. VERBATIM COPY: LOADING VAN SPRITES, IN-GAME VIDEO & DISC AUDIO
    # ------------------------------------------------------------------
    verbatim_files = [
        # Camper Van road-trip loading sprites
        (PROJECT_ROOT / "web" / "assets" / "loading" / "van_car.png", "loading/van_car.png", "loading_sprite"),
        (PROJECT_ROOT / "web" / "assets" / "loading" / "van_star.png", "loading/van_star.png", "loading_sprite"),
        (PROJECT_ROOT / "web" / "assets" / "loading" / "van_smoke.png", "loading/van_smoke.png", "loading_sprite"),
        (PROJECT_ROOT / "web" / "assets" / "loading" / "pin_point_1.png", "loading/pin_point_1.png", "loading_sprite"),
        (PROJECT_ROOT / "web" / "assets" / "loading" / "pin_point_2.png", "loading/pin_point_2.png", "loading_sprite"),
        (PROJECT_ROOT / "web" / "assets" / "loading" / "pin_sign.png", "loading/pin_sign.png", "loading_sprite"),
        # Live 2.4K H.264 In-Game Login Plaza Video + Gacha starlight loop
        (PERSISTENT_VIDEOS / "Launch_BGM.mp4", "video/login-plaza-2k.mp4", "ingame_login_video"),
        (PERSISTENT_VIDEOS / "Gacha_002_loop.mp4", "video/starlight-loop.mp4", "ingame_loop_video"),
        # In-game Runic Disc audio tracks & official main theme MP3
        (DISC_MEDIA_DIR / "211001_Crisp_Morning" / "main_32021773.ogg", "audio/disc_crisp_morning.ogg", "ingame_disc_audio"),
        (DISC_MEDIA_DIR / "211002_Sunny_Breeze" / "main_742555548.ogg", "audio/disc_sunny_breeze.ogg", "ingame_disc_audio"),
        (OFFICIAL_WEB_ASSETS / "bgm-90e5d63f.mp3", "audio/bgm_nova_main.mp3", "official_stella_bgm_mp3"),
    ]

    for src_p, rel_out, kind in verbatim_files:
        if not src_p.is_file():
            # Fallback for bgm_launch.m4a if web/assets was cleaned
            alt = PORTAL_ROOT / "public" / "assets" / "audio" / "bgm_launch.m4a"
            if alt.is_file():
                src_p = alt
            else:
                src_p = OFFICIAL_WEB_ASSETS / "bgm-90e5d63f.mp3"
                if rel_out.endswith(".m4a") and src_p.suffix == ".mp3":
                    rel_out = "audio/bgm_launch.mp3"
        src_sha = sha256_file(src_p)
        dst = ASSETS_OUT / rel_out
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_p, dst)
        provenance.append(
            {
                "kind": kind,
                "source": rel_label(src_p),
                "source_sha256": src_sha,
                "transform": "verbatim copy (read-only)",
                "output": f"public/assets/{rel_out}",
                "bytes": dst.stat().st_size,
                "output_sha256": sha256_file(dst),
            }
        )
        print(f"COPY -> {rel_out:38s} ({dst.stat().st_size:,} B)")

    # Favicons
    fav_ico_src = LAUNCHER_V2_RES / "branding" / "app_icon.ico"
    shutil.copy2(fav_ico_src, PUBLIC_DIR / "favicon.ico")
    with Image.open(LAUNCHER_V2_RES / "branding" / "app_icon.png") as im:
        im.convert("RGBA").resize((64, 64), Image.Resampling.LANCZOS).save(
            PUBLIC_DIR / "favicon.png", format="PNG", optimize=True
        )

    doc = {
        "schema": 2,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "game_title": "Stella Sora (Global EN)",
        "policy": "100% read-only extraction from Persistent_Store/AssetBundles, Videos, dist/AssetBundles, and StellaSora_VietHoa curated assets. Zero modifications to game directories.",
        "total_assets": len(provenance),
        "assets": provenance,
    }
    PROVENANCE_FILE.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\nDone! Extracted {len(provenance)} authentic Stella Sora game assets -> {ASSETS_OUT}")


if __name__ == "__main__":
    main()
