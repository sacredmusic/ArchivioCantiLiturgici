```javascript
(function () {

    function initArchive() {

        const songsList = document.getElementById("songs-list");
        const searchInput = document.getElementById("search-song");

        if (!songsList) {
            console.error("Archivio: contenitore songs-list non trovato.");
            return;
        }

        let songs = [];

        function showMessage(title, description) {
            songsList.replaceChildren();

            const container = document.createElement("div");
            container.className = "empty-state";

            const heading = document.createElement("h2");
            heading.textContent = title;

            const paragraph = document.createElement("p");
            paragraph.textContent = description;

            container.appendChild(heading);
            container.appendChild(paragraph);
            songsList.appendChild(container);
        }

        function renderSongs(list) {
            songsList.replaceChildren();

            if (list.length === 0) {
                showMessage(
                    "Nessun canto trovato",
                    "Prova a modificare la ricerca."
                );
                return;
            }

            list.forEach(function (song) {
                const link = document.createElement("a");
                link.className = "song-card";
                link.href = "canto.html?id=" + encodeURIComponent(song.id);

                const content = document.createElement("div");

                const title = document.createElement("h2");
                title.textContent = song.title || "Senza titolo";

                const description = document.createElement("p");
                description.textContent = song.description || "";

                const action = document.createElement("span");
                action.textContent = "Apri →";

                content.appendChild(title);
                content.appendChild(description);

                link.appendChild(content);
                link.appendChild(action);

                songsList.appendChild(link);
            });
        }

        function filterSongs() {
            const query = searchInput
                ? searchInput.value.trim().toLowerCase()
                : "";

            const filteredSongs = songs.filter(function (song) {
                const title = String(song.title || "").toLowerCase();
                const description = String(song.description || "").toLowerCase();

                return title.includes(query) || description.includes(query);
            });

            renderSongs(filteredSongs);
        }

        async function loadSongs() {
            showMessage("Caricamento dei canti...", "Attendere prego.");

            try {
                const response = await fetch(
                    "./data/songs.json?version=" + Date.now(),
                    { cache: "no-store" }
                );

                if (!response.ok) {
                    throw new Error("Errore HTTP: " + response.status);
                }

                const data = await response.json();

                if (!Array.isArray(data)) {
                    throw new Error("Formato songs.json non valido.");
                }

                songs = data;
                filterSongs();

                console.log("Archivio caricato:", songs.length, "canti.");

            } catch (error) {
                console.error("Errore caricamento archivio:", error);

                showMessage(
                    "Errore di caricamento",
                    "Impossibile caricare i canti. Riprova più tardi."
                );
            }
        }

        if (searchInput) {
            searchInput.addEventListener("input", filterSongs);
        }

        loadSongs();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initArchive);
    } else {
        initArchive();
    }

})();
```