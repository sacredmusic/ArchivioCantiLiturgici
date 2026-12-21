
import sqlite3
import json
from pathlib import Path


# ==========================================
# PERCORSI
# ==========================================

BASE_DIR = Path(__file__).resolve().parent

DATABASE = BASE_DIR / "archivio.db"

OUTPUT_DIR = (
    Path.home()
    / "Desktop"
    / "ArchivioCantiLiturgici_Pubblico"
    / "data"
)


# ==========================================
# ESPORTAZIONE CANTEMUS DOMINO
# ==========================================

def esporta_cantemus():

    if not DATABASE.exists():
        print("ERRORE: database non trovato.")
        print(DATABASE)
        return

    if not OUTPUT_DIR.parent.exists():
        print("ERRORE: cartella del sito pubblico non trovata.")
        print(OUTPUT_DIR.parent)
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(DATABASE) as db:

        db.row_factory = sqlite3.Row

        sections = db.execute("""
            SELECT
                id,
                title,
                description,
                position
            FROM cantemus_sections
            ORDER BY position ASC, title ASC
        """).fetchall()

        archivio = []

        for section in sections:

            songs = db.execute("""
                SELECT
                    id,
                    section_id,
                    number,
                    title,
                    pdf_original_name,
                    pdf_stored_name,
                    position
                FROM cantemus_songs
                WHERE section_id = ?
                ORDER BY position ASC, number ASC
            """, (section["id"],)).fetchall()

            songs_data = []

            for song in songs:

                images = db.execute("""
                    SELECT
                        original_name,
                        stored_name,
                        position
                    FROM cantemus_images
                    WHERE song_id = ?
                    ORDER BY position ASC, id ASC
                """, (song["id"],)).fetchall()

                parts = db.execute("""
                    SELECT
                        part_type,
                        part_label,
                        content,
                        position
                    FROM lyric_parts
                    WHERE cantemus_song_id = ?
                    ORDER BY position ASC
                """, (song["id"],)).fetchall()

                songs_data.append({

                    "id": song["id"],

                    "number": song["number"],

                    "title": song["title"],

                    "pdf_original_name": song["pdf_original_name"],

                    "pdf_stored_name": song["pdf_stored_name"],

                    "images": [
                        dict(row) for row in images
                    ],

                    "parts": [
                        dict(row) for row in parts
                    ]

                })

            archivio.append({

                "id": section["id"],

                "title": section["title"],

                "description": section["description"],

                "position": section["position"],

                "songs": songs_data

            })

    # ======================================
    # CREAZIONE FILE JSON
    # ======================================

    output_file = OUTPUT_DIR / "cantemus.json"

    with open(output_file, "w", encoding="utf-8") as file:

        json.dump(
            archivio,
            file,
            ensure_ascii=False,
            indent=4
        )

    total_songs = sum(
        len(section["songs"])
        for section in archivio
    )

    print("-----------------------------------")
    print("ESPORTAZIONE CANTEMUS COMPLETATA")
    print("-----------------------------------")
    print(f"Sezioni esportate: {len(archivio)}")
    print(f"Canti esportati: {total_songs}")
    print(f"File creato: {output_file}")


# ==========================================
# AVVIO
# ==========================================

if __name__ == "__main__":
    esporta_cantemus()
