// Automatic & Moderator live glossary sync for TramVH (D1-backed).
const GLOSSARY_NOISE_RE = /^[\s*?.!\-_,;:'"\/\\0-9()[\]{}~`@#$%^&+=<>|]+$/;

export function isGlossaryNoise(en) {
    const s = String(en || '').trim();
    return (
        !s ||
        s === '!NONEED!' ||
        s.startsWith('---') ||
        s.startsWith('BẢNG THỐNG NHẤT') ||
        s.startsWith('Danh từ') ||
        GLOSSARY_NOISE_RE.test(s)
    );
}

export const GROUP_LABELS = {
    characters: 'Nhân vật, NPC & Xưng hô',
    organizations: 'Tổ chức & Phe phái',
    world: 'Thế giới & Địa danh',
    lore: 'Cốt truyện & Lore',
    items: 'Vật phẩm, Đĩa nhạc & Trang phục',
    skills: 'Kỹ năng, Tiềm năng & Chiến đấu',
    monsters: 'Quái vật & Thủ lĩnh',
    gameplay: 'Giao diện, Chế độ & Hệ thống',
    events: 'Sự kiện, Chương & Thời gian',
};

const LABEL_TO_GROUP = Object.fromEntries(
    Object.entries(GROUP_LABELS).map(([id, label]) => [label.toLowerCase(), id])
);

export function inferGroupId(groupId, category) {
    const g = String(groupId || '').trim().toLowerCase();
    if (GROUP_LABELS[g]) return g;
    const c = String(category || '').trim().toLowerCase();
    if (GROUP_LABELS[c]) return c;
    if (LABEL_TO_GROUP[c]) return LABEL_TO_GROUP[c];
    if (c.includes('nhân vật') || c.includes('xưng hô') || c.includes('chức danh')) return 'characters';
    if (c.includes('tổ chức') || c.includes('phe phái')) return 'organizations';
    if (c.includes('địa danh') || c.includes('thế giới')) return 'world';
    if (c.includes('vật phẩm') || c.includes('đĩa nhạc') || c.includes('trang phục')) return 'items';
    if (c.includes('kỹ năng') || c.includes('tiềm năng') || c.includes('chiến đấu')) return 'skills';
    if (c.includes('quái') || c.includes('thủ lĩnh') || c.includes('boss')) return 'monsters';
    if (c.includes('giao diện') || c.includes('chế độ') || c.includes('hệ thống')) return 'gameplay';
    if (c.includes('sự kiện') || c.includes('chương') || c.includes('thời gian')) return 'events';
    return 'lore';
}

// Canonical entity-naming tables in Du_Lieu_* chapters whose name keys auto-populate/update glossary.
const DATA_ENTITY_RULES = {
    Character: { suffixes: ['.1'], group: 'characters', sub_type: 'Nhân vật' },
    CharacterSkin: { suffixes: ['.1'], group: 'items', sub_type: 'Trang phục' },
    NPCConfig: { suffixes: ['.1'], group: 'characters', sub_type: 'NPC' },
    BoardNPC: { suffixes: ['.1'], group: 'characters', sub_type: 'NPC' },
    StarTowerNPC: { suffixes: ['.1'], group: 'characters', sub_type: 'NPC' },
    Force: { suffixes: ['.1'], group: 'organizations', sub_type: 'Tổ chức' },
    CharacterTag: { suffixes: ['.1'], group: 'characters', sub_type: 'Nhãn nhân vật' },
    Skill: { suffixes: ['.1'], group: 'skills', sub_type: 'Kỹ năng' },
    MainSkill: { suffixes: ['.1'], group: 'skills', sub_type: 'Kỹ năng chính' },
    SecondarySkill: { suffixes: ['.1'], group: 'skills', sub_type: 'Kỹ năng phụ' },
    Potential: { suffixes: ['.1'], group: 'skills', sub_type: 'Tiềm năng' },
    Talent: { suffixes: ['.1'], group: 'skills', sub_type: 'Thiên phú' },
    SubNoteSkill: { suffixes: ['.1'], group: 'skills', sub_type: 'Nốt nhạc' },
    ScoreBossAbility: { suffixes: ['.1'], group: 'skills', sub_type: 'Kỹ năng Thủ lĩnh' },
    Item: { suffixes: ['.1'], group: 'items', sub_type: 'Vật phẩm' },
    DiscIP: { suffixes: ['.3'], group: 'items', sub_type: 'Đĩa nhạc' },
    CharGem: { suffixes: ['.1'], group: 'items', sub_type: 'Huy hiệu' },
    Honor: { suffixes: ['.1'], group: 'items', sub_type: 'Danh hiệu' },
    Title: { suffixes: ['.1'], group: 'items', sub_type: 'Danh hiệu' },
    FateCard: { suffixes: ['.1'], group: 'items', sub_type: 'Thẻ Vận Mệnh' },
    MonsterManual: { suffixes: ['.1'], group: 'monsters', sub_type: 'Quái vật' },
    RegionBoss: { suffixes: ['.1'], group: 'monsters', sub_type: 'Thủ lĩnh' },
    TravelerDuelBoss: { suffixes: ['.1'], group: 'monsters', sub_type: 'Thủ lĩnh' },
    Chapter: { suffixes: ['.1'], group: 'events', sub_type: 'Chương truyện' },
    StoryChapter: { suffixes: ['.1'], group: 'events', sub_type: 'Chương truyện' },
    StorySetChapter: { suffixes: ['.1'], group: 'events', sub_type: 'Ngoại truyện' },
    ActivityGroup: { suffixes: ['.1'], group: 'events', sub_type: 'Sự kiện' },
    StarTower: { suffixes: ['.1'], group: 'world', sub_type: 'Tháp Sao' },
    DatingLandmark: { suffixes: ['.1'], group: 'world', sub_type: 'Địa điểm' },
    Word: { suffixes: ['.1'], group: 'lore', sub_type: 'Thuật ngữ' },
    DictionaryEntry: { suffixes: ['.1'], group: 'lore', sub_type: 'Từ điển' },
    Gacha: { suffixes: ['.1'], group: 'gameplay', sub_type: 'Chiêu mộ' },
    GachaStorage: { suffixes: ['.1'], group: 'gameplay', sub_type: 'Chiêu mộ' },
    OpenFunc: { suffixes: ['.1'], group: 'gameplay', sub_type: 'Tính năng' },
    TopBar: { suffixes: ['.1'], group: 'gameplay', sub_type: 'Giao diện' },
};

let cachedCanonical = null;
let cachedCanonicalMap = null;

export function clearCanonicalGlossaryCache() {
    cachedCanonical = null;
    cachedCanonicalMap = null;
}

export async function loadCanonicalGlossary(env, request) {
    if (cachedCanonical && cachedCanonicalMap) {
        return { list: cachedCanonical, byEn: cachedCanonicalMap };
    }
    const assetUrl = request
        ? new URL('/data/glossary.json', request.url)
        : new URL('https://assets.invalid/data/glossary.json');
    const response = await env.ASSETS.fetch(new Request(assetUrl));
    if (!response.ok) return { list: [], byEn: new Map() };
    const parsed = await response.json();
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.terms) ? parsed.terms : [];
    const byEn = new Map();
    for (const item of list) {
        const en = String(item?.en || '').trim();
        if (!en || isGlossaryNoise(en)) continue;
        const key = en.toLowerCase();
        if (!byEn.has(key)) byEn.set(key, item);
    }
    cachedCanonical = list;
    cachedCanonicalMap = byEn;
    return { list, byEn };
}

export async function loadD1GlossaryRows(env) {
    if (!env?.DB) return [];
    try {
        const res = await env.DB.prepare(
            'SELECT en_norm,id,en,vi,category,group_id,sub_type,notes,status,cn,jp,source,source_chapter_id,source_line_id,updated_by,updated_at FROM glossary_terms ORDER BY updated_at DESC, en_norm ASC'
        ).all();
        return res?.results || [];
    } catch (_) {
        // Table not yet migrated on an older DB: degrade gracefully.
        return [];
    }
}

export function formatD1GlossaryTerm(row, base = null) {
    const group = inferGroupId(row.group_id || base?.group, row.category || base?.category);
    return {
        id: row.id || base?.id || '',
        en: row.en || base?.en || '',
        vi: row.vi,
        category: row.category || GROUP_LABELS[group] || base?.category || GROUP_LABELS.lore,
        group,
        sub_type: row.sub_type || base?.sub_type || '',
        raw_category: row.source || base?.raw_category || 'moderator_sync',
        notes: row.notes !== undefined && row.notes !== '' ? row.notes : (base?.notes || ''),
        status: row.status || 'approved',
        cn: row.cn || base?.cn || '',
        jp: row.jp || base?.jp || '',
        updated_by: row.updated_by || '',
        updated_at: row.updated_at || '',
        source: row.source || 'moderator_sync',
    };
}

export async function mergeGlossary(env, request, sheetTerms = []) {
    const { list: canonicalList, byEn: canonicalByEn } = await loadCanonicalGlossary(env, request);
    const d1Rows = await loadD1GlossaryRows(env);
    const d1ByEn = new Map(d1Rows.map(r => [String(r.en_norm || '').toLowerCase(), r]));

    const terms = [];
    const seenEn = new Set();
    const seenId = new Set();
    const seenPair = new Set();

    // 1. Canonical list overlaid with D1 Moderator updates (preserving base metadata like cn/jp/id)
    for (const item of canonicalList) {
        const en = String(item?.en || '').trim();
        if (!en || isGlossaryNoise(en)) continue;
        const enKey = en.toLowerCase();
        if (seenEn.has(enKey)) continue;
        const override = d1ByEn.get(enKey);
        const merged = override ? formatD1GlossaryTerm(override, item) : item;
        const viKey = String(merged?.vi || '').trim().toLowerCase();
        if (!viKey) continue;
        seenEn.add(enKey);
        seenPair.add(`${enKey}\u0000${viKey}`);
        if (merged.id) seenId.add(String(merged.id).trim());
        terms.push(merged);
    }

    // 2. Brand-new D1 terms added/auto-synced by Moderators that are not yet in canonical glossary.json
    for (const row of d1Rows) {
        const enKey = String(row.en_norm || row.en || '').trim().toLowerCase();
        if (!enKey || seenEn.has(enKey) || isGlossaryNoise(row.en)) continue;
        const formatted = formatD1GlossaryTerm(row, canonicalByEn.get(enKey) || null);
        const viKey = String(formatted.vi || '').trim().toLowerCase();
        if (!viKey) continue;
        seenEn.add(enKey);
        seenPair.add(`${enKey}\u0000${viKey}`);
        if (formatted.id) seenId.add(String(formatted.id).trim());
        terms.push(formatted);
    }

    // 3. Google Sheet additions (fallback only for terms not already in D1 or canonical)
    let sheetAdded = 0;
    for (const t of sheetTerms || []) {
        if (isGlossaryNoise(t?.en)) continue;
        const enKey = String(t?.en || '').trim().toLowerCase();
        const viKey = String(t?.vi || '').trim().toLowerCase();
        const idKey = String(t?.id || '').trim();
        if (!enKey || !viKey) continue;
        const pairKey = `${enKey}\u0000${viKey}`;
        if ((idKey && seenId.has(idKey)) || seenEn.has(enKey) || seenPair.has(pairKey)) continue;
        seenEn.add(enKey);
        seenPair.add(pairKey);
        if (idKey) seenId.add(idKey);
        terms.push(t);
        sheetAdded += 1;
    }

    const parts = [];
    if (d1Rows.length > 0) parts.push('tramvh_d1');
    parts.push('tramvh_canonical');
    if (sheetAdded > 0) parts.push('google_sheet');
    return { terms, d1_count: d1Rows.length, source: parts.join('+') };
}

export function matchDataEntityRule(chapterId, lineId) {
    if (!String(chapterId || '').startsWith('Du_Lieu_')) return null;
    const raw = String(lineId || '');
    const sep = raw.indexOf('::');
    if (sep < 1) return null;
    const table = raw.slice(0, sep);
    const key = raw.slice(sep + 2);
    const rule = DATA_ENTITY_RULES[table];
    if (!rule) return null;
    if (!rule.suffixes.some(sfx => key.endsWith(sfx))) return null;
    return { table, key, group: rule.group, category: GROUP_LABELS[rule.group], sub_type: rule.sub_type };
}

function isCleanTermText(en, vi, maxEn = 100, maxVi = 160) {
    if (!en || !vi) return false;
    if (isGlossaryNoise(en)) return false;
    if (en.length > maxEn || vi.length > maxVi) return false;
    if (/[\r\n]/.test(en) || /[\r\n]/.test(vi)) return false;
    if (/==[A-Za-z0-9_]+==/.test(en)) return false;
    return true;
}

/**
 * Automatically sync a Moderator/Admin translation edit into D1 glossary_terms when:
 *   1. The line's EN matches an existing glossary term (in D1 or canonical glossary.json), OR
 *   2. The line is an entity-name key in a Du_Lieu_* game table (e.g. Character.*.1, Skill.*.1, Item.*.1, DiscIP.*.3).
 * Never throws: returns synced term payload or null.
 */
export async function autoSyncGlossaryFromEdit(env, request, info) {
    try {
        if (!env?.DB) return null;
        const chapterId = String(info?.chapter_id || '');
        const lineId = String(info?.line_id || '');
        const en = String(info?.en || '').trim();
        const vi = String(info?.new_vi || '').trim().normalize('NFC');
        const actor = String(info?.actor || 'Moderator').trim();
        const source = String(info?.source || 'moderator_line_sync').trim();
        if (!isCleanTermText(en, vi)) return null;

        const enNorm = en.toLowerCase();
        const { byEn: canonicalByEn } = await loadCanonicalGlossary(env, request);
        const existingD1 = await env.DB.prepare('SELECT * FROM glossary_terms WHERE en_norm=?').bind(enNorm).first();
        const existingCanonical = canonicalByEn.get(enNorm) || null;
        const entityRule = matchDataEntityRule(chapterId, lineId);

        const isDataChapter = chapterId.startsWith('Du_Lieu_');
        let mode = null;

        if (existingD1 || existingCanonical) {
            if (isDataChapter) {
                // Skip multi-sentence descriptions even if somehow indexed
                if (en.length <= 90) mode = 'updated';
            } else {
                // Story chapter: auto-sync titles/headers/speakers/locations (non-param/7)
                // or multi-word exact term matches (avoid overwriting single-word terms from casual dialogue).
                const isDialogueLine = /\/param\/7$/.test(lineId);
                const wordCount = en.split(/\s+/).filter(Boolean).length;
                if (!isDialogueLine || wordCount >= 2) {
                    mode = 'updated';
                }
            }
        } else if (entityRule) {
            // New entity name in a Du_Lieu_* naming table: require clean name without rich tags or sentence punctuation
            if (en.length <= 80 && !/[<>\{\}]/.test(en) && !/[.!?。！？]$/.test(en)) {
                mode = 'created';
            }
        }

        if (!mode) return null;

        const currentVi = String(existingD1?.vi ?? existingCanonical?.vi ?? '').trim();
        if (currentVi === vi) return null; // No change needed

        const base = existingD1 || existingCanonical || {};
        const groupId = inferGroupId(
            existingD1?.group_id || base.group || entityRule?.group,
            existingD1?.category || base.category || entityRule?.category
        );
        const category = GROUP_LABELS[groupId] || GROUP_LABELS.lore;
        const subType = existingD1?.sub_type || base.sub_type || entityRule?.sub_type || '';
        const termId = existingD1?.id || base.id || '';
        const notes = existingD1?.notes || base.notes || `Tự động đồng bộ từ ${chapterId} (${lineId}).`;
        const cn = existingD1?.cn || base.cn || '';
        const jp = existingD1?.jp || base.jp || '';
        const time = new Date().toISOString();

        await env.DB.batch([
            env.DB.prepare(
                `INSERT INTO glossary_terms
                 (en_norm,id,en,vi,category,group_id,sub_type,notes,status,cn,jp,source,source_chapter_id,source_line_id,updated_by,updated_at)
                 VALUES (?,?,?,?,?,?,?,?,'approved',?,?,?,?,?,?,?)
                 ON CONFLICT(en_norm) DO UPDATE SET
                   en=excluded.en,
                   vi=excluded.vi,
                   category=excluded.category,
                   group_id=excluded.group_id,
                   sub_type=CASE WHEN length(excluded.sub_type)>0 THEN excluded.sub_type ELSE glossary_terms.sub_type END,
                   notes=CASE WHEN length(glossary_terms.notes)>0 THEN glossary_terms.notes ELSE excluded.notes END,
                   status='approved',
                   source=excluded.source,
                   source_chapter_id=excluded.source_chapter_id,
                   source_line_id=excluded.source_line_id,
                   updated_by=excluded.updated_by,
                   updated_at=excluded.updated_at`
            ).bind(enNorm, termId, en, vi, category, groupId, subType, notes, cn, jp, source, chapterId, lineId, actor, time),
            env.DB.prepare(
                `INSERT INTO glossary_history(id,en_norm,en,old_vi,new_vi,actor,source,source_chapter_id,source_line_id,created_at)
                 VALUES (?,?,?,?,?,?,?,?,?,?)`
            ).bind(crypto.randomUUID(), enNorm, en, currentVi, vi, actor, source, chapterId, lineId, time),
        ]);

        return {
            action: mode,
            id: termId,
            en,
            vi,
            old_vi: currentVi,
            category,
            group: groupId,
            sub_type: subType,
            notes,
            status: 'approved',
            cn,
            jp,
            source,
            updated_by: actor,
            updated_at: time,
        };
    } catch (_) {
        return null;
    }
}

export async function upsertGlossaryTermManual(env, request, body, actor) {
    const en = String(body?.en || '').trim().normalize('NFC');
    const vi = String(body?.vi || '').trim().normalize('NFC');
    const previousEn = String(body?.previous_en || '').trim();
    if (!en || !vi) throw Object.assign(new Error('Thiếu thuật ngữ EN hoặc bản dịch VI.'), { status: 400 });
    if (en.length > 200 || vi.length > 400 || isGlossaryNoise(en)) {
        throw Object.assign(new Error('Thuật ngữ không hợp lệ hoặc vượt quá độ dài cho phép.'), { status: 400 });
    }

    const enNorm = en.toLowerCase();
    const { byEn: canonicalByEn } = await loadCanonicalGlossary(env, request);
    const existingD1 = await env.DB.prepare('SELECT * FROM glossary_terms WHERE en_norm=?').bind(enNorm).first();
    const existingCanonical = canonicalByEn.get(enNorm) || null;
    const base = existingD1 || existingCanonical || {};

    const groupId = inferGroupId(body?.group || body?.group_id || base.group_id || base.group, body?.category || base.category);
    const category = GROUP_LABELS[groupId] || GROUP_LABELS.lore;
    const subType = String(body?.sub_type ?? base.sub_type ?? '').trim();
    const notes = String(body?.notes ?? base.notes ?? '').trim().slice(0, 1000);
    const termId = String(body?.id || base.id || '').trim();
    const cn = String(body?.cn ?? base.cn ?? '').trim();
    const jp = String(body?.jp ?? base.jp ?? '').trim();
    const oldVi = String(existingD1?.vi ?? existingCanonical?.vi ?? '').trim();
    const time = new Date().toISOString();
    const source = 'moderator_manual';

    const statements = [
        env.DB.prepare(
            `INSERT INTO glossary_terms
             (en_norm,id,en,vi,category,group_id,sub_type,notes,status,cn,jp,source,source_chapter_id,source_line_id,updated_by,updated_at)
             VALUES (?,?,?,?,?,?,?,?,'approved',?,?,?,NULL,NULL,?,?)
             ON CONFLICT(en_norm) DO UPDATE SET
               en=excluded.en,
               vi=excluded.vi,
               category=excluded.category,
               group_id=excluded.group_id,
               sub_type=CASE WHEN length(excluded.sub_type)>0 THEN excluded.sub_type ELSE glossary_terms.sub_type END,
               notes=excluded.notes,
               status='approved',
               source=excluded.source,
               updated_by=excluded.updated_by,
               updated_at=excluded.updated_at`
        ).bind(enNorm, termId, en, vi, category, groupId, subType, notes, cn, jp, source, actor, time),
        env.DB.prepare(
            `INSERT INTO glossary_history(id,en_norm,en,old_vi,new_vi,actor,source,source_chapter_id,source_line_id,created_at)
             VALUES (?,?,?,?,?,?,?,NULL,NULL,?)`
        ).bind(crypto.randomUUID(), enNorm, en, oldVi, vi, actor, source, time),
    ];

    if (previousEn && previousEn.toLowerCase() !== enNorm && !canonicalByEn.has(previousEn.toLowerCase())) {
        statements.push(env.DB.prepare('DELETE FROM glossary_terms WHERE en_norm=?').bind(previousEn.toLowerCase()));
    }

    await env.DB.batch(statements);

    return {
        id: termId,
        en,
        vi,
        old_vi: oldVi,
        category,
        group: groupId,
        sub_type: subType,
        raw_category: source,
        notes,
        status: 'approved',
        cn,
        jp,
        source,
        updated_by: actor,
        updated_at: time,
    };
}
