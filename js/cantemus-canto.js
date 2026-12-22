
document.addEventListener("DOMContentLoaded", async function () {

    const container = document.getElementById("cantemus-song-detail");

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
        container.innerHTML = "<h2>Canto non specificato</h2>";
        return;
    }

    try {
        const response = await fetch("data/cantemus.json");

        if (!response.ok) {
            throw new Error("Impossibile caricare Cantemus Domino.");
        }

        const sections = await response.json();

        let selectedSong = null;
        let selectedSection = null;

        for (const section of sections) {
            const song = (section.songs || []).find(
                item => String(item.id) === songId
            );

            if (song) {
                selectedSong = song;
                selectedSection = section;
                break;
            }
        }

        if (!selectedSong) {
            container.innerHTML = "<h2>Canto non trovato</h2>";
            return;
        }

        const partsHTML = (selectedSong.parts || []).map(part => `
            <div class="lyric-part">
                <h3>${escapeHTML(part.part_label || part.part_type || "Testo")}</h3>
                <p>${escapeHTML(part.content).replace(/\n/g, "<br>")}</p>
            </div>
        `).join("");

        const imagesHTML = (selectedSong.images || []).map(image => `
            <div class="material-card">
                <h3>${escapeHTML(image.original_name || "Immagine")}</h3>
            </div>
        `).join("");

        const pdfHTML = selectedSong.pdf_original_name
            ? `
                <div class="material-card">
                    <h3>${escapeHTML(selectedSong.pdf_original_name)}</h3>
                    <p>Spartito PDF</p>
                    ${
                        selectedSong.pdf_stored_name
                            ? `<a href="${getUploadUrl(selectedSong.pdf_stored_name)}"
                                  target="_blank"
                                  rel="noopener noreferrer">
                                  Apri spartito PDF
                               </a>`
                            : `<p>File non ancora caricato.</p>`
                    }
                </div>
            `
            : "";

        container.innerHTML = `
            <section class="song-detail-header">
                <p class="eyebrow">CANTEMUS DOMINO</p>
                <h1>${escapeHTML(selectedSong.title)}</h1>
                <p>${escapeHTML(selectedSection.title)}</p>

                ${selectedSong.number !== null && selectedSong.number !== undefined
                    ? `<p>Numero ${escapeHTML(selectedSong.number)}</p>`
                    : ""}
            </section>

            <section class="song-lyrics">
                <h2>Testo del canto</h2>
                ${partsHTML || "<p>Nessun testo disponibile.</p>"}
            </section>

            <section class="song-materials">
                <h2>Materiali disponibili</h2>
                ${pdfHTML}
                ${imagesHTML}

                ${!pdfHTML && !imagesHTML
                    ? "<p>Nessun materiale disponibile.</p>"
                    : ""}
            </section>
        `;

    } catch (error) {
        console.error(error);

        container.innerHTML = `
            <h2>Errore di caricamento</h2>
            <p>Non è stato possibile visualizzare il canto.</p>
        `;
    }

});
