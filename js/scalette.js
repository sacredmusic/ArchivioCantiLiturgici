
document.addEventListener("DOMContentLoaded", async function () {

    const container = document.getElementById("schedule-builder");
    const saveButton = document.getElementById("save-schedule");
    const saveMessage = document.getElementById("save-message");

    const momenti = [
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
    ];

    let archivio = [];
    let cantemus = [];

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

    function getCanti(source) {
        if (source === "cantemus") {
            return cantemus.flatMap(section =>
                (section.songs || []).map(song => ({
                    ...song,
                    sectionTitle: section.title
                }))
            );
        }

        return archivio;
    }

    function trovaCanto(source, id) {
        return getCanti(source).find(
            song => String(song.id) === String(id)
        ) || null;
    }

    function creaOpzioniCanti(source) {

        const canti = getCanti(source);

        if (canti.length === 0) {
            return '<option value="">Nessun canto disponibile</option>';
        }

        return `
            <option value="">Seleziona un canto...</option>
            ${canti.map(song => `
                <option value="${escapeHTML(song.id)}">
                    ${escapeHTML(
                        source === "cantemus"
                            ? (song.number ? song.number + " – " : "") + song.title
                            : song.title
                    )}
                </option>
            `).join("")}
        `;
    }

    function mostraParti(card, source, songId, savedIndexes = []) {

        const partsContainer = card.querySelector('[data-role="parts"]');
        const song = trovaCanto(source, songId);

        if (!song) {
            partsContainer.innerHTML = "";
            return;
        }

        const parts = song.parts || [];

        if (parts.length === 0) {
            partsContainer.innerHTML = `
                <p class="builder-message">
                    Questo canto non ha ancora strofe o ritornelli salvati.
                </p>
            `;
            return;
        }

        partsContainer.innerHTML = `
            <h3>Seleziona le parti da inserire</h3>

            ${parts.map((part, index) => `
                <label class="schedule-part">

                    <input
                        type="checkbox"
                        data-part-index="${index}"
                        ${savedIndexes.includes(index) ? "checked" : ""}
                    >

                    <span>
                        <strong>
                            ${escapeHTML(
                                part.part_label || part.part_type || "Parte"
                            )}
                        </strong>

                        <span class="part-preview">
                            ${escapeHTML(part.content || "")}
                        </span>
                    </span>

                </label>
            `).join("")}
        `;
    }

    function creaMomento(nome, index) {

        return `
            <section
                class="schedule-moment"
                data-moment-index="${index}"
            >

                <div class="moment-heading">

                    <h2>${index + 1}. ${escapeHTML(nome)}</h2>

                    <label class="empty-moment-option">
                        <input
                            type="checkbox"
                            data-role="show-empty"
                        >
                        Mostra anche se vuota nel Word
                    </label>

                </div>

                <div class="schedule-fields">

                    <label>
                        Archivio di provenienza

                        <select data-role="source">
                            <option value="archivio">Archivio principale</option>
                            <option value="cantemus">Cantemus Domino</option>
                        </select>
                    </label>

                    <label>
                        Scegli il canto

                        <select data-role="song">
                            ${creaOpzioniCanti("archivio")}
                        </select>
                    </label>

                </div>

                <div
                    data-role="parts"
                    class="schedule-parts"
                ></div>

            </section>
        `;
    }

    function raccogliDati() {

        const dati = [];

        document.querySelectorAll(".schedule-moment").forEach(card => {

            const index = Number(card.dataset.momentIndex);

            const source = card.querySelector('[data-role="source"]').value;
            const songId = card.querySelector('[data-role="song"]').value;

            const showEmpty = card.querySelector(
                '[data-role="show-empty"]'
            ).checked;

            const selectedParts = Array.from(
                card.querySelectorAll(
                    '[data-role="parts"] input[type="checkbox"]:checked'
                )
            ).map(input => Number(input.dataset.partIndex));

            dati.push({
                index,
                moment: momenti[index],
                source,
                songId,
                showEmpty,
                selectedParts
            });

        });

        return dati;
    }

    function salvaScaletta() {

        try {

            const dati = raccogliDati();

            localStorage.setItem(
                "archivioCantiScaletta",
                JSON.stringify(dati)
            );

            saveMessage.textContent = "Scaletta salvata correttamente in questo browser.";

        } catch (error) {

            console.error(error);
            saveMessage.textContent = "Errore durante il salvataggio.";

        }
    }

    function ripristinaScaletta(dati) {

        if (!Array.isArray(dati)) {
            return;
        }

        dati.forEach(item => {

            const card = container.querySelector(
                `[data-moment-index="${item.index}"]`
            );

            if (!card) {
                return;
            }

            const sourceSelect = card.querySelector('[data-role="source"]');
            const songSelect = card.querySelector('[data-role="song"]');

            sourceSelect.value = item.source || "archivio";

            songSelect.innerHTML = creaOpzioniCanti(sourceSelect.value);

            songSelect.value = item.songId || "";

            card.querySelector('[data-role="show-empty"]').checked =
                Boolean(item.showEmpty);

            if (item.songId) {
                mostraParti(
                    card,
                    sourceSelect.value,
                    item.songId,
                    item.selectedParts || []
                );
            }

        });
    }

    try {

        const [responseSongs, responseCantemus] = await Promise.all([
            fetch("data/songs.json"),
            fetch("data/cantemus.json")
        ]);

        if (!responseSongs.ok || !responseCantemus.ok) {
            throw new Error("Impossibile caricare gli archivi.");
        }

        archivio = await responseSongs.json();
        cantemus = await responseCantemus.json();

        container.innerHTML = `
            <div class="schedule-introduction">
                <p class="muted">
                    Scegli un canto per ciascun momento della celebrazione.
                </p>
            </div>

            <div id="schedule-moments">
                ${momenti.map((nome, index) =>
                    creaMomento(nome, index)
                ).join("")}
            </div>
        `;

        container.addEventListener("change", function (event) {

            const card = event.target.closest(".schedule-moment");

            if (!card) {
                return;
            }

            const sourceSelect = card.querySelector('[data-role="source"]');
            const songSelect = card.querySelector('[data-role="song"]');

            if (event.target === sourceSelect) {

                songSelect.innerHTML = creaOpzioniCanti(sourceSelect.value);

                card.querySelector('[data-role="parts"]').innerHTML = "";

                return;
            }

            if (event.target === songSelect) {

                mostraParti(
                    card,
                    sourceSelect.value,
                    songSelect.value
                );

            }

        });

        saveButton.addEventListener("click", salvaScaletta);

        const datiSalvati = localStorage.getItem("archivioCantiScaletta");

        if (datiSalvati) {

            try {
                ripristinaScaletta(JSON.parse(datiSalvati));
            } catch (error) {
                console.error("Errore nel ripristino:", error);
            }

        }

    } catch (error) {

        console.error(error);

        container.innerHTML = `
            <div class="empty-state">
                <h2>Errore di caricamento</h2>
                <p>
                    Non è stato possibile caricare gli archivi dei canti.
                    Controlla che i file JSON siano nella cartella data.
                </p>
            </div>
        `;

    }

});
