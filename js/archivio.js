
document.addEventListener("DOMContentLoaded", function () {

    const songsList = document.getElementById("songs-list");
    const searchInput = document.getElementById("search-song");

    let songs = [];

    function renderSongs(list) {

        if (list.length === 0) {
            songsList.innerHTML = `
                <div class="empty-state">
                    <h2>Nessun canto trovato</h2>
                    <p>Prova a modificare la ricerca.</p>
                </div>
            `;
            return;
        }

        songsList.innerHTML = list.map(song => `
            <a class="song-card" href="canto.html?id=${song.id}">
                <div>
                    <h2>${escapeHTML(song.title)}</h2>
                    <p>${escapeHTML(song.description || "")}</p>
                </div>
                <span>Apri →</span>
            </a>
        `).join("");
    }

    function escapeHTML(value) {

        return String(value).replace(/[&<>"']/g, function (char) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            }[char];
        });
    }

    fetch("data/songs.json")
        .then(response => {
            if (!response.ok) {
                throw new Error("Impossibile caricare i canti.");
            }
            return response.json();
        })
        .then(data => {
            songs = data;
            renderSongs(songs);
        })
        .catch(error => {
            console.error(error);
            songsList.innerHTML = `
                <div class="empty-state">
                    <h2>Errore di caricamento</h2>
                    <p>Non è stato possibile caricare l'archivio.</p>
                </div>
            `;
        });

    searchInput.addEventListener("input", function () {

        const query = searchInput.value.trim().toLowerCase();

        const filteredSongs = songs.filter(song =>
            song.title.toLowerCase().includes(query) ||
            (song.description || "").toLowerCase().includes(query)
        );

        renderSongs(filteredSongs);
    });

});
