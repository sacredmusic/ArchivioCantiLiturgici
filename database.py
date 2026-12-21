
import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATABASE = BASE_DIR / "archivio.db"


def get_db():

    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")

    return conn


def init_db():

    with get_db() as db:

        db.executescript("""

        -- ==========================================
        -- UTENTI
        -- ==========================================

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            can_create_schedules INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );


        -- ==========================================
        -- ARCHIVIO GENERALE
        -- ==========================================

        CREATE TABLE IF NOT EXISTS songs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            liturgical_time TEXT DEFAULT '',
            celebration TEXT DEFAULT '',
            mass_moment TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );


        CREATE TABLE IF NOT EXISTS materials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            song_id INTEGER NOT NULL,
            category TEXT NOT NULL,
            original_name TEXT NOT NULL,
            stored_name TEXT NOT NULL,
            uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY(song_id)
                REFERENCES songs(id)
                ON DELETE CASCADE
        );


        -- ==========================================
        -- CANTEMUS DOMINO
        -- ==========================================

        CREATE TABLE IF NOT EXISTS cantemus_sections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            position INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );


        CREATE TABLE IF NOT EXISTS cantemus_songs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            section_id INTEGER NOT NULL,
            number TEXT NOT NULL,
            title TEXT NOT NULL,
            pdf_original_name TEXT DEFAULT '',
            pdf_stored_name TEXT DEFAULT '',
            position INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY(section_id)
                REFERENCES cantemus_sections(id)
                ON DELETE CASCADE
        );


        CREATE TABLE IF NOT EXISTS cantemus_images (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            song_id INTEGER NOT NULL,
            original_name TEXT NOT NULL,
            stored_name TEXT NOT NULL,
            position INTEGER DEFAULT 0,

            FOREIGN KEY(song_id)
                REFERENCES cantemus_songs(id)
                ON DELETE CASCADE
        );


        -- ==========================================
        -- TESTI STRUTTURATI
        -- ==========================================

        CREATE TABLE IF NOT EXISTS lyric_parts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            song_id INTEGER,
            cantemus_song_id INTEGER,
            part_type TEXT NOT NULL,
            part_label TEXT NOT NULL,
            content TEXT NOT NULL,
            position INTEGER NOT NULL DEFAULT 0,

            CHECK (
                (song_id IS NOT NULL AND cantemus_song_id IS NULL)
                OR
                (song_id IS NULL AND cantemus_song_id IS NOT NULL)
            ),

            FOREIGN KEY(song_id)
                REFERENCES songs(id)
                ON DELETE CASCADE,

            FOREIGN KEY(cantemus_song_id)
                REFERENCES cantemus_songs(id)
                ON DELETE CASCADE
        );


        CREATE INDEX IF NOT EXISTS idx_lyric_parts_song
        ON lyric_parts(song_id, position);


        CREATE INDEX IF NOT EXISTS idx_lyric_parts_cantemus
        ON lyric_parts(cantemus_song_id, position);


        -- ==========================================
        -- SCALETTE DELLE MESSE
        -- ==========================================

        CREATE TABLE IF NOT EXISTS mass_schedules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            celebration_date TEXT NOT NULL,
            user_id INTEGER,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY(user_id)
                REFERENCES users(id)
                ON DELETE SET NULL
        );


        CREATE TABLE IF NOT EXISTS mass_schedule_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            schedule_id INTEGER NOT NULL,
            position INTEGER NOT NULL,
            liturgical_moment TEXT NOT NULL,
            source_type TEXT NOT NULL,
            song_id INTEGER,
            cantemus_song_id INTEGER,
            song_title TEXT NOT NULL,
            show_empty INTEGER NOT NULL DEFAULT 0,

            CHECK (
                (source_type = 'archive'
                    AND song_id IS NOT NULL
                    AND cantemus_song_id IS NULL)
                OR
                (source_type = 'cantemus'
                    AND cantemus_song_id IS NOT NULL
                    AND song_id IS NULL)
            ),

            FOREIGN KEY(schedule_id)
                REFERENCES mass_schedules(id)
                ON DELETE CASCADE,

            FOREIGN KEY(song_id)
                REFERENCES songs(id)
                ON DELETE SET NULL,

            FOREIGN KEY(cantemus_song_id)
                REFERENCES cantemus_songs(id)
                ON DELETE SET NULL
        );


        CREATE TABLE IF NOT EXISTS mass_schedule_parts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            schedule_item_id INTEGER NOT NULL,
            position INTEGER NOT NULL,
            part_type TEXT NOT NULL,
            part_label TEXT NOT NULL,
            content TEXT NOT NULL,

            FOREIGN KEY(schedule_item_id)
                REFERENCES mass_schedule_items(id)
                ON DELETE CASCADE
        );


        CREATE TABLE IF NOT EXISTS mass_schedule_options (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            schedule_id INTEGER NOT NULL,
            position INTEGER NOT NULL,
            show_empty INTEGER NOT NULL DEFAULT 0,

            UNIQUE(schedule_id, position),

            FOREIGN KEY(schedule_id)
                REFERENCES mass_schedules(id)
                ON DELETE CASCADE
        );


        CREATE INDEX IF NOT EXISTS idx_mass_items_schedule
        ON mass_schedule_items(schedule_id, position);


        CREATE INDEX IF NOT EXISTS idx_mass_parts_item
        ON mass_schedule_parts(schedule_item_id, position);


        -- ==========================================
        -- PROPOSTE DI NUOVI CANTI
        -- ==========================================

        CREATE TABLE IF NOT EXISTS song_suggestions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,

            title TEXT NOT NULL,
            description TEXT DEFAULT '',

            score_original_name TEXT DEFAULT '',
            score_stored_name TEXT DEFAULT '',

            audio_original_name TEXT DEFAULT '',
            audio_stored_name TEXT DEFAULT '',

            text_original_name TEXT DEFAULT '',
            text_stored_name TEXT DEFAULT '',

            status TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected')),

            user_id INTEGER,

            admin_notes TEXT DEFAULT '',

            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            reviewed_at TIMESTAMP,

            FOREIGN KEY(user_id)
                REFERENCES users(id)
                ON DELETE SET NULL
        );


        CREATE INDEX IF NOT EXISTS idx_song_suggestions_status
        ON song_suggestions(status, created_at);

        """)


        # ==========================================
        # MIGRAZIONE UTENTI
        # ==========================================

        user_columns = db.execute(
            "PRAGMA table_info(users)"
        ).fetchall()

        user_column_names = [
            column["name"]
            for column in user_columns
        ]

        if "can_create_schedules" not in user_column_names:

            db.execute("""
                ALTER TABLE users
                ADD COLUMN can_create_schedules INTEGER NOT NULL DEFAULT 0
            """)


        # ==========================================
        # MIGRAZIONE SCALETTE ESISTENTI
        # ==========================================

        columns = db.execute(
            "PRAGMA table_info(mass_schedule_items)"
        ).fetchall()

        column_names = [
            column["name"]
            for column in columns
        ]

        if "show_empty" not in column_names:

            db.execute("""
                ALTER TABLE mass_schedule_items
                ADD COLUMN show_empty INTEGER NOT NULL DEFAULT 0
            """)


        # ==========================================
        # MIGRAZIONE PROPOSTE ESISTENTI
        # ==========================================

        suggestion_columns = db.execute(
            "PRAGMA table_info(song_suggestions)"
        ).fetchall()

        suggestion_column_names = [
            column["name"]
            for column in suggestion_columns
        ]

        if "description" not in suggestion_column_names:

            db.execute("""
                ALTER TABLE song_suggestions
                ADD COLUMN description TEXT DEFAULT ''
            """)


        # ==========================================
        # MIGRAZIONE PROPRIETARIO SCALETTE
        # ==========================================

        schedule_columns = db.execute(
            "PRAGMA table_info(mass_schedules)"
        ).fetchall()

        schedule_column_names = [
            column["name"]
            for column in schedule_columns
        ]

        if "user_id" not in schedule_column_names:

            db.execute("""
                ALTER TABLE mass_schedules
                ADD COLUMN user_id INTEGER
                REFERENCES users(id)
                ON DELETE SET NULL
            """)
