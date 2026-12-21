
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
# ESPORTAZIONE ARCHIVIO CANTI
# ==========================================

def esporta_archivio():

    if not DATABASE.exists():
        print("ERRORE: database non trovato.")
        print(DATABASE)
        return

    if not (OUTPUT_DIR.parent).exists():
        print("ERRORE: cartella del sito pubblico non trovata.")
        print(OUTPUT_DIR.parent)
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(DATABASE) as db:

        db.row_factory = sqlite3.Row

        # Recupero dei canti
        songs = db.execute("""
            SELECT
                id,
                title,
                description,
                liturgical_time,
                celebration,
                mass_moment
            FROM songs
            ORDER BY title COLLATE NOCASE
        """).fetchall()

        archivio = []

        for song in songs:

            # Recupero dei materiali associati
            materials = db.execute("""
                SELECT
                    category,
                    original_name,
                    stored_name
                FROM materials
                WHERE song_id = ?
            """, (song["id"],)).fetchall()

            # Recupero delle parti del testo
            parts = db.execute("""
                SELECT
                    part_type,
                    part_label,
                    content,
                    position
                FROM lyric_parts
                WHERE song_id = ?
                ORDER BY position
            """, (song["id"],)).fetchall()

            archivio.append({

                "id": song["id"],

                "title": song["title"],

                "description": song["description"],

                "liturgical_time": song["liturgical_time"],

                "celebration": song["celebration"],

                "mass_moment": song["mass_moment"],

                "materials": [
                    dict(row) for row in materials
                ],

                "parts": [
                    dict(row) for row in parts
                ]

            })

    # Creazione del file JSON
    output_file = OUTPUT_DIR / "songs.json"

    with open(output_file, "w", encoding="utf-8") as file:

        json.dump(
            archivio,
            file,
            ensure_ascii=False,
            indent=4
        )

    print("-----------------------------------")
    print("ESPORTAZIONE COMPLETATA")
    print("-----------------------------------")
    print(f"Canti esportati: {len(archivio)}")
    print(f"File creato: {output_file}")


# ==========================================
# AVVIO
# ==========================================

if __name__ == "__main__":
    esporta_archivio()
