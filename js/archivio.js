```javascript
document.addEventListener("DOMContentLoaded", function () {

    const songsList = document.getElementById("songs-list");
    const searchInput = document.getElementById("search-song");

    let songs = [];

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

    function renderSongs(list) {

        if (!Array.isArray(list) || list.length === 0) {
            songsList.innerHTML = `
                <div class="empty-state">
                    <h2>Nessun canto trovato</h2>
                    <p>Prova a modificare la ricerca.</p>
                </div>
            `;
            return;
        }

        songsList.innerHTML = list.map(song => `
            <a class="song-card" href="canto.html?id=${encodeURIComponent(song.id)}">
                <div>
                    <h2>${escapeHTML(song.title)}</h2>
                    <p>${escapeHTML(song.description || "")}</p>
                </div>
                <span>Apri →</span>
            </a>
        `).join("");
    }

    function filterSongs() {

        const query = searchInput.value.trim().toLowerCase();

        const filteredSongs = songs.filter(song => {

            const title = String(song.title || "").toLowerCase();
            const description = String(song.description || "").toLowerCase();

            return title.includes(query) || description.includes(query);
        });

        renderSongs(filteredSongs);
    }

    async function loadSongs() {

        songsList.innerHTML = "<p>Caricamento dei canti...</p>";

        try {

            const response = await fetch("./data/songs.json?v=" + Date.now(), {
                cache: "no-store"
            });

            if (!response.ok) {
                throw new Error("Errore HTTP: " + response.status);
            }

            const data = await response.json();

            if (!Array.isArray(data)) {
                throw new Error("Il file songs.json non contiene un archivio valido.");
            }

            songs = data;

            filterSongs();

        } catch (error) {

            console.error("Errore caricamento archivio:", error);

            songsList.innerHTML = `
                <div class="empty-state">
                    <h2>Errore di caricamento</h2>
                    <p>Non è stato possibile caricare l'archivio.</p>
                    <button onclick="location.reload()">Riprova</button>
                </div>
            `;
        }
    }

    if (searchInput) {
        searchInput.addEventListener("input", filterSongs);
    }

    loadSongs();

});
```