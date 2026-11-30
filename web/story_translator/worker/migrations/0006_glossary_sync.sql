-- Automatic & Moderator live glossary sync tables (D1).
CREATE TABLE IF NOT EXISTS glossary_terms (
 en_norm TEXT PRIMARY KEY,
 id TEXT NOT NULL DEFAULT '',
 en TEXT NOT NULL,
 vi TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT '',
 group_id TEXT NOT NULL DEFAULT '',
 sub_type TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'approved',
 cn TEXT NOT NULL DEFAULT '',
 jp TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL DEFAULT 'moderator_sync',
 source_chapter_id TEXT,
 source_line_id TEXT,
 updated_by TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS glossary_terms_updated ON glossary_terms(updated_at DESC);

CREATE TABLE IF NOT EXISTS glossary_history (
 id TEXT PRIMARY KEY,
 en_norm TEXT NOT NULL,
 en TEXT NOT NULL,
 old_vi TEXT NOT NULL DEFAULT '',
 new_vi TEXT NOT NULL,
 actor TEXT NOT NULL,
 source TEXT NOT NULL,
 source_chapter_id TEXT,
 source_line_id TEXT,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS glossary_history_created ON glossary_history(created_at DESC);
