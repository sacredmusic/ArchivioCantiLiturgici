document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    const container = document.getElementById("schedule-builder");
    const exportButton = document.getElementById("export-word");
    const exportMessage = document.getElementById("export-message");
    const titleInput = document.getElementById("celebration-title");
    const dateInput = document.getElementById("celebration-date");

    if (!container || !exportButton) return;

    // =========================================
    // MOMENTI DELLA MESSA
    // =========================================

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

    let archiveSongs = [];
    let collections = [];
    let ready = false;

    const state = moments.map((moment, index) => ({
        index,
        moment,
        source: "all",
        songId: "",
        search: "",
        selectedParts: [],
        showEmpty: false
    }));

    // =========================================
    // FUNZIONI GENERALI
    // =========================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function showMessage(text, error = false) {
        if (!exportMessage) return;

        exportMessage.textContent = text;
        exportMessage.style.color = error ? "#b00020" : "#511629";
    }

    function normalizeSongs(data) {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.songs)) return data.songs;
        return [];
    }

    function normalizeCollections(data) {
        if (!Array.isArray(data?.collections)) return [];

        return data.collections
            .filter(collection =>
                collection &&
                typeof collection === "object" &&
                String(collection.title || "").trim()
            )
            .map(collection => ({
                title: String(collection.title).trim(),
                description: String(collection.description || "").trim(),
                songIds: Array.isArray(collection.songIds)
                    ? collection.songIds.map(String)
                    : []
            }));
    }

    async function loadData() {
        const responses = await Promise.all([
            fetch("./data/songs.json?t=" + Date.now(), {
                cache: "no-store"
            }),
            fetch("./data/informazioni.json?t=" + Date.now(), {
                cache: "no-store"
            })
        ]);

        if (responses.some(response => !response.ok)) {
            throw new Error("Impossibile caricare i file JSON.");
        }

        const [songsData, informationData] = await Promise.all(
            responses.map(response => response.json())
        );

        archiveSongs = normalizeSongs(songsData);
        collections = normalizeCollections(informationData);
    }

    function getCollectionSongs(source) {
        if (source === "all") {
            return archiveSongs;
        }

        if (!source.startsWith("collection-")) {
            return [];
        }

        const index = Number(source.replace("collection-", ""));

        if (!Number.isSafeInteger(index) ||
            index < 0 ||
            index >= collections.length) {
            return [];
        }

        const ids = new Set(collections[index].songIds);

        return archiveSongs.filter(song =>
            ids.has(String(song.id))
        );
    }

    function getSong(source, id) {
        if (id === "" || id === null || id === undefined) {
            return null;
        }

        return getCollectionSongs(source).find(song =>
            String(song.id) === String(id)
        ) || null;
    }

    // =========================================
    // RACCOLTE DISPONIBILI
    // =========================================

    function getCollectionOptions(selectedSource) {
        let html = `
            <option value="all" ${selectedSource === "all" ? "selected" : ""}>
                Tutti i canti
            </option>
        `;

        collections.forEach((collection, index) => {
            const value = "collection-" + index;

            html += `
                <option
                    value="${value}"
                    ${selectedSource === value ? "selected" : ""}
                >
                    ${escapeHTML(collection.title)}
                </option>
            `;
        });

        return html;
    }

    // =========================================
    // RICERCA RAPIDA DEI CANTI
    // =========================================

    function normalizeSearch(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function getSongOptions(source, search = "", selectedId = "") {
        const list = getCollectionSongs(source);
        const query = normalizeSearch(search);

        const filtered = list.filter(song => {
            const title = song.title || song.titolo || "";
            const number = song.number || "";

            return normalizeSearch(
                `${title} ${number}`
            ).includes(query);
        });

        filtered.sort((a, b) =>
            String(a.title || a.titolo || "").localeCompare(
                String(b.title || b.titolo || ""),
                "it"
            )
        );

        let html = '<option value="">Seleziona un canto</option>';

        filtered.forEach(song => {
            if (song.id === undefined || song.id === null) return;

            const title = song.title || song.titolo || "Senza titolo";
            const number = song.number ? `${song.number} · ` : "";

            const selected =
                String(song.id) === String(selectedId)
                    ? "selected"
                    : "";

            html += `
                <option value="${escapeHTML(song.id)}" ${selected}>
                    ${escapeHTML(number + title)}
                </option>
            `;
        });

        if (filtered.length === 0) {
            html += '<option value="" disabled>Nessun canto trovato</option>';
        }

        return html;
    }

    // =========================================
    // STROFE E RITORNELLI
    // =========================================

    function getPartLabel(part, index) {
        return (
            part.part_label ||
            part.part_type ||
            part.label ||
            `Parte ${index + 1}`
        );
    }

    function getParts(song) {
        if (!song || !Array.isArray(song.parts)) return [];

        return song.parts
            .map((part, index) => ({
                ...part,
                originalIndex: index
            }))
            .sort((a, b) =>
                Number(a.position || 0) -
                Number(b.position || 0)
            );
    }

    function isRefrain(part) {
        const label = [
            part.part_label,
            part.part_type,
            part.label,
            part.type
        ].filter(Boolean).join(" ").toLowerCase();

        return (
            label.includes("ritornello") ||
            label.includes("refrain") ||
            label.includes("chorus") ||
            label.includes("rit.")
        );
    }

    // =========================================
    // ORDINE DI ESECUZIONE
    // =========================================

    function renderSequence(item, song) {
        if (!item.selectedParts.length) {
            return `
                <p class="sequence-empty">
                    Nessuna parte aggiunta.
                </p>
            `;
        }

        return item.selectedParts.map((partIndex, position) => {
            const part = song.parts[Number(partIndex)];
            if (!part) return "";

            return `
                <div class="sequence-item">

                    <span>
                        ${position + 1}.
                        ${escapeHTML(
                            getPartLabel(part, Number(partIndex))
                        )}
                    </span>

                    <div class="sequence-controls">

                        <button
                            type="button"
                            data-action="up"
                            data-position="${position}"
                            ${position === 0 ? "disabled" : ""}
                            aria-label="Sposta in alto"
                            title="Sposta in alto"
                        >↑</button>

                        <button
                            type="button"
                            data-action="down"
                            data-position="${position}"
                            ${position === item.selectedParts.length - 1
                                ? "disabled"
                                : ""}
                            aria-label="Sposta in basso"
                            title="Sposta in basso"
                        >↓</button>

                        <button
                            type="button"
                            data-action="remove"
                            data-position="${position}"
                            aria-label="Rimuovi parte"
                            title="Rimuovi parte"
                        >×</button>

                    </div>
                </div>
            `;
        }).join("");
    }

    function renderParts(item) {
        const song = getSong(item.source, item.songId);
        const parts = getParts(song);

        if (!song) {
            return `
                <p class="empty-parts">
                    Seleziona un canto per visualizzare
                    strofe e ritornelli.
                </p>
            `;
        }

        if (!parts.length) {
            return `
                <p class="empty-parts">
                    Questo canto non contiene strofe
                    o ritornelli disponibili.
                </p>
            `;
        }

        return `
            <h4 class="parts-heading">Parti disponibili</h4>

            ${parts.map(part => `
                <div class="available-part">

                    <strong>
                        ${escapeHTML(
                            getPartLabel(part, part.originalIndex)
                        )}
                    </strong>

                    <p>
                        ${escapeHTML(
                            part.content || part.text || ""
                        )}
                    </p>

                    <button
                        type="button"
                        class="part-add"
                        data-action="add"
                        data-part-index="${part.originalIndex}"
                    >
                        + Aggiungi
                    </button>
                </div>
            `).join("")}

            <div class="selected-sequence">
                <h4 class="parts-heading">Ordine di esecuzione</h4>

                <div data-role="sequence">
                    ${renderSequence(item, song)}
                </div>
            </div>
        `;
    }

    // =========================================
    // CREAZIONE DEI 12 BLOCCHI
    // =========================================

    function createMoment(item) {
        return `
            <article
                class="schedule-moment"
                data-moment-index="${item.index}"
            >

                <div class="moment-heading">
                    <h3>
                        ${item.index + 1}.
                        ${escapeHTML(item.moment)}
                    </h3>
                </div>

                <div class="schedule-fields">

                    <label>
                        Raccolta

                        <select data-role="source">
                            ${getCollectionOptions(item.source)}
                        </select>
                    </label>

                    <label>
                        Cerca canto

                        <input
                            type="search"
                            data-role="search"
                            placeholder="Scrivi il titolo..."
                            value="${escapeHTML(item.search)}"
                            autocomplete="off"
                        >
                    </label>

                    <label>
                        Canto

                        <select data-role="song">
                            ${getSongOptions(
                                item.source,
                                item.search,
                                item.songId
                            )}
                        </select>
                    </label>
                </div>

                <div data-role="parts-container">
                    ${renderParts(item)}
                </div>

                <label class="empty-moment-option">
                    <input
                        type="checkbox"
                        data-role="show-empty"
                        ${item.showEmpty ? "checked" : ""}
                    >

                    Includi questo momento anche senza canto
                </label>

            </article>
        `;
    }

    function render() {
        container.innerHTML = state.map(createMoment).join("");
    }

    function updateParts(card, item) {
        card.querySelector('[data-role="parts-container"]').innerHTML =
            renderParts(item);
    }

    // =========================================
    // RICERCA IN TEMPO REALE
    // =========================================

    container.addEventListener("input", function (event) {
        const target = event.target;

        if (target.dataset.role !== "search") return;

        const card = target.closest(".schedule-moment");
        if (!card) return;

        const item = state[Number(card.dataset.momentIndex)];

        item.search = target.value;

        const songSelect = card.querySelector('[data-role="song"]');

        songSelect.innerHTML = getSongOptions(
            item.source,
            item.search,
            item.songId
        );

        if (songSelect.value !== item.songId) {
            item.songId = "";
            item.selectedParts = [];
            updateParts(card, item);
        }
    });

    // =========================================
    // CAMBIO RACCOLTA E CANTO
    // =========================================

    container.addEventListener("change", function (event) {
        const target = event.target;
        const card = target.closest(".schedule-moment");

        if (!card) return;

        const item = state[Number(card.dataset.momentIndex)];

        if (target.dataset.role === "source") {
            item.source = target.value;
            item.songId = "";
            item.search = "";
            item.selectedParts = [];

            card.querySelector('[data-role="search"]').value = "";

            card.querySelector('[data-role="song"]').innerHTML =
                getSongOptions(item.source);

            updateParts(card, item);
        }

        if (target.dataset.role === "song") {
            item.songId = target.value;
            item.selectedParts = [];
            updateParts(card, item);
        }

        if (target.dataset.role === "show-empty") {
            item.showEmpty = target.checked;
        }
    });

    // =========================================
    // PULSANTI STROFE E RITORNELLI
    // =========================================

    container.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const card = button.closest(".schedule-moment");
        if (!card) return;

        const item = state[Number(card.dataset.momentIndex)];
        const action = button.dataset.action;
        const position = Number(button.dataset.position);

        if (action === "add") {
            const partIndex = Number(button.dataset.partIndex);
            const song = getSong(item.source, item.songId);

            if (song?.parts?.[partIndex]) {
                item.selectedParts.push(String(partIndex));
            }
        }

        if (
            action === "remove" &&
            position >= 0 &&
            position < item.selectedParts.length
        ) {
            item.selectedParts.splice(position, 1);
        }

        if (
            action === "up" &&
            position > 0 &&
            position < item.selectedParts.length
        ) {
            [
                item.selectedParts[position - 1],
                item.selectedParts[position]
            ] = [
                item.selectedParts[position],
                item.selectedParts[position - 1]
            ];
        }

        if (
            action === "down" &&
            position >= 0 &&
            position < item.selectedParts.length - 1
        ) {
            [
                item.selectedParts[position],
                item.selectedParts[position + 1]
            ] = [
                item.selectedParts[position + 1],
                item.selectedParts[position]
            ];
        }

        updateParts(card, item);
    });

    // =========================================
    // FORMATTAZIONE WORD
    // =========================================

    function createParagraph(text, options = {}) {
        return new window.docx.Paragraph({

            alignment: options.center
                ? window.docx.AlignmentType.CENTER
                : window.docx.AlignmentType.LEFT,

            indent: options.indent
                ? { left: 360 }
                : undefined,

            spacing: {
                before: options.before ?? 0,
                after: options.after ?? 0,
                line: 240
            },

            keepWithNext: Boolean(options.keepWithNext),

            children: [
                new window.docx.TextRun({
                    text: String(text),
                    bold: Boolean(options.bold),
                    color: options.color || "352A2B",
                    size: options.size || 18,
                    font: "Arial"
                })
            ]
        });
    }

    function formatDate(value) {
        if (!value) return "";

        const parts = value.split("-");
        if (parts.length !== 3) return value;

        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    function addSongParts(paragraphs, item, song) {
        if (!Array.isArray(song.parts)) return;

        item.selectedParts.forEach(partIndex => {
            const index = Number(partIndex);
            const part = song.parts[index];

            if (!part) return;

            const text = String(
                part.content || part.text || ""
            ).trim();

            if (!text) return;

            const refrain = isRefrain(part);
            const lines = text.split(/\r?\n/);

            lines.forEach(line => {
                paragraphs.push(
                    createParagraph(line, {
                        indent: true,
                        bold: refrain,
                        size: 18,
                        after: 0
                    })
                );
            });

            paragraphs.push(
                new window.docx.Paragraph({
                    spacing: { after: 45 },
                    children: []
                })
            );
        });
    }

    // =========================================
    // ESPORTAZIONE WORD A DUE COLONNE
    // =========================================

    async function exportWord() {
        const originalText = exportButton.textContent;

        try {
            if (!ready) {
                throw new Error("Attendi il caricamento degli archivi.");
            }

            if (!window.docx) {
                throw new Error("Libreria Word non disponibile.");
            }

            const selectedMoments = state.filter(item =>
                Boolean(getSong(item.source, item.songId)) ||
                item.showEmpty
            );

            if (!selectedMoments.length) {
                showMessage(
                    "Seleziona almeno un canto o un momento senza canto.",
                    true
                );
                return;
            }

            exportButton.disabled = true;
            exportButton.textContent = "Creazione Word...";

            showMessage("Preparazione del documento...");

            const paragraphs = [];

            const title = titleInput?.value.trim() || "";
            const date = dateInput?.value || "";

            if (title) {
                paragraphs.push(
                    createParagraph(title, {
                        center: true,
                        bold: true,
                        color: "511629",
                        size: 27,
                        after: 70
                    })
                );
            }

            if (date) {
                paragraphs.push(
                    createParagraph(formatDate(date), {
                        center: true,
                        size: 18,
                        after: 150
                    })
                );
            }

            selectedMoments.forEach(item => {
                const song = getSong(item.source, item.songId);

                paragraphs.push(
                    createParagraph(item.moment, {
                        bold: true,
                        color: "511629",
                        size: 23,
                        before: 150,
                        after: 45,
                        keepWithNext: Boolean(song)
                    })
                );

                if (!song) return;

                const songTitle =
                    song.title ||
                    song.titolo ||
                    "Canto senza titolo";

                const number = song.number
                    ? `${song.number} · `
                    : "";

                paragraphs.push(
                    createParagraph(number + songTitle, {
                        bold: true,
                        color: "35101D",
                        size: 19,
                        after: 65,
                        keepWithNext: item.selectedParts.length > 0
                    })
                );

                addSongParts(paragraphs, item, song);
            });

            const documentWord = new window.docx.Document({
                creator: "Sacred Music Library",
                title: title || "Scaletta della Messa",

                sections: [{
                    properties: {
                        page: {
                            size: {
                                width: 11906,
                                height: 16838
                            },

                            margin: {
                                top: 650,
                                bottom: 650,
                                left: 750,
                                right: 750
                            }
                        },

                        column: {
                            count: 2,
                            space: 400,
                            equalWidth: true
                        }
                    },

                    children: paragraphs
                }]
            });

            const blob = await window.docx.Packer.toBlob(documentWord);

            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            const filename = (title || "Scaletta_Messa")
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-zA-Z0-9_-]+/g, "_")
                .replace(/^_+|_+$/g, "")
                .slice(0, 70);

            link.href = url;
            link.download = `${filename || "Scaletta_Messa"}.docx`;

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 10000);

            showMessage("Documento Word creato correttamente.");

        } catch (error) {
            console.error("Errore esportazione Word:", error);

            showMessage(
                "Errore durante l'esportazione: " + error.message,
                true
            );

        } finally {
            exportButton.disabled = false;
            exportButton.textContent = originalText;
        }
    }

    exportButton.addEventListener("click", exportWord);

    // =========================================
    // AVVIO
    // =========================================

    try {
        exportButton.disabled = true;

        await loadData();
        render();

        ready = true;
        exportButton.disabled = false;

        console.log("Canti disponibili:", archiveSongs.length);
        console.log("Raccolte disponibili:", collections.length);

    } catch (error) {
        console.error(error);

        container.innerHTML = `
            <p class="builder-message">
                Impossibile caricare i dati.
                Controlla songs.json e informazioni.json.
            </p>
        `;

        showMessage("Errore nel caricamento dei dati.", true);
    }
});