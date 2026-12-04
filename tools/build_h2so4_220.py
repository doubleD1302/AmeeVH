#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build and verify H2SO4 2.2.0 archives (data_h2so4_vi.arcx & lua_h2so4_vi.arcx)
from stellasora_vi.zip onto immutable official 2.2.0 archives.

Guarantees:
1. data_h2so4_vi.arcx (1,064 entries):
   - Preserves all 563 binary protobuf tables, 249 CN JSON tables, and 2 non-text system
     JSON tables (SkinAndCGOffsetConfig, VoiceDurationConfig) 100% official 2.2.0.
   - Overlays all 249 en_us/*.json tables + bubble/_en/bubbledata.json (VoiceSubtitles)
     onto official 2.2.0 keysets so zero 2.2.0 keys can ever be missing while preserving
     100% of H2SO4's Vietnamese strings verbatim.
2. lua_h2so4_vi.arcx (2,962 entries):
   - Preserves all 2,288 system Lua scripts & .proto descriptors byte-for-byte from official 2.2.0.
   - Compiles/patches all 674 Config/*.lua + Preset/*.lua literal tables onto official 2.2.0
     Lua 5.3 64-bit bytecode, automatically splitting shared string constants (LOADK, LOADKX,
     SETTABLE RK) when two table positions share an English constant but differ in H2SO4 VI.
   - Verifies 100% structural & byte-level deep equality across all 674 scripts via bytecode VM
     evaluation readback.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import re
import shutil
import struct
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

from arcx_adapter import ArcxArchive, XXTEA_KEY, repack_archive, xxtea_decrypt, xxtea_encrypt  # noqa: E402
from test_lua_roundtrip import Lua53Chunk, serialize_proto  # noqa: E402

VOICE_SUBTITLES_HASH = "0x80911df3a563e0f3"


# ---------------------------------------------------------------------------
# Lossless Lua 5.3 literal table lexer & parser (preserves raw bytes for \ddd)
# ---------------------------------------------------------------------------
class LuaLiteralParser:
    def __init__(self, src: bytes, name: str = "<lua>"):
        if src.startswith(b"\xef\xbb\xbf"):
            src = src[3:]
        self.src = src
        self.n = len(src)
        self.pos = 0
        self.name = name

    def _skip_ws_and_comments(self) -> None:
        s = self.src
        n = self.n
        p = self.pos
        while p < n:
            b = s[p]
            if b in (32, 9, 10, 13):
                p += 1
                continue
            if b == 45 and p + 1 < n and s[p + 1] == 45:  # '--'
                p += 2
                if p < n and s[p] == 91:  # check long comment --[=[
                    eq = 0
                    q = p + 1
                    while q < n and s[q] == 61:
                        eq += 1
                        q += 1
                    if q < n and s[q] == 91:
                        close = b"]" + (b"=" * eq) + b"]"
                        end = s.find(close, q + 1)
                        p = n if end == -1 else end + len(close)
                        continue
                nl = s.find(b"\n", p)
                p = n if nl == -1 else nl + 1
                continue
            break
        self.pos = p

    def _peek(self) -> int:
        self._skip_ws_and_comments()
        return self.src[self.pos] if self.pos < self.n else -1

    def _expect_byte(self, ch: int) -> None:
        self._skip_ws_and_comments()
        if self.pos >= self.n or self.src[self.pos] != ch:
            got = self.src[self.pos : self.pos + 20]
            raise ValueError(f"{self.name}:{self.pos}: expected {chr(ch)!r}, got {got!r}")
        self.pos += 1

    def _parse_short_string(self) -> bytes:
        s = self.src
        n = self.n
        quote = s[self.pos]
        p = self.pos + 1
        out = bytearray()
        esc_map = {
            ord("a"): 7,
            ord("b"): 8,
            ord("f"): 12,
            ord("n"): 10,
            ord("r"): 13,
            ord("t"): 9,
            ord("v"): 11,
            ord("\\"): 92,
            ord('"'): 34,
            ord("'"): 39,
            ord("\n"): 10,
        }
        while p < n:
            b = s[p]
            if b == quote:
                self.pos = p + 1
                return bytes(out)
            if b == 92:  # backslash
                p += 1
                if p >= n:
                    raise ValueError(f"{self.name}: unterminated escape")
                eb = s[p]
                if eb in esc_map:
                    out.append(esc_map[eb])
                    p += 1
                elif eb == ord("\r"):
                    out.append(10)
                    p += 1
                    if p < n and s[p] == ord("\n"):
                        p += 1
                elif 48 <= eb <= 57:  # \ddd (1..3 decimal digits)
                    val = eb - 48
                    p += 1
                    for _ in range(2):
                        if p < n and 48 <= s[p] <= 57:
                            val = val * 10 + (s[p] - 48)
                            p += 1
                        else:
                            break
                    if val > 255:
                        raise ValueError(f"{self.name}: decimal escape > 255: {val}")
                    out.append(val)
                elif eb == ord("x"):  # \xXX
                    hx = s[p + 1 : p + 3].decode("ascii")
                    out.append(int(hx, 16))
                    p += 3
                elif eb == ord("u"):  # \u{XXX}
                    if s[p + 1] != ord("{"):
                        raise ValueError(f"{self.name}: invalid \\u escape")
                    close = s.index(b"}", p + 2)
                    cp = int(s[p + 2 : close].decode("ascii"), 16)
                    out.extend(chr(cp).encode("utf-8"))
                    p = close + 1
                elif eb == ord("z"):
                    p += 1
                    while p < n and s[p] in (32, 9, 10, 13):
                        p += 1
                else:
                    out.append(eb)
                    p += 1
            else:
                out.append(b)
                p += 1
        raise ValueError(f"{self.name}: unterminated string")

    def _parse_long_string(self) -> bytes:
        s = self.src
        n = self.n
        p = self.pos + 1  # skip first '['
        eq = 0
        while p < n and s[p] == 61:
            eq += 1
            p += 1
        if p >= n or s[p] != 91:
            raise ValueError(f"{self.name}:{self.pos}: invalid long bracket")
        p += 1
        if p < n and s[p] == 13 and p + 1 < n and s[p + 1] == 10:
            p += 2
        elif p < n and s[p] == 10:
            p += 1
        close = b"]" + (b"=" * eq) + b"]"
        end = s.find(close, p)
        if end == -1:
            raise ValueError(f"{self.name}: unterminated long string")
        raw = s[p:end].replace(b"\r\n", b"\n")
        self.pos = end + len(close)
        return raw

    def _parse_ident_or_kw(self) -> str:
        s = self.src
        n = self.n
        p = self.pos
        while p < n and (
            (65 <= s[p] <= 90)
            or (97 <= s[p] <= 122)
            or (48 <= s[p] <= 57)
            or s[p] == 95
        ):
            p += 1
        ident = s[self.pos : p].decode("ascii")
        self.pos = p
        return ident

    def _parse_number(self) -> int | float:
        s = self.src
        n = self.n
        p = self.pos
        if s[p] in (43, 45):
            p += 1
        while p < n and (
            (48 <= s[p] <= 57)
            or (65 <= s[p] <= 70)
            or (97 <= s[p] <= 102)
            or s[p] in (46, ord("x"), ord("X"), ord("e"), ord("E"), ord("p"), ord("P"), 43, 45)
        ):
            if s[p] in (43, 45) and s[p - 1] not in (ord("e"), ord("E"), ord("p"), ord("P")):
                break
            p += 1
        tok = s[self.pos : p].decode("ascii")
        self.pos = p
        if tok.lower().startswith(("0x", "-0x", "+0x")) and "." not in tok and "p" not in tok.lower():
            return int(tok, 16)
        if any(c in tok for c in (".", "e", "E", "p", "P")):
            return float.fromhex(tok) if "0x" in tok.lower() else float(tok)
        return int(tok, 10)

    def parse_value(self) -> Any:
        b = self._peek()
        if b == -1:
            raise ValueError(f"{self.name}: unexpected EOF")
        if b == ord("{"):
            return self._parse_table()
        if b in (ord('"'), ord("'")):
            return ("bytes", self._parse_short_string())
        if b == ord("["):
            return ("bytes", self._parse_long_string())
        if b in (43, 45) or (48 <= b <= 57):
            return self._parse_number()
        if (65 <= b <= 90) or (97 <= b <= 122) or b == 95:
            kw = self._parse_ident_or_kw()
            if kw == "true":
                return True
            if kw == "false":
                return False
            if kw == "nil":
                return None
            raise ValueError(f"{self.name}:{self.pos}: unexpected identifier {kw!r}")
        raise ValueError(f"{self.name}:{self.pos}: unexpected byte {chr(b)!r}")

    def _parse_table(self) -> dict[Any, Any]:
        self._expect_byte(ord("{"))
        tbl: dict[Any, Any] = {}
        seq_idx = 1
        while True:
            b = self._peek()
            if b == ord("}"):
                self.pos += 1
                return tbl
            if b == ord("["):
                # Could be [key] = val OR [[long string]] positional element!
                nxt = self.src[self.pos + 1] if self.pos + 1 < self.n else -1
                if nxt in (ord("["), ord("=")):
                    val = self.parse_value()
                    if val is not None:
                        tbl[seq_idx] = val
                    seq_idx += 1
                else:
                    self.pos += 1  # consume '['
                    key = self.parse_value()
                    if isinstance(key, tuple) and key[0] == "bytes":
                        key = key[1]
                    self._expect_byte(ord("]"))
                    self._expect_byte(ord("="))
                    val = self.parse_value()
                    if val is not None:
                        tbl[key] = val
            else:
                # Check ident = val vs positional value
                save = self.pos
                is_kv = False
                if (65 <= b <= 90) or (97 <= b <= 122) or b == 95:
                    ident = self._parse_ident_or_kw()
                    if ident not in ("true", "false", "nil") and self._peek() == ord("="):
                        self.pos += 1
                        val = self.parse_value()
                        if val is not None:
                            tbl[ident.encode("utf-8")] = val
                        is_kv = True
                    else:
                        self.pos = save
                if not is_kv:
                    val = self.parse_value()
                    if val is not None:
                        tbl[seq_idx] = val
                    seq_idx += 1
            sep = self._peek()
            if sep in (ord(","), ord(";")):
                self.pos += 1
            elif sep == ord("}"):
                continue
            else:
                raise ValueError(f"{self.name}:{self.pos}: expected ',' or '}}', got {chr(sep)!r}")

    def parse_chunk(self) -> dict[Any, Any]:
        self._skip_ws_and_comments()
        kw = self._parse_ident_or_kw()
        if kw != "return":
            raise ValueError(f"{self.name}: expected 'return', got {kw!r}")
        val = self.parse_value()
        if self._peek() == ord(";"):
            self.pos += 1
        if self._peek() != -1:
            raise ValueError(f"{self.name}: trailing tokens at {self.pos}")
        if not isinstance(val, dict):
            raise ValueError(f"{self.name}: top-level return is not table")
        return val


# ---------------------------------------------------------------------------
# Official Lua 5.3 bytecode literal evaluator WITH provenance tracking
# ---------------------------------------------------------------------------
class TracedValue:
    __slots__ = ("val", "prov")

    def __init__(self, val: Any, prov: tuple[int, str, int] | None = None):
        # prov = (pc, kind, k_idx) where kind in ('LOADK', 'LOADKX', 'SETTABLE_B', 'SETTABLE_C')
        self.val = val
        self.prov = prov


def eval_proto_traced(proto: dict) -> dict[Any, TracedValue]:
    if proto["protos"]:
        raise ValueError("Nested functions in literal table")
    insts = list(struct.unpack(f"<{proto['sizecode']}I", proto["code"]))
    consts = proto["constants"]

    def k_val(idx: int) -> Any:
        kt, kv = consts[idx]
        if kt == 0:
            return None
        if kt == 1:
            return bool(kv)
        if kt == 3:
            return struct.unpack("<d", kv)[0]
        if kt == 19:
            return struct.unpack("<q", kv)[0]
        if kt in (4, 20):
            return ("bytes", kv[1])
        raise ValueError(f"Unsupported constant type {kt}")

    regs: dict[int, Any] = {}
    pc = 0
    n = len(insts)
    while pc < n:
        ins = insts[pc]
        op = ins & 63
        a = (ins >> 6) & 255
        b = (ins >> 23) & 511
        c = (ins >> 14) & 511
        bx = ins >> 14

        if op == 0:  # MOVE
            regs[a] = regs[b]
        elif op == 1:  # LOADK
            regs[a] = TracedValue(k_val(bx), (pc, "LOADK", bx))
        elif op == 2:  # LOADKX
            pc += 1
            ext = insts[pc]
            if (ext & 63) != 46:
                raise ValueError("LOADKX without EXTRAARG")
            k_idx = ext >> 6
            regs[a] = TracedValue(k_val(k_idx), (pc - 1, "LOADKX", k_idx))
        elif op == 3:  # LOADBOOL
            regs[a] = TracedValue(bool(b), None)
            if c:
                pc += 1
        elif op == 4:  # LOADNIL
            for j in range(a, a + b + 1):
                regs[j] = TracedValue(None, None)
        elif op == 10:  # SETTABLE
            tbl = regs[a]
            if not isinstance(tbl, dict):
                raise ValueError("SETTABLE target is not dict")
            if b & 256:
                kb = b & 255
                kv_b = TracedValue(k_val(kb), (pc, "SETTABLE_B", kb))
            else:
                kv_b = regs[b]
            if c & 256:
                kc = c & 255
                kv_c = TracedValue(k_val(kc), (pc, "SETTABLE_C", kc))
            else:
                kv_c = regs[c]
            raw_k = kv_b.val if isinstance(kv_b, TracedValue) else kv_b
            if isinstance(raw_k, tuple) and raw_k[0] == "bytes":
                raw_k = raw_k[1]
            raw_v = kv_c.val if isinstance(kv_c, TracedValue) else kv_c
            if raw_v is not None:
                tbl[raw_k] = kv_c if isinstance(kv_c, TracedValue) else TracedValue(kv_c, None)
        elif op == 11:  # NEWTABLE
            regs[a] = {}
        elif op == 25:  # UNM
            src_v = regs[b]
            raw = src_v.val if isinstance(src_v, TracedValue) else src_v
            regs[a] = TracedValue(-raw, None)
        elif op == 38:  # RETURN
            if b != 2:
                raise ValueError(f"Unexpected RETURN b={b}")
            return regs[a]
        elif op == 43:  # SETLIST
            if b == 0:
                raise ValueError("Dynamic SETLIST")
            block = c
            if block == 0:
                pc += 1
                ext = insts[pc]
                if (ext & 63) != 46:
                    raise ValueError("SETLIST without EXTRAARG")
                block = ext >> 6
            tbl = regs[a]
            for j in range(1, b + 1):
                elem = regs[a + j]
                raw_e = elem.val if isinstance(elem, TracedValue) else elem
                if raw_e is not None:
                    tbl[(block - 1) * 50 + j] = elem if isinstance(elem, TracedValue) else TracedValue(elem, None)
        else:
            raise ValueError(f"Unsupported opcode {op} at pc={pc}")
        pc += 1
    raise ValueError("Missing RETURN")


def strip_traced(node: Any) -> Any:
    if isinstance(node, TracedValue):
        return strip_traced(node.val)
    if isinstance(node, dict):
        return {k: strip_traced(v) for k, v in node.items()}
    return node


def make_lua_str_const(b_val: bytes) -> tuple[int, tuple[int, bytes]]:
    # Lua 5.3 short string (4) if len(bytes) <= 40, long string (20) otherwise
    slen = len(b_val) + 1
    ktype = 4 if len(b_val) <= 40 else 20
    tag = 0xFF if slen >= 0xFF else slen
    return (ktype, (tag, b_val))


def patch_lua_proto_from_h2so4(proto: dict, h2_tbl: dict[Any, Any], script_name: str) -> dict[str, int]:
    traced_off = eval_proto_traced(proto)
    assignments: list[tuple[tuple[int, str, int], bytes]] = []

    def walk(off_node: Any, h2_node: Any, path_str: str) -> None:
        if isinstance(off_node, TracedValue):
            prov = off_node.prov
            off_raw = off_node.val
            if isinstance(off_raw, dict):
                if not isinstance(h2_node, dict):
                    raise ValueError(f"{script_name}:{path_str}: expected dict, got {type(h2_node)}")
                walk(off_raw, h2_node, path_str)
                return
            if isinstance(off_raw, tuple) and off_raw[0] == "bytes":
                if not (isinstance(h2_node, tuple) and h2_node[0] == "bytes"):
                    raise ValueError(f"{script_name}:{path_str}: expected string bytes, got {h2_node!r}")
                if prov is None:
                    raise ValueError(f"{script_name}:{path_str}: missing provenance for string leaf")
                assignments.append((prov, h2_node[1]))
                return
            # Numeric / bool leaf: verify identical
            if off_raw != h2_node:
                if isinstance(off_raw, (int, float)) and isinstance(h2_node, (int, float)) and abs(float(off_raw) - float(h2_node)) < 1e-9:
                    return
                raise ValueError(f"{script_name}:{path_str}: scalar mismatch off={off_raw!r} vs h2={h2_node!r}")
            return

        if isinstance(off_node, dict):
            if not isinstance(h2_node, dict):
                raise ValueError(f"{script_name}:{path_str}: expected dict")
            if set(off_node.keys()) != set(h2_node.keys()):
                only_off = list(set(off_node.keys()) - set(h2_node.keys()))[:5]
                only_h2 = list(set(h2_node.keys()) - set(off_node.keys()))[:5]
                raise ValueError(f"{script_name}:{path_str}: key mismatch only_off={only_off} only_h2={only_h2}")
            for k, ov in off_node.items():
                walk(ov, h2_node[k], f"{path_str}.{k!r}")
            return

        raise ValueError(f"{script_name}:{path_str}: unexpected node {type(off_node)}")

    walk(traced_off, h2_tbl, "root")

    # Group distinct target bytes per (pc, kind, k_idx) first (same instruction executed once in literal constructor)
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

    # Also check if any key in SETTABLE_B uses k_idx! Keys were NOT added to `assignments`, so if a k_idx is ALSO
    # used as a table key (or untouched string), we MUST check all instructions referencing k_idx!
    k_ref_count: collections.Counter[int] = collections.Counter()
    pc = 0
    while pc < len(insts):
        ins = insts[pc]
        op = ins & 63
        b = (ins >> 23) & 511
        c = (ins >> 14) & 511
        bx = ins >> 14
        if op == 1:
            k_ref_count[bx] += 1
        elif op == 2:
            pc += 1
            k_ref_count[insts[pc] >> 6] += 1
        elif op == 10:
            if b & 256:
                k_ref_count[b & 255] += 1
            if c & 256:
                k_ref_count[c & 255] += 1
        pc += 1

    def rewrite_inst_const(prov: tuple[int, str, int], new_k: int) -> None:
        p_idx, kind, _old_k = prov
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

    for k_idx, items in by_k.items():
        orig_bytes = consts[k_idx][1][1]
        has_external_key_ref = len(items) < k_ref_count[k_idx]
        distinct_vals = []
        for _prov, bv in items:
            if bv not in distinct_vals:
                distinct_vals.append(bv)

        if not has_external_key_ref and len(distinct_vals) == 1:
            if distinct_vals[0] != orig_bytes:
                consts[k_idx] = make_lua_str_const(distinct_vals[0])
                replaced += 1
            continue

        # Shared constant with external table-key reference OR multiple distinct target values!
        # Keep consts[k_idx] as orig_bytes if externally referenced (e.g. as a table key), otherwise set to distinct_vals[0].
        base_val = orig_bytes if has_external_key_ref else distinct_vals[0]
        if base_val != orig_bytes:
            consts[k_idx] = make_lua_str_const(base_val)
            replaced += 1

        new_k_for_val: dict[bytes, int] = {base_val: k_idx}
        for prov, bv in items:
            if bv == base_val:
                continue
            if bv not in new_k_for_val:
                # If SETTABLE_C needs < 256 and len(consts) >= 256, check if we can swap or allocate
                new_idx = len(consts)
                consts.append(make_lua_str_const(bv))
                new_k_for_val[bv] = new_idx
            rewrite_inst_const(prov, new_k_for_val[bv])
            splits += 1

    proto["constants"] = consts
    proto["code"] = struct.pack(f"<{len(insts)}I", *insts)

    # Immediate Python VM readback verification: stripped evaluated table MUST equal h2_tbl 100%!
    verify_tbl = strip_traced(eval_proto_traced(proto))
    if verify_tbl != h2_tbl:
        raise AssertionError(f"{script_name}: VM readback mismatch after patching!")

    return {"replaced": replaced, "splits": splits}


def build_h2so4_archives(
    zip_path: Path,
    official_data: Path,
    official_lua: Path,
    data_inventory: Path,
    lua_inventory: Path,
    out_data: Path,
    out_lua: Path,
    archive_srt_dir: Path,
) -> dict[str, Any]:
    d_inv = json.loads(data_inventory.read_text(encoding="utf-8"))
    l_inv = json.loads(lua_inventory.read_text(encoding="utf-8"))

    en_hash_by_lower = {
        (x["table_name"] or "").lower(): x["hash_hex"].lower()
        for x in d_inv["entries_220_manifest"]
        if x.get("is_json") and "en_us" in (x.get("resolved_path") or "").lower()
    }
    assert len(en_hash_by_lower) == 249, f"Expected 249 en_US tables, got {len(en_hash_by_lower)}"

    lua_hash_by_base = {}
    for x in l_inv["all_entries_classification_220"]:
        if x.get("was_vi_in_dist") or x.get("subcategory") == "new_avg_story_translatable":
            base = Path(x["file"]).name.lower()
            lua_hash_by_base[base] = int(x["hash_hex"], 16)
    assert len(lua_hash_by_base) == 674, f"Expected 674 AVG/Preset Lua scripts, got {len(lua_hash_by_base)}"

    h2_en_tables: dict[str, dict[str, Any]] = {}
    h2_voice: dict[str, Any] | None = None
    h2_lua_tables: dict[int, tuple[str, dict[Any, Any]]] = {}
    srt_count = 0

    archive_srt_dir.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            fn = info.filename
            raw = zf.read(fn)
            if fn == "stellasora_vi/bubble/_en/bubbledata.json":
                h2_voice = json.loads(raw.decode("utf-8-sig"))
            elif fn.startswith("stellasora_vi/en_us/") and fn.endswith(".json"):
                t_low = Path(fn).stem.lower()
                h = en_hash_by_lower[t_low]
                h2_en_tables[h] = json.loads(raw.decode("utf-8-sig"))
            elif fn.endswith(".lua"):
                b_low = Path(fn).name.lower()
                h_int = lua_hash_by_base[b_low]
                parsed_tbl = LuaLiteralParser(raw, fn).parse_chunk()
                h2_lua_tables[h_int] = (Path(fn).name, parsed_tbl)
            elif fn.startswith("stellasora_vi/Videos/") and fn.endswith(".srt"):
                (archive_srt_dir / Path(fn).name).write_bytes(raw)
                srt_count += 1

    assert len(h2_en_tables) == 249, f"Expected 249 H2SO4 JSON tables, got {len(h2_en_tables)}"
    assert h2_voice is not None, "Missing H2SO4 bubbledata.json"
    assert len(h2_lua_tables) == 674, f"Expected 674 H2SO4 Lua tables, got {len(h2_lua_tables)}"
    assert srt_count == 10, f"Expected 10 H2SO4 SRT files, got {srt_count}"

    # 1. Build data_h2so4_vi.arcx
    d_arc = ArcxArchive(official_data)
    d_raw = official_data.read_bytes()
    data_stats = collections.Counter()

    with tempfile.TemporaryDirectory(prefix="build_h2so4_data_") as tmp_d:
        work_d = Path(tmp_d)
        ent_d = work_d / "entries"
        ent_d.mkdir()
        d_man = {
            "archive_name": "data.arcx",
            "version": d_arc.version,
            "flag": d_arc.flag,
            "entry_count": d_arc.entry_count,
            "payload_decrypted": False,
            "entries": [],
        }
        for e in d_arc.entries:
            h_hex = e["hash_hex"].lower()
            enc_orig = d_arc.extract_entry(e, d_raw)
            if h_hex in h2_en_tables:
                off_obj = json.loads(xxtea_decrypt(enc_orig, XXTEA_KEY).decode("utf-8"))
                h2_obj = h2_en_tables[h_hex]
                missing_in_h2 = set(off_obj.keys()) - set(h2_obj.keys())
                if missing_in_h2:
                    data_stats["fallback_official_keys"] += len(missing_in_h2)
                merged = {k: h2_obj.get(k, off_val) for k, off_val in off_obj.items()}
                # Keep any extra keys if H2SO4 added any
                for k, v in h2_obj.items():
                    if k not in merged:
                        merged[k] = v
                plain = json.dumps(merged, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                payload = xxtea_encrypt(plain, XXTEA_KEY)
                data_stats["en_json_patched"] += 1
            elif h_hex == VOICE_SUBTITLES_HASH:
                off_v = json.loads(xxtea_decrypt(enc_orig, XXTEA_KEY).decode("utf-8"))
                merged_v = {**off_v, **h2_voice}
                plain = json.dumps(merged_v, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                payload = xxtea_encrypt(plain, XXTEA_KEY)
                data_stats["voice_patched"] += 1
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
        out_data.parent.mkdir(parents=True, exist_ok=True)
        repack_archive(work_d, out_data)

    # 2. Build lua_h2so4_vi.arcx
    l_arc = ArcxArchive(official_lua)
    l_raw = official_lua.read_bytes()
    lua_stats = collections.Counter()

    with tempfile.TemporaryDirectory(prefix="build_h2so4_lua_") as tmp_l:
        work_l = Path(tmp_l)
        ent_l = work_l / "entries"
        ent_l.mkdir()
        l_man = {
            "archive_name": "lua.arcx",
            "version": l_arc.version,
            "flag": l_arc.flag,
            "entry_count": l_arc.entry_count,
            "payload_decrypted": False,
            "entries": [],
        }
        for e in l_arc.entries:
            h_int = e["hash"]
            enc_orig = l_arc.extract_entry(e, l_raw)
            if h_int in h2_lua_tables:
                sname, h2_tbl = h2_lua_tables[h_int]
                dec_orig = xxtea_decrypt(enc_orig, XXTEA_KEY)
                chunk = Lua53Chunk(dec_orig)
                hdr = chunk.read_bytes(33)
                up = chunk.read_byte()
                proto = chunk.parse_proto()
                res = patch_lua_proto_from_h2so4(proto, h2_tbl, sname)
                rebuilt_plain = hdr + bytes([up]) + serialize_proto(proto)
                payload = xxtea_encrypt(rebuilt_plain, XXTEA_KEY)
                # Roundtrip parse check
                chk = Lua53Chunk(xxtea_decrypt(payload, XXTEA_KEY))
                chk.read_bytes(34)
                chk_proto = chk.parse_proto()
                assert strip_traced(eval_proto_traced(chk_proto)) == h2_tbl, f"Readback failed on {sname}"
                lua_stats["lua_patched"] += 1
                lua_stats["consts_replaced"] += res["replaced"]
                lua_stats["consts_split"] += res["splits"]
            else:
                payload = enc_orig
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
        out_lua.parent.mkdir(parents=True, exist_ok=True)
        repack_archive(work_l, out_lua)

    summary = {
        "zip_sha256": hashlib.sha256(zip_path.read_bytes()).hexdigest(),
        "data_h2so4_vi": {
            "path": str(out_data),
            "size_bytes": out_data.stat().st_size,
            "sha256": hashlib.sha256(out_data.read_bytes()).hexdigest(),
            "stats": dict(data_stats),
        },
        "lua_h2so4_vi": {
            "path": str(out_lua),
            "size_bytes": out_lua.stat().st_size,
            "sha256": hashlib.sha256(out_lua.read_bytes()).hexdigest(),
            "stats": dict(lua_stats),
        },
        "srt_archived_count": srt_count,
    }
    return summary


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--zip", required=True, type=Path)
    ap.add_argument("--official-data", type=Path, default=ROOT / "work/official_220_2612041401/Tables/data.arcx")
    ap.add_argument("--official-lua", type=Path, default=ROOT / "work/official_220_2612041401/Scripts/lua.arcx")
    ap.add_argument(
        "--data-inventory",
        type=Path,
        default=ROOT / "work/subagents/localize_220_20261205/catalog_data_220/data_220_inventory.json",
    )
    ap.add_argument(
        "--lua-inventory",
        type=Path,
        default=ROOT / "work/subagents/localize_220_20261205/catalog_lua_220/lua_220_inventory.json",
    )
    ap.add_argument("--out-data", type=Path, default=ROOT / "dist/data_h2so4_vi.arcx")
    ap.add_argument("--out-lua", type=Path, default=ROOT / "dist/lua_h2so4_vi.arcx")
    ap.add_argument("--archive-srt-dir", type=Path, default=ROOT / "translations/2.2.0_h2so4/Videos")
    ap.add_argument("--report", type=Path, default=ROOT / "translations/2.2.0_h2so4/BUILD_H2SO4_220_SUMMARY.json")
    args = ap.parse_args()

    summary = build_h2so4_archives(
        zip_path=args.zip,
        official_data=args.official_data,
        official_lua=args.official_lua,
        data_inventory=args.data_inventory,
        lua_inventory=args.lua_inventory,
        out_data=args.out_data,
        out_lua=args.out_lua,
        archive_srt_dir=args.archive_srt_dir,
    )
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
