#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build unified official 2.3.1 archives (data_patched_vi.arcx, lua_patched_vi.arcx, Videos/*.srt)
by merging the translators' zip onto Official 2.3.0 with AmeeVH 2.3.0 fallback:

- Everything present in the translators' zip takes precedence (overrides Amee).
- Anything absent from the zip falls back to AmeeVH 2.3.0, then Official 2.3.0.
- Binary protobuf tables, CN JSON tables, non-text system JSON tables, and system Lua/.proto
  entries are preserved 100% byte-for-byte from immutable Official 2.3.0.
- Textures (AssetBundles) are untouched (AmeeVH 2.3.0 textures preserved 100%).
- Fixes Lua 5.3 SETTABLE_B/SETTABLE_C RK index >= 256 overflow via lossless constant-slot swap
  with LOADK/LOADKX-only constants < 256, and verifies 100% bytecode VM readback across all 706
  Lua scripts.
"""
from __future__ import annotations

import argparse
import collections
import concurrent.futures
import hashlib
import json
import shutil
import struct
import sys
import tempfile
import time
import zipfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

from arcx_adapter import ArcxArchive, XXTEA_KEY, repack_archive, xxtea_decrypt, xxtea_encrypt  # noqa: E402
from build_h2so4_220 import (  # noqa: E402
    VOICE_SUBTITLES_HASH,
    LuaLiteralParser,
    TracedValue,
    eval_proto_traced,
    make_lua_str_const,
    strip_traced,
)
from keep_en_names import H as KEEP_H, SERVER_UITEXT  # noqa: E402
from test_lua_roundtrip import Lua53Chunk, serialize_proto  # noqa: E402


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def patch_lua_proto_lossless(proto: dict, target_tbl: dict[Any, Any], script_name: str) -> dict[str, int]:
    """Patch a Lua 5.3 literal-table proto in place so VM evaluation equals target_tbl 100%.

    Handles shared string constants (splitting when a constant is referenced both as a key or
    at multiple positions with different target values) AND safely handles SETTABLE_B / SETTABLE_C
    RK 8-bit constant limit (< 256) by swapping with a LOADK/LOADKX-only constant slot < 256.
    """
    traced_off = eval_proto_traced(proto)
    assignments: list[tuple[tuple[int, str, int], bytes]] = []

    def walk(off_node: Any, tgt_node: Any, path_str: str) -> None:
        if isinstance(off_node, TracedValue):
            prov = off_node.prov
            off_raw = off_node.val
            if isinstance(off_raw, dict):
                if not isinstance(tgt_node, dict):
                    raise ValueError(f"{script_name}:{path_str}: expected dict, got {type(tgt_node)}")
                walk(off_raw, tgt_node, path_str)
                return
            if isinstance(off_raw, tuple) and off_raw[0] == "bytes":
                if not (isinstance(tgt_node, tuple) and tgt_node[0] == "bytes"):
                    raise ValueError(f"{script_name}:{path_str}: expected string bytes, got {tgt_node!r}")
                if prov is None:
                    raise ValueError(f"{script_name}:{path_str}: missing provenance for string leaf")
                assignments.append((prov, tgt_node[1]))
                return
            if off_raw != tgt_node:
                if (
                    isinstance(off_raw, (int, float))
                    and isinstance(tgt_node, (int, float))
                    and abs(float(off_raw) - float(tgt_node)) < 1e-9
                ):
                    return
                raise ValueError(f"{script_name}:{path_str}: scalar mismatch off={off_raw!r} vs tgt={tgt_node!r}")
            return

        if isinstance(off_node, dict):
            if not isinstance(tgt_node, dict):
                raise ValueError(f"{script_name}:{path_str}: expected dict")
            if set(off_node.keys()) != set(tgt_node.keys()):
                only_off = list(set(off_node.keys()) - set(tgt_node.keys()))[:5]
                only_tgt = list(set(tgt_node.keys()) - set(off_node.keys()))[:5]
                raise ValueError(f"{script_name}:{path_str}: key mismatch only_off={only_off} only_tgt={only_tgt}")
            for k, ov in off_node.items():
                walk(ov, tgt_node[k], f"{path_str}.{k!r}")
            return

        raise ValueError(f"{script_name}:{path_str}: unexpected node {type(off_node)}")

    walk(traced_off, target_tbl, "root")

    by_prov: dict[tuple[int, str, int], bytes] = {}
    for prov, b_val in assignments:
        if prov in by_prov and by_prov[prov] != b_val:
            raise ValueError(f"{script_name}: single instruction {prov} produced multiple leaves with different values!")
        by_prov[prov] = b_val

    by_k: dict[int, list[tuple[tuple[int, str, int], bytes]]] = collections.defaultdict(list)
    for prov, b_val in by_prov.items():
        by_k[prov[2]].append((prov, b_val))

    insts = list(struct.unpack(f"<{proto['sizecode']}I", proto["code"]))
    consts = list(proto["constants"])
    splits = 0
    replaced = 0
    swaps = 0

    def scan_k_refs() -> tuple[dict[int, list[tuple[int, str]]], set[int]]:
        """Map k_idx -> list of (pc, kind) references, plus set of k_idx referenced by SETTABLE RK."""
        refs: dict[int, list[tuple[int, str]]] = collections.defaultdict(list)
        rk_used: set[int] = set()
        pc = 0
        while pc < len(insts):
            ins = insts[pc]
            op = ins & 63
            b = (ins >> 23) & 511
            c = (ins >> 14) & 511
            bx = ins >> 14
            if op == 1:  # LOADK
                refs[bx].append((pc, "LOADK"))
            elif op == 2:  # LOADKX
                pc += 1
                k_i = insts[pc] >> 6
                refs[k_i].append((pc - 1, "LOADKX"))
            elif op == 10:  # SETTABLE
                if b & 256:
                    kb = b & 255
                    refs[kb].append((pc, "SETTABLE_B"))
                    rk_used.add(kb)
                if c & 256:
                    kc = c & 255
                    refs[kc].append((pc, "SETTABLE_C"))
                    rk_used.add(kc)
            pc += 1
        return refs, rk_used

    refs_map, rk_used_set = scan_k_refs()
    k_ref_count = {k: len(v) for k, v in refs_map.items()}
    # Track prov->current_k in case a slot swap relocates an instruction we haven't processed yet
    prov_to_current_k: dict[tuple[int, str], int] = {
        (pc, kind): k for k, lst in refs_map.items() for (pc, kind) in lst
    }

    def rewrite_inst_const(p_idx: int, kind: str, new_k: int) -> None:
        ins = insts[p_idx]
        op = ins & 63
        a = (ins >> 6) & 255
        b = (ins >> 23) & 511
        c = (ins >> 14) & 511
        if kind == "LOADK":
            if new_k >= (1 << 18):
                raise ValueError(f"{script_name}: LOADK overflow {new_k}")
            insts[p_idx] = 1 | (a << 6) | (new_k << 14)
        elif kind == "LOADKX":
            insts[p_idx + 1] = 46 | (new_k << 6)
        elif kind == "SETTABLE_C":
            if new_k >= 256:
                raise ValueError(f"{script_name}: SETTABLE_C RK overflow new_k={new_k} at pc={p_idx}")
            new_c = 256 | new_k
            insts[p_idx] = op | (a << 6) | (new_c << 14) | (b << 23)
        elif kind == "SETTABLE_B":
            if new_k >= 256:
                raise ValueError(f"{script_name}: SETTABLE_B RK overflow new_k={new_k} at pc={p_idx}")
            new_b = 256 | new_k
            insts[p_idx] = op | (a << 6) | (c << 14) | (new_b << 23)
        else:
            raise ValueError(f"Unknown prov kind {kind}")
        prov_to_current_k[(p_idx, kind)] = new_k

    # Keep a live mapping of original k_idx -> current k_idx (in case a low slot is evacuated)
    orig_k_loc: dict[int, int] = {i: i for i in range(len(consts))}
    evacuated_slots: set[int] = set()

    # Track SETTABLE_B/SETTABLE_C instructions that need a constant >= 256 loaded via a temp register
    pending_rk_loads: dict[int, list[tuple[str, int]]] = collections.defaultdict(list)
    rk_loads_inserted = 0

    def allocate_const(b_val: bytes, needs_rk: bool) -> int:
        idx = len(consts)
        consts.append(make_lua_str_const(b_val))
        return idx

    for orig_k_idx, items in by_k.items():
        k_idx = orig_k_loc[orig_k_idx]
        orig_bytes = consts[k_idx][1][1]
        has_external_key_ref = len(items) < k_ref_count.get(orig_k_idx, 0)
        distinct_vals: list[bytes] = []
        for _prov, bv in items:
            if bv not in distinct_vals:
                distinct_vals.append(bv)

        if not has_external_key_ref and len(distinct_vals) == 1:
            if distinct_vals[0] != orig_bytes:
                consts[k_idx] = make_lua_str_const(distinct_vals[0])
                replaced += 1
            continue

        base_val = orig_bytes if has_external_key_ref else distinct_vals[0]
        if base_val != orig_bytes:
            consts[k_idx] = make_lua_str_const(base_val)
            replaced += 1

        new_k_for_val: dict[bytes, int] = {base_val: k_idx}
        for prov, bv in items:
            p_idx, kind, _ = prov
            needs_rk = kind in ("SETTABLE_B", "SETTABLE_C")
            if bv == base_val:
                if prov_to_current_k.get((p_idx, kind)) != k_idx:
                    rewrite_inst_const(p_idx, kind, k_idx)
                continue
            target_idx = new_k_for_val.get(bv)
            if target_idx is None:
                target_idx = allocate_const(bv, needs_rk=needs_rk)
                new_k_for_val[bv] = target_idx
            if needs_rk and target_idx >= 256:
                pending_rk_loads[p_idx].append((kind, target_idx))
            else:
                rewrite_inst_const(p_idx, kind, target_idx)
            splits += 1

    if pending_rk_loads:
        # Allocate up to 2 spare registers (1 for B if needed, 1 for C if needed)
        need_b = any(k == "SETTABLE_B" for lst in pending_rk_loads.values() for k, _ in lst)
        need_c = any(k == "SETTABLE_C" for lst in pending_rk_loads.values() for k, _ in lst)
        reg_b = proto["maxstacksize"] if need_b else -1
        if need_b:
            proto["maxstacksize"] += 1
        reg_c = proto["maxstacksize"] if need_c else -1
        if need_c:
            proto["maxstacksize"] += 1
        if proto["maxstacksize"] > 250:
            raise ValueError(f"{script_name}: maxstacksize overflow ({proto['maxstacksize']})")

        old_lineinfo = proto["lineinfo"]
        has_lines = len(old_lineinfo) == len(insts) * 4
        new_insts: list[int] = []
        new_lines = bytearray()
        for pc_i, ins in enumerate(insts):
            ln_slice = old_lineinfo[pc_i * 4 : (pc_i + 1) * 4] if has_lines else b""
            if pc_i in pending_rk_loads:
                op = ins & 63
                a = (ins >> 6) & 255
                b = (ins >> 23) & 511
                c = (ins >> 14) & 511
                for kind, k_target in pending_rk_loads[pc_i]:
                    r = reg_b if kind == "SETTABLE_B" else reg_c
                    if k_target < (1 << 18):
                        new_insts.append(1 | (r << 6) | (k_target << 14))  # LOADK r, k_target
                        if has_lines:
                            new_lines.extend(ln_slice)
                    else:
                        new_insts.append(2 | (r << 6))  # LOADKX r
                        new_insts.append(46 | (k_target << 6))  # EXTRAARG k_target
                        if has_lines:
                            new_lines.extend(ln_slice)
                            new_lines.extend(ln_slice)
                    if kind == "SETTABLE_B":
                        b = r
                    else:
                        c = r
                    rk_loads_inserted += 1
                ins = op | (a << 6) | (c << 14) | (b << 23)
            new_insts.append(ins)
            if has_lines:
                new_lines.extend(ln_slice)
        insts = new_insts
        proto["sizecode"] = len(insts)
        if has_lines:
            proto["sizeline"] = len(insts)
            proto["lineinfo"] = bytes(new_lines)

    proto["constants"] = consts
    proto["code"] = struct.pack(f"<{len(insts)}I", *insts)

    verify_tbl = strip_traced(eval_proto_traced(proto))
    if verify_tbl != target_tbl:
        raise AssertionError(f"{script_name}: VM readback mismatch after patching!")

    return {"replaced": replaced, "splits": splits, "rk_loads": rk_loads_inserted}


def _patch_one_lua_worker(args_tuple: tuple[int, str, bytes, dict[Any, Any]]) -> tuple[int, bytes, dict[str, int]]:
    h_int, sname, enc_orig, tgt_tbl = args_tuple
    dec_orig = xxtea_decrypt(enc_orig, XXTEA_KEY)
    chunk = Lua53Chunk(dec_orig)
    hdr = chunk.read_bytes(33)
    up = chunk.read_byte()
    proto = chunk.parse_proto()
    res = patch_lua_proto_lossless(proto, tgt_tbl, sname)
    rebuilt_plain = hdr + bytes([up]) + serialize_proto(proto)
    payload = xxtea_encrypt(rebuilt_plain, XXTEA_KEY)
    chk = Lua53Chunk(xxtea_decrypt(payload, XXTEA_KEY))
    chk.read_bytes(34)
    chk_proto = chk.parse_proto()
    assert strip_traced(eval_proto_traced(chk_proto)) == tgt_tbl, f"Readback failed on {sname}"
    return h_int, payload, res


def build_unified_231(zip_path: Path, backup_tag: str, skip_data: bool = False) -> dict[str, Any]:
    off_data = ROOT / "work" / "official_230_2612221810" / "Tables" / "data.arcx"
    off_lua = ROOT / "work" / "official_230_2612221810" / "Scripts" / "lua.arcx"
    dist_dir = ROOT / "dist"
    amee_data = dist_dir / "data_patched_vi.arcx"
    amee_lua = dist_dir / "lua_patched_vi.arcx"
    dist_videos = dist_dir / "Videos"

    # 0. Backup current dist/ data, lua, Videos, and retire H2SO4 split files (only if not already backed up)
    backup_dir = ROOT / "backups" / backup_tag
    if not (backup_dir / "data_patched_vi.arcx").is_file():
        backup_dir.mkdir(parents=True, exist_ok=True)
        for fname in (
            "data_patched_vi.arcx",
            "lua_patched_vi.arcx",
            "patch_manifest.json",
            "android_patch_manifest.json",
            "SHA256SUMS.txt",
            "data_h2so4_vi.arcx",
            "lua_h2so4_vi.arcx",
            "patch_manifest_h2so4.json",
            "android_patch_manifest_h2so4.json",
        ):
            src = dist_dir / fname
            if src.is_file():
                shutil.copy2(src, backup_dir / fname)
        if dist_videos.is_dir():
            shutil.copytree(dist_videos, backup_dir / "Videos", dirs_exist_ok=True)

    # Read backed-up Amee 2.3.0 as fallback base so we never read from the file we overwrite
    amee_data_base = backup_dir / "data_patched_vi.arcx"
    amee_lua_base = backup_dir / "lua_patched_vi.arcx"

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

    # Parse zip contents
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

    # 1. Build unified data_patched_vi.arcx (Official 2.3.0 -> Amee 2.3.0 fallback -> Zip override)
    data_stats = collections.Counter()
    if not skip_data:
        d_off_arc = ArcxArchive(off_data)
        d_off_raw = off_data.read_bytes()
        d_amee_arc = ArcxArchive(amee_data_base)
        d_amee_raw = amee_data_base.read_bytes()
        amee_d_by_h = {e["hash_hex"].lower(): e for e in d_amee_arc.entries}

        with tempfile.TemporaryDirectory(prefix="build_unified_data_") as tmp_d:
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
                    amee_e = amee_d_by_h.get(h_hex)
                    amee_obj = (
                        json.loads(xxtea_decrypt(d_amee_arc.extract_entry(amee_e, d_amee_raw), XXTEA_KEY).decode("utf-8"))
                        if amee_e
                        else {}
                    )
                    z_obj = zip_en_tables[h_hex]
                    merged: dict[str, Any] = {}
                    for k, off_val in off_obj.items():
                        if k in z_obj:
                            merged[k] = z_obj[k]
                            data_stats["en_keys_from_zip"] += 1
                        elif k in amee_obj:
                            merged[k] = amee_obj[k]
                            data_stats["en_keys_fallback_amee"] += 1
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
                    amee_e = amee_d_by_h.get(h_hex)
                    amee_v = (
                        json.loads(xxtea_decrypt(d_amee_arc.extract_entry(amee_e, d_amee_raw), XXTEA_KEY).decode("utf-8"))
                        if amee_e
                        else {}
                    )
                    merged_v = {**off_v, **amee_v, **zip_voice}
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
            staged_data.replace(amee_data)

    print(f"[DATA] Ready {amee_data} ({amee_data.stat().st_size:,} bytes): {dict(data_stats)}", flush=True)

    # 2. Build unified lua_patched_vi.arcx in parallel across CPU cores
    l_off_arc = ArcxArchive(off_lua)
    l_off_raw = off_lua.read_bytes()

    lua_stats = collections.Counter()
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

    with tempfile.TemporaryDirectory(prefix="build_unified_lua_") as tmp_l:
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
        staged_lua.replace(amee_lua)

    print(f"[LUA] Built {amee_lua} ({amee_lua.stat().st_size:,} bytes): {dict(lua_stats)}", flush=True)

    # 3. Remove retired split H2SO4 artifacts from dist/ (already backed up to backup_dir)
    retired = []
    for fname in (
        "data_h2so4_vi.arcx",
        "lua_h2so4_vi.arcx",
        "patch_manifest_h2so4.json",
        "android_patch_manifest_h2so4.json",
    ):
        p = dist_dir / fname
        if p.is_file():
            p.unlink()
            retired.append(fname)

    summary = {
        "backup_dir": str(backup_dir),
        "zip_path": str(zip_path),
        "zip_sha256": sha256_file(zip_path),
        "data_patched_vi": {
            "path": str(amee_data),
            "size_bytes": amee_data.stat().st_size,
            "sha256": sha256_file(amee_data),
            "stats": dict(data_stats),
        },
        "lua_patched_vi": {
            "path": str(amee_lua),
            "size_bytes": amee_lua.stat().st_size,
            "sha256": sha256_file(amee_lua),
            "stats": dict(lua_stats),
        },
        "videos_srt_updated": sorted(srt_written),
        "retired_h2so4_dist_files": retired,
    }
    report_path = ROOT / "work" / "runs" / "merge_unified_231_20261228" / "BUILD_UNIFIED_231_SUMMARY.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--zip", required=True, type=Path)
    ap.add_argument("--backup-tag", default=f"pre_unified_231_{time.strftime('%Y%m%d_%H%M%S')}")
    ap.add_argument("--skip-data", action="store_true")
    args = ap.parse_args()
    build_unified_231(args.zip, args.backup_tag, skip_data=args.skip_data)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
