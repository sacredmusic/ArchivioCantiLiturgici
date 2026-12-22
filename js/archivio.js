 (function () {

    function initArchive() {

        const songsList = document.getElementById("songs-list");
        const searchInput = document.getElementById("search-song");

        if (!songsList) {
            console.error("Archivio: contenitore songs-list non trovato.");
            return;
        }

        let songs = [];

        // Stili dell'archivio
        if (!document.getElementById("archive-layout-styles")) {
            const style = document.createElement("style");
            style.id = "archive-layout-styles";

            style.textContent = `
                .archive-letter-group {
                    margin-bottom: 38px;
                }

                .archive-letter-title {
                    font-size: 30px;
                    font-weight: 600;
                    margin: 0 0 18px 0;
                    padding-bottom: 10px;
                    border-bottom: 1px solid rgba(128,128,128,0.3);
                }

                .archive-songs-grid {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 16px;
                }

                .archive-songs-grid .song-card {
                    width: 100%;
                    box-sizing: border-box;
                    min-width: 0;
                }

                @media (max-width: 800px) {
                    .archive-songs-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }
                }

                @media (max-width: 520px) {
                    .archive-songs-grid {
                        grid-template-columns: 1fr;
                    }
                }
            `;

            document.head.appendChild(style);
        }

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

        function getInitialLetter(title) {
            const normalized = String(title || "").trim();

            if (!normalized) {
                return "#";
            }

            const firstLetter = normalized.charAt(0).toLocaleUpperCase("it");

            return /^[A-ZÀ-ÖØ-Ý]$/i.test(firstLetter) ? firstLetter : "#";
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

            // Ordinamento alfabetico
            const sortedSongs = [...list].sort(function (a, b) {
                return String(a.title || "").localeCompare(
                    String(b.title || ""),
                    "it",
                    { sensitivity: "base" }
                );
            });

            // Raggruppamento per lettera iniziale
            const groups = {};

            sortedSongs.forEach(function (song) {
                const letter = getInitialLetter(song.title);

                if (!groups[letter]) {
                    groups[letter] = [];
                }

                groups[letter].push(song);
            });

            const letters = Object.keys(groups).sort(function (a, b) {
                if (a === "#") return 1;
                if (b === "#") return -1;

                return a.localeCompare(b, "it");
            });

            letters.forEach(function (letter) {

                const section = document.createElement("section");
                section.className = "archive-letter-group";

                const heading = document.createElement("h2");
                heading.className = "archive-letter-title";
                heading.textContent = letter;

                const grid = document.createElement("div");
                grid.className = "archive-songs-grid";

                groups[letter].forEach(function (song) {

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

                    grid.appendChild(link);
                });

                section.appendChild(heading);
                section.appendChild(grid);

                songsList.appendChild(section);
            });
        }

        function filterSongs() {
            const query = searchInput
                ? searchInput.value.trim().toLocaleLowerCase("it")
                : "";

            const filteredSongs = songs.filter(function (song) {
                const title = String(song.title || "").toLocaleLowerCase("it");
                const description = String(song.description || "").toLocaleLowerCase("it");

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