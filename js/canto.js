
document.addEventListener("DOMContentLoaded", async function () {

    const songDetail = document.getElementById("song-detail");

    const params = new URLSearchParams(window.location.search);
    const songId = params.get("id");

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, function (char) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            }[char];
        });
    }

    async function loadSong() {

        // 1. Cerca nel nuovo archivio musicale
        try {
            const response = await fetch("data/archivio-musicale.json");

            if (response.ok) {
                const archive = await response.json();

                const songs = Array.isArray(archive.songs)
                    ? archive.songs
                    : [];

                const song = songs.find(
                    item => String(item.id) === songId
                );

                if (song) return song;
            }

        } catch (error) {
            console.warn("Nuovo archivio non disponibile:", error);
        }

        // 2. Se non trovato, cerca nel vecchio archivio del Libretto
        try {
            const response = await fetch("data/songs.json");

            if (response.ok) {
                const songs = await response.json();

                if (Array.isArray(songs)) {
                    return songs.find(
                        item => String(item.id) === songId
                    ) || null;
                }
            }

        } catch (error) {
            console.warn("Vecchio archivio non disponibile:", error);
        }

        return null;
    }

    function getUploadUrl(filename) {
        return "uploads/" + encodeURIComponent(filename);
    }

    function getMaterialType(material) {
        const category = String(material.category || "").toLowerCase();
        const filename = String(material.original_name || "").toLowerCase();

        if (
            category.includes("audio") ||
            /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(filename)
        ) {
            return "audio";
        }

        if (
            category.includes("spart") ||
            category.includes("pdf") ||
            /\.pdf$/i.test(filename)
        ) {
            return "pdf";
        }

        return "document";
    }

    function renderMaterial(material) {
        const filename = material.stored_name || "";
        const title = escapeHTML(material.original_name || "Materiale");
        const category = escapeHTML(material.category || "");

        if (!filename) return "";

        const url = getUploadUrl(filename);
        const type = getMaterialType(material);

        if (type === "audio") {
            return `
                <div class="song-material-card">
                    <div class="song-material-icon audio-icon">♫</div>
                    <div class="song-material-info">
                        <h3>${title}</h3>
                        <p>${category || "Registrazione audio"}</p>
                        <audio controls preload="none">
                            <source src="${url}">
                            Il browser non supporta la riproduzione audio.
                        </audio>
                    </div>
                </div>
            `;
        }

        if (type === "pdf") {
            return `
                <a class="song-material-card" href="${url}"
                   target="_blank" rel="noopener noreferrer">
                    <div class="song-material-icon pdf-icon">PDF</div>
                    <div class="song-material-info">
                        <h3>${title}</h3>
                        <p>${category || "Documento PDF"}</p>
                    </div>
                    <span class="song-material-arrow">↗</span>
                </a>
            `;
        }

        return `
            <a class="song-material-card" href="${url}"
               target="_blank" rel="noopener noreferrer">
                <div class="song-material-icon document-icon">▤</div>
                <div class="song-material-info">
                    <h3>${title}</h3>
                    <p>${category || "Documento"}</p>
                </div>
                <span class="song-material-arrow">↗</span>
            </a>
        `;
    }

  function renderImage(image) {
    if (!image) return "";

    const filename = image.stored_name || "";

    const imagePath = image.path ||
        (filename
            ? "materials/images/" + encodeURIComponent(filename)
            : "");

    if (!imagePath) return "";

    const title = escapeHTML(
        image.original_name || "Immagine del canto"
    );

    return `
        <figure class="song-image">
            <img
                src="${imagePath}"
                alt="${title}"
                loading="lazy"
            >
            <figcaption>${title}</figcaption>
        </figure>
    `;
}
    function addStyles() {
        if (document.getElementById("song-detail-styles")) return;

        const style = document.createElement("style");
        style.id = "song-detail-styles";

        style.textContent = `
            .song-detail-header {
                margin-bottom: 36px;
                padding-bottom: 28px;
                border-bottom: 1px solid #e8e4dc;
            }

            .song-detail-header .eyebrow {
                color: #947b50;
                font-size: 0.75rem;
                font-weight: 700;
                letter-spacing: 0.16em;
                margin-bottom: 12px;
            }

            .song-detail-header h1 {
                font-size: clamp(2rem, 5vw, 3rem);
                line-height: 1.15;
                margin: 0 0 14px;
            }

            .song-detail-header > p:last-child {
                color: #77736c;
                line-height: 1.7;
                max-width: 760px;
                font-size: 1.05rem;
            }

            .song-lyrics,
            .song-materials,
            .song-images {
                margin-top: 36px;
            }

            .song-lyrics > h2,
            .song-materials > h2,
            .song-images > h2 {
                font-size: 1.4rem;
                margin-bottom: 20px;
            }

            .song-lyrics-list {
                display: grid;
                gap: 14px;
            }

            .lyric-part {
                background: #f8f7f4;
                border: 1px solid #ece9e2;
                border-radius: 12px;
                padding: 22px 24px;
            }

            .lyric-part h3 {
                color: #947b50;
                font-size: 0.78rem;
                letter-spacing: 0.1em;
                margin: 0 0 14px;
                text-transform: uppercase;
            }

            .lyric-part p {
                line-height: 1.9;
                white-space: normal;
                margin: 0;
            }

            .song-materials-list {
                display: grid;
                gap: 12px;
            }

            .song-material-card {
                display: flex;
                align-items: center;
                gap: 16px;
                padding: 16px 18px;
                border: 1px solid #eae7e0;
                border-radius: 12px;
                background: #fff;
                text-decoration: none;
                color: inherit;
                transition: border-color 0.2s, transform 0.2s;
            }

            a.song-material-card:hover {
                border-color: #b49a6b;
                transform: translateY(-2px);
            }

            .song-material-icon {
                width: 48px;
                height: 48px;
                flex-shrink: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 10px;
                font-weight: 800;
                font-size: 0.9rem;
            }

            .pdf-icon {
                color: #bd4545;
                background: #fbeeee;
            }

            .audio-icon {
                color: #547b68;
                background: #edf4ef;
                font-size: 1.8rem;
            }

            .document-icon {
                color: #64748b;
                background: #eef1f5;
                font-size: 1.5rem;
            }

            .song-material-info {
                flex: 1;
                min-width: 0;
            }

            .song-material-info h3 {
                font-size: 0.98rem;
                margin: 0 0 5px;
                overflow-wrap: anywhere;
            }

            .song-material-info p {
                color: #89857d;
                font-size: 0.82rem;
                margin: 0;
            }

            .song-material-info audio {
                display: block;
                width: 100%;
                max-width: 420px;
                margin-top: 12px;
            }

            .song-material-arrow {
                color: #947b50;
                font-size: 1.2rem;
            }

            .song-images-list {
                display: flex;
                flex-direction: column;
                gap: 24px;
            }

            .song-image {
                width: 100%;
                margin: 0;
                padding: 14px;
                border: 1px solid #eae7e0;
                border-radius: 12px;
                background: #fff;
            }

            .song-image img {
                display: block;
                width: 100%;
                height: auto;
                max-height: none;
                object-fit: contain;
                border-radius: 8px;
            }

            .song-image figcaption {
                color: #89857d;
                font-size: 0.82rem;
                margin-top: 10px;
                overflow-wrap: anywhere;
            }

            @media (max-width: 600px) {
                .lyric-part {
                    padding: 18px;
                }

                .song-material-card {
                    padding: 13px;
                    gap: 12px;
                }

                .song-material-icon {
                    width: 42px;
                    height: 42px;
                }

                .song-image {
                    padding: 8px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    if (!songId) {
        songDetail.innerHTML = "<h2>Canto non specificato</h2>";
        return;
    }

    try {
        const song = await loadSong();

        if (!song) {
            songDetail.innerHTML = `
                <h2>Canto non trovato</h2>
                <p>Il canto richiesto non è presente negli archivi.</p>
            `;
            return;
        }

        addStyles();

        const partsHTML = (song.parts || []).map(part => `
            <article class="lyric-part">
                <h3>${escapeHTML(part.part_label || "Parte del canto")}</h3>
                <p>${escapeHTML(part.content || "").replace(/\n/g, "<br>")}</p>
            </article>
        `).join("");

        const materialsHTML = (song.materials || [])
            .map(renderMaterial)
            .filter(Boolean)
            .join("");

        const imagesHTML = (song.images || [])
            .map(renderImage)
            .filter(Boolean)
            .join("");

        songDetail.innerHTML = `
            <section class="song-detail-header">
                <p class="eyebrow">SACRED MUSIC LIBRARY</p>
                <h1>${escapeHTML(song.title || "Canto senza titolo")}</h1>
                ${song.description
                    ? `<p>${escapeHTML(song.description)}</p>`
                    : ""}
            </section>

            <section class="song-lyrics">
                <h2>Testo del canto</h2>
                <div class="song-lyrics-list">
                    ${partsHTML || "<p>Nessun testo disponibile.</p>"}
                </div>
            </section>

            ${imagesHTML ? `
                <section class="song-images">
                    <h2>Immagini</h2>
                    <div class="song-images-list">
                        ${imagesHTML}
                    </div>
                </section>
            ` : ""}

            ${materialsHTML ? `
                <section class="song-materials">
                    <h2>Materiali disponibili</h2>
                    <div class="song-materials-list">
                        ${materialsHTML}
                    </div>
                </section>
            ` : ""}
        `;

    } catch (error) {
        console.error(error);

        songDetail.innerHTML = `
            <h2>Errore di caricamento</h2>
            <p>Non è stato possibile visualizzare il canto.</p>
        `;
    }

});
