
document.addEventListener("DOMContentLoaded", async function () {

    const container = document.getElementById("cantemus-content");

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

    try {

        const response = await fetch("data/cantemus.json");

        if (!response.ok) {
            throw new Error("Impossibile caricare Cantemus Domino.");
        }

        const sections = await response.json();

        if (!sections.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <h2>Nessuna sezione disponibile</h2>
                    <p>Non sono ancora presenti contenuti.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = sections.map(section => {

            const songsHTML = (section.songs || []).map(song => `
                <a class="song-card" href="cantemus-canto.html?id=${encodeURIComponent(song.id)}">

                    <div>
                        <h3>${escapeHTML(song.title)}</h3>

                        <p>
                            ${song.number !== null && song.number !== undefined
                                ? "Numero " + escapeHTML(song.number)
                                : ""}
                        </p>
                    </div>

                    <span>Apri →</span>

                </a>
            `).join("");

            return `
                <section class="cantemus-section">

                    <div class="page-heading">
                        <h2>${escapeHTML(section.title)}</h2>
                        <p>${escapeHTML(section.description || "")}</p>
                    </div>

                    <div class="songs-list">
                        ${songsHTML || "<p>Nessun canto in questa sezione.</p>"}
                    </div>

                </section>
            `;

        }).join("");

    } catch (error) {

        console.error(error);

        container.innerHTML = `
            <div class="empty-state">
                <h2>Errore di caricamento</h2>
                <p>Non è stato possibile caricare Cantemus Domino.</p>
            </div>
        `;
    }

});
