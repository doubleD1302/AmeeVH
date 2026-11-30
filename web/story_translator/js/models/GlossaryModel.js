/**
 * GlossaryModel.js
 * Quản lý thuật ngữ, tra cứu thông minh, thêm thuật ngữ mới và tự động đồng bộ Google Sheets
 */

let allGlossaryTerms = [];
let activeGlossaryCategory = "ALL";
let glossarySearchTerm = "";

const GLOSSARY_NOISE_EN_RE = /^[\s*?.!\-_,;:'"\/\\0-9()[\]{}~`@#$%^&+=<>|]+$/;

function isNoiseGlossaryTerm(en) {
    const s = String(en || "").trim();
    if (!s || s === "!NONEED!" || s.startsWith("---") || s.startsWith("BẢNG THỐNG NHẤT") || s.startsWith("Danh từ")) {
        return true;
    }
    return GLOSSARY_NOISE_EN_RE.test(s);
}

/**
 * Xóa dấu tiếng Việt phục vụ tra cứu linh hoạt (không dấu vẫn tìm ra có dấu)
 */
function removeVietnameseTones(str) {
    if (!str) return "";
    str = str.toLowerCase();
    str = str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    str = str.replace(/[đĐ]/g, "d");
    return str;
}

/**
 * Chuẩn hóa và làm sạch mảng thuật ngữ, bỏ dòng tiêu đề và gộp cache offline
 */
function normalizeLoadedGlossaryTerms(rawList) {
    if (!rawList || !Array.isArray(rawList)) return [];

    const cleaned = [];
    const seenEn = new Set();
    const seenPairs = new Set();

    for (const item of rawList) {
        if (!item) continue;
        let en = (item.en || item.term_en || item.source || "").trim();
        let vi = (item.vi || item.term_vi || item.target || "").trim();
        let cat = (item.category || item.group || "Chung").trim();
        let rawCat = (item.raw_category || cat || "Chung").trim();
        let notes = (item.notes || "").trim();
        let status = (item.status || "approved").trim();

        // Xử lý nếu gặp dữ liệu dạng ngược (category chứa tên tiếng Anh)
        if (!en && cat && vi && cat.length > 0 && !cat.startsWith("---")) {
            en = cat;
            cat = "Chung";
            rawCat = "Chung";
        }

        // Bỏ qua dòng tiêu đề bảng tính và nhiễu ký tự (***, ???, ...)
        if (isNoiseGlossaryTerm(en)) {
            continue;
        }

        const enKey = item.id ? `id:${item.id}` : `en:${en.toLowerCase()}`;
        const pairKey = `${en.toLowerCase()}\u0000${vi.toLowerCase()}`;
        if (seenEn.has(enKey) || seenPairs.has(pairKey)) continue;
        seenEn.add(enKey);
        seenPairs.add(pairKey);

        cleaned.push({
            id: item.id || "",
            en: en,
            vi: vi,
            category: cat || "Chung",
            raw_category: rawCat || "Chung",
            group: item.group || "",
            sub_type: (item.sub_type || "").trim(),
            notes: notes,
            status: status,
            cn: (item.cn || "").trim(),
            jp: (item.jp || "").trim()
        });
    }

    // Áp dụng các chỉnh sửa cục bộ trước đó; Sheet vẫn là nguồn đọc mặc định.
    try {
        const localCustoms = JSON.parse(localStorage.getItem("ss_custom_glossary") || "[]");
        if (Array.isArray(localCustoms)) {
            for (const c of localCustoms) {
                if (!c || !c.en) continue;
                const index = c.id
                    ? cleaned.findIndex(item => item.id && item.id === c.id)
                    : cleaned.findIndex(item => item.en.toLowerCase() === c.en.toLowerCase());
                if (index >= 0) cleaned[index] = { ...cleaned[index], ...c };
                else if (!seenEn.has(`en:${c.en.toLowerCase()}`)) {
                    seenEn.add(`en:${c.en.toLowerCase()}`);
                    cleaned.push(c);
                }
            }
        }
    } catch (_) {}

    return cleaned;
}

/**
 * Nạp danh sách thuật ngữ từ API hoặc bản sao nội bộ data/glossary.json
 */
async function loadGlossaryTerms(refresh = false) {
    try {
        let loadedTerms = null;

        // 1. Thử API local
        try {
            const res = await fetch("/api/glossary", { cache: refresh ? "no-store" : "default" });
            if (res.ok) {
                const text = await res.text();
                if (text && text.trim().length > 0) {
                    const parsed = JSON.parse(text);
                    loadedTerms = Array.isArray(parsed) ? parsed : (parsed.terms || null);
                }
            }
        } catch (_) {}

        // 2. Thử tệp data/glossary.json
        if (!loadedTerms) {
            try {
                const res = await fetch("data/glossary.json", { cache: refresh ? "no-store" : "default" });
                if (res.ok) {
                    const text = await res.text();
                    if (text && text.trim().length > 0) {
                        const parsed = JSON.parse(text);
                        loadedTerms = Array.isArray(parsed) ? parsed : (parsed.terms || null);
                    }
                }
            } catch (_) {}
        }

        if (loadedTerms && Array.isArray(loadedTerms) && loadedTerms.length > 0) {
            allGlossaryTerms = normalizeLoadedGlossaryTerms(loadedTerms);
            // Chuẩn hóa và sắp xếp theo độ dài tiếng Anh giảm dần (để cụm từ dài được ưu tiên quét trước từ đơn)
            allGlossaryTerms.sort((a, b) => ((b.en || "").length) - ((a.en || "").length));
            updateGlossaryCountBadge();
            if (document.getElementById("glossaryModal") && document.getElementById("glossaryModal").classList.contains("open")) {
                renderGlossaryCategories();
                renderGlossaryList();
            }
            if (typeof filteredLines !== "undefined" && filteredLines.length > 0 && filteredLines[currentIndex]) {
                renderGlossarySuggestions(filteredLines[currentIndex].en);
            }
            console.log(`[GlossaryModel] Đã nạp ${allGlossaryTerms.length} thuật ngữ thành công.`);
        }
    } catch (e) {
        console.error("Lỗi nạp từ điển thuật ngữ:", e);
    }
}

/**
 * Tra cứu thuật ngữ theo từ khóa (hỗ trợ cả tiếng Anh, tiếng Việt có dấu/không dấu, ghi chú, CN/JP)
 * Sắp xếp A–Z khi không tìm kiếm; xếp theo độ khớp khi tìm kiếm.
 */
function searchGlossaryTerms(searchTerm, category = "ALL") {
    if (!allGlossaryTerms || allGlossaryTerms.length === 0) return [];

    let list = allGlossaryTerms;
    if (category && category !== "ALL") {
        list = list.filter(t => glossaryGroupOf(t, allGlossaryTerms) === category);
    }

    if (!searchTerm || !searchTerm.trim()) {
        return [...list].sort((a, b) => (a.en || "").localeCompare(b.en || "", "en", { sensitivity: "base" }));
    }

    const rawTerm = searchTerm.trim().toLowerCase();
    const cleanTerm = removeVietnameseTones(rawTerm);
    const wordRe = new RegExp(`(?:^|[^a-z0-9])${rawTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`, "i");
    const scored = [];

    for (const item of list) {
        const en = (item.en || "").toLowerCase();
        const vi = (item.vi || "").toLowerCase();
        const viClean = removeVietnameseTones(vi);
        const notes = (item.notes || "").toLowerCase();
        const notesClean = removeVietnameseTones(notes);
        const cn = (item.cn || "").toLowerCase();
        const jp = (item.jp || "").toLowerCase();

        let score = -1;
        if (en === rawTerm || vi === rawTerm || (cleanTerm && viClean === cleanTerm)) {
            score = 0;
        } else if (en.startsWith(rawTerm) || vi.startsWith(rawTerm) || (cleanTerm && viClean.startsWith(cleanTerm))) {
            score = 1;
        } else if (wordRe.test(en) || wordRe.test(vi) || (cleanTerm && wordRe.test(viClean))) {
            score = 2;
        } else if (en.includes(rawTerm) || vi.includes(rawTerm) || (cleanTerm && viClean.includes(cleanTerm))) {
            score = 3;
        } else if (cn.includes(rawTerm) || jp.includes(rawTerm)) {
            score = 4;
        } else if (notes.includes(rawTerm) || (cleanTerm && notesClean.includes(cleanTerm))) {
            score = 5;
        }

        if (score >= 0) {
            scored.push({ item, score });
        }
    }

    scored.sort((a, b) => {
        if (a.score !== b.score) return a.score - b.score;
        const lenDiff = (a.item.en || "").length - (b.item.en || "").length;
        if (lenDiff !== 0) return lenDiff;
        return (a.item.en || "").localeCompare(b.item.en || "", "en", { sensitivity: "base" });
    });

    return scored.map(entry => entry.item);
}

/**
 * Quét tự động danh từ thuật ngữ xuất hiện trong câu tiếng Anh
 */
function detectGlossaryMatches(text) {
    if (!text || !allGlossaryTerms || allGlossaryTerms.length === 0) return [];
    const matches = [];
    const matchedEn = new Set();

    for (const item of allGlossaryTerms) {
        if (!item.en) continue;
        const enLower = item.en.toLowerCase();
        if (matchedEn.has(enLower)) continue;

        // Thoát ký tự đặc biệt của regex
        const escaped = item.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Quét ranh giới từ kèm dạng số nhiều s/es
        const regex = new RegExp(`\\b${escaped}(?:s|es)?\\b`, 'i');
        if (regex.test(text)) {
            matches.push(item);
            matchedEn.add(enLower);
        }
    }
    return matches;
}

/**
 * Thêm thuật ngữ mới và tự động đồng bộ lên Google Sheets
 * @param {Object} termData - { en, vi, category, notes }
 * @returns {Promise<{success: boolean, message: string, term: Object}>}
 */
function applyLiveGlossarySync(synced) {
    if (!synced || !synced.en || !synced.vi) return;
    const enKey = String(synced.en).trim().toLowerCase();
    const index = allGlossaryTerms.findIndex(
        item => (synced.id && item.id && item.id === synced.id) || (item.en || "").trim().toLowerCase() === enKey
    );
    const next = {
        ...(index >= 0 ? allGlossaryTerms[index] : {}),
        id: synced.id || (index >= 0 ? allGlossaryTerms[index].id : "") || "",
        en: String(synced.en).trim(),
        vi: String(synced.vi).trim(),
        category: synced.category || (index >= 0 ? allGlossaryTerms[index].category : "Cốt truyện & Lore"),
        raw_category: synced.source || synced.raw_category || "moderator_sync",
        group: synced.group || (index >= 0 ? allGlossaryTerms[index].group : ""),
        sub_type: synced.sub_type || (index >= 0 ? allGlossaryTerms[index].sub_type : ""),
        notes: synced.notes !== undefined ? synced.notes : (index >= 0 ? allGlossaryTerms[index].notes : ""),
        status: synced.status || "approved",
        cn: synced.cn || (index >= 0 ? allGlossaryTerms[index].cn : ""),
        jp: synced.jp || (index >= 0 ? allGlossaryTerms[index].jp : ""),
        _groupSig: ""
    };
    if (index >= 0) allGlossaryTerms[index] = next;
    else allGlossaryTerms.unshift(next);

    // Xóa bản ghi cục bộ trùng để dữ liệu server làm chuẩn
    try {
        const localCustoms = JSON.parse(localStorage.getItem("ss_custom_glossary") || "[]");
        if (Array.isArray(localCustoms)) {
            const filtered = localCustoms.filter(c => (c?.en || "").trim().toLowerCase() !== enKey);
            if (filtered.length !== localCustoms.length) {
                localStorage.setItem("ss_custom_glossary", JSON.stringify(filtered));
            }
        }
    } catch (_) {}

    allGlossaryTerms.sort((a, b) => ((b.en || "").length) - ((a.en || "").length));
    updateGlossaryCountBadge();
    if (document.getElementById("glossaryModal") && document.getElementById("glossaryModal").classList.contains("open")) {
        renderGlossaryCategories();
        renderGlossaryList();
    }
    if (typeof filteredLines !== "undefined" && filteredLines.length > 0 && filteredLines[currentIndex]) {
        renderGlossarySuggestions(filteredLines[currentIndex].en);
    }
}

async function pushGlossaryTermToServer(payload) {
    try {
        const headers = { "Content-Type": "application/json;charset=utf-8" };
        const reviewerKey = typeof Collaboration !== "undefined" && Collaboration.reviewerKey ? Collaboration.reviewerKey : "";
        if (reviewerKey) headers["X-Reviewer-Key"] = reviewerKey;
        const res = await fetch("/api/add_glossary_term", {
            method: "POST",
            credentials: "same-origin",
            headers,
            body: JSON.stringify(payload)
        });
        const text = await res.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (_) {}
        if (res.ok && data && (data.success || data.term)) {
            return { synced: true, message: data.message || "Đã lưu và tự động đồng bộ thuật ngữ lên TrạmVH!", term: data.term || null };
        }
        return { synced: false, status: res.status, message: data?.error || data?.message || "" };
    } catch (_) {
        return { synced: false, status: 0, message: "" };
    }
}

async function addGlossaryTerm(termData) {
    const en = (termData.en || "").trim();
    const vi = (termData.vi || "").trim();
    const category = (termData.category || "").trim() || getGlossaryGroupById(GLOSSARY_DEFAULT_GROUP).label;
    const notes = (termData.notes || "").trim();
    const translator = (typeof currentTranslator !== "undefined" && currentTranslator) ? currentTranslator : "Nhà Thám Hiểm";

    if (!en || !vi) {
        throw new Error("Vui lòng điền đầy đủ Thuật ngữ tiếng Anh (EN) và Bản dịch tiếng Việt (VI)!");
    }

    const groupId = typeof glossaryGroupFromCategory === "function" ? (glossaryGroupFromCategory(category) || "") : "";
    let newOrUpdatedTerm = {
        id: termData.id || "",
        en: en,
        vi: vi,
        category: category,
        group: groupId,
        raw_category: category,
        notes: notes,
        status: "approved"
    };

    applyLiveGlossarySync(newOrUpdatedTerm);

    const payload = {
        action: "add_glossary_term",
        en: en,
        vi: vi,
        category: category,
        group: groupId,
        notes: notes,
        status: "approved",
        translator: translator
    };

    const serverRes = await pushGlossaryTermToServer(payload);
    if (serverRes.synced) {
        if (serverRes.term) applyLiveGlossarySync(serverRes.term);
        showToastAlert(`🎉 ${serverRes.message}`);
        return { success: true, synced: true, message: serverRes.message, term: serverRes.term || newOrUpdatedTerm };
    }

    persistLocalGlossaryTerm(newOrUpdatedTerm, termData.previous_en || "");
    const fallbackMsg = serverRes.status === 403
        ? "💾 Đã lưu trên máy (chỉ Moderator/Quản trị mới đồng bộ chung lên TrạmVH)."
        : "💾 Chỉ lưu trên máy; chưa gửi lên máy chủ. Hãy thử lại khi có mạng.";
    showToastAlert(fallbackMsg);
    return { success: true, synced: false, message: fallbackMsg, term: newOrUpdatedTerm };
}

function persistLocalGlossaryTerm(term, previousEn = "") {
    try {
        const localCustoms = JSON.parse(localStorage.getItem("ss_custom_glossary") || "[]");
        const index = localCustoms.findIndex(item =>
            (term.id && item.id === term.id) ||
            (previousEn && (item.en || "").toLowerCase() === previousEn.toLowerCase()) ||
            (!previousEn && !term.id && (item.en || "").toLowerCase() === term.en.toLowerCase())
        );
        if (index >= 0) localCustoms[index] = term;
        else localCustoms.push(term);
        localStorage.setItem("ss_custom_glossary", JSON.stringify(localCustoms));
    } catch (_) {}
}

async function updateGlossaryTerm(termData) {
    const en = (termData.en || "").trim();
    const vi = (termData.vi || "").trim();
    if (!en || !vi) throw new Error("Thuật ngữ EN và bản dịch VI không được để trống.");
    const index = allGlossaryTerms.findIndex(item =>
        (termData.id && item.id === termData.id) ||
        (!termData.id && item.en.toLowerCase() === (termData.previous_en || en).toLowerCase())
    );
    if (index < 0) throw new Error("Không tìm thấy thuật ngữ cần chỉnh sửa.");
    const nextCat = (termData.category || "").trim() || allGlossaryTerms[index].category || "Chung";
    const nextGroup = typeof glossaryGroupFromCategory === "function" ? (glossaryGroupFromCategory(nextCat) || "") : "";
    const updated = {
        ...allGlossaryTerms[index],
        id: termData.id || allGlossaryTerms[index].id || "",
        en,
        vi,
        category: nextCat,
        raw_category: nextCat,
        group: nextGroup,
        _groupSig: "",
        notes: (termData.notes || "").trim(),
        status: allGlossaryTerms[index].status || "approved"
    };
    allGlossaryTerms[index] = updated;
    allGlossaryTerms.sort((a, b) => (b.en || "").length - (a.en || "").length);
    updateGlossaryCountBadge();
    renderGlossaryCategories();
    renderGlossaryList();
    if (typeof filteredLines !== "undefined" && filteredLines.length > 0 && filteredLines[currentIndex]) {
        renderGlossarySuggestions(filteredLines[currentIndex].en);
    }

    const serverRes = await pushGlossaryTermToServer({
        action: "update_glossary_term",
        id: updated.id,
        previous_en: termData.previous_en || "",
        en,
        vi,
        category: nextCat,
        group: nextGroup,
        sub_type: updated.sub_type || "",
        notes: updated.notes
    });
    if (serverRes.synced) {
        if (serverRes.term) applyLiveGlossarySync(serverRes.term);
        showToastAlert(`✨ ${serverRes.message}`);
        return { success: true, synced: true, term: serverRes.term || updated };
    }

    persistLocalGlossaryTerm(updated, termData.previous_en || "");
    showToastAlert(serverRes.status === 403
        ? "✏️ Đã lưu trên máy (chỉ Moderator/Quản trị mới đồng bộ chung lên TrạmVH)."
        : "✏️ Đã cập nhật thuật ngữ trên máy; chưa kết nối được máy chủ.");
    return { success: true, synced: false, term: updated };
}

/**
 * Đồng bộ thuật ngữ thời gian thực từ Google Sheets (Bảo vệ tuyệt đối khỏi lỗi Unexpected end of JSON)
 */
async function syncGlossaryFromSheets() {
    const btn = document.getElementById("btnSyncGlossary");
    if (btn) btn.classList.add("syncing");
    showToastAlert("🔄 Đang đồng bộ từ điển từ Google Sheets...");

    let syncedTerms = null;
    let message = "";

    try {
        // Chỉ gọi API backend.
        try {
            const res = await fetch("/api/sync_glossary", { cache: "no-store" });
            if (res.ok) {
                const text = await res.text();
                if (text && text.trim().length > 0) {
                    try {
                        const data = JSON.parse(text);
                        if (data && (data.terms || Array.isArray(data))) {
                            syncedTerms = Array.isArray(data) ? data : data.terms;
                            message = data.message || `Đã đồng bộ ${syncedTerms.length} thuật ngữ!`;
                        }
                    } catch (_) {}
                }
            }
        } catch (_) {}

        if (syncedTerms && Array.isArray(syncedTerms) && syncedTerms.length > 0) {
            allGlossaryTerms = normalizeLoadedGlossaryTerms(syncedTerms);
            allGlossaryTerms.sort((a, b) => ((b.en || "").length) - ((a.en || "").length));
            updateGlossaryCountBadge();
            renderGlossaryCategories();
            renderGlossaryList();
            if (typeof filteredLines !== "undefined" && filteredLines.length > 0 && filteredLines[currentIndex]) {
                renderGlossarySuggestions(filteredLines[currentIndex].en);
            }
            showToastAlert(`🎉 ${message}`);
        } else {
            showToastAlert("❌ Không thể đồng bộ thuật ngữ, vui lòng kiểm tra kết nối mạng!");
        }
    } catch (e) {
        showToastAlert(`❌ Ngoại lệ đồng bộ: ${e.message}`);
    } finally {
        if (btn) btn.classList.remove("syncing");
    }
}
