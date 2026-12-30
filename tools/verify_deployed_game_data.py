import json
import struct
import sys
import hashlib
from pathlib import Path

root = Path(r"c:\YostarGames\StellaSora_EN\StellaSora_VietHoa")
sys.path.insert(0, str(root))
sys.path.insert(0, str(root / "tools"))
from tools.arcx_adapter import ArcxArchive, xxtea_decrypt, XXTEA_KEY
from tools.test_lua_roundtrip import Lua53Chunk

EXPECTED_DISCS = {
    "DiscIP.211001.3": "Sớm mai trong trẻo",
    "DiscIP.213013.3": "Để tôi chăm em",
    "DiscIP.214058.3": "Hành khúc Mùa hè",
    "DiscIP.214066.3": "Ngôi sao Dẫn lối Tôi",
    "DiscIP.214067.3": "Rạng ngời Vĩnh cửu",
}

EXPECTED_SKILLS = {
    "Skill.101000103.1": "Ném Chuột chù",
    "Skill.101001502.1": "Bom Bùm Bùm",
    "Skill.100011102.1": "Đường Băng giá",
    "Skill.14040000.1": "Thỏ Toàn lực Pháo kích",
    "Skill.14740000.1": "Seraphim Giai điệu",
}


EXPECTED_MAINSKILL = {
    "MainSkill.405101.1": "Đích đến của Sao",
    "MainSkill.405101.2": "Tuần du giả Đa năng hệ Quang",
    "MainSkill.400301.2": "Tuần du giả Đa năng hệ Quang",
    "MainSkill.400801.2": "Tuần du giả Đa năng hệ Thủy",
}

EXPECTED_UITEXT = {
    "UIText.Achievement_Btn_ReceiveAll.1": "Nhận tất cả",
    "UIText.AVG_SkipTip.1": "Bỏ qua cốt truyện?",
    "UIText.Potential_Preselection_Name_Init.1": "Unnamed",
    "UIText.AutoDecision_PlanDefaultName.1": "Exploration Plan",
    "UIText.AutoDecision_DefualtPresetName.1": "Unnamed Plan",
    "UIText.Plot_Index.1": "Hồi {0}",
    "UIText.Infinity_Diff.1": "D%s",
    "UIText.CharacterRelation_Base_Info.1": "Thông tin",
}

EXPECTED_CHARGEM = {
    "CharGem.203.1": "Huy hiệu Ánh sao của Người Mở đường",
    "CharGem.201.1": "Huy hiệu Mũi nhọn của Người Mở đường",
    "CharGem.101.1": "Huy hiệu Mũi nhọn của Tín đồ",
}

EXPECTED_MANGA = {
    "MangaLoading.49.1": "Chỉ còn Chút nữa",
    "MangaLoading.14.1": "Đường học Chẳng có Lối tắt",
}

EXPECTED_ITEMS = {
    "Item.103.1": "Amber",
    "Item.158.1": "Laru Tuyết\xa0Nguyện",
    "Item.162.1": "Noya Khởi\xa0Nguyên",
    "Item.166.1": "Nazuna Tuyết\xa0Nguyện",
    "Item.1030.2": "Dùng để kích hoạt Tài năng của Tuần du giả.",
}

EXPECTED_CHARGET = {
    "CharGetLines.10301.1": "Tớ là Amber.\nIris viết cho tớ một bản giới thiệu tử tế rồi. Lát nữa tớ nhắn cho cậu nhé.",
    "CharGetLines.10701.1": "Tôi là Tilia, Hầu cận của Chính nghĩa!\nTừ giờ, tôi sẽ mang lẽ phải đến cho mọi người!",
}

EXPECTED_VOICE = {
    "vo_103_combat_chat_001": "2, 4, 6... Vẫn còn nhiều băng đạn dự phòng.",
    "vo_112_ui_affchat3_001": "Có người ngồi ghế bên cạnh, lái xa mấy cũng vui! ♪",
    "vo_103_combat_ultskill_001": "Nạp xong. Khai hỏa.",
}


EXPECTED_SKIN_QUOTES = {
    "CharacterSkin.14403.2": "Một đóa bìm bìm cắm trong nước... Bao lâu thì sắc phai, bao lâu thì hương tan?",
}

EXPECTED_GACHA_STORAGE = {
    "GachaStorage.CharacterCardPool.1": "Chiêu mộ Tuần du giả Thường trực",
    "GachaStorage.CharacterUpCardPool.1": "Chiêu mộ Tuần du giả Giới hạn",
    "GachaStorage.DiscCardPool.1": "Chiêu mộ Đĩa Thường trực",
    "GachaStorage.DiscUpCardPool.1": "Chiêu mộ Đĩa Giới hạn",
}

EXPECTED_FORCE = {
    "Force.18.1": "Đội Gác đêm",
}

EXPECTED_CHARTAG = {
    "CharacterTag.318.1": "Đội Gác đêm",
}

def get_hash(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()

def verify_data_arcx(live_arcx: Path, expected_hash: str = None):
    print(f"\n=======================================================")
    print(f"VERIFYING DATA ARCHIVE: {live_arcx}")
    print(f"Size: {live_arcx.stat().st_size:,} bytes")
    
    current_hash = get_hash(live_arcx)
    print(f"SHA256: {current_hash}")
    if expected_hash and current_hash != expected_hash:
        raise AssertionError(f"Hash mismatch for {live_arcx}! Expected {expected_hash}, got {current_hash}")

    arc = ArcxArchive(live_arcx)
    raw = live_arcx.read_bytes()

    found_disc = False
    found_skill = False
    found_mainskill = False
    found_uitext = False
    found_gacha = False
    found_chargem = False
    found_item = False
    found_manga = False
    found_charget = False
    found_skin = False
    found_voice = False
    found_force = False
    found_chartag = False

    for e in arc.entries:
        # DiscIP (0x1f924138769d46ec)
        if e["hash"] == 0x1f924138769d46ec:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted DiscIP table.")
            for k, expected_val in EXPECTED_DISCS.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"Disc regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: {actual_val} (MATCH)")
            found_disc = True

        # Skill (0x998f849a64309b25)
        if e["hash"] == 0x998f849a64309b25:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted Skill table.")
            for k, expected_val in EXPECTED_SKILLS.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"Skill regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: {actual_val} (MATCH)")
            found_skill = True


        # MainSkill (0x57e760255c1d3b2d)
        if e["hash"] == 0x57e760255c1d3b2d:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted MainSkill table.")
            for k, expected_sub in EXPECTED_MAINSKILL.items():
                val = d.get(k, "")
                if expected_sub not in val:
                    raise AssertionError(f"MainSkill regression at {k}: expected substring '{expected_sub}', got '{val}'")
                if "phượt thủ" in val or "Auto Tấn Công" in val:
                    raise AssertionError(f"MainSkill regression at {k}: forbidden MT calque found in '{val}'")
                print(f"    - {k}: contains '{expected_sub}' (MATCH)")
            found_mainskill = True

        # UIText (0x87cc29ac0defc2d9)
        if e["hash"] == 0x87cc29ac0defc2d9:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted UIText table.")
            for k, expected_val in EXPECTED_UITEXT.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"UIText regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: {actual_val} (MATCH)")
            found_uitext = True

        # GachaStorage EN (0x4c3d6f59912566fc)
        if e["hash"] == 0x4c3d6f59912566fc:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted GachaStorage table.")
            for k, expected_val in EXPECTED_GACHA_STORAGE.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"GachaStorage regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: {actual_val} (MATCH)")
            found_gacha = True

        # Item (0xe60634348b826f41)
        if e["hash"] == 0xe60634348b826f41:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted Item table.")
            for k, expected_val in EXPECTED_ITEMS.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"Item regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: '{actual_val}' (MATCH)")
            found_item = True

        # MangaLoading (0x5df8a2d9397ea4a6)
        if e["hash"] == 0x5df8a2d9397ea4a6:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted MangaLoading table.")
            for k, expected_val in EXPECTED_MANGA.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"MangaLoading regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: '{actual_val}' (MATCH)")
            found_manga = True

        # CharGem (0x627a5df613782a6e)
        if e["hash"] == 0x627a5df613782a6e:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted CharGem table.")
            for k, expected_val in EXPECTED_CHARGEM.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"CharGem regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: {actual_val} (MATCH)")
            found_chargem = True

        # CharGetLines (0x8dcf06b298f46b28)
        if e["hash"] == 0x8dcf06b298f46b28:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted CharGetLines table.")
            for k, substr in EXPECTED_CHARGET.items():
                actual_val = d.get(k, "")
                if substr not in actual_val:
                    raise AssertionError(f"CharGetLines regression at {k}: expected substring '{substr}', got '{actual_val}'")
                print(f"    - {k}: contains '{substr}' (MATCH)")
            found_charget = True

        # CharacterSkin (0xd79f78b562c5c75c)
        if e["hash"] == 0xd79f78b562c5c75c:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted CharacterSkin table.")
            for k, expected_val in EXPECTED_SKIN_QUOTES.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"Skin quote regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: '{actual_val[:40]}...' (MATCH)")
            found_skin = True

        # Voice Subtitles (0x80911df3a563e0f3)
        if e["hash"] == 0x80911df3a563e0f3:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted Master Voice Subtitles table.")
            for k, expected_val in EXPECTED_VOICE.items():
                actual_val = d.get(k, {}).get("text", {}).get("female_jp", [""])[0]
                if actual_val != expected_val:
                    raise AssertionError(f"Voice regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: '{actual_val}' (MATCH)")
            found_voice = True

        # Force (0x3609bd7b72ac8e0d)
        if e["hash"] == 0x3609bd7b72ac8e0d:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted Force table.")
            for k, expected_val in EXPECTED_FORCE.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"Force regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: '{actual_val}' (MATCH)")
            found_force = True

        # CharacterTag (0xcecb63095d111150)
        if e["hash"] == 0xcecb63095d111150:
            data = xxtea_decrypt(arc.extract_entry(e, raw), XXTEA_KEY)
            d = json.loads(data.decode("utf-8"))
            print("  [PASS] Decrypted CharacterTag table.")
            for k, expected_val in EXPECTED_CHARTAG.items():
                actual_val = d.get(k)
                if actual_val != expected_val:
                    raise AssertionError(f"CharacterTag regression at {k}: expected '{expected_val}', got '{actual_val}'")
                print(f"    - {k}: '{actual_val}' (MATCH)")
            found_chartag = True

    if not (
        found_disc and found_skill and found_mainskill and found_uitext
        and found_gacha and found_chargem and found_item and found_manga
        and found_charget and found_skin and found_voice and found_force and found_chartag
    ):
        raise AssertionError("One or more essential tables were missing from data.arcx!")
    print(f"  --> ALL DATA CHECKS PASSED FOR {live_arcx.parent.parent.name}!")


def verify_lua_arcx(live_lua: Path, expected_hash: str):
    cur_hash = get_hash(live_lua)
    if cur_hash != expected_hash:
        raise AssertionError(f"Lua hash mismatch at {live_lua}! Expected {expected_hash}, got {cur_hash}")
    arc = ArcxArchive(live_lua)
    raw = live_lua.read_bytes()
    by_h = {e["hash"]: e for e in arc.entries}

    # Verify AvgUIText.lua (0x3e63762a97ac2700) semantic table (==SEX3==/==SEX4== split & Clue key/value split)
    avg_e = by_h.get(0x3E63762A97AC2700)
    if not avg_e:
        raise AssertionError("AvgUIText.lua (0x3e63762a97ac2700) missing from lua.arcx")
    chunk = Lua53Chunk(xxtea_decrypt(arc.extract_entry(avg_e, raw), XXTEA_KEY))
    chunk.read_bytes(33)
    chunk.read_byte()
    proto = chunk.parse_proto()
    from build_h2so4_220 import eval_proto_traced, strip_traced
    avg_tbl = strip_traced(eval_proto_traced(proto))
    sex_tbl = avg_tbl.get(b"SEX", {})
    sex3_f = sex_tbl.get(b"==SEX3==", {}).get(1, (None, b""))[1].decode("utf-8")
    sex4_f = sex_tbl.get(b"==SEX4==", {}).get(1, (None, b""))[1].decode("utf-8")
    if sex3_f != "cô ấy" or sex4_f != "cô ấy":
        raise AssertionError(f"AvgUIText.lua SEX3/SEX4 assertion failed: sex3_f={sex3_f!r}, sex4_f={sex4_f!r}")
    if b"Clue" in avg_tbl:
        clue_v = avg_tbl[b"Clue"][1].decode("utf-8")
        if clue_v != "Manh mối":
            raise AssertionError(f"AvgUIText.lua Clue unexpected value: {clue_v!r}")

    # Verify 0xcd02c7b6b576dcd8 exists & parses cleanly
    tab_e = by_h.get(0xCD02C7B6B576DCD8)
    if not tab_e:
        raise AssertionError("0xcd02c7b6b576dcd8 missing from lua.arcx")
    tchunk = Lua53Chunk(xxtea_decrypt(arc.extract_entry(tab_e, raw), XXTEA_KEY))
    tchunk.read_bytes(33)
    tchunk.read_byte()
    tproto = tchunk.parse_proto()
    if not tproto["constants"]:
        raise AssertionError("0xcd02c7b6b576dcd8 constants empty")

    print(f"  [PASS] Script archive verified: {live_lua} ({live_lua.stat().st_size:,} bytes, hash MATCH, AvgUIText OK)")

def main():
    dist_data = root / "dist" / "data_patched_vi.arcx"
    dist_lua = root / "dist" / "lua_patched_vi.arcx"

    if not dist_data.exists():
        print(f"ERROR: Golden data archive not found at {dist_data}")
        sys.exit(1)

    golden_data_hash = get_hash(dist_data)
    print(f"Golden data.arcx size: {dist_data.stat().st_size:,} | SHA: {golden_data_hash}")

    # Tên client gửi lên máy chủ (PotentialPreset.*.1 và SERVER_UITEXT) phải giữ bản EN gốc để tránh ErrorCode 110202
    from tools.keep_en_names import DEFAULT_OFFICIAL, H as KEEP_H, SERVER_UITEXT, read_tables
    dist_tbls = read_tables(dist_data)
    off_tbls = read_tables(DEFAULT_OFFICIAL)
    for sk in SERVER_UITEXT:
        if dist_tbls[KEEP_H["UIText"]].get(sk) != off_tbls[KEEP_H["UIText"]].get(sk):
            raise AssertionError(f"Server UIText {sk} must stay official EN!")
    for pk, pv in off_tbls[KEEP_H["PotentialPreset"]].items():
        if pk.endswith(".1") and dist_tbls[KEEP_H["PotentialPreset"]].get(pk) != pv:
            raise AssertionError(f"Server PotentialPreset {pk} must stay official EN!")
    print("  [PASS] Server-submitted names (SERVER_UITEXT & PotentialPreset.*.1) are official EN.")

    targets_data = [
        Path(r"c:\YostarGames\StellaSora_EN\Persistent_Store\Tables\data.arcx"),
        Path(r"C:\Program Files (x86)\Steam\steamapps\common\Stella Sora\Persistent_Store\Tables\data.arcx")
    ]

    for td in targets_data:
        if td.parent.exists():
            verify_data_arcx(td, golden_data_hash)

    if dist_lua.exists():
        golden_lua_hash = get_hash(dist_lua)
        print(f"\nGolden lua.arcx size: {dist_lua.stat().st_size:,} | SHA: {golden_lua_hash}")
        targets_lua = [
            Path(r"c:\YostarGames\StellaSora_EN\Persistent_Store\Scripts\lua.arcx"),
            Path(r"C:\Program Files (x86)\Steam\steamapps\common\Stella Sora\Persistent_Store\Scripts\lua.arcx")
        ]
        for tl in targets_lua:
            if tl.parent.exists():
                verify_lua_arcx(tl, golden_lua_hash)

    print("\n=======================================================")
    print("ALL LIVE VERIFICATION & ANTI-REGRESSION CHECKS PASSED 100%!")
    print("=======================================================\n")

if __name__ == "__main__":
    main()
