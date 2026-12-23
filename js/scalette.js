
document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    const container = document.getElementById("schedule-builder");
    const saveButton = document.getElementById("save-schedule");

    if (!container) return;

    const CURRENT_KEY = "sml_current_schedule";
    const ARCHIVE_KEY = "sml_schedules_archive_v1";
    const MIGRATION_KEY = "sml_schedules_archive_migrated_v1";

    const standardMoments = [
        "Ingresso", "Kyrie", "Gloria", "Salmo",
        "Alleluia", "Dopo il Vangelo", "Offertorio",
        "Santo", "Spezzare del pane", "Padre nostro",
        "Comunione", "Fine"
    ];

    let archiveSongs = [];
    let cantemusSongs = [];
    let collections = [];
    let ready = false;
    let nextCustomId = 1;
    let activeScheduleId = null;

    let state = createEmptyState();

    // =========================================
    // STATO INIZIALE
    // =========================================

    function createEmptyState() {
        return standardMoments.map((moment, index) => ({
            uid: "standard-" + index,
            index,
            moment,
            isCustom: false,
            source: "all",
            songId: "",
            search: "",
            selectedParts: [],
            includeTitle: false,
            open: index === 0
        }));
    }

    function createId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return window.crypto.randomUUID();
        }

        return "schedule-" + Date.now() + "-" +
            Math.random().toString(36).slice(2, 10);
    }

    // =========================================
    // STILE
    // =========================================

    const style = document.createElement("style");

    style.textContent = `
        #schedule-builder {
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) !important;
            align-items: start;
            gap: 18px;
            width: 100% !important;
            max-width: none !important;
            box-sizing: border-box;
        }

        .schedule-builder-new {
            display: contents;
        }

        .schedule-moment {
            display: block;
            width: 100%;
            max-width: none;
            min-width: 0;
            box-sizing: border-box;
            margin: 0 0 12px;
            border: 1px solid #e5dce0;
            border-radius: 10px;
            background: #fff;
            overflow: hidden;
        }

        .moment-heading {
            display: flex;
            align-items: center;
            gap: 12px;
            width: 100%;
            min-height: 76px;
            box-sizing: border-box;
            padding: 17px 20px;
            background: #faf7f8;
            transition: background .2s;
        }

        .moment-heading:hover {
            background: #f3ebee;
        }

        .moment-toggle {
            width: 34px;
            height: 34px;
            flex: 0 0 34px;
            border: 1px solid #dfd0d5;
            border-radius: 50%;
            background: white;
            color: #511629;
            font-size: 20px;
            cursor: pointer;
        }

        .moment-heading h3 {
            flex: 1;
            min-width: 0;
            margin: 0;
            color: #511629;
            font-size: 19px;
            font-weight: 600;
            cursor: pointer;
        }

        .moment-summary {
            color: #806b72;
            font-size: 13px;
            text-align: right;
            max-width: 180px;
        }

        .moment-title-option {
            display: flex;
            flex: 0 0 auto;
            align-items: center;
            gap: 8px;
            margin: 0 5px 0 0;
            color: #511629;
            font-size: 13px;
            font-weight: 600;
            white-space: nowrap;
            cursor: pointer;
        }

        .moment-title-option input {
            width: 18px;
            height: 18px;
            margin: 0;
            accent-color: #511629;
            cursor: pointer;
        }

        .moment-body {
            width: 100%;
            box-sizing: border-box;
            padding: 25px;
            border-top: 1px solid #eee5e8;
        }

        .moment-body[hidden] {
            display: none;
        }

        .schedule-fields {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 14px;
            width: 100%;
            min-width: 0;
            margin-bottom: 22px;
        }

        .schedule-fields label,
        .custom-moment-form label {
            display: flex;
            flex-direction: column;
            gap: 8px;
            min-width: 0;
            color: #511629;
            font-size: 13px;
            font-weight: 600;
        }

        .schedule-fields input,
        .schedule-fields select,
        .custom-moment-form input,
        .custom-moment-form select {
            width: 100%;
            min-width: 0;
            max-width: 100%;
            box-sizing: border-box;
            padding: 12px;
            border: 1px solid #ded3d7;
            border-radius: 7px;
            background: white;
            color: #352a2b;
            font: inherit;
            font-weight: 400;
        }

        .schedule-fields input:focus,
        .schedule-fields select:focus,
        .custom-moment-form input:focus,
        .custom-moment-form select:focus {
            outline: 2px solid #b98b9b;
            outline-offset: 1px;
        }

        .parts-heading {
            margin: 20px 0 12px;
            color: #511629;
            font-size: 16px;
        }

        .available-part {
            display: flex;
            align-items: center;
            gap: 15px;
            padding: 14px;
            margin-bottom: 9px;
            border: 1px solid #eee5e8;
            border-radius: 8px;
        }

        .available-part-content {
            flex: 1;
            min-width: 0;
        }

        .available-part-content strong {
            display: block;
            color: #511629;
            margin-bottom: 5px;
        }

        .available-part-content p {
            margin: 0;
            font-size: 13px;
            color: #71676a;
            white-space: pre-line;
            overflow-wrap: anywhere;
        }

        .part-add {
            flex-shrink: 0;
            padding: 9px 14px;
            border: 1px solid #511629;
            border-radius: 6px;
            background: white;
            color: #511629;
            cursor: pointer;
        }

        .part-add:hover:not(:disabled) {
            background: #511629;
            color: white;
        }

        .part-add:disabled {
            opacity: .55;
            cursor: default;
        }

        .selected-sequence {
            margin-top: 25px;
            padding-top: 12px;
            border-top: 1px solid #eee5e8;
        }

        .sequence-item {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 11px 13px;
            margin-bottom: 7px;
            border: 1px solid #eee5e8;
            border-radius: 7px;
        }

        .sequence-item > span {
            flex: 1;
            min-width: 0;
        }

        .sequence-controls {
            display: flex;
            gap: 5px;
        }

        .sequence-controls button {
            width: 30px;
            height: 30px;
            border: 1px solid #ded3d7;
            border-radius: 5px;
            background: white;
            color: #511629;
            cursor: pointer;
        }

        .sequence-controls button:disabled {
            opacity: .35;
            cursor: default;
        }

        .empty-parts,
        .sequence-empty {
            color: #897b80;
            font-size: 13px;
        }

        .custom-moment-form {
            grid-column: 1 / -1;
            width: 100%;
            box-sizing: border-box;
            margin: 25px 0;
            padding: 22px;
            border: 1px dashed #bda8af;
            border-radius: 12px;
            background: #fcfafb;
        }

        .custom-moment-form h3 {
            margin: 0 0 16px;
            color: #511629;
        }

        .custom-moment-fields {
            display: grid;
            grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) auto;
            align-items: end;
            gap: 14px;
        }

        .custom-moment-add {
            padding: 12px 18px;
            border: 0;
            border-radius: 7px;
            background: #511629;
            color: white;
            cursor: pointer;
            white-space: nowrap;
        }

        .custom-moment-add:hover {
            background: #71364b;
        }

        .custom-moment-delete {
            padding: 7px 12px;
            border: 1px solid #c9aeb7;
            border-radius: 6px;
            background: white;
            color: #8c243a;
            cursor: pointer;
            font-size: 12px;
        }

        .builder-message {
            grid-column: 1 / -1;
            padding: 20px;
            color: #8c243a;
        }

        .archive-card {
            min-width: 0;
        }

        .archive-card-preview {
            color: #806b72;
            font-size: 12px;
            line-height: 1.6;
            margin: 0;
        }

        .archive-card-actions button {
            min-height: 36px;
        }

        @media (max-width: 900px) {
            #schedule-builder {
                grid-template-columns: minmax(0, 1fr) !important;
            }

            .schedule-fields {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }

            .schedule-fields label:last-child {
                grid-column: 1 / -1;
            }

            .moment-heading {
                flex-wrap: wrap;
                gap: 10px;
                padding: 15px;
            }

            .moment-summary {
                display: none;
            }
        }

        @media (max-width: 600px) {
            .schedule-fields,
            .custom-moment-fields {
                grid-template-columns: 1fr;
            }

            .schedule-fields label:last-child {
                grid-column: auto;
            }

            .moment-heading {
                gap: 9px;
                padding: 13px;
            }

            .moment-heading h3 {
                font-size: 16px;
            }

            .moment-title-option {
                width: 100%;
                padding-left: 44px;
                white-space: normal;
            }

            .moment-body {
                padding: 15px;
            }

            .available-part {
                align-items: flex-start;
                flex-direction: column;
            }

            .sequence-item {
                flex-wrap: wrap;
            }
        }
    `;

    document.head.appendChild(style);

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

    function normalizeSearch(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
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
                songIds: Array.isArray(collection.songIds)
                    ? collection.songIds.map(String)
                    : [],
                isLibretto: false
            }));
    }

    function ensureLibrettoCollection() {
        const librettoIndex = collections.findIndex(collection =>
            normalizeSearch(collection.title) === "libretto"
        );

        const allSongIds = archiveSongs
            .filter(song => song.id !== undefined && song.id !== null)
            .map(song => String(song.id));

        if (librettoIndex === -1) {
            collections.push({
                title: "Libretto",
                songIds: allSongIds,
                isLibretto: true
            });
        } else {
            collections[librettoIndex].title = "Libretto";
            collections[librettoIndex].songIds = allSongIds;
            collections[librettoIndex].isLibretto = true;
        }
    }

    function normalizeCantemus(data) {
        const sections = Array.isArray(data)
            ? data
            : Array.isArray(data?.sections)
                ? data.sections
                : [];

        return sections.flatMap(section => {
            if (Array.isArray(section.songs)) {
                return section.songs.map(song => ({
                    ...song,
                    sectionTitle: section.title || ""
                }));
            }

            return section.id !== undefined ? [section] : [];
        });
    }

    // =========================================
    // ARCHIVIO MULTIPLO
    // =========================================

    function getSavedSchedules() {
        try {
            const raw = localStorage.getItem(ARCHIVE_KEY);

            if (!raw) return [];

            const parsed = JSON.parse(raw);

            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error("Errore lettura archivio scalette:", error);
            return [];
        }
    }

    function writeSavedSchedules(schedules) {
        localStorage.setItem(ARCHIVE_KEY, JSON.stringify(schedules));
    }

    function hasScheduleContent(schedule) {
        if (!schedule || !Array.isArray(schedule.moments)) {
            return false;
        }

        return schedule.moments.some(item =>
            item &&
            (
                Boolean(item.songId) ||
                item.includeTitle === true
            )
        );
    }

    function migrateOldSchedule() {
        if (localStorage.getItem(MIGRATION_KEY) === "1") {
            return;
        }

        let oldSchedule = null;

        try {
            const raw = localStorage.getItem(CURRENT_KEY);

            if (raw) {
                oldSchedule = JSON.parse(raw);
            }
        } catch (error) {
            console.error("Errore lettura vecchia scaletta:", error);
        }

        const schedules = getSavedSchedules();

        if (hasScheduleContent(oldSchedule)) {
            const alreadyPresent = schedules.some(schedule =>
                schedule.legacy === true
            );

            if (!alreadyPresent) {
                schedules.push({
                    id: createId(),
                    title: String(oldSchedule.title || "").trim() ||
                        "Scaletta precedente",
                    date: oldSchedule.date || "",
                    moments: oldSchedule.moments,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                    legacy: true
                });

                writeSavedSchedules(schedules);
            }
        }

        localStorage.setItem(MIGRATION_KEY, "1");
    }

    function getScheduleTitle(schedule) {
        return String(schedule.title || "").trim() ||
            "Celebrazione senza titolo";
    }

    function formatScheduleDate(dateValue) {
        if (!dateValue) return "Data non specificata";

        const parts = String(dateValue).split("-");

        if (parts.length === 3) {
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        return String(dateValue);
    }

    function getSchedulePreview(schedule) {
        const moments = Array.isArray(schedule.moments)
            ? schedule.moments
            : [];

        const selected = moments.filter(item =>
            item && (item.songId || item.includeTitle)
        );

        if (!selected.length) {
            return "Nessun canto inserito.";
        }

        const names = selected.slice(0, 3).map(item =>
            String(item.moment || "Momento")
        );

        let preview = names.join(" · ");

        if (selected.length > 3) {
            preview += ` · +${selected.length - 3} altri`;
        }

        return preview;
    }

    function showSaveMessage(message, isError = false) {
        const element = document.getElementById("save-message");

        if (!element) return;

        element.textContent = message;
        element.style.color = isError ? "#b00020" : "#511629";
    }

    // =========================================
    // VISUALIZZAZIONE ARCHIVIO
    // =========================================

    window.renderSavedSchedules = function () {
        const list = document.getElementById("saved-schedule-list");

        if (!list) return;

        const schedules = getSavedSchedules()
            .slice()
            .sort((a, b) =>
                String(b.updatedAt || b.createdAt || "")
                    .localeCompare(String(a.updatedAt || a.createdAt || ""))
            );

        if (!schedules.length) {
            list.innerHTML = `
                <div class="saved-empty">
                    <strong>Non hai ancora salvato nessuna scaletta.</strong>
                    <p>
                        Crea una nuova scaletta e premi
                        "Salva scaletta" per inserirla qui.
                    </p>
                </div>
            `;
            return;
        }

        list.innerHTML = schedules.map(schedule => `
            <article class="saved-schedule-item archive-card"
                data-schedule-id="${escapeHTML(schedule.id)}">

                <div class="saved-schedule-info">
                    <h3>${escapeHTML(getScheduleTitle(schedule))}</h3>

                    <p>
                        ${escapeHTML(formatScheduleDate(schedule.date))}
                    </p>
                </div>

                <p class="archive-card-preview">
                    ${escapeHTML(getSchedulePreview(schedule))}
                </p>

                <div class="saved-schedule-actions archive-card-actions">
                    <button type="button" data-archive-action="open">
                        Apri
                    </button>

                    <button type="button" data-archive-action="delete"
                        class="delete">
                        Elimina
                    </button>
                </div>
            </article>
        `).join("");
    };

    const archiveList = document.getElementById("saved-schedule-list");

    if (archiveList) {
        archiveList.addEventListener("click", function (event) {
            const button = event.target.closest("[data-archive-action]");

            if (!button) return;

            const card = button.closest("[data-schedule-id]");

            if (!card) return;

            const scheduleId = card.dataset.scheduleId;
            const action = button.dataset.archiveAction;

            if (action === "open") {
                openSavedSchedule(scheduleId);
                return;
            }

            if (action === "delete") {
                deleteSavedSchedule(scheduleId);
            }
        });
    }

    function deleteSavedSchedule(scheduleId) {
        const schedules = getSavedSchedules();
        const schedule = schedules.find(item =>
            String(item.id) === String(scheduleId)
        );

        if (!schedule) return;

        const confirmed = window.confirm(
            `Vuoi eliminare la scaletta "${getScheduleTitle(schedule)}"?\n\n` +
            "Questa operazione non può essere annullata."
        );

        if (!confirmed) return;

        const updated = schedules.filter(item =>
            String(item.id) !== String(scheduleId)
        );

        writeSavedSchedules(updated);

        if (activeScheduleId === scheduleId) {
            activeScheduleId = null;
        }

        window.renderSavedSchedules();
    }

    // =========================================
    // CARICAMENTO ARCHIVI CANTI
    // =========================================

    async function loadData() {
        const responses = await Promise.all([
            fetch("./data/songs.json?t=" + Date.now(), {
                cache: "no-store"
            }),
            fetch("./data/informazioni.json?t=" + Date.now(), {
                cache: "no-store"
            }),
            fetch("./data/cantemus.json?t=" + Date.now(), {
                cache: "no-store"
            }).catch(() => null)
        ]);

        if (!responses[0].ok || !responses[1].ok) {
            throw new Error("Impossibile caricare gli archivi principali.");
        }

        const archiveData = await responses[0].json();
        const informationData = await responses[1].json();

        archiveSongs = normalizeSongs(archiveData);
        collections = normalizeCollections(informationData);

        ensureLibrettoCollection();

        if (responses[2]?.ok) {
            cantemusSongs = normalizeCantemus(
                await responses[2].json()
            );
        }
    }

    // =========================================
    // RACCOLTE E CANTI
    // =========================================

    function getCollectionSongs(source) {
        if (source === "all") {
            return archiveSongs;
        }

        if (source === "cantemus") {
            return cantemusSongs;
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

        const collection = collections[index];

        if (collection.isLibretto) {
            return archiveSongs;
        }

        const ids = new Set(collection.songIds);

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

    function getSourceOptions(selected) {
        let html = `
            <option value="all" ${selected === "all" ? "selected" : ""}>
                Archivio completo
            </option>
        `;

        collections.forEach((collection, index) => {
            const value = "collection-" + index;

            html += `
                <option value="${value}" ${selected === value ? "selected" : ""}>
                    ${escapeHTML(collection.title)}
                </option>
            `;
        });

        if (cantemusSongs.length) {
            html += `
                <option value="cantemus" ${selected === "cantemus" ? "selected" : ""}>
                    Cantemus Domino
                </option>
            `;
        }

        return html;
    }

    function getSongOptions(source, search = "", selectedId = "") {
        const query = normalizeSearch(search);

        const filtered = getCollectionSongs(source)
            .filter(song => {
                const title = song.title || song.titolo || "";
                const number = song.number || "";

                return normalizeSearch(
                    `${title} ${number} ${song.sectionTitle || ""}`
                ).includes(query);
            })
            .sort((a, b) =>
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
            const section = song.sectionTitle
                ? ` [${song.sectionTitle}]`
                : "";

            html += `
                <option
                    value="${escapeHTML(song.id)}"
                    ${String(song.id) === String(selectedId) ? "selected" : ""}
                >
                    ${escapeHTML(number + title + section)}
                </option>
            `;
        });

        if (!filtered.length) {
            html += '<option value="" disabled>Nessun canto trovato</option>';
        }

        return html;
    }

    // =========================================
    // STROFE E RITORNELLI
    // =========================================

    function getPartLabel(part, index) {
        return part.part_label ||
            part.part_type ||
            part.label ||
            `Parte ${index + 1}`;
    }

    function getParts(song) {
        if (!song || !Array.isArray(song.parts)) return [];

        return song.parts
            .map((part, index) => ({
                ...part,
                originalIndex: index
            }))
            .sort((a, b) =>
                Number(a.position || 0) - Number(b.position || 0)
            );
    }

    function renderSequence(item, song) {
        if (!item.selectedParts.length) {
            return '<p class="sequence-empty">Nessuna parte aggiunta.</p>';
        }

        return item.selectedParts.map((partIndex, position) => {
            const part = song.parts[Number(partIndex)];

            if (!part) return "";

            return `
                <div class="sequence-item">
                    <span>
                        ${position + 1}.
                        ${escapeHTML(getPartLabel(part, Number(partIndex)))}
                    </span>

                    <div class="sequence-controls">
                        <button
                            type="button"
                            data-action="up"
                            data-position="${position}"
                            ${position === 0 ? "disabled" : ""}
                            title="Sposta in alto"
                        >↑</button>

                        <button
                            type="button"
                            data-action="down"
                            data-position="${position}"
                            ${position === item.selectedParts.length - 1 ? "disabled" : ""}
                            title="Sposta in basso"
                        >↓</button>

                        <button
                            type="button"
                            data-action="remove"
                            data-position="${position}"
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
                    Seleziona un canto per visualizzare strofe e ritornelli.
                </p>
            `;
        }

        if (!parts.length) {
            return `
                <p class="empty-parts">
                    Questo canto non contiene parti disponibili.
                </p>
            `;
        }

        return `
            <h4 class="parts-heading">Strofe e ritornelli disponibili</h4>

            ${parts.map(part => `
                <div class="available-part">
                    <div class="available-part-content">
                        <strong>
                            ${escapeHTML(getPartLabel(part, part.originalIndex))}
                        </strong>

                        <p>
                            ${escapeHTML(part.content || part.text || "")}
                        </p>
                    </div>

                    <button
                        type="button"
                        class="part-add"
                        data-action="add"
                        data-part-index="${part.originalIndex}"
                        ${item.selectedParts.includes(String(part.originalIndex)) ? "disabled" : ""}
                    >
                        ${item.selectedParts.includes(String(part.originalIndex)) ? "Aggiunta" : "+ Aggiungi"}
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
    // MOMENTI PERSONALIZZATI
    // =========================================

    function renderPositionOptions() {
        return state.map(item => `
            <option value="${escapeHTML(item.uid)}">
                Dopo: ${escapeHTML(item.moment)}
            </option>
        `).join("");
    }

    function renderCustomForm() {
        return `
            <div class="custom-moment-form">
                <h3>Aggiungi un momento personalizzato</h3>

                <div class="custom-moment-fields">
                    <label>
                        Nome del momento
                        <input
                            type="text"
                            id="custom-moment-name"
                            placeholder="Es. Preghiera dei fedeli"
                            maxlength="100"
                        >
                    </label>

                    <label>
                        Posizione nella scaletta
                        <select id="custom-moment-position">
                            ${renderPositionOptions()}
                        </select>
                    </label>

                    <button
                        type="button"
                        class="custom-moment-add"
                        id="add-custom-moment"
                    >
                        + Aggiungi momento
                    </button>
                </div>
            </div>
        `;
    }

    // =========================================
    // CREAZIONE DEI BLOCCHI
    // =========================================

    function createMoment(item) {
        const song = getSong(item.source, item.songId);

        const summary = song
            ? (song.title || song.titolo || "Canto selezionato")
            : item.includeTitle
                ? "Titolo incluso nella scaletta"
                : "Non incluso nella scaletta";

        return `
            <article
                class="schedule-moment"
                data-moment-id="${escapeHTML(item.uid)}"
            >
                <div class="moment-heading">
                    <button
                        type="button"
                        class="moment-toggle"
                        data-action="toggle"
                        aria-expanded="${item.open}"
                        aria-label="Apri o chiudi ${escapeHTML(item.moment)}"
                    >${item.open ? "−" : "+"}</button>

                    <h3 data-action="toggle" role="button" tabindex="0">
                        ${item.index + 1}. ${escapeHTML(item.moment)}
                    </h3>

                    <label class="moment-title-option">
                        <input
                            type="checkbox"
                            data-role="include-title"
                            ${item.includeTitle ? "checked" : ""}
                        >
                        Inserisci nella scaletta
                    </label>

                    <span class="moment-summary">
                        ${escapeHTML(summary)}
                    </span>
                </div>

                <div class="moment-body" ${item.open ? "" : "hidden"}>
                    <div class="schedule-fields">
                        <label>
                            Seleziona raccolta
                            <select data-role="source">
                                ${getSourceOptions(item.source)}
                            </select>
                        </label>

                        <label>
                            Cerca un canto
                            <input
                                type="search"
                                data-role="search"
                                placeholder="Cerca nella raccolta selezionata..."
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

                    ${item.isCustom ? `
                        <button
                            type="button"
                            class="custom-moment-delete"
                            data-action="delete-custom"
                        >
                            Elimina momento personalizzato
                        </button>
                    ` : ""}
                </div>
            </article>
        `;
    }

    function render() {
        state.forEach((item, index) => {
            item.index = index;
        });

        container.innerHTML = `
            <div class="schedule-builder-new">
                ${state.map(createMoment).join("")}
                ${renderCustomForm()}
            </div>
        `;
    }

    function getItem(card) {
        if (!card) return null;

        return state.find(item =>
            item.uid === card.dataset.momentId
        );
    }

    function updateParts(card, item) {
        const partsContainer = card.querySelector('[data-role="parts-container"]');

        if (partsContainer) {
            partsContainer.innerHTML = renderParts(item);
        }
    }

    function updateCardSummary(card, item) {
        const song = getSong(item.source, item.songId);

        const summary = song
            ? (song.title || song.titolo || "Canto selezionato")
            : item.includeTitle
                ? "Titolo incluso nella scaletta"
                : "Non incluso nella scaletta";

        const summaryElement = card.querySelector(".moment-summary");

        if (summaryElement) {
            summaryElement.textContent = summary;
        }
    }

    // =========================================
    // DATI DELLA SCALLETTA CORRENTE
    // =========================================

    window.getCurrentSchedule = function () {
        return {
            title: document.getElementById("celebration-title")?.value.trim() || "",
            date: document.getElementById("celebration-date")?.value || "",

            moments: state.map((item, index) => ({
                uid: item.uid,
                index,
                moment: item.moment,
                isCustom: item.isCustom,
                source: item.source,
                songId: item.songId,
                selectedParts: [...item.selectedParts],
                includeTitle: item.includeTitle,
                showEmpty: item.includeTitle
            }))
        };
    };

    function persistCurrentSchedule() {
        if (!ready) return;

        try {
            localStorage.setItem(
                CURRENT_KEY,
                JSON.stringify(window.getCurrentSchedule())
            );
        } catch (error) {
            console.error("Errore nel salvataggio automatico:", error);
        }
    }

    // =========================================
    // CARICAMENTO DI UNA SCALLETTA NELL'EDITOR
    // =========================================

    function restoreScheduleData(saved) {
        if (!saved || !Array.isArray(saved.moments)) {
            return false;
        }

        const restoredState = saved.moments
            .filter(item => item && typeof item === "object")
            .map((item, index) => {
                let source = String(item.source || "all");

                if (source.startsWith("collection-")) {
                    const collectionIndex = Number(
                        source.replace("collection-", "")
                    );

                    if (
                        !Number.isInteger(collectionIndex) ||
                        collectionIndex < 0 ||
                        collectionIndex >= collections.length
                    ) {
                        source = "all";
                    }
                }

                if (source === "cantemus" && !cantemusSongs.length) {
                    source = "all";
                }

                const restoredItem = {
                    uid: String(item.uid || "restored-" + index),
                    index,
                    moment: String(
                        item.moment || standardMoments[index] || "Momento"
                    ),
                    isCustom: Boolean(item.isCustom),
                    source,
                    songId: item.songId === null || item.songId === undefined
                        ? ""
                        : String(item.songId),
                    search: "",
                    selectedParts: Array.isArray(item.selectedParts)
                        ? item.selectedParts.map(String)
                        : [],
                    includeTitle: Boolean(item.includeTitle),
                    open: index === 0
                };

                const song = getSong(
                    restoredItem.source,
                    restoredItem.songId
                );

                if (!song) {
                    restoredItem.songId = "";
                    restoredItem.selectedParts = [];
                } else {
                    restoredItem.selectedParts =
                        restoredItem.selectedParts.filter(partIndex =>
                            Number.isInteger(Number(partIndex)) &&
                            Number(partIndex) >= 0 &&
                            Number(partIndex) < (song.parts || []).length
                        );
                }

                return restoredItem;
            });

        if (!restoredState.length) {
            return false;
        }

        state = restoredState;

        const titleInput = document.getElementById("celebration-title");
        const dateInput = document.getElementById("celebration-date");

        if (titleInput) {
            titleInput.value = saved.title || "";
        }

        if (dateInput) {
            dateInput.value = saved.date || "";
        }

        const customNumbers = state
            .map(item => {
                const match = item.uid.match(/^custom-(\d+)$/);
                return match ? Number(match[1]) : 0;
            });

        nextCustomId = Math.max(0, ...customNumbers) + 1;

        render();

        return true;
    }

    // =========================================
    // APERTURA DI UNA SCALETTA SALVATA
    // =========================================

    function openSavedSchedule(scheduleId) {
        const schedules = getSavedSchedules();

        const schedule = schedules.find(item =>
            String(item.id) === String(scheduleId)
        );

        if (!schedule) {
            alert("La scaletta selezionata non è stata trovata.");
            return;
        }

        if (!restoreScheduleData(schedule)) {
            alert("Non è stato possibile caricare questa scaletta.");
            return;
        }

        activeScheduleId = String(schedule.id);

        localStorage.setItem(
            CURRENT_KEY,
            JSON.stringify(window.getCurrentSchedule())
        );

        const heading = document.getElementById("composer-heading");

        if (heading) {
            heading.textContent = "Modifica scaletta";
        }

        const home = document.getElementById("schedule-home");
        const archive = document.getElementById("archive-section");
        const composer = document.getElementById("composer-section");

        if (home) home.style.display = "none";
        if (archive) archive.classList.remove("active");
        if (composer) composer.classList.add("active");

        showSaveMessage(
            "Stai modificando: " + getScheduleTitle(schedule)
        );

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    // =========================================
    // NUOVA SCALETTA
    // =========================================

    window.startNewSchedule = function () {
        if (!ready) return;

        activeScheduleId = null;
        state = createEmptyState();
        nextCustomId = 1;

        const titleInput = document.getElementById("celebration-title");
        const dateInput = document.getElementById("celebration-date");
        const heading = document.getElementById("composer-heading");

        if (titleInput) titleInput.value = "";
        if (dateInput) dateInput.value = "";

        if (heading) {
            heading.textContent = "Nuova scaletta";
        }

        render();

        localStorage.setItem(
            CURRENT_KEY,
            JSON.stringify(window.getCurrentSchedule())
        );

        showSaveMessage("Stai creando una nuova scaletta.");
    };

    // =========================================
    // SALVATAGGIO NELL'ARCHIVIO
    // =========================================

    function saveScheduleToArchive() {
        if (!ready) return;

        const current = window.getCurrentSchedule();

        if (!hasScheduleContent(current)) {
            showSaveMessage(
                "Inserisci almeno un canto o seleziona un momento da includere.",
                true
            );
            return;
        }

        const schedules = getSavedSchedules();
        const now = new Date().toISOString();

        if (activeScheduleId) {
            const index = schedules.findIndex(schedule =>
                String(schedule.id) === String(activeScheduleId)
            );

            if (index !== -1) {
                schedules[index] = {
                    ...schedules[index],
                    title: current.title,
                    date: current.date,
                    moments: current.moments,
                    updatedAt: now
                };

                writeSavedSchedules(schedules);
                persistCurrentSchedule();

                showSaveMessage("Modifiche salvate nella scaletta esistente.");

                window.renderSavedSchedules();
                return;
            }

            // Se la scaletta non esiste più nell'archivio,
            // non sovrascriviamo nessun'altra scheda.
            activeScheduleId = null;
        }

        const newSchedule = {
            id: createId(),
            title: current.title,
            date: current.date,
            moments: current.moments,
            createdAt: now,
            updatedAt: now
        };

        schedules.push(newSchedule);

        writeSavedSchedules(schedules);

        activeScheduleId = String(newSchedule.id);

        persistCurrentSchedule();

        const heading = document.getElementById("composer-heading");

        if (heading) {
            heading.textContent = "Modifica scaletta";
        }

        showSaveMessage("Nuova scaletta salvata nell'archivio.");

        window.renderSavedSchedules();
    }

    if (saveButton) {
        saveButton.addEventListener("click", saveScheduleToArchive);
    }

    // =========================================
    // SINCRONIZZAZIONE AL RITORNO DALL'EDITOR
    // =========================================

    window.addEventListener("pageshow", function (event) {
        if (!event.persisted || !ready) return;

        try {
            const raw = localStorage.getItem(CURRENT_KEY);

            if (!raw) return;

            const saved = JSON.parse(raw);

            if (restoreScheduleData(saved)) {
                console.log("Scaletta aggiornata dopo il ritorno dall'editor.");
            }
        } catch (error) {
            console.error("Errore aggiornamento scaletta:", error);
        }
    });

    // =========================================
    // RICERCA IN TEMPO REALE
    // =========================================

    container.addEventListener("input", function (event) {
        const target = event.target;

        if (target.dataset.role !== "search") return;

        const card = target.closest(".schedule-moment");
        if (!card) return;

        const item = getItem(card);
        if (!item) return;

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
            updateCardSummary(card, item);

            persistCurrentSchedule();
        }
    });

    // =========================================
    // CAMBIAMENTI DEI CAMPI
    // =========================================

    container.addEventListener("change", function (event) {
        const target = event.target;
        const card = target.closest(".schedule-moment");

        if (!card) return;

        const item = getItem(card);
        if (!item) return;

        if (target.dataset.role === "source") {
            item.source = target.value;
            item.songId = "";
            item.search = "";
            item.selectedParts = [];

            card.querySelector('[data-role="search"]').value = "";

            card.querySelector('[data-role="song"]').innerHTML =
                getSongOptions(item.source);

            updateParts(card, item);
            updateCardSummary(card, item);

            persistCurrentSchedule();
            return;
        }

        if (target.dataset.role === "song") {
            item.songId = target.value;
            item.selectedParts = [];

            updateParts(card, item);
            updateCardSummary(card, item);

            persistCurrentSchedule();
            return;
        }

        if (target.dataset.role === "include-title") {
            item.includeTitle = target.checked;

            updateCardSummary(card, item);
            persistCurrentSchedule();
        }
    });

    // =========================================
    // APERTURA E CHIUSURA DEI BLOCCHI
    // =========================================

    container.addEventListener("click", function (event) {
        const toggle = event.target.closest('[data-action="toggle"]');

        if (toggle) {
            const card = toggle.closest(".schedule-moment");
            const item = getItem(card);

            if (!item) return;

            item.open = !item.open;

            const body = card.querySelector(".moment-body");
            body.hidden = !item.open;

            const toggleButton = card.querySelector(".moment-toggle");

            toggleButton.textContent = item.open ? "−" : "+";
            toggleButton.setAttribute("aria-expanded", String(item.open));

            return;
        }

        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const card = button.closest(".schedule-moment");

        if (!card) return;

        const item = getItem(card);

        if (!item) return;

        const action = button.dataset.action;
        const position = Number(button.dataset.position);

        if (action === "delete-custom") {
            if (!item.isCustom) return;

            state = state.filter(entry => entry.uid !== item.uid);

            render();
            persistCurrentSchedule();
            return;
        }

        if (action === "add") {
            const partIndex = Number(button.dataset.partIndex);
            const song = getSong(item.source, item.songId);

            if (
                song?.parts?.[partIndex] &&
                !item.selectedParts.includes(String(partIndex))
            ) {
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
        persistCurrentSchedule();
    });

    container.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") return;

        const heading = event.target.closest('h3[data-action="toggle"]');

        if (heading && event.target === heading) {
            event.preventDefault();
            heading.click();
        }
    });

    // =========================================
    // AGGIUNTA DI UN MOMENTO PERSONALIZZATO
    // =========================================

    container.addEventListener("click", function (event) {
        if (event.target.id !== "add-custom-moment") return;

        const nameInput = document.getElementById("custom-moment-name");
        const positionSelect = document.getElementById("custom-moment-position");

        const name = nameInput.value.trim();
        const afterUid = positionSelect.value;

        if (!name) {
            alert("Inserisci il nome del nuovo momento.");
            nameInput.focus();
            return;
        }

        const position = state.findIndex(item =>
            item.uid === afterUid
        );

        if (position === -1) return;

        const newMoment = {
            uid: "custom-" + nextCustomId++,
            index: position + 1,
            moment: name,
            isCustom: true,
            source: "all",
            songId: "",
            search: "",
            selectedParts: [],
            includeTitle: false,
            open: true
        };

        state.splice(position + 1, 0, newMoment);

        render();
        persistCurrentSchedule();

        const newCard = container.querySelector(
            `[data-moment-id="${newMoment.uid}"]`
        );

        if (newCard) {
            newCard.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        }
    });

    // =========================================
    // SALVATAGGIO AUTOMATICO DEI DETTAGLI
    // =========================================

    ["celebration-title", "celebration-date"].forEach(id => {
        const field = document.getElementById(id);

        if (field) {
            field.addEventListener("input", persistCurrentSchedule);
            field.addEventListener("change", persistCurrentSchedule);
        }
    });

    // =========================================
    // AVVIO
    // =========================================

    try {
        await loadData();

        // Recupera la vecchia scaletta nell'archivio,
        // senza cancellare i dati precedenti.
        migrateOldSchedule();

        ready = true;

        // La schermata iniziale resta pulita.
        // La vecchia composizione viene recuperata nell'archivio.
        render();

        window.renderSavedSchedules();

        console.log("Canti disponibili:", archiveSongs.length);
        console.log("Canti Cantemus:", cantemusSongs.length);
        console.log("Raccolte disponibili:", collections.length);
        console.log("Scalette salvate:", getSavedSchedules().length);

    } catch (error) {
        console.error("Errore caricamento scaletta:", error);

        container.innerHTML = `
            <p class="builder-message">
                Impossibile caricare i dati.
                Controlla songs.json e informazioni.json.
            </p>
        `;
    }
});
