import sqlite3
from pathlib import Path

from config import Config

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'Undergraduate',
    major TEXT NOT NULL DEFAULT 'General Studies',
    daily_goal_minutes INTEGER NOT NULL DEFAULT 120,
    tutor_style TEXT NOT NULL DEFAULT 'clear',
    system_instruction TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'General Study',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    source_note TEXT,
    follow_ups_json TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS uploaded_documents (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'Uploaded Material',
    pages INTEGER NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'READY' CHECK (status IN ('UPLOADING', 'EXTRACTING', 'INDEXING', 'READY', 'ERROR')),
    error_message TEXT,
    ocr_used INTEGER NOT NULL DEFAULT 0,
    empty_pages_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL DEFAULT '',
    chunks_json TEXT NOT NULL DEFAULT '[]',
    sample_questions_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS document_messages (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    citations_json TEXT NOT NULL DEFAULT '[]',
    grounded INTEGER NOT NULL DEFAULT 0,
    excerpts_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (document_id) REFERENCES uploaded_documents (id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quiz_results (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    topic TEXT NOT NULL,
    subject TEXT NOT NULL,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS study_tasks (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    subject TEXT NOT NULL,
    topic TEXT NOT NULL,
    exam_date TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('High', 'Medium', 'Low')),
    scheduled_day TEXT NOT NULL,
    scheduled_slot TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_documents_user ON uploaded_documents (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_hash ON uploaded_documents (user_id, sha256);
CREATE INDEX IF NOT EXISTS idx_doc_messages_doc ON document_messages (document_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_quiz_results_user ON quiz_results (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_tasks_user ON study_tasks (user_id, created_at DESC);
"""


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    target = db_path or Config.DATABASE_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def _migrate_uploaded_documents(conn: sqlite3.Connection) -> None:
    cols = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(uploaded_documents)").fetchall()
    }
    migrations = [
        ("sha256", "ALTER TABLE uploaded_documents ADD COLUMN sha256 TEXT NOT NULL DEFAULT ''"),
        ("status", "ALTER TABLE uploaded_documents ADD COLUMN status TEXT NOT NULL DEFAULT 'READY'"),
        ("error_message", "ALTER TABLE uploaded_documents ADD COLUMN error_message TEXT"),
        ("ocr_used", "ALTER TABLE uploaded_documents ADD COLUMN ocr_used INTEGER NOT NULL DEFAULT 0"),
        ("empty_pages_json", "ALTER TABLE uploaded_documents ADD COLUMN empty_pages_json TEXT NOT NULL DEFAULT '[]'"),
    ]
    for col_name, sql in migrations:
        if col_name not in cols:
            conn.execute(sql)


def _migrate_planner_and_quiz(conn: sqlite3.Connection) -> None:
    task_cols = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(study_tasks)").fetchall()
    }
    for col_name, sql in [
        ("session_date", "ALTER TABLE study_tasks ADD COLUMN session_date TEXT NOT NULL DEFAULT ''"),
        ("start_time", "ALTER TABLE study_tasks ADD COLUMN start_time TEXT NOT NULL DEFAULT ''"),
        ("end_time", "ALTER TABLE study_tasks ADD COLUMN end_time TEXT NOT NULL DEFAULT ''"),
        ("activity_type", "ALTER TABLE study_tasks ADD COLUMN activity_type TEXT NOT NULL DEFAULT 'Study'"),
        ("difficulty", "ALTER TABLE study_tasks ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'Medium'"),
    ]:
        if col_name not in task_cols:
            conn.execute(sql)

    quiz_cols = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(quiz_results)").fetchall()
    }
    for col_name, sql in [
        ("format", "ALTER TABLE quiz_results ADD COLUMN format TEXT NOT NULL DEFAULT 'mcq'"),
        ("language", "ALTER TABLE quiz_results ADD COLUMN language TEXT NOT NULL DEFAULT 'English'"),
        ("questions_json", "ALTER TABLE quiz_results ADD COLUMN questions_json TEXT NOT NULL DEFAULT '[]'"),
        ("user_answers_json", "ALTER TABLE quiz_results ADD COLUMN user_answers_json TEXT NOT NULL DEFAULT '{}'"),
    ]:
        if col_name not in quiz_cols:
            conn.execute(sql)


def init_db(db_path: Path | None = None) -> None:
    conn = get_connection(db_path)
    try:
        conn.executescript(SCHEMA_SQL)
        _migrate_uploaded_documents(conn)
        _migrate_planner_and_quiz(conn)
        conn.commit()
    finally:
        conn.close()
