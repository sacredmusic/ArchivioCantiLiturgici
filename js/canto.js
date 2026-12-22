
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

    function getUploadUrl(filename) {
        return "uploads/" + encodeURIComponent(filename);
    }

    if (!songId) {
        songDetail.innerHTML = "<h2>Canto non specificato</h2>";
        return;
    }

    try {
        const response = await fetch("data/songs.json");

        if (!response.ok) {
            throw new Error("Impossibile caricare l'archivio.");
        }

        const songs = await response.json();
        const song = songs.find(item => String(item.id) === songId);

        if (!song) {
            songDetail.innerHTML = "<h2>Canto non trovato</h2>";
            return;
        }

        const materialsHTML = (song.materials || []).map(material => {
            const filename = material.stored_name || "";
            const hasFile = Boolean(filename);

            return `
                <div class="material-card">
                    <h3>${escapeHTML(material.original_name || "Materiale")}</h3>
                    <p>${escapeHTML(material.category || "")}</p>
                    ${
                        hasFile
                            ? `<a href="${getUploadUrl(filename)}"
                                  target="_blank"
                                  rel="noopener noreferrer">
                                  Apri materiale
                               </a>`
                            : `<p>File non ancora caricato.</p>`
                    }
                </div>
            `;
        }).join("");

        const partsHTML = (song.parts || []).map(part => `
            <div class="lyric-part">
                <h3>${escapeHTML(part.part_label)}</h3>
                <p>${escapeHTML(part.content).replace(/\n/g, "<br>")}</p>
            </div>
        `).join("");

        songDetail.innerHTML = `
            <section class="song-detail-header">
                <p class="eyebrow">ARCHIVIO CANTI</p>
                <h1>${escapeHTML(song.title)}</h1>
                <p>${escapeHTML(song.description || "")}</p>
            </section>

            <section class="song-information">
                <p><strong>Tempo liturgico:</strong>
                    ${escapeHTML(song.liturgical_time || "Non specificato")}
                </p>
                <p><strong>Celebrazione:</strong>
                    ${escapeHTML(song.celebration || "Non specificata")}
                </p>
                <p><strong>Momento della Messa:</strong>
                    ${escapeHTML(song.mass_moment || "Non specificato")}
                </p>
            </section>

            <section class="song-lyrics">
                <h2>Testo del canto</h2>
                ${partsHTML || "<p>Nessun testo disponibile.</p>"}
            </section>

            <section class="song-materials">
                <h2>Materiali disponibili</h2>
                ${materialsHTML || "<p>Nessun materiale disponibile.</p>"}
            </section>
        `;

    } catch (error) {
        console.error(error);

        songDetail.innerHTML = `
            <h2>Errore di caricamento</h2>
            <p>Non è stato possibile visualizzare il canto.</p>
        `;
    }

});
