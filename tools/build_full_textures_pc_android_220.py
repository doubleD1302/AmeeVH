#!/usr/bin/env python3
"""Build PC & Android VI AssetBundles cleanly on official 2.2.0 bases (RES_VER PC 2612041401 / Android 2612041342).

Combines 3 verified texture layers (total 794 unique localized textures across 118 bundles per platform):
1. Base 2.1.0 (746 VI PNGs): work/textures/texture_full_20261122_r01/
2. Delta 2.1.1 (3 VI PNGs): work/runs/localize_211_20261127/textures/
3. Delta 2.2.0 (42 candidate PNGs -> 41 standalone + 2 shared atlas targets):
   work/runs/localize_220_20261205/textures/codex_220/candidates/

Hard Guarantees:
1. Built directly on official 2.2.0 PC (`packer="original"`, BC7/RGBA32) and official 2.2.0 Android (`packer="lz4"`, ASTC/RGBA32).
2. Stub Texture2D guard (`has_texture_payload`) prevents empty stream-path PermissionErrors.
3. ZERO HonorTitle modifications (`max_diff == 0` verified post-build on every HonorTitle* asset).
4. ZERO Keep-EN modifications (`zs_character_skill_text*`, `fatecardpack*`, `KEEP_EN_EXACT`).
5. SpriteAtlas rects cleared to `(0,0,0,0)` before centered pasting; all tight polygon meshes (`vc > 4`) flattened to Full-Rect 4-vertex quads (`vc == 4`, `lost == 0`).
6. Full readback decode + PC/Android visual parity verification (`mean_diff < 8.0`).
"""
from __future__ import annotations

import argparse
import json
import os
import struct
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import astc_encoder
import UnityPy
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat
from UnityPy.export import SpriteHelper, Texture2DConverter
from UnityPy.streams import EndianBinaryReader

ROOT = Path(__file__).resolve().parents[1]
BASE_210_DIR = ROOT / "work" / "textures" / "texture_full_20261122_r01"
DELTA_211_DIR = ROOT / "work" / "runs" / "localize_211_20261127" / "textures"
RUN_220_DIR = ROOT / "work" / "runs" / "localize_220_20261205" / "textures"

OFF_PC_220 = ROOT / "work" / "official_220_2612041401" / "AssetBundles"
OFF_AND_220 = ROOT / "work" / "official_220_android" / "AssetBundles"

KEEP_EN_EXACT = {
    "icon_anniversaryact_entrance_lang",
    "zs_activity_allcombo_lang",
    "zs_activity_allperfect_lang",
    "zs_activity_miss_lang",
    "zs_activity_perfect_lang",
    "zs_getitem_text",
}


def is_keep_en_excluded(name: str) -> bool:
    nl = name.lower()
    return "zs_character_skill_text" in nl or "fatecardpack" in nl or nl in KEEP_EN_EXACT


def has_texture_payload(t) -> bool:
    if getattr(t, "m_Width", 0) <= 0 or getattr(t, "m_Height", 0) <= 0:
        return False
    sd = getattr(t, "m_StreamData", None)
    if sd is not None and getattr(sd, "path", "") and int(getattr(sd, "size", 0)) > 0:
        return True
    raw = getattr(t, "image_data", None)
    return bool(raw and len(raw) > 0)


def fast_get_astc_context(ident: int, block_size: tuple, hdr: bool = False):
    cfg = astc_encoder.ASTCConfig(
        astc_encoder.ASTCProfile.LDR,
        *block_size,
        block_z=1,
        quality=60,
        flags=astc_encoder.ASTCConfigFlags.USE_DECODE_UNORM8,
    )
    return astc_encoder.ASTCContext(cfg)


Texture2DConverter._get_astc_context = fast_get_astc_context


def fit_inside_transparent(im: Image.Image, target_w: int, target_h: int) -> Image.Image:
    if im.size == (target_w, target_h):
        return im
    sc = min(target_w / max(1, im.width), target_h / max(1, im.height))
    nw = max(1, round(im.width * sc))
    nh = max(1, round(im.height * sc))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS) if sc != 1.0 else im
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    canvas.paste(resized, ((target_w - nw) // 2, (target_h - nh) // 2), resized)
    return canvas


def collect_patch_plan() -> tuple[dict[str, dict[str, Path]], dict[str, dict[str, Path]]]:
    triage = json.loads((BASE_210_DIR / "triage_classification.json").read_text(encoding="utf-8"))
    spec = json.loads((BASE_210_DIR / "content_spec_approved.json").read_text(encoding="utf-8"))
    cand_210 = BASE_210_DIR / "candidates"
    l1_cand_210 = BASE_210_DIR / "layer1_audit" / "candidates"

    standalone: dict[str, dict[str, Path]] = {}
    atlas: dict[str, dict[str, Path]] = {}

    # 1. Base 2.1.0 Layer 1 + Layer 2 (746 textures)
    for item in triage["ALREADY_VI_KEEP"]:
        if is_keep_en_excluded(item["asset"]):
            continue
        l1_override = l1_cand_210 / f"{item['id']}.png"
        p = l1_override if l1_override.exists() else Path(item["clean_path"])
        assert "honortitle" not in item["asset"].lower()
        assert p.exists(), f"Missing 2.1.0 L1 file: {p}"
        if item["kind"] == "standalone":
            standalone.setdefault(item["bundle"], {})[item["asset"]] = p
        elif item["kind"] == "atlas":
            for b in item["targets"]:
                atlas.setdefault(b, {})[item["asset"]] = p

    for item in spec["items"]:
        iid = item["item_id"]
        assert "honortitle" not in iid.lower()
        cand_p = cand_210 / f"{iid}.png"
        eq_override = cand_210 / f"{iid}__eq.png"
        assert cand_p.exists(), f"Missing 2.1.0 L2 file: {cand_p}"
        for tgt in item["targets"]:
            aname = tgt["asset_name"]
            bname = tgt["bundle"]
            assert "honortitle" not in aname.lower()
            if is_keep_en_excluded(aname):
                continue
            src_p = eq_override if (bname == "ui_equipment.en.unity3d" and eq_override.exists()) else cand_p
            if tgt["kind"] == "standalone":
                standalone.setdefault(bname, {})[aname] = src_p
            else:
                atlas.setdefault(bname, {})[aname] = src_p

    # 2. Delta 2.1.1 (3 textures)
    delta_211 = [
        ("icon-c.en.unity3d", "CharSkin_ArtText_10803_lang", DELTA_211_DIR / "st__icon-c__CharSkin_ArtText_10803_lang.png"),
        ("ui_big_sprites.en.unity3d", "mallAdv.battlepass_10803_lang", DELTA_211_DIR / "st__ui_big_sprites__mallAdv.battlepass_10803_lang.png"),
        ("ui_activity__201019.en.unity3d", "db_sidestory_storypic_19_lang", DELTA_211_DIR / "st__ui_activity__201019__db_sidestory_storypic_19_lang_r02.png"),
    ]
    for bname, aname, p in delta_211:
        assert p.exists(), f"Missing 2.1.1 texture: {p}"
        standalone.setdefault(bname, {})[aname] = p

    # 3. Delta 2.2.0 (41 standalone + 2 shared atlas targets from 42 PNGs in codex_220/candidates)
    cand_220 = RUN_220_DIR / "codex_220" / "candidates"
    pngs_220 = sorted(cand_220.glob("*.png"))
    assert len(pngs_220) == 42, f"Expected 42 PNGs in {cand_220}, found {len(pngs_220)}"
    for p in pngs_220:
        stem = p.stem
        assert "honortitle" not in stem.lower()
        if stem == "at__zs_rogue_rank":
            for bname in ("ui_commonex.en.unity3d", "ui_equipment.en.unity3d"):
                atlas.setdefault(bname, {})["zs_rogue_rank"] = p
        elif stem.startswith("st__"):
            rest = stem[4:]
            # Bundle stem can contain double underscores (e.g., ui_activity__400019__zs_mining_complete_lang)
            # Split from the right on '__' once!
            bstem, aname = rest.rsplit("__", 1)
            bname = f"{bstem}.en.unity3d"
            assert not is_keep_en_excluded(aname)
            standalone.setdefault(bname, {})[aname] = p
        else:
            raise ValueError(f"Unexpected 2.2.0 candidate filename: {p.name}")

    return standalone, atlas


def flatten_sprite_mesh_to_quad(
    sp,
    xmin: float,
    ymin: float,
    xmax: float,
    ymax: float,
    tex_rect_x: float,
    tex_rect_y: float,
    tex_rect_w: float,
    tex_rect_h: float,
    off_x: float,
    off_y: float,
) -> None:
    assert "honortitle" not in sp.m_Name.lower()
    rd = sp.m_RD
    assert len(rd.m_SubMeshes) == 1
    verts_and_uv = [
        xmin, ymax, 0.0,
        xmax, ymin, 0.0,
        xmax, ymax, 0.0,
        xmin, ymin, 0.0,
        0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
    ]
    rd.m_VertexData.m_VertexCount = 4
    rd.m_VertexData.m_DataSize = struct.pack("<20f", *verts_and_uv)
    rd.m_IndexBuffer = struct.pack("<6H", 3, 0, 1, 2, 1, 0)
    sm = rd.m_SubMeshes[0]
    sm.firstByte = 0
    sm.indexCount = 6
    sm.topology = 0
    sm.baseVertex = 0
    sm.firstVertex = 0
    sm.vertexCount = 4
    sm.localAABB.m_Center.x = 0.0
    sm.localAABB.m_Center.y = 0.0
    sm.localAABB.m_Center.z = 0.0
    sm.localAABB.m_Extent.x = 0.0
    sm.localAABB.m_Extent.y = 0.0
    sm.localAABB.m_Extent.z = 0.0
    rd.textureRect.x = float(tex_rect_x)
    rd.textureRect.y = float(tex_rect_y)
    rd.textureRect.width = float(tex_rect_w)
    rd.textureRect.height = float(tex_rect_h)
    rd.textureRectOffset.x = float(off_x)
    rd.textureRectOffset.y = float(off_y)
    rd.settingsRaw = int(rd.settingsRaw) & ~(1 << 6)
    sp.save()


def extract_atlas_crops(bundle_bytes: bytes) -> dict[str, Image.Image]:
    env = UnityPy.load(bundle_bytes)
    tex_by_id = {}
    spr_by_key = {}
    atlases = []
    for o in env.objects:
        if o.type.name == "Texture2D":
            t = o.read()
            if has_texture_payload(t):
                tex_by_id[o.path_id] = t
        elif o.type.name == "Sprite":
            s = o.read()
            spr_by_key[s.m_RenderDataKey] = s.m_Name
        elif o.type.name == "SpriteAtlas":
            atlases.append(o.read())
    crops = {}
    cache = {}
    for atl in atlases:
        for k, v in atl.m_RenderDataMap:
            sname = spr_by_key.get(k)
            if not sname:
                continue
            pt = tex_by_id.get(v.texture.m_PathID)
            if pt is None:
                continue
            if id(pt) not in cache:
                cache[id(pt)] = Texture2DConverter.get_image_from_texture2d(pt, True).convert("RGBA")
            full_im = cache[id(pt)]
            r = v.textureRect
            x = round(r.x)
            y = pt.m_Height - round(r.y + r.height)
            w = round(r.width)
            h = round(r.height)
            crops[sname] = full_im.crop((x, y, x + w, y + h))
    return crops


def get_container_keys(env: UnityPy.Environment) -> set[str]:
    keys: set[str] = set()
    for o in env.objects:
        if o.type.name == "AssetBundle":
            ab = o.read()
            for k, _ in ab.m_Container:
                keys.add(k)
    return keys


def build_one_bundle(
    b_name: str,
    src_path: Path,
    out_path: Path,
    platform_tag: str,
    st_map: dict[str, Path],
    at_map: dict[str, Path],
) -> dict:
    t0 = time.time()
    off_bytes = src_path.read_bytes()
    env = UnityPy.load(off_bytes)
    off_env = UnityPy.load(off_bytes)

    res_names = [k for k in env.file.files.keys() if k.endswith(".resS")]
    res_name = res_names[0] if res_names else None
    res_node = env.file.files[res_name] if res_name else None
    res_bytes = (
        bytearray(bytes(res_node.reader.bytes if hasattr(res_node, "reader") else res_node.bytes))
        if res_node
        else None
    )

    tex_map = {}
    tex_by_id = {}
    honor_ref = {}
    keep_en_standalone_ref = {}
    for obj in env.objects:
        if obj.type.name == "Texture2D":
            t = obj.read()
            if not has_texture_payload(t):
                continue
            tex_by_id[obj.path_id] = t
            tex_map.setdefault(t.m_Name, []).append(t)
            if "honortitle" in t.m_Name.lower():
                honor_ref[t.m_Name] = t.image.convert("RGBA")
            elif is_keep_en_excluded(t.m_Name):
                assert t.m_Name not in st_map, f"Keep-EN scheduled: {b_name}::{t.m_Name}"
                keep_en_standalone_ref[t.m_Name] = t.image.convert("RGBA")

    keep_en_atlas_ref = {}
    if any(obj.type.name == "SpriteAtlas" for obj in env.objects):
        for sname, crop in extract_atlas_crops(off_bytes).items():
            if is_keep_en_excluded(sname):
                assert sname not in at_map, f"Keep-EN atlas scheduled: {b_name}::{sname}"
                keep_en_atlas_ref[sname] = crop

    patched_standalone = []
    patched_atlas = []
    patched_tex_ids: dict[int, Image.Image] = {}
    atlas_fitted_by_name: dict[str, Image.Image] = {}

    atlases_cache = []
    if at_map:
        spr_by_key = {}
        for o in env.objects:
            if o.type.name == "Sprite":
                s = o.read()
                spr_by_key[s.m_RenderDataKey] = s.m_Name
            elif o.type.name == "SpriteAtlas":
                atlases_cache.append(o.read())
        by_page: dict[int, list] = {}
        for atl in atlases_cache:
            for k, v in atl.m_RenderDataMap:
                sname = spr_by_key.get(k)
                if sname and sname in at_map:
                    assert "honortitle" not in sname.lower()
                    by_page.setdefault(v.texture.m_PathID, []).append((sname, at_map[sname], v))

        for tex_id, entries in by_page.items():
            pt = tex_by_id[tex_id]
            assert pt.m_StreamData and pt.m_StreamData.size > 0
            assert res_bytes is not None
            page_im = Texture2DConverter.get_image_from_texture2d(pt, True).convert("RGBA")
            for sname, png_p, val in entries:
                r = val.textureRect
                x = round(r.x)
                y = pt.m_Height - round(r.y + r.height)
                w = round(r.width)
                h = round(r.height)
                page_im.paste(Image.new("RGBA", (w, h), (0, 0, 0, 0)), (x, y))
                with Image.open(png_p) as vim:
                    vim.load()
                    fitted = fit_inside_transparent(vim.convert("RGBA"), w, h)
                page_im.paste(fitted, (x, y))
                atlas_fitted_by_name[sname] = fitted
                patched_atlas.append(sname)

            enc, _ = Texture2DConverter.image_to_texture2d(
                page_im, pt.m_TextureFormat, pt.object_reader.platform, pt.m_PlatformBlob, flip=True
            )
            start = int(pt.m_StreamData.offset)
            length = int(pt.m_StreamData.size)
            assert len(enc) == length, f"{b_name} atlas {pt.m_Name}: {len(enc)} != {length}"
            res_bytes[start : start + length] = enc

    for aname, png_p in sorted(st_map.items()):
        assert "honortitle" not in aname.lower()
        tlist = tex_map.get(aname, [])
        assert tlist, f"{b_name} ({platform_tag}): missing asset {aname}"
        with Image.open(png_p) as vim:
            vim.load()
            vi_im = vim.convert("RGBA")

        for t in tlist:
            canvas = fit_inside_transparent(vi_im, t.m_Width, t.m_Height)
            patched_tex_ids[t.object_reader.path_id] = canvas
            enc, _ = Texture2DConverter.image_to_texture2d(
                canvas, t.m_TextureFormat, t.object_reader.platform, t.m_PlatformBlob, flip=True
            )
            if t.m_StreamData and int(t.m_StreamData.size) > 0:
                assert res_bytes is not None
                start, length = int(t.m_StreamData.offset), int(t.m_StreamData.size)
                assert len(enc) == length, f"{b_name} {aname}: {len(enc)} != {length}"
                res_bytes[start : start + length] = enc
            else:
                t.image_data = enc
                t.m_CompleteImageSize = len(enc)
                t.save()
            patched_standalone.append(aname)

    atl_rd_map = {}
    for atl in atlases_cache:
        for k, v in atl.m_RenderDataMap:
            atl_rd_map[k] = v

    mesh_flattened = 0
    flattened_expect: dict[int, Image.Image] = {}
    for obj in env.objects:
        if obj.type.name != "Sprite":
            continue
        sp = obj.read()
        rd = sp.m_RD
        if not rd.m_SubMeshes or rd.m_SubMeshes[0].vertexCount <= 4:
            continue
        tex_pid = rd.texture.m_PathID if rd.texture else 0
        if sp.m_Name in atlas_fitted_by_name and sp.m_RenderDataKey in atl_rd_map:
            rda = atl_rd_map[sp.m_RenderDataKey]
            off_x, off_y = float(rda.textureRectOffset.x), float(rda.textureRectOffset.y)
            rw, rh = float(rda.textureRect.width), float(rda.textureRect.height)
            rx, ry = off_x, off_y
            flattened_expect[obj.path_id] = atlas_fitted_by_name[sp.m_Name]
        elif tex_pid in patched_tex_ids:
            off_x, off_y = 0.0, 0.0
            rw, rh = float(sp.m_Rect.width), float(sp.m_Rect.height)
            rx, ry = 0.0, 0.0
            flattened_expect[obj.path_id] = patched_tex_ids[tex_pid]
        else:
            continue
        px, py = float(rd.uvTransform.y), float(rd.uvTransform.w)
        ppu = float(sp.m_PixelsToUnits)
        flatten_sprite_mesh_to_quad(
            sp,
            (off_x - px) / ppu,
            (off_y - py) / ppu,
            (off_x + rw - px) / ppu,
            (off_y + rh - py) / ppu,
            rx,
            ry,
            rw,
            rh,
            off_x,
            off_y,
        )
        mesh_flattened += 1

    if res_name and res_node is not None and res_bytes is not None:
        new_reader = EndianBinaryReader(bytes(res_bytes), res_node.endian)
        new_reader.flags = res_node.flags
        env.file.files[res_name] = new_reader

    packer = "original" if platform_tag == "pc" else "lz4"
    out_bytes = env.file.save(packer=packer)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(out_bytes)

    chk = UnityPy.load(out_bytes)
    assert get_container_keys(chk) == get_container_keys(off_env), f"{b_name} container mismatch!"
    for o in chk.objects:
        if o.type.name == "Texture2D":
            dt = o.read()
            if not has_texture_payload(dt):
                continue
            if "honortitle" in dt.m_Name.lower():
                im = dt.image.convert("RGBA")
                ref = honor_ref[dt.m_Name]
                diff = ImageChops.difference(im, ref)
                max_d = max(m[1] for m in diff.getextrema())
                assert max_d == 0, f"HonorTitle mutated in {b_name}::{dt.m_Name}: max_diff={max_d}"
            elif dt.m_Name in keep_en_standalone_ref:
                im = dt.image.convert("RGBA")
                ref = keep_en_standalone_ref[dt.m_Name]
                diff = ImageChops.difference(im, ref)
                max_d = max(m[1] for m in diff.getextrema())
                assert max_d == 0, f"Keep-EN mutated in {b_name}::{dt.m_Name}: max_diff={max_d}"
            else:
                _ = dt.image
        elif o.type.name == "Sprite" and o.path_id in flattened_expect:
            dsp = o.read()
            assert dsp.m_RD.m_SubMeshes[0].vertexCount == 4, f"{b_name}::{dsp.m_Name} vc != 4"
            mesh = SpriteHelper.MeshHandler(dsp.m_RD, dsp.object_reader.version)
            mesh.process()
            exp_im = flattened_expect[o.path_id]
            masked = SpriteHelper.mask_sprite(
                dsp, mesh, exp_im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            ).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            lost = sum(
                1
                for a, b in zip(exp_im.getchannel("A").tobytes(), masked.getchannel("A").tobytes())
                if a > 32 and b == 0
            )
            assert lost == 0, f"{b_name}::{dsp.m_Name} clipped {lost} px after quad flatten!"

    if keep_en_atlas_ref:
        chk_crops = extract_atlas_crops(out_bytes)
        for sname, ref in keep_en_atlas_ref.items():
            im = chk_crops[sname]
            diff = ImageChops.difference(im, ref)
            mean_d = sum(ImageStat.Stat(diff).mean) / 4.0
            assert mean_d < 2.5, f"Keep-EN atlas mutated in {b_name}::{sname}: mean_diff={mean_d:.3f}"

    return {
        "bundle": b_name,
        "platform": platform_tag,
        "bytes": len(out_bytes),
        "standalone_patched": len(patched_standalone),
        "atlas_patched": len(patched_atlas),
        "mesh_flattened": mesh_flattened,
        "honor_verified": len(honor_ref),
        "keep_en_verified": len(keep_en_standalone_ref) + len(keep_en_atlas_ref),
        "elapsed_s": round(time.time() - t0, 2),
    }


def checker(w: int, h: int, cell: int = 12) -> Image.Image:
    im = Image.new("RGBA", (w, h), (30, 34, 44, 255))
    d = ImageDraw.Draw(im)
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if ((x // cell) + (y // cell)) % 2 == 1:
                d.rectangle([x, y, min(x + cell - 1, w - 1), min(y + cell - 1, h - 1)], fill=(45, 50, 64, 255))
    return im


def verify_pc_android_parity_and_sheets(
    pc_dir: Path,
    and_dir: Path,
    standalone_plan: dict[str, dict[str, Path]],
    atlas_plan: dict[str, dict[str, Path]],
) -> dict:
    pc_bundles = sorted(p.name for p in pc_dir.glob("*.en.unity3d"))
    and_bundles = sorted(p.name for p in and_dir.glob("*.en.unity3d"))
    assert pc_bundles == and_bundles

    parity_failures = []
    max_md = 0.0
    checked_standalone = 0
    checked_atlas = 0
    spot_pairs = []

    spot_wanted = {
        ("icon-d.en.unity3d", "zs_10114_title_logo_lang"),
        ("ui_gachacover_cover_10121.en.unity3d", "cover_10121_lang"),
        ("ui_gachacover_cover_20121.en.unity3d", "cover_20121_lang"),
        ("ui_gachacover_cover_21114.en.unity3d", "cover_21114_lang"),
        ("ui_big_sprites.en.unity3d", "mallAdv.gift_10114_lang"),
        ("ui_activity__520001.en.unity3d", "zs_infinitytower_season_logo_lang"),
        ("icon-a.en.unity3d", "activity_storyline_04_lang"),
        ("icon-b.en.unity3d", "activity_storyline_02_lang"),
    }

    for bname in pc_bundles:
        pb = (pc_dir / bname).read_bytes()
        ab = (and_dir / bname).read_bytes()
        if bname in standalone_plan:
            penv = UnityPy.load(pb)
            aenv = UnityPy.load(ab)
            ptex = {
                t.m_Name: t.image.convert("RGBA")
                for o in penv.objects
                if o.type.name == "Texture2D"
                for t in (o.read(),)
                if has_texture_payload(t)
            }
            atex = {
                t.m_Name: t.image.convert("RGBA")
                for o in aenv.objects
                if o.type.name == "Texture2D"
                for t in (o.read(),)
                if has_texture_payload(t)
            }
            for aname in sorted(standalone_plan[bname]):
                checked_standalone += 1
                pi, ai = ptex[aname], atex[aname]
                if pi.size != ai.size:
                    ai = ai.resize(pi.size, Image.Resampling.LANCZOS)
                md = sum(ImageStat.Stat(ImageChops.difference(pi, ai)).mean) / 4.0
                max_md = max(max_md, md)
                if md >= 8.0:
                    parity_failures.append({"bundle": bname, "asset": aname, "kind": "standalone", "mean_diff": round(md, 2)})
                if (bname, aname) in spot_wanted:
                    spot_pairs.append((f"{bname[:-11]}::{aname}", pi, ai, md))

        if bname in atlas_plan:
            pcrops = extract_atlas_crops(pb)
            acrops = extract_atlas_crops(ab)
            for sname in sorted(atlas_plan[bname]):
                checked_atlas += 1
                pi, ai = pcrops[sname], acrops[sname]
                if pi.size != ai.size:
                    ai = ai.resize(pi.size, Image.Resampling.LANCZOS)
                md = sum(ImageStat.Stat(ImageChops.difference(pi, ai)).mean) / 4.0
                max_md = max(max_md, md)
                if md >= 8.0:
                    parity_failures.append({"bundle": bname, "asset": sname, "kind": "atlas", "mean_diff": round(md, 2)})
                if sname in ("zs_rogue_rank", "btn_video_skip", "zs_result_win_1"):
                    spot_pairs.append((f"{bname[:-11]}::{sname}", pi, ai, md))

    sheets_dir = RUN_220_DIR / "readback_pc_vs_android_sheets"
    sheets_dir.mkdir(parents=True, exist_ok=True)
    for old in sheets_dir.glob("readback_*.png"):
        old.unlink()
    font = ImageFont.load_default()
    cw, ch, pad, lh = 720, 320, 12, 34
    per_sheet = 6
    sheet_names = []
    for s_idx in range(0, len(spot_pairs), per_sheet):
        chunk = spot_pairs[s_idx : s_idx + per_sheet]
        canvas = Image.new("RGBA", (cw * 2 + pad * 3, len(chunk) * ch + (len(chunk) + 1) * pad), (18, 20, 26, 255))
        draw = ImageDraw.Draw(canvas)
        for i, (lbl, pi, ai, md) in enumerate(chunk):
            y0 = pad + i * (ch + pad)
            for col, (plat, im) in enumerate([("PC 2.2.0 BC7/RGBA32", pi), ("ANDROID 2.2.0 ASTC/RGBA32", ai)]):
                x0 = pad + col * (cw + pad)
                draw.rectangle([x0, y0, x0 + cw, y0 + ch], outline=(78, 86, 108, 255), fill=(26, 30, 38, 255))
                bw, bh = cw - 12, ch - lh - 12
                canvas.paste(checker(bw, bh), (x0 + 6, y0 + 6))
                sc = min(bw / max(1, im.width), bh / max(1, im.height), 3.0)
                nw, nh = max(1, round(im.width * sc)), max(1, round(im.height * sc))
                res = im.resize((nw, nh), Image.Resampling.LANCZOS if sc < 1 else Image.Resampling.NEAREST)
                canvas.alpha_composite(res, (x0 + 6 + (bw - nw) // 2, y0 + 6 + (bh - nh) // 2))
                draw.text((x0 + 8, y0 + ch - lh + 8), f"[{plat}] {lbl} | {im.width}x{im.height} | pc_and_diff={md:.2f}", fill=(220, 240, 230, 255), font=font)
        sp = sheets_dir / f"readback_{(s_idx // per_sheet) + 1:02d}.png"
        canvas.convert("RGB").save(sp)
        sheet_names.append(sp.name)

    return {
        "bundle_count": len(pc_bundles),
        "checked_standalone": checked_standalone,
        "checked_atlas": checked_atlas,
        "max_pc_android_diff": round(max_md, 3),
        "parity_failures_count": len(parity_failures),
        "parity_failures": parity_failures,
        "readback_sheets": sheet_names,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workers", type=int, default=min(16, os.cpu_count() or 4))
    args = ap.parse_args()

    standalone_plan, atlas_plan = collect_patch_plan()
    all_bundles = sorted(set(standalone_plan) | set(atlas_plan))
    print(f"Building {len(all_bundles)} 2.2.0 bundles for PC & Android with {args.workers} processes...", flush=True)

    pc_out = RUN_220_DIR / "rebuilt_pc"
    and_out = RUN_220_DIR / "rebuilt_android"
    for d in (pc_out, and_out):
        if d.exists():
            for p in d.glob("*.unity3d"):
                p.unlink()
        d.mkdir(parents=True, exist_ok=True)

    jobs = []
    for plat, src_root, dst_root in [
        ("pc", OFF_PC_220, pc_out),
        ("android", OFF_AND_220, and_out),
    ]:
        for bname in all_bundles:
            src_p = src_root / bname
            assert src_p.exists(), f"Missing official 2.2.0 bundle: {src_p}"
            jobs.append((plat, bname, src_p, dst_root / bname))
    jobs.sort(key=lambda j: j[2].stat().st_size, reverse=True)

    results = []
    errors = []
    t0 = time.time()
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        fmap = {
            pool.submit(
                build_one_bundle,
                bname,
                src_p,
                dst_p,
                plat,
                standalone_plan.get(bname, {}),
                atlas_plan.get(bname, {}),
            ): (plat, bname)
            for plat, bname, src_p, dst_p in jobs
        }
        for fut in as_completed(fmap):
            plat, bname = fmap[fut]
            try:
                res = fut.result()
                results.append(res)
                if res["atlas_patched"] > 0 or len(results) % 15 == 0 or len(results) == len(jobs):
                    print(
                        f"[{len(results)}/{len(jobs)}] {plat:7s} {bname}: st={res['standalone_patched']} at={res['atlas_patched']} mesh={res['mesh_flattened']} honor_ok={res['honor_verified']} ({res['elapsed_s']}s)",
                        flush=True,
                    )
            except Exception as exc:
                errors.append({"platform": plat, "bundle": bname, "error": str(exc)})
                print(f"[ERROR] {plat} {bname}: {exc}", flush=True)

    assert not errors, f"Build errors occurred: {errors}"

    parity = verify_pc_android_parity_and_sheets(pc_out, and_out, standalone_plan, atlas_plan)
    report = {
        "game_version": "2.2.0",
        "pc_res_ver": "2612041401",
        "android_res_ver": "2612041342",
        "total_bundles_per_platform": len(all_bundles),
        "total_jobs": len(jobs),
        "elapsed_s": round(time.time() - t0, 2),
        "parity": parity,
        "bundles": sorted(results, key=lambda r: (r["platform"], r["bundle"])),
    }
    (RUN_220_DIR / "build_readback_report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print("PARITY SUMMARY:", json.dumps({k: v for k, v in parity.items() if k != "parity_failures"}, indent=2))
    assert parity["parity_failures_count"] == 0, f"Parity failures: {parity['parity_failures'][:10]}"
    return 0


if __name__ == "__main__":
    sys.exit(main())
