
document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("schedule-builder");
    const saveButton = document.getElementById("save-schedule");
    const message = document.getElementById("save-message");

    const STORAGE_KEY = "archivioCantiScaletta";

    const moments = [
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

    if (!container) return;

    let archiveSongs = [];
    let cantemusSongs = [];

    function showMessage(text, error = false) {
        if (!message) return;

        message.textContent = text;
        message.style.color = error ? "#b00020" : "#276749";
    }

    async function loadData() {
        const [archiveResponse, cantemusResponse] = await Promise.all([
            fetch("./data/songs.json"),
            fetch("./data/cantemus.json")
        ]);

        if (!archiveResponse.ok || !cantemusResponse.ok) {
            throw new Error("Errore nel caricamento dei file JSON.");
        }

        const archiveData = await archiveResponse.json();
        const cantemusData = await cantemusResponse.json();

        archiveSongs = Array.isArray(archiveData) ? archiveData : [];

        cantemusSongs = [];

        if (Array.isArray(cantemusData)) {
            cantemusData.forEach(section => {
                (section.songs || []).forEach(song => {
                    cantemusSongs.push({
                        ...song,
                        sectionTitle: section.title || "",
                        sectionPosition: section.position || 0
                    });
                });
            });
        }
    }

    function getSong(source, id) {
        const list = source === "cantemus" ? cantemusSongs : archiveSongs;

        return list.find(song => String(song.id) === String(id));
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function getSongOptions(source, selectedId = "") {
        const list = source === "cantemus" ? cantemusSongs : archiveSongs;

        let html = '<option value="">Seleziona un canto</option>';

        list.forEach(song => {
            const title = song.title || "Canto senza titolo";
            const number = song.number ? song.number + " – " : "";
            const section = source === "cantemus" && song.sectionTitle
                ? " [" + song.sectionTitle + "]"
                : "";

            html += `
                <option value="${escapeHTML(song.id)}"
                    ${String(song.id) === String(selectedId) ? "selected" : ""}>
                    ${escapeHTML(number + title + section)}
                </option>
            `;
        });

        return html;
    }

    function getParts(song, selectedParts = []) {
        if (!song || !Array.isArray(song.parts) || song.parts.length === 0) {
            return '<p class="empty-parts">Nessuna strofa o ritornello disponibile.</p>';
        }

        const parts = [...song.parts].sort((a, b) => {
            return Number(a.position || 0) - Number(b.position || 0);
        });

        return `
            <div class="schedule-parts">
                ${parts.map((part, index) => {
                    const label = part.part_label || part.part_type || `Parte ${index + 1}`;
                    const content = part.content || "";

                    const originalIndex = song.parts.indexOf(part);
                    const checked = selectedParts.includes(String(originalIndex))
                        ? "checked"
                        : "";

                    return `
                        <label class="schedule-part">
                            <input
                                type="checkbox"
                                data-role="part"
                                data-part-index="${originalIndex}"
                                ${checked}
                            >

                            <span>
                                <strong>${escapeHTML(label)}</strong>
                                ${content
                                    ? `<span class="part-preview">${escapeHTML(content)}</span>`
                                    : ""}
                            </span>
                        </label>
                    `;
                }).join("")}
            </div>
        `;
    }

    function createMoment(moment, index, saved = {}) {
        const source = saved.source || "archivio";
        const songId = saved.songId || "";
        const song = songId ? getSong(source, songId) : null;

        return `
            <article class="schedule-moment" data-moment-index="${index}">

                <div class="moment-heading">
                    <h3>${index + 1}. ${escapeHTML(moment)}</h3>
                </div>

                <div class="schedule-fields">

                    <label>
                        Archivio
                        <select data-role="source">
                            <option value="archivio" ${source === "archivio" ? "selected" : ""}>
                                Archivio Canti Liturgici
                            </option>

                            <option value="cantemus" ${source === "cantemus" ? "selected" : ""}>
                                Cantemus Domino
                            </option>
                        </select>
                    </label>

                    <label>
                        Canto
                        <select data-role="song">
                            ${getSongOptions(source, songId)}
                        </select>
                    </label>

                </div>

                <div data-role="parts-container">
                    ${getParts(song, saved.selectedParts || [])}
                </div>

                <label class="empty-moment-option">
                    <input
                        type="checkbox"
                        data-role="show-empty"
                        ${saved.showEmpty ? "checked" : ""}
                    >
                    Mostra questo momento anche senza canto
                </label>

            </article>
        `;
    }

    function readSavedData() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        } catch (error) {
            console.error(error);
            return [];
        }
    }

    function render() {
        const savedData = readSavedData();

        container.innerHTML = moments.map((moment, index) => {
            const saved = savedData.find(item => Number(item.index) === index) || {};
            return createMoment(moment, index, saved);
        }).join("");
    }

    function collectSchedule() {
        return Array.from(container.querySelectorAll(".schedule-moment")).map(card => {
            const index = Number(card.dataset.momentIndex);

            const source = card.querySelector('[data-role="source"]').value;
            const songId = card.querySelector('[data-role="song"]').value;

            const selectedParts = Array.from(
                card.querySelectorAll('[data-role="part"]:checked')
            ).map(input => input.dataset.partIndex);

            return {
                index,
                moment: moments[index],
                source,
                songId,
                showEmpty: card.querySelector('[data-role="show-empty"]').checked,
                selectedParts
            };
        });
    }

    function saveSchedule() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(collectSchedule()));
            showMessage("Scaletta salvata correttamente.");
        } catch (error) {
            console.error(error);
            showMessage("Errore durante il salvataggio.", true);
        }
    }

    container.addEventListener("change", function (event) {
        const target = event.target;
        const card = target.closest(".schedule-moment");

        if (!card) return;

        if (target.dataset.role === "source") {
            const songSelect = card.querySelector('[data-role="song"]');
            const partsContainer = card.querySelector('[data-role="parts-container"]');

            songSelect.innerHTML = getSongOptions(target.value);
            partsContainer.innerHTML = getParts(null);
        }

        if (target.dataset.role === "song") {
            const source = card.querySelector('[data-role="source"]').value;
            const song = getSong(source, target.value);

            card.querySelector('[data-role="parts-container"]').innerHTML =
                getParts(song);
        }
    });

    if (saveButton) {
        saveButton.addEventListener("click", saveSchedule);
    }

    try {
        await loadData();
        render();

        console.log("Archivio Canti:", archiveSongs.length);
        console.log("Cantemus:", cantemusSongs.length);

    } catch (error) {
        console.error(error);

        container.innerHTML = `
            <p class="builder-message">
                Errore nel caricamento dei canti.
                Controlla i file JSON nella cartella data.
            </p>
        `;
    }
});
