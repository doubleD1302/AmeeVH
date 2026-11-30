PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS lines (
 chapter_id TEXT NOT NULL, line_id TEXT NOT NULL, en TEXT NOT NULL, source_hash TEXT NOT NULL,
 new_vi TEXT NOT NULL DEFAULT '', translator TEXT NOT NULL DEFAULT '', status TEXT NOT NULL CHECK(status IN ('untranslated','pending','approved','needs_review','machine_pending')),
 translation_origin TEXT NOT NULL DEFAULT 'unknown' CHECK(translation_origin IN ('human','machine','unknown')),
 notes TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0), updated_at TEXT,
 approved_by TEXT, approved_at TEXT, legacy_status TEXT, provenance TEXT NOT NULL DEFAULT 'legacy_import',
 PRIMARY KEY(chapter_id,line_id)
);
CREATE TABLE IF NOT EXISTS proposals (
 id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL, line_id TEXT NOT NULL, text_vi TEXT NOT NULL,
 translator TEXT NOT NULL, origin TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL, reason_detail TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','rejected')),
 base_revision INTEGER NOT NULL, base_source_hash TEXT NOT NULL, base_text TEXT NOT NULL,
 reviewed_by TEXT, reviewed_at TEXT, user_id TEXT, dataset_version TEXT, updated_at TEXT,
 FOREIGN KEY(chapter_id,line_id) REFERENCES lines(chapter_id,line_id)
);
CREATE INDEX IF NOT EXISTS proposals_line ON proposals(chapter_id,line_id,state,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS proposals_one_per_user_version ON proposals(chapter_id,line_id,dataset_version,user_id) WHERE user_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS history (
 id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL, line_id TEXT NOT NULL, event_type TEXT NOT NULL,
 actor TEXT NOT NULL, created_at TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '',
 old_text TEXT NOT NULL, new_text TEXT NOT NULL, old_status TEXT NOT NULL, new_status TEXT NOT NULL,
 revision INTEGER NOT NULL, source_hash TEXT NOT NULL, snapshot_json TEXT NOT NULL,
 FOREIGN KEY(chapter_id,line_id) REFERENCES lines(chapter_id,line_id)
);
CREATE INDEX IF NOT EXISTS history_line ON history(chapter_id,line_id,revision DESC,id DESC);
CREATE TABLE IF NOT EXISTS operations (
 request_id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, nonce TEXT NOT NULL,
 chapter_id TEXT NOT NULL, line_id TEXT NOT NULL, result_kind TEXT NOT NULL, proposal_id TEXT,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS operations_line ON operations(chapter_id,line_id,created_at);
CREATE TABLE IF NOT EXISTS collaboration_meta (key TEXT PRIMARY KEY,value TEXT NOT NULL);
INSERT OR IGNORE INTO collaboration_meta(key,value) VALUES('schema_version','2');
CREATE TABLE IF NOT EXISTS dataset_state (
 id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL, phase TEXT NOT NULL CHECK(phase IN ('open','locked','publishing')),
 manifest_hash TEXT, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL
);
INSERT OR IGNORE INTO dataset_state(id,version,phase,manifest_hash,updated_at,updated_by) VALUES(1,'legacy-1','open',NULL,datetime('now'),'migration');
CREATE TABLE IF NOT EXISTS dataset_events (
 id TEXT PRIMARY KEY, old_version TEXT NOT NULL, new_version TEXT NOT NULL, old_phase TEXT NOT NULL, new_phase TEXT NOT NULL,
 manifest_hash TEXT, actor TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, session_hash TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, moderator_code_hash TEXT
);
CREATE TABLE IF NOT EXISTS admin_exports (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('snapshot','delta','handoff')),
 chapter_id TEXT NOT NULL, dataset_version TEXT NOT NULL, base_export_id TEXT,
 created_by TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ready',
 manifest_json TEXT NOT NULL, files_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_exports_scope ON admin_exports(chapter_id,created_at DESC);
CREATE TABLE IF NOT EXISTS admin_auth_attempts (
 key_hash TEXT PRIMARY KEY, failures INTEGER NOT NULL DEFAULT 0,
 window_started TEXT NOT NULL, locked_until TEXT
);
CREATE TABLE IF NOT EXISTS moderator_codes (
 id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL,
 bound_name TEXT, bound_name_norm TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL,
 claimed_at TEXT, revoked_at TEXT, code_cipher TEXT
);
CREATE TABLE IF NOT EXISTS glossary_terms (
 en_norm TEXT PRIMARY KEY, id TEXT NOT NULL DEFAULT '', en TEXT NOT NULL, vi TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT '', group_id TEXT NOT NULL DEFAULT '', sub_type TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'approved',
 cn TEXT NOT NULL DEFAULT '', jp TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL DEFAULT 'moderator_sync', source_chapter_id TEXT, source_line_id TEXT,
 updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS glossary_terms_updated ON glossary_terms(updated_at DESC);
CREATE TABLE IF NOT EXISTS glossary_history (
 id TEXT PRIMARY KEY, en_norm TEXT NOT NULL, en TEXT NOT NULL, old_vi TEXT NOT NULL DEFAULT '',
 new_vi TEXT NOT NULL, actor TEXT NOT NULL, source TEXT NOT NULL,
 source_chapter_id TEXT, source_line_id TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS glossary_history_created ON glossary_history(created_at DESC);
