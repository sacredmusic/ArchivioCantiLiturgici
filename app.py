import os
import uuid
import secrets
from pathlib import Path
from functools import wraps
from datetime import datetime
from flask import (
    Flask, render_template, request, redirect,
    url_for, session, flash, send_from_directory,
    send_file, abort, jsonify
)
from werkzeug.utils import secure_filename
from werkzeug.security import generate_password_hash, check_password_hash
from io import BytesIO
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from database import get_db, init_db


# --------------------------------------------------
# CONFIGURAZIONE
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_ROOT = BASE_DIR / "uploads"


UPLOAD_DIRS = {
    "spartiti": UPLOAD_ROOT / "spartiti",
    "audio": UPLOAD_ROOT / "audio",
    "testi": UPLOAD_ROOT / "testi",
    "cantemus": UPLOAD_ROOT / "cantemus",

    "suggestion_scores": UPLOAD_ROOT / "suggestions" / "spartiti",
    "suggestion_audio": UPLOAD_ROOT / "suggestions" / "audio",
    "suggestion_texts": UPLOAD_ROOT / "suggestions" / "testi"
}


ALLOWED_EXTENSIONS = {
    "spartiti": {"pdf", "png", "jpg", "jpeg"},
    "audio": {"mp3", "wav", "ogg", "m4a"},
    "testi": {"pdf", "txt", "doc", "docx", "odt"},
    "cantemus": {"png", "jpg", "jpeg", "webp"},

    "suggestion_scores": {"pdf", "png", "jpg", "jpeg"},
    "suggestion_audio": {"mp3", "wav", "ogg", "m4a"},
    "suggestion_texts": {"pdf", "txt", "doc", "docx", "odt"}
}

TEMPI_LITURGICI = [
    "Avvento",
    "Natale",
    "Tempo Ordinario",
    "Quaresima",
    "Settimana Santa",
    "Pasqua",
    "Pentecoste",
    "Altri"
]

CELEBRAZIONI = [
    "Santa Messa",
    "Battesimo",
    "Matrimonio",
    "Funerale",
    "Adorazione",
    "Preghiera",
    "Altre celebrazioni"
]

MOMENTI_MESSA = [
    "Ingresso",
    "Atto penitenziale",
    "Gloria",
    "Salmo responsoriale",
    "Alleluia",
    "Offertorio",
    "Santo",
    "Padre nostro",
    "Comunione",
    "Canto finale",
    "Altri momenti"
]
MOMENTI_SCALETTA = [
    "Ingresso",
    "Kyrie",
    "Gloria",
    "Salmo",
    "Alleluia",
    "Dopo il Vangelo",
    "Offertorio",
    "Santo",
    "Spezzare del pane",
    "Padre nostro",
    "Comunione",
    "Fine"
]
app = Flask(__name__)
@app.before_request
def generate_csrf_token():

    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_hex(32)
app.secret_key = os.environ.get(
    "SECRET_KEY",
    "chiave-segreta-da-cambiare"
)

app.config["MAX_CONTENT_LENGTH"] = 100 * 1024 * 1024

ADMIN_PASSWORD = os.environ.get(
    "ADMIN_PASSWORD",
    "cambia-questa-password"
)

for folder in UPLOAD_DIRS.values():
    folder.mkdir(parents=True, exist_ok=True)

init_db()


# --------------------------------------------------
# FUNZIONI DI SUPPORTO
# --------------------------------------------------

def allowed_file(filename, category):

    if "." not in filename:
        return False

    extension = filename.rsplit(".", 1)[1].lower()

    return extension in ALLOWED_EXTENSIONS[category]


def save_suggestion_file(file, category):

    if not file or not file.filename:
        return None, None

    if not allowed_file(file.filename, category):
        return None, None

    original_name = secure_filename(file.filename)

    extension = original_name.rsplit(".", 1)[1].lower()

    stored_name = f"{uuid.uuid4().hex}.{extension}"

    destination = UPLOAD_DIRS[category] / stored_name

    file.save(destination)

    return original_name, stored_name

def admin_required(function):

    @wraps(function)
    def decorated_function(*args, **kwargs):

        if not session.get("admin"):
            flash(
                "Devi effettuare l'accesso come amministratore.",
                "warning"
            )
            return redirect(url_for("login"))

        return function(*args, **kwargs)

    return decorated_function

def schedule_permission_required(function):

    @wraps(function)
    def decorated_function(*args, **kwargs):

        # L'amministratore ha sempre accesso
        if session.get("admin"):
            return function(*args, **kwargs)

        # Verifica che l'utente sia autenticato
        user_id = session.get("user_id")

        if not user_id:
            flash(
                "Devi effettuare l'accesso.",
                "warning"
            )
            return redirect(url_for("user_login"))

        # Verifica il permesso direttamente nel database
        with get_db() as db:

            user = db.execute(
                """
                SELECT can_create_schedules, is_active
                FROM users
                WHERE id = ?
                """,
                (user_id,)
            ).fetchone()

        if not user or not user["is_active"]:
            session.clear()
            flash(
                "Il tuo account non è attivo.",
                "danger"
            )
            return redirect(url_for("user_login"))

        if not user["can_create_schedules"]:
            abort(403)

        return function(*args, **kwargs)

    return decorated_function
def user_required(function):

    @wraps(function)
    def decorated_function(*args, **kwargs):

        if not session.get("user_id"):
            flash(
                "Devi effettuare l'accesso per continuare.",
                "warning"
            )
            return redirect(url_for("user_login"))

        return function(*args, **kwargs)

    return decorated_function

@app.route("/registrazione", methods=["GET", "POST"])
def register():

    if request.method == "POST":

        check_csrf()

        first_name = request.form.get("first_name", "").strip()
        last_name = request.form.get("last_name", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        confirm_password = request.form.get("confirm_password", "")

        if not first_name or not last_name or not email or not password:
            flash("Compila tutti i campi obbligatori.", "danger")
            return redirect(url_for("register"))

        if len(first_name) > 50 or len(last_name) > 50:
            flash("Nome e cognome non possono superare 50 caratteri.", "danger")
            return redirect(url_for("register"))

        if len(email) > 254:
            flash("L'indirizzo email è troppo lungo.", "danger")
            return redirect(url_for("register"))

        if password != confirm_password:
            flash("Le password non coincidono.", "danger")
            return redirect(url_for("register"))

        if len(password) < 8:
            flash("La password deve contenere almeno 8 caratteri.", "danger")
            return redirect(url_for("register"))

        full_name = f"{first_name} {last_name}"

        with get_db() as db:

            existing_user = db.execute(
                "SELECT id FROM users WHERE email = ?",
                (email,)
            ).fetchone()

            if existing_user:
                flash("Esiste già un account con questa email.", "danger")
                return redirect(url_for("register"))

            db.execute(
                """
                INSERT INTO users (name, email, password_hash)
                VALUES (?, ?, ?)
                """,
                (
                    full_name,
                    email,
                    generate_password_hash(password)
                )
            )

        flash(
            "Registrazione completata. Ora puoi effettuare l'accesso.",
            "success"
        )

        return redirect(url_for("user_login"))

    return render_template("register.html")


@app.route("/accesso", methods=["GET", "POST"])
def user_login():

    if request.method == "POST":

        check_csrf()

        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")

        with get_db() as db:

            user = db.execute(
                """
                SELECT
                    id,
                    name,
                    email,
                    password_hash,
                    is_active,
                    can_create_schedules
                FROM users
                WHERE email = ?
                """,
                (email,)
            ).fetchone()

        if not user or not check_password_hash(
            user["password_hash"],
            password
        ):
            flash("Email o password non corretti.", "danger")
            return redirect(url_for("user_login"))

        if not user["is_active"]:
            flash(
                "Il tuo account è sospeso. Contatta l'amministratore.",
                "danger"
            )
            return redirect(url_for("user_login"))

        session["user_id"] = user["id"]
        session["user_name"] = user["name"]
        session["can_create_schedules"] = user["can_create_schedules"]

        flash("Accesso effettuato correttamente.", "success")

        return redirect(url_for("suggest_song"))

    return render_template("user_login.html")

@app.route("/logout-utente")
def user_logout():

    session.pop("user_id", None)
    session.pop("user_name", None)

    flash("Hai effettuato la disconnessione.", "success")

    return redirect(url_for("home"))

def check_csrf():

    token = session.get("csrf_token")
    submitted_token = request.form.get("csrf_token")

    if not token or not submitted_token:
        abort(400)

    if not secrets.compare_digest(token, submitted_token):
        abort(400)


def save_materials(song_id, category, files):

    for file in files:

        if not file or not file.filename:
            continue

        original_name = secure_filename(file.filename)

        if not allowed_file(original_name, category):

            flash(
                f"Formato non consentito: {original_name}",
                "warning"
            )
            continue

        extension = original_name.rsplit(".", 1)[1].lower()
        stored_name = f"{uuid.uuid4().hex}.{extension}"

        file.save(UPLOAD_DIRS[category] / stored_name)

        with get_db() as db:

            db.execute(
                """
                INSERT INTO materials
                (song_id, category, original_name, stored_name)
                VALUES (?, ?, ?, ?)
                """,
                (song_id, category, original_name, stored_name)
            )



def get_song_data():

    return {
        "title": request.form.get("title", "").strip(),
        "description": request.form.get("description", "").strip()
    }


def save_song_materials(song_id):

    for category in ["spartiti", "audio", "testi"]:

        files = request.files.getlist(category)

        save_materials(song_id, category, files)


# --------------------------------------------------
# GESTIONE RITORNELLI E STROFE
# --------------------------------------------------

def get_lyrics_from_form():
    """
    Recupera ritornelli e strofe dai riquadri HTML.
    Mantiene gli a capo del testo.
    """

    labels = request.form.getlist("lyric_label[]")
    types = request.form.getlist("lyric_type[]")
    contents = request.form.getlist("lyric_content[]")

    if not (len(labels) == len(types) == len(contents)):
        raise ValueError(
            "I dati del testo del canto non sono validi."
        )

    if len(types) > 500:
        raise ValueError(
            "Sono state inserite troppe parti del canto."
        )

    parts = []

    verse_number = 0
    refrain_number = 0

    for part_type, label, content in zip(
        types, labels, contents
    ):

        if part_type not in ("strofa", "ritornello"):
            raise ValueError(
                "Tipo di parte del canto non valido."
            )

        content = content.strip()

        if not content:
            continue

        if len(content) > 20000:
            raise ValueError(
                "Una parte del testo è troppo lunga."
            )

        if part_type == "strofa":

            verse_number += 1
            label = f"STROFA {verse_number}"

        else:

            refrain_number += 1

            label = (
                "RITORNELLO"
                if refrain_number == 1
                else f"RITORNELLO {refrain_number}"
            )

        parts.append({
            "part_type": part_type,
            "part_label": label,
            "content": content,
            "position": len(parts)
        })

    return parts


def save_lyric_parts(
    parts,
    song_id=None,
    cantemus_song_id=None
):
    """
    Salva strofe e ritornelli nel database.
    Sostituisce le parti precedentemente salvate.
    """

    if (song_id is None) == (cantemus_song_id is None):
        raise ValueError(
            "Specificare un solo tipo di canto."
        )

    column = (
        "song_id"
        if song_id is not None
        else "cantemus_song_id"
    )

    identifier = (
        song_id
        if song_id is not None
        else cantemus_song_id
    )

    with get_db() as db:

        db.execute(
            f"DELETE FROM lyric_parts WHERE {column} = ?",
            (identifier,)
        )

        db.executemany(
            """
            INSERT INTO lyric_parts
            (
                song_id,
                cantemus_song_id,
                part_type,
                part_label,
                content,
                position
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    song_id,
                    cantemus_song_id,
                    part["part_type"],
                    part["part_label"],
                    part["content"],
                    part["position"]
                )
                for part in parts
            ]
        )


# --------------------------------------------------
# CANTEMUS DOMINO - SALVATAGGIO IMMAGINI
# --------------------------------------------------

def save_cantemus_images(files, song_id):

    saved_images = []

    with get_db() as db:

        next_position = db.execute(
            """
            SELECT COALESCE(MAX(position), -1) + 1
            FROM cantemus_images
            WHERE song_id = ?
            """,
            (song_id,)
        ).fetchone()[0]

    for file in files:

        if not file or not file.filename:
            continue

        original_name = secure_filename(file.filename)

        if not allowed_file(original_name, "cantemus"):

            flash(
                f"Formato non ammesso: {original_name}",
                "warning"
            )
            continue

        extension = original_name.rsplit(".", 1)[1].lower()
        stored_name = f"{uuid.uuid4().hex}.{extension}"

        file.save(
            UPLOAD_DIRS["cantemus"] / stored_name
        )

        saved_images.append(
            (
                song_id,
                original_name,
                stored_name,
                next_position + len(saved_images)
            )
        )

    if saved_images:

        with get_db() as db:

            db.executemany(
                """
                INSERT INTO cantemus_images
                (
                    song_id,
                    original_name,
                    stored_name,
                    position
                )
                VALUES (?, ?, ?, ?)
                """,
                saved_images
            )


# --------------------------------------------------
# PAGINE PRINCIPALI
# --------------------------------------------------

@app.route("/")
def home():

    return render_template("home.html")

@app.route("/suggerisci-canto", methods=["GET", "POST"])
@user_required
def suggest_song():

    if request.method == "POST":

        check_csrf()

        title = request.form.get("title", "").strip()
        description = request.form.get("description", "").strip()

        score_file = request.files.get("score_file")
        audio_file = request.files.get("audio_file")
        text_file = request.files.get("text_file")

        if not title:
            flash("Inserisci il titolo del canto.", "error")
            return redirect(url_for("suggest_song"))

        if score_file and score_file.filename:
            if not allowed_file(score_file.filename, "suggestion_scores"):
                flash("Formato dello spartito non valido.", "error")
                return redirect(url_for("suggest_song"))

        if audio_file and audio_file.filename:
            if not allowed_file(audio_file.filename, "suggestion_audio"):
                flash("Formato della registrazione audio non valido.", "error")
                return redirect(url_for("suggest_song"))

        if text_file and text_file.filename:
            if not allowed_file(text_file.filename, "suggestion_texts"):
                flash("Formato del testo non valido.", "error")
                return redirect(url_for("suggest_song"))

        score_original = ""
        score_stored = ""

        if score_file and score_file.filename:
            score_original, score_stored = save_suggestion_file(
                score_file,
                "suggestion_scores"
            )

        audio_original = ""
        audio_stored = ""

        if audio_file and audio_file.filename:
            audio_original, audio_stored = save_suggestion_file(
                audio_file,
                "suggestion_audio"
            )

        text_original = ""
        text_stored = ""

        if text_file and text_file.filename:
            text_original, text_stored = save_suggestion_file(
                text_file,
                "suggestion_texts"
            )

        with get_db() as db:

            db.execute(
                """
                INSERT INTO song_suggestions (
                    title,
                    description,
                    score_original_name,
                    score_stored_name,
                    audio_original_name,
                    audio_stored_name,
                    text_original_name,
                    text_stored_name,
                    user_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    title,
                    description,
                    score_original,
                    score_stored,
                    audio_original,
                    audio_stored,
                    text_original,
                    text_stored,
                    session["user_id"]
                )
            )

        flash(
            "Proposta inviata correttamente. Grazie per il contributo!",
            "success"
        )

        return redirect(url_for("suggest_song"))

    return render_template("suggest_song.html")

@app.route("/area-personale")
@user_required
def profile():

    user_id = session.get("user_id")

    with get_db() as db:

        user = db.execute(
            """
            SELECT id, name, email
            FROM users
            WHERE id = ?
            """,
            (user_id,)
        ).fetchone()

    if not user:
        session.clear()
        flash("Account non trovato. Effettua nuovamente l'accesso.", "danger")
        return redirect(url_for("user_login"))

    name_parts = user["name"].strip().split(" ", 1)

    first_name = name_parts[0] if name_parts else ""
    last_name = name_parts[1] if len(name_parts) > 1 else ""

    return render_template(
        "profile.html",
        user=user,
        first_name=first_name,
        last_name=last_name
    )

@app.route("/modifica-password", methods=["POST"])
@user_required
def change_password():

    check_csrf()

    current_password = request.form.get("current_password", "")
    new_password = request.form.get("new_password", "")
    confirm_password = request.form.get("confirm_password", "")

    if not current_password or not new_password or not confirm_password:
        flash("Compila tutti i campi della modifica password.", "danger")
        return redirect(url_for("profile"))

    if len(new_password) < 8:
        flash("La nuova password deve contenere almeno 8 caratteri.", "danger")
        return redirect(url_for("profile"))

    if new_password != confirm_password:
        flash("Le nuove password non coincidono.", "danger")
        return redirect(url_for("profile"))

    if current_password == new_password:
        flash("La nuova password deve essere diversa da quella attuale.", "warning")
        return redirect(url_for("profile"))

    user_id = session.get("user_id")

    with get_db() as db:

        user = db.execute(
            """
            SELECT password_hash
            FROM users
            WHERE id = ?
            """,
            (user_id,)
        ).fetchone()

        if not user:
            session.clear()
            flash("Account non trovato. Effettua nuovamente l'accesso.", "danger")
            return redirect(url_for("user_login"))

        if not check_password_hash(user["password_hash"], current_password):
            flash("La password attuale non è corretta.", "danger")
            return redirect(url_for("profile"))

        db.execute(
            """
            UPDATE users
            SET password_hash = ?
            WHERE id = ?
            """,
            (
                generate_password_hash(new_password),
                user_id
            )
        )

    flash("Password aggiornata correttamente.", "success")

    return redirect(url_for("profile"))


# --------------------------------------------------
# SCALETTE DELLE MESSE
# --------------------------------------------------
@app.route("/scalette")
@schedule_permission_required
def mass_schedules():

    with get_db() as db:

        if session.get("admin"):

            schedules = db.execute(
                """
                SELECT *
                FROM mass_schedules
                ORDER BY celebration_date DESC, id DESC
                """
            ).fetchall()

        else:

            schedules = db.execute(
                """
                SELECT *
                FROM mass_schedules
                WHERE user_id = ?
                ORDER BY celebration_date DESC, id DESC
                """,
                (session.get("user_id"),)
            ).fetchall()

    # Raggruppamento automatico per anno
    schedules_by_year = {}

    for schedule in schedules:

        year = schedule["celebration_date"][:4]

        if year not in schedules_by_year:
            schedules_by_year[year] = []

        schedules_by_year[year].append(schedule)

    return render_template(
        "mass_schedules.html",
        schedules_by_year=schedules_by_year
    )
# --------------------------------------------------
# CREAZIONE NUOVA SCALETTA
# --------------------------------------------------
@app.route(
    "/scalette/nuova",
    methods=["GET", "POST"]
)
@schedule_permission_required
def new_mass_schedule():

    if request.method == "POST":

        check_csrf()

        title = request.form.get(
            "title", ""
        ).strip()

        celebration_date = request.form.get(
            "celebration_date", ""
        ).strip()

        if not title or not celebration_date:

            flash(
                "Inserisci il titolo e la data della Messa.",
                "warning"
            )

            return redirect(
                url_for("new_mass_schedule")
            )

        # L'amministratore crea scalette senza proprietario.
        # Gli utenti creano scalette associate al proprio account.
        user_id = (
            None if session.get("admin")
            else session.get("user_id")
        )

        with get_db() as db:

            db.execute(
                """
                INSERT INTO mass_schedules
                (title, celebration_date, user_id)
                VALUES (?, ?, ?)
                """,
                (
                    title,
                    celebration_date,
                    user_id
                )
            )

        flash(
            "Scaletta creata correttamente.",
            "success"
        )

        return redirect(
            url_for("mass_schedules")
        )

    return render_template(
        "mass_schedule_form.html"
    )




@app.route("/scalette/<int:schedule_id>", methods=["GET", "POST"])
@schedule_permission_required
def edit_mass_schedule(schedule_id):

    # ==========================================
    # SALVATAGGIO
    # ==========================================

    if request.method == "POST":

        check_csrf()

        with get_db() as db:

            schedule = db.execute(
                """
                SELECT *
                FROM mass_schedules
                WHERE id = ?
                """,
                (schedule_id,)
            ).fetchone()

            if schedule is None:
                abort(404)

            # Verifica il proprietario della scaletta.
            if not session.get("admin"):

                if schedule["user_id"] != session.get("user_id"):
                    abort(403)

            # Salva le preferenze delle 12 sezioni.
            for position, moment in enumerate(
                MOMENTI_SCALETTA,
                start=1
            ):

                show_empty = (
                    1 if request.form.get(
                        f"show_empty_{position}"
                    ) == "1" else 0
                )

                db.execute(
                    """
                    INSERT INTO mass_schedule_options
                    (schedule_id, position, show_empty)
                    VALUES (?, ?, ?)
                    ON CONFLICT(schedule_id, position)
                    DO UPDATE SET show_empty = excluded.show_empty
                    """,
                    (schedule_id, position, show_empty)
                )

            # Elimina le vecchie voci.
            db.execute(
                """
                DELETE FROM mass_schedule_items
                WHERE schedule_id = ?
                """,
                (schedule_id,)
            )

            # Ricrea i canti selezionati.
            for position, moment in enumerate(
                MOMENTI_SCALETTA,
                start=1
            ):

                selected_song = (
                    request.form.get(
                        f"song_{position}", ""
                    ).strip()
                    or request.form.get(
                        f"cantemus_{position}", ""
                    ).strip()
                )

                if not selected_song:
                    continue

                try:
                    source_type, song_id = selected_song.split(":")
                    song_id = int(song_id)
                except (ValueError, TypeError):
                    continue

                # Archivio generale.
                if source_type == "archive":

                    song = db.execute(
                        """
                        SELECT id, title
                        FROM songs
                        WHERE id = ?
                        """,
                        (song_id,)
                    ).fetchone()

                    if song is None:
                        continue

                    lyric_parts = db.execute(
                        """
                        SELECT id, part_type, part_label, content
                        FROM lyric_parts
                        WHERE song_id = ?
                        ORDER BY position ASC, id ASC
                        """,
                        (song_id,)
                    ).fetchall()

                # Cantemus Domino.
                elif source_type == "cantemus":

                    song = db.execute(
                        """
                        SELECT id, title
                        FROM cantemus_songs
                        WHERE id = ?
                        """,
                        (song_id,)
                    ).fetchone()

                    if song is None:
                        continue

                    lyric_parts = db.execute(
                        """
                        SELECT id, part_type, part_label, content
                        FROM lyric_parts
                        WHERE cantemus_song_id = ?
                        ORDER BY position ASC, id ASC
                        """,
                        (song_id,)
                    ).fetchall()

                else:
                    continue

                # Inserisce il canto.
                cursor = db.execute(
                    """
                    INSERT INTO mass_schedule_items
                    (
                        schedule_id,
                        position,
                        liturgical_moment,
                        source_type,
                        song_id,
                        cantemus_song_id,
                        song_title
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        schedule_id,
                        position,
                        moment,
                        source_type,
                        song_id if source_type == "archive" else None,
                        song_id if source_type == "cantemus" else None,
                        song["title"]
                    )
                )

                item_id = cursor.lastrowid

                # Strofe e ritornelli selezionati.
                selected_part_ids = set(
                    request.form.getlist(
                        f"parts_{position}[]"
                    )
                )

                part_position = 1

                for part in lyric_parts:

                    if str(part["id"]) not in selected_part_ids:
                        continue

                    db.execute(
                        """
                        INSERT INTO mass_schedule_parts
                        (
                            schedule_item_id,
                            position,
                            part_type,
                            part_label,
                            content
                        )
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (
                            item_id,
                            part_position,
                            part["part_type"],
                            part["part_label"],
                            part["content"]
                        )
                    )

                    part_position += 1

        flash(
            "Scaletta salvata correttamente.",
            "success"
        )

        return redirect(
            url_for(
                "edit_mass_schedule",
                schedule_id=schedule_id
            )
        )

    # ==========================================
    # CARICAMENTO
    # ==========================================

    with get_db() as db:

        schedule = db.execute(
            """
            SELECT *
            FROM mass_schedules
            WHERE id = ?
            """,
            (schedule_id,)
        ).fetchone()

        if schedule is None:
            abort(404)

        # Verifica il proprietario della scaletta.
        if not session.get("admin"):

            if schedule["user_id"] != session.get("user_id"):
                abort(403)

        # Canti dell'archivio generale.
        archive_songs = db.execute(
            """
            SELECT id, title
            FROM songs
            ORDER BY title COLLATE NOCASE ASC
            """
        ).fetchall()

        # Canti di Cantemus Domino.
        cantemus_songs = db.execute(
            """
            SELECT id, section_id, number, title
            FROM cantemus_songs
            ORDER BY section_id ASC, position ASC, number ASC
            """
        ).fetchall()

        # Recupera le voci già salvate.
        saved_items = db.execute(
            """
            SELECT *
            FROM mass_schedule_items
            WHERE schedule_id = ?
            ORDER BY position ASC
            """,
            (schedule_id,)
        ).fetchall()

        saved_items = [
            dict(item)
            for item in saved_items
        ]

        # Recupera le strofe associate a ogni canto.
        for item in saved_items:

            parts = db.execute(
                """
                SELECT *
                FROM mass_schedule_parts
                WHERE schedule_item_id = ?
                ORDER BY position ASC
                """,
                (item["id"],)
            ).fetchall()

            item["parts"] = [
                dict(part)
                for part in parts
            ]

        # Recupera le preferenze delle sezioni.
        saved_options = db.execute(
            """
            SELECT position, show_empty
            FROM mass_schedule_options
            WHERE schedule_id = ?
            ORDER BY position ASC
            """,
            (schedule_id,)
        ).fetchall()

        saved_moments = {
            option["position"]: option["show_empty"]
            for option in saved_options
        }

    return render_template(
        "mass_schedule_builder.html",
        schedule=schedule,
        archive_songs=archive_songs,
        cantemus_songs=cantemus_songs,
        moments=MOMENTI_SCALETTA,
        saved_items=saved_items,
        saved_moments=saved_moments
    )

    # --------------------------------------------------
    # CARICAMENTO DELLA SCALETTA
    # --------------------------------------------------

    with get_db() as db:

        schedule = db.execute(
            """
            SELECT *
            FROM mass_schedules
            WHERE id = ?
            """,
            (schedule_id,)
        ).fetchone()

        if schedule is None:
            abort(404)

        # Canti dell'archivio generale.
        archive_songs = db.execute(
            """
            SELECT id, title
            FROM songs
            ORDER BY title COLLATE NOCASE ASC
            """
        ).fetchall()

        # Canti di Cantemus Domino.
        cantemus_songs = db.execute(
            """
            SELECT id, section_id, number, title
            FROM cantemus_songs
            ORDER BY section_id ASC, position ASC, number ASC
            """
        ).fetchall()

        # Recupera le voci già salvate.
        saved_items = db.execute(
            """
            SELECT *
            FROM mass_schedule_items
            WHERE schedule_id = ?
            ORDER BY position ASC
            """,
            (schedule_id,)
        ).fetchall()

        saved_items = [
            dict(item)
            for item in saved_items
        ]

        # Recupera le strofe associate a ogni canto.
        for item in saved_items:

            parts = db.execute(
                """
                SELECT *
                FROM mass_schedule_parts
                WHERE schedule_item_id = ?
                ORDER BY position ASC
                """,
                (item["id"],)
            ).fetchall()

            item["parts"] = [
                dict(part)
                for part in parts
            ]

    # --------------------------------------------------
    # VISUALIZZAZIONE DEL BUILDER
    # --------------------------------------------------

    return render_template(
        "mass_schedule_builder.html",
        schedule=schedule,
        archive_songs=archive_songs,
        cantemus_songs=cantemus_songs,
        moments=MOMENTI_SCALETTA,
        saved_items=saved_items
    )

    # CARICAMENTO DELLA PAGINA

    with get_db() as db:

        schedule = db.execute(
            """
            SELECT *
            FROM mass_schedules
            WHERE id = ?
            """,
            (schedule_id,)
        ).fetchone()

        if schedule is None:
            abort(404)

        # Canti dell'archivio

        archive_songs = db.execute(
            """
            SELECT id, title
            FROM songs
            ORDER BY title COLLATE NOCASE ASC
            """
        ).fetchall()

        # Canti di Cantemus Domino

        cantemus_songs = db.execute(
            """
            SELECT id, section_id, number, title
            FROM cantemus_songs
            ORDER BY section_id ASC, position ASC, number ASC
            """
        ).fetchall()

        # Recupera le voci già salvate

        saved_items = db.execute(
            """
            SELECT *
            FROM mass_schedule_items
            WHERE schedule_id = ?
            ORDER BY position ASC
            """,
            (schedule_id,)
        ).fetchall()

        # Recupera anche le strofe associate a ogni voce

        saved_items = [dict(item) for item in saved_items]

        for item in saved_items:

            parts = db.execute(
                """
                SELECT *
                FROM mass_schedule_parts
                WHERE schedule_item_id = ?
                ORDER BY position ASC
                """,
                (item["id"],)
            ).fetchall()

            item["parts"] = [dict(part) for part in parts]

    return render_template(
        "mass_schedule_builder.html",
        schedule=schedule,
        archive_songs=archive_songs,
        cantemus_songs=cantemus_songs,
        moments=MOMENTI_SCALETTA,
        saved_items=saved_items
    )


@app.route("/api/scalette/canto/<source_type>/<int:song_id>")
@admin_required
def get_schedule_song_lyrics(source_type, song_id):

    with get_db() as db:

        if source_type == "archive":

            parts = db.execute(
                """
                SELECT id, part_type, part_label, content
                FROM lyric_parts
                WHERE song_id = ?
                ORDER BY position ASC, id ASC
                """,
                (song_id,)
            ).fetchall()

        elif source_type == "cantemus":

            parts = db.execute(
                """
                SELECT id, part_type, part_label, content
                FROM lyric_parts
                WHERE cantemus_song_id = ?
                ORDER BY position ASC, id ASC
                """,
                (song_id,)
            ).fetchall()

        else:
            abort(404)

    return jsonify([
        {
            "id": part["id"],
            "part_type": part["part_type"],
            "part_label": part["part_label"],
            "content": part["content"]
        }
        for part in parts
    ])


@app.route("/canti")
def index():

    search = request.args.get("search", "").strip()

    query = "SELECT * FROM songs WHERE 1=1"
    params = []

    if search:

        query += " AND (title LIKE ? OR description LIKE ?)"

        params.extend([
            f"%{search}%",
            f"%{search}%"
        ])

    query += " ORDER BY title COLLATE NOCASE ASC"

    with get_db() as db:

        songs = db.execute(
            query,
            params
        ).fetchall()

    songs_by_letter = {}

    for song in songs:

        title = song["title"].strip()

        if title:
            letter = title[0].upper()
        else:
            letter = "#"

        if letter not in songs_by_letter:
            songs_by_letter[letter] = []

        songs_by_letter[letter].append(song)

    return render_template(
        "index.html",
        songs=songs,
        songs_by_letter=songs_by_letter,
        search=search
    )


@app.route("/tempi-liturgici")
def liturgical_times():

    with get_db() as db:

        songs = db.execute(
            """
            SELECT * FROM songs
            ORDER BY title COLLATE NOCASE ASC
            """
        ).fetchall()

    grouped = {}

    for tempo in TEMPI_LITURGICI:

        grouped[tempo] = [
            song for song in songs
            if song["liturgical_time"] == tempo
        ]

    return render_template(
        "liturgical_times.html",
        grouped=grouped
    )


@app.route("/celebrazioni")
def celebrations():

    with get_db() as db:

        songs = db.execute(
            """
            SELECT * FROM songs
            ORDER BY title COLLATE NOCASE ASC
            """
        ).fetchall()

    grouped_celebrations = {}
    grouped_moments = {}

    for celebration in CELEBRAZIONI:

        grouped_celebrations[celebration] = [
            song for song in songs
            if song["celebration"] == celebration
        ]

    for moment in MOMENTI_MESSA:

        grouped_moments[moment] = [
            song for song in songs
            if song["mass_moment"] == moment
        ]

    return render_template(
        "celebrations.html",
        grouped_celebrations=grouped_celebrations,
        grouped_moments=grouped_moments
    )


# --------------------------------------------------
# SCHEDA DEL CANTO
# --------------------------------------------------

@app.route("/canto/<int:song_id>")
def song_detail(song_id):

    with get_db() as db:

        song = db.execute(
            "SELECT * FROM songs WHERE id = ?",
            (song_id,)
        ).fetchone()

        if song is None:
            abort(404)

        materials = db.execute(
            """
            SELECT * FROM materials
            WHERE song_id = ?
            ORDER BY original_name COLLATE NOCASE
            """,
            (song_id,)
        ).fetchall()

    grouped = {
        "spartiti": [],
        "audio": [],
        "testi": []
    }

    for material in materials:

        grouped[material["category"]].append(material)

    return render_template(
        "detail.html",
        song=song,
        grouped=grouped
    )


# --------------------------------------------------
# APERTURA DEI FILE
# --------------------------------------------------

@app.route("/media/<category>/<filename>")
def media(category, filename):

    if category not in [
        "spartiti",
        "audio",
        "testi"
    ]:
        abort(404)

    return send_from_directory(
        UPLOAD_DIRS[category],
        filename,
        as_attachment=False
    )


# --------------------------------------------------
# ACCESSO AMMINISTRATORE
# --------------------------------------------------

@app.route("/login", methods=["GET", "POST"])
def login():

    if request.method == "POST":

        check_csrf()
        password = request.form.get(
            "password", ""
        )

        if secrets.compare_digest(
            password,
            ADMIN_PASSWORD
        ):

            session["admin"] = True

            flash(
                "Accesso effettuato correttamente.",
                "success"
            )

            return redirect(url_for("admin"))

        flash(
            "Password non corretta.",
            "danger"
        )

    return render_template("login.html")


@app.route("/logout")
def logout():

    session.pop("admin", None)

    flash(
        "Sei uscito dall'area amministratore.",
        "info"
    )

    return redirect(url_for("home"))


# --------------------------------------------------
# PANNELLO AMMINISTRATORE
# --------------------------------------------------

@app.route("/admin")
@admin_required
def admin():

    with get_db() as db:

        songs = db.execute(
            """
            SELECT * FROM songs
            ORDER BY title COLLATE NOCASE ASC
            """
        ).fetchall()

    return render_template(
        "admin.html",
        songs=songs
    )


@app.route("/admin/utenti")
@admin_required
def admin_users():

    with get_db() as db:

        users = db.execute(
            """
            SELECT
                id,
                name,
                email,
                is_active,
                can_create_schedules,
                created_at
            FROM users
            ORDER BY created_at DESC
            """
        ).fetchall()

    return render_template(
        "admin_users.html",
        users=users
    )

@app.route("/admin/utenti/<int:user_id>")
@admin_required
def admin_edit_user(user_id):

    with get_db() as db:

        user = db.execute(
            """
            SELECT *
            FROM users
            WHERE id = ?
            """,
            (user_id,)
        ).fetchone()

        if not user:
            abort(404)

        suggestions = db.execute(
            """
            SELECT *
            FROM song_suggestions
            WHERE user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,)
        ).fetchall()

    return render_template(
        "admin_edit_user.html",
        user=user,
        suggestions=suggestions
    )

@app.route("/admin/utenti/<int:user_id>/modifica", methods=["POST"])
@admin_required
def admin_update_user(user_id):

    check_csrf()

    name = request.form.get("name", "").strip()
    email = request.form.get("email", "").strip().lower()

    can_create_schedules = (
        1 if request.form.get("can_create_schedules") == "1" else 0
    )

    if not name or not email:
        flash("Nome ed email sono obbligatori.", "danger")
        return redirect(
            url_for("admin_edit_user", user_id=user_id)
        )

    if len(name) > 100 or len(email) > 254:
        flash("Nome o email troppo lunghi.", "danger")
        return redirect(
            url_for("admin_edit_user", user_id=user_id)
        )

    with get_db() as db:

        user = db.execute(
            "SELECT id FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()

        if not user:
            abort(404)

        existing_email = db.execute(
            """
            SELECT id
            FROM users
            WHERE email = ? AND id != ?
            """,
            (email, user_id)
        ).fetchone()

        if existing_email:
            flash(
                "Questa email è già utilizzata da un altro account.",
                "danger"
            )
            return redirect(
                url_for("admin_edit_user", user_id=user_id)
            )

        db.execute(
            """
            UPDATE users
            SET
                name = ?,
                email = ?,
                can_create_schedules = ?
            WHERE id = ?
            """,
            (
                name,
                email,
                can_create_schedules,
                user_id
            )
        )

    flash("Dati e permessi dell'utente aggiornati correttamente.", "success")

    return redirect(
        url_for("admin_edit_user", user_id=user_id)
    )

@app.route("/admin/utenti/<int:user_id>/stato", methods=["POST"])
@admin_required
def admin_toggle_user(user_id):

    check_csrf()

    with get_db() as db:

        user = db.execute(
            """
            SELECT id, is_active
            FROM users
            WHERE id = ?
            """,
            (user_id,)
        ).fetchone()

        if not user:
            abort(404)

        new_status = 0 if user["is_active"] else 1

        db.execute(
            """
            UPDATE users
            SET is_active = ?
            WHERE id = ?
            """,
            (new_status, user_id)
        )

    if new_status:
        flash("Account riattivato correttamente.", "success")
    else:
        flash("Account sospeso correttamente.", "warning")

    return redirect(
        url_for("admin_edit_user", user_id=user_id)
    )
@app.route("/admin/utenti/<int:user_id>/password", methods=["POST"])
@admin_required
def admin_reset_user_password(user_id):

    check_csrf()

    new_password = request.form.get("new_password", "")

    if len(new_password) < 8:
        flash(
            "La password deve contenere almeno 8 caratteri.",
            "danger"
        )
        return redirect(
            url_for("admin_edit_user", user_id=user_id)
        )

    with get_db() as db:

        user = db.execute(
            "SELECT id FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()

        if not user:
            abort(404)

        db.execute(
            """
            UPDATE users
            SET password_hash = ?
            WHERE id = ?
            """,
            (
                generate_password_hash(new_password),
                user_id
            )
        )

    flash(
        "Password dell'utente reimpostata correttamente.",
        "success"
    )

    return redirect(
        url_for("admin_edit_user", user_id=user_id)
    )
# --------------------------------------------------
# AGGIUNTA DI UN CANTO
# --------------------------------------------------

@app.route(
    "/admin/nuovo",
    methods=["GET", "POST"]
)
@admin_required
def new_song():

    if request.method == "POST":

        check_csrf()

        try:
            lyrics_parts = get_lyrics_from_form()

        except ValueError as error:

            flash(str(error), "warning")

            return redirect(url_for("new_song"))

        data = get_song_data()

        if not data["title"]:

            flash(
                "Inserisci il titolo del canto.",
                "warning"
            )

            return redirect(url_for("new_song"))

        with get_db() as db:
            cursor = db.execute(
                """
                INSERT INTO songs
                (
                    title,
                    description
                )
                VALUES (?, ?)
                """,
                (
                    data["title"],
                    data["description"]
                )
            )
            song_id = cursor.lastrowid

        save_song_materials(song_id)

        save_lyric_parts(
            lyrics_parts,
            song_id=song_id
        )

        flash(
            "Canto aggiunto correttamente.",
            "success"
        )

        return redirect(
            url_for(
                "song_detail",
                song_id=song_id
            )
        )

    return render_template(
        "song_form.html",
        song=None,
        lyric_parts=[],
        times=TEMPI_LITURGICI,
        celebrations=CELEBRAZIONI,
        moments=MOMENTI_MESSA
    )


# --------------------------------------------------
# MODIFICA DI UN CANTO
# --------------------------------------------------

@app.route(
    "/admin/modifica/<int:song_id>",
    methods=["GET", "POST"]
)
@admin_required

def edit_song(song_id):

    with get_db() as db:

        song = db.execute(
            "SELECT * FROM songs WHERE id = ?",
            (song_id,)
        ).fetchone()

    if song is None:
        abort(404)

    if request.method == "POST":

        check_csrf()

        try:
            lyrics_parts = get_lyrics_from_form()

        except ValueError as error:

            flash(str(error), "warning")

            return redirect(
                url_for(
                    "edit_song",
                    song_id=song_id
                )
            )

        data = get_song_data()

        if not data["title"]:

            flash(
                "Il titolo è obbligatorio.",
                "warning"
            )

            return redirect(
                url_for(
                    "edit_song",
                    song_id=song_id
                )
            )

        with get_db() as db:

            db.execute(
                """
                UPDATE songs
                SET title = ?,
                    description = ?
                WHERE id = ?
                """,
                (
                    data["title"],
                    data["description"],
                    song_id
                )
            )

        save_song_materials(song_id)

        save_lyric_parts(
            lyrics_parts,
            song_id=song_id
        )

        flash(
            "Scheda aggiornata correttamente.",
            "success"
        )

        return redirect(
            url_for(
                "song_detail",
                song_id=song_id
            )
        )

    with get_db() as db:

        materials = db.execute(
            """
            SELECT * FROM materials
            WHERE song_id = ?
            ORDER BY original_name COLLATE NOCASE
            """,
            (song_id,)
        ).fetchall()

        lyric_parts = db.execute(
            """
            SELECT *
            FROM lyric_parts
            WHERE song_id = ?
            ORDER BY position ASC, id ASC
            """,
            (song_id,)
        ).fetchall()

    return render_template(
        "song_form.html",
        song=song,
        materials=materials,
        lyric_parts=lyric_parts
    )

# --------------------------------------------------
# ELIMINAZIONE DI UN MATERIALE
# --------------------------------------------------

@app.route(
    "/admin/materiale/elimina/<int:material_id>",
    methods=["POST"]
)
@admin_required
def delete_material(material_id):

    check_csrf()

    with get_db() as db:

        material = db.execute(
            """
            SELECT * FROM materials
            WHERE id = ?
            """,
            (material_id,)
        ).fetchone()

        if material is None:
            abort(404)

        category = material["category"]
        filename = material["stored_name"]
        song_id = material["song_id"]

        if category in UPLOAD_DIRS:

            file_path = (
                UPLOAD_DIRS[category] / filename
            )

            if file_path.exists():
                file_path.unlink()

        db.execute(
            """
            DELETE FROM materials
            WHERE id = ?
            """,
            (material_id,)
        )

    flash(
        "Materiale eliminato.",
        "success"
    )

    return redirect(
        url_for(
            "edit_song",
            song_id=song_id
        )
    )


# --------------------------------------------------
# ELIMINAZIONE DI UN CANTO
# --------------------------------------------------

@app.route(
    "/admin/elimina/<int:song_id>",
    methods=["POST"]
)
@admin_required
def delete_song(song_id):

    check_csrf()

    with get_db() as db:

        materials = db.execute(
            """
            SELECT * FROM materials
            WHERE song_id = ?
            """,
            (song_id,)
        ).fetchall()

        for material in materials:

            category = material["category"]

            if category in UPLOAD_DIRS:

                file_path = (
                    UPLOAD_DIRS[category]
                    / material["stored_name"]
                )

                if file_path.exists():
                    file_path.unlink()

        db.execute(
            """
            DELETE FROM songs
            WHERE id = ?
            """,
            (song_id,)
        )

    flash(
        "Canto eliminato correttamente.",
        "success"
    )

    return redirect(url_for("admin"))


# --------------------------------------------------
# CANTEMUS DOMINO - GESTIONE SEZIONI
# --------------------------------------------------

@app.route("/admin/cantemus")
@admin_required
def cantemus_admin():

    with get_db() as db:

        sections = db.execute(
            """
            SELECT
                s.*,
                COUNT(c.id) AS total_songs
            FROM cantemus_sections s
            LEFT JOIN cantemus_songs c
                ON c.section_id = s.id
            GROUP BY s.id
            ORDER BY
                s.position,
                s.title COLLATE NOCASE
            """
        ).fetchall()

    return render_template(
        "cantemus_admin.html",
        sections=sections
    )


@app.route(
    "/admin/cantemus/sezione/nuova",
    methods=["GET", "POST"]
)
@admin_required
def new_cantemus_section():

    if request.method == "POST":

        check_csrf()

        title = request.form.get(
            "title", ""
        ).strip()

        description = request.form.get(
            "description", ""
        ).strip()

        if not title:

            flash(
                "Inserisci il nome della sezione.",
                "warning"
            )

            return redirect(
                url_for("new_cantemus_section")
            )

        with get_db() as db:

            position = db.execute(
                """
                SELECT COALESCE(MAX(position), 0) + 1
                FROM cantemus_sections
                """
            ).fetchone()[0]

            db.execute(
                """
                INSERT INTO cantemus_sections
                (title, description, position)
                VALUES (?, ?, ?)
                """,
                (
                    title,
                    description,
                    position
                )
            )

        flash(
            "Sezione creata correttamente.",
            "success"
        )

        return redirect(
            url_for("cantemus_admin")
        )

    return render_template(
        "cantemus_section_form.html",
        section=None
    )


# --------------------------------------------------
# MODIFICA SEZIONE CANTEMUS
# --------------------------------------------------

@app.route(
    "/admin/cantemus/sezione/modifica/<int:section_id>",
    methods=["GET", "POST"]
)
@admin_required
def edit_cantemus_section(section_id):

    with get_db() as db:

        section = db.execute(
            """
            SELECT *
            FROM cantemus_sections
            WHERE id = ?
            """,
            (section_id,)
        ).fetchone()

    if section is None:
        abort(404)

    if request.method == "POST":

        check_csrf()

        title = request.form.get(
            "title", ""
        ).strip()

        description = request.form.get(
            "description", ""
        ).strip()

        if not title:

            flash(
                "Il nome della sezione è obbligatorio.",
                "warning"
            )

            return redirect(
                url_for(
                    "edit_cantemus_section",
                    section_id=section_id
                )
            )

        with get_db() as db:

            db.execute(
                """
                UPDATE cantemus_sections
                SET title = ?,
                    description = ?
                WHERE id = ?
                """,
                (
                    title,
                    description,
                    section_id
                )
            )

        flash(
            "Sezione aggiornata.",
            "success"
        )

        return redirect(
            url_for("cantemus_admin")
        )

    return render_template(
        "cantemus_section_form.html",
        section=section
    )


# --------------------------------------------------
# ELIMINAZIONE SEZIONE CANTEMUS
# --------------------------------------------------

@app.route(
    "/admin/cantemus/sezione/elimina/<int:section_id>",
    methods=["POST"]
)
@admin_required
def delete_cantemus_section(section_id):

    check_csrf()

    with get_db() as db:

        section = db.execute(
            """
            SELECT *
            FROM cantemus_sections
            WHERE id = ?
            """,
            (section_id,)
        ).fetchone()

        if section is None:
            abort(404)

        total_songs = db.execute(
            """
            SELECT COUNT(*)
            FROM cantemus_songs
            WHERE section_id = ?
            """,
            (section_id,)
        ).fetchone()[0]

        if total_songs > 0:

            flash(
                "Non puoi eliminare una sezione che "
                "contiene canti. Elimina prima i suoi canti.",
                "warning"
            )

            return redirect(
                url_for("cantemus_admin")
            )

        db.execute(
            """
            DELETE FROM cantemus_sections
            WHERE id = ?
            """,
            (section_id,)
        )

    flash(
        "Sezione eliminata.",
        "success"
    )

    return redirect(
        url_for("cantemus_admin")
    )


# --------------------------------------------------
# CANTEMUS DOMINO - VISUALIZZAZIONE SEZIONE
# --------------------------------------------------

@app.route(
    "/cantemus/sezione/<int:section_id>"
)
def cantemus_section_detail(section_id):

    with get_db() as db:

        section = db.execute(
            """
            SELECT *
            FROM cantemus_sections
            WHERE id = ?
            """,
            (section_id,)
        ).fetchone()

        if section is None:
            abort(404)

        songs = db.execute(
            """
            SELECT *
            FROM cantemus_songs
            WHERE section_id = ?
            ORDER BY position ASC, number ASC
            """,
            (section_id,)
        ).fetchall()

        songs_with_images = []

        for song in songs:

            images = db.execute(
                """
                SELECT *
                FROM cantemus_images
                WHERE song_id = ?
                ORDER BY position ASC, id ASC
                """,
                (song["id"],)
            ).fetchall()

            songs_with_images.append({
                "song": song,
                "images": images
            })

    return render_template(
        "cantemus_section.html",
        section=section,
        songs=songs_with_images
    )


# --------------------------------------------------
# CANTEMUS DOMINO - AGGIUNTA CANTO
# --------------------------------------------------

@app.route(
    "/admin/cantemus/canto/nuovo/<int:section_id>",
    methods=["GET", "POST"]
)
@admin_required
def new_cantemus_song(section_id):

    with get_db() as db:

        section = db.execute(
            """
            SELECT *
            FROM cantemus_sections
            WHERE id = ?
            """,
            (section_id,)
        ).fetchone()

    if section is None:
        abort(404)

    if request.method == "POST":

        check_csrf()

        try:
            lyrics_parts = get_lyrics_from_form()

        except ValueError as error:

            flash(str(error), "warning")

            return redirect(
                url_for(
                    "new_cantemus_song",
                    section_id=section_id
                )
            )
        number = request.form.get(
            "number", ""
        ).strip()

        title = request.form.get(
            "title", ""
        ).strip()

        images = request.files.getlist("images")

        if not number or not title:

            flash(
                "Numero e titolo del canto sono obbligatori.",
                "warning"
            )

            return redirect(
                url_for(
                    "new_cantemus_song",
                    section_id=section_id
                )
            )

        with get_db() as db:

            position = db.execute(
                """
                SELECT COALESCE(MAX(position), 0) + 1
                FROM cantemus_songs
                WHERE section_id = ?
                """,
                (section_id,)
            ).fetchone()[0]

            cursor = db.execute(
                """
                INSERT INTO cantemus_songs
                (
                    section_id,
                    number,
                    title,
                    position
                )
                VALUES (?, ?, ?, ?)
                """,
                (
                    section_id,
                    number,
                    title,
                    position
                )
            )

            song_id = cursor.lastrowid

        save_cantemus_images(
            images,
            song_id
        )
        save_lyric_parts(
            lyrics_parts,
            cantemus_song_id=song_id
        )
        flash(
            "Canto aggiunto correttamente.",
            "success"
        )

        return redirect(
            url_for(
                "cantemus_section_detail",
                section_id=section_id
            )
        )

    return render_template(
        "cantemus_song_form.html",
        song=None,
        section=section,
        images=[],
        lyric_parts=[]
    )


# --------------------------------------------------
# CANTEMUS DOMINO - MODIFICA CANTO
# --------------------------------------------------

@app.route(
    "/admin/cantemus/canto/modifica/<int:song_id>",
    methods=["GET", "POST"]
)
@admin_required
def edit_cantemus_song(song_id):

    with get_db() as db:

        song = db.execute(
            """
            SELECT *
            FROM cantemus_songs
            WHERE id = ?
            """,
            (song_id,)
        ).fetchone()

        if song is None:
            abort(404)

        section = db.execute(
            """
            SELECT *
            FROM cantemus_sections
            WHERE id = ?
            """,
            (song["section_id"],)
        ).fetchone()

        images = db.execute(
            """
            SELECT *
            FROM cantemus_images
            WHERE song_id = ?
            ORDER BY position ASC, id ASC
            """,
            (song_id,)
        ).fetchall()
    lyric_parts = db.execute(
        """
        SELECT *
        FROM lyric_parts
        WHERE cantemus_song_id = ?
        ORDER BY position ASC, id ASC
        """,
        (song_id,)
    ).fetchall()
    if request.method == "POST":

        check_csrf()

        number = request.form.get(
            "number", ""
        ).strip()

        title = request.form.get(
            "title", ""
        ).strip()

        new_images = request.files.getlist(
            "images"
        )

        if not number or not title:

            flash(
                "Numero e titolo sono obbligatori.",
                "warning"
            )

            return redirect(
                url_for(
                    "edit_cantemus_song",
                    song_id=song_id
                )
            )

        with get_db() as db:

            db.execute(
                """
                UPDATE cantemus_songs
                SET number = ?,
                    title = ?
                WHERE id = ?
                """,
                (
                    number,
                    title,
                    song_id
                )
            )

        save_cantemus_images(
            new_images,
            song_id
        )
        try:
            lyrics_parts = get_lyrics_from_form()

        except ValueError as error:

            flash(str(error), "warning")

            return redirect(
                url_for(
                    "edit_cantemus_song",
                    song_id=song_id
                )
            )

        save_lyric_parts(
            lyrics_parts,
            cantemus_song_id=song_id
        )
        flash(
            "Canto aggiornato correttamente.",
            "success"
        )

        return redirect(
            url_for(
                "cantemus_section_detail",
                section_id=song["section_id"]
            )
        )

    return render_template(
        "cantemus_song_form.html",
        song=song,
        section=section,
        lyric_parts=lyric_parts,
        images=images
    )


# --------------------------------------------------
# CANTEMUS DOMINO - ELIMINAZIONE CANTO
# --------------------------------------------------

@app.route(
    "/admin/cantemus/canto/elimina/<int:song_id>",
    methods=["POST"]
)
@admin_required
def delete_cantemus_song(song_id):

    check_csrf()

    with get_db() as db:

        song = db.execute(
            """
            SELECT *
            FROM cantemus_songs
            WHERE id = ?
            """,
            (song_id,)
        ).fetchone()

        if song is None:
            abort(404)

        section_id = song["section_id"]

        if song["pdf_stored_name"]:

            file_path = (
                UPLOAD_DIRS["cantemus"]
                / song["pdf_stored_name"]
            )

            if file_path.exists():
                file_path.unlink()

        images = db.execute(
            """
            SELECT stored_name
            FROM cantemus_images
            WHERE song_id = ?
            """,
            (song_id,)
        ).fetchall()

        for image in images:

            file_path = (
                UPLOAD_DIRS["cantemus"]
                / image["stored_name"]
            )

            if file_path.exists():
                file_path.unlink()

        db.execute(
            """
            DELETE FROM cantemus_songs
            WHERE id = ?
            """,
            (song_id,)
        )

    flash(
        "Canto e relativi spartiti eliminati correttamente.",
        "success"
    )

    return redirect(
        url_for(
            "cantemus_section_detail",
            section_id=section_id
        )
    )


# --------------------------------------------------
# CANTEMUS DOMINO - APERTURA FILE
# --------------------------------------------------

@app.route("/cantemus/pdf/<filename>")
def cantemus_pdf(filename):

    return send_from_directory(
        UPLOAD_DIRS["cantemus"],
        filename,
        as_attachment=False
    )


@app.route("/cantemus/immagine/<filename>")
def cantemus_image(filename):

    return send_from_directory(
        UPLOAD_DIRS["cantemus"],
        filename,
        as_attachment=False
    )


# --------------------------------------------------
# CANTEMUS DOMINO - PAGINA PUBBLICA
# --------------------------------------------------

@app.route("/cantemus")
def cantemus_public():

    with get_db() as db:

        sections = db.execute(
            """
            SELECT
                s.*,
                COUNT(c.id) AS songs_count
            FROM cantemus_sections s
            LEFT JOIN cantemus_songs c
                ON c.section_id = s.id
            GROUP BY s.id
            ORDER BY
                s.position ASC,
                s.title ASC
            """
        ).fetchall()

    return render_template(
        "cantemus_public.html",
        sections=sections
    )






@app.route("/scalette/<int:schedule_id>/word")
@admin_required
def export_mass_schedule_word(schedule_id):

    with get_db() as db:

        schedule = db.execute(
            """
            SELECT *
            FROM mass_schedules
            WHERE id = ?
            """,
            (schedule_id,)
        ).fetchone()

        if schedule is None:
            abort(404)

        items = db.execute(
            """
            SELECT *
            FROM mass_schedule_items
            WHERE schedule_id = ?
            ORDER BY position ASC
            """,
            (schedule_id,)
        ).fetchall()

        options = db.execute(
            """
            SELECT position, show_empty
            FROM mass_schedule_options
            WHERE schedule_id = ?
            """,
            (schedule_id,)
        ).fetchall()

        saved_options = {
            option["position"]: option["show_empty"]
            for option in options
        }

        schedule_items = {}

        for item in items:

            parts = db.execute(
                """
                SELECT *
                FROM mass_schedule_parts
                WHERE schedule_item_id = ?
                ORDER BY position ASC
                """,
                (item["id"],)
            ).fetchall()

            schedule_items[item["position"]] = {
                "title": item["song_title"],
                "parts": parts
            }

    # ==========================================
    # CREAZIONE DOCUMENTO WORD
    # ==========================================

    document = Document()

    section = document.sections[0]

    section.page_width = Cm(21)
    section.page_height = Cm(29.7)

    section.top_margin = Cm(1.2)
    section.bottom_margin = Cm(1.2)
    section.left_margin = Cm(1.3)
    section.right_margin = Cm(1.3)

    # Carattere generale.
    normal_style = document.styles["Normal"]
    normal_style.font.name = "Arial"
    normal_style.font.size = Pt(11)

    normal_style.paragraph_format.space_after = Pt(2)
    normal_style.paragraph_format.line_spacing = 1

    # Colore bordeaux.
    bordeaux = RGBColor(128, 0, 48)

    # ==========================================
    # TITOLO
    # ==========================================

    title = document.add_paragraph()

    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(3)

    run = title.add_run(schedule["title"])
    run.bold = True
    run.font.name = "Cormorant Garamond"
    run.font.size = Pt(25)
    run.font.color.rgb = bordeaux

    # ==========================================
    # DATA IN FORMATO ITALIANO
    # ==========================================

    date_paragraph = document.add_paragraph()

    date_paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    date_paragraph.paragraph_format.space_after = Pt(8)

    data_messa = datetime.strptime(
        schedule["celebration_date"],
        "%Y-%m-%d"
    )

    giorni = [
        "lunedì",
        "martedì",
        "mercoledì",
        "giovedì",
        "venerdì",
        "sabato",
        "domenica"
    ]

    mesi = [
        "gennaio",
        "febbraio",
        "marzo",
        "aprile",
        "maggio",
        "giugno",
        "luglio",
        "agosto",
        "settembre",
        "ottobre",
        "novembre",
        "dicembre"
    ]

    data_formattata = (
        f"{giorni[data_messa.weekday()].capitalize()} "
        f"{data_messa.day} "
        f"{mesi[data_messa.month - 1]} "
        f"{data_messa.year}"
    )

    date_run = date_paragraph.add_run(data_formattata)

    date_run.font.name = "Arial"
    date_run.font.size = Pt(10)
    date_run.italic = True

    # ==========================================
    # DUE COLONNE
    # ==========================================

    table = document.add_table(rows=6, cols=2)
    table.autofit = False

    for row in table.rows:
        row.cells[0].width = Cm(8.9)
        row.cells[1].width = Cm(8.9)

    # ==========================================
    # MOMENTI DELLA MESSA
    # ==========================================

    for index, moment in enumerate(MOMENTI_SCALETTA):

        position = index + 1

        column = 0 if index < 6 else 1
        row_index = index if index < 6 else index - 6

        item = schedule_items.get(position)

        show_empty = saved_options.get(position, 0) == 1

        if item is None and not show_empty:
            continue

        cell = table.cell(row_index, column)

        heading_paragraph = cell.paragraphs[0]

        heading_paragraph.paragraph_format.space_before = Pt(7)
        heading_paragraph.paragraph_format.space_after = Pt(3)

        # Titolo del momento.
        heading_run = heading_paragraph.add_run(
            moment.upper()
        )

        heading_run.bold = True
        heading_run.font.name = "Arial"
        heading_run.font.size = Pt(12)
        heading_run.font.color.rgb = bordeaux

        if item is not None:

            # Titolo del brano.
            song_run = heading_paragraph.add_run(
                ": " + item["title"]
            )

            song_run.bold = True
            song_run.font.name = "Arial"
            song_run.font.size = Pt(12)
            song_run.font.color.rgb = bordeaux

            # Testi indentati di un tab.
            for part in item["parts"]:

                content_paragraph = cell.add_paragraph()

                content_paragraph.paragraph_format.left_indent = Cm(0.7)
                content_paragraph.paragraph_format.space_after = Pt(3)
                content_paragraph.paragraph_format.line_spacing = 1

                content_run = content_paragraph.add_run(
                    part["content"]
                )

                content_run.font.name = "Arial"
                content_run.font.size = Pt(11)

                if (
                    "ritornello" in part["part_type"].lower()
                    or "ritornello" in part["part_label"].lower()
                ):
                    content_run.bold = True

    # ==========================================
    # ESPORTAZIONE
    # ==========================================

    output = BytesIO()

    document.save(output)
    output.seek(0)

    filename = f"Scaletta_{schedule_id}.docx"

    return send_file(
        output,
        as_attachment=True,
        download_name=filename,
        mimetype=(
            "application/vnd.openxmlformats-officedocument."
            "wordprocessingml.document"
        )
    )

# --------------------------------------------------
# TOKEN CSRF
# --------------------------------------------------

@app.context_processor
def inject_globals():

    if "csrf_token" not in session:

        session["csrf_token"] = (
            secrets.token_hex(32)
        )

    return {
        "csrf_token": session["csrf_token"]
    }


# --------------------------------------------------
# AVVIO DEL SITO
# --------------------------------------------------

if __name__ == "__main__":
    app.run(debug=True)