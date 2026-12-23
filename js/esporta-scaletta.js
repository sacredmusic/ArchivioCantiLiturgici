
document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    const exportWordButton = document.getElementById("export-word");
    const exportPdfButton = document.getElementById("export-pdf");

    if (!exportWordButton && !exportPdfButton) return;

    // =========================================
    // FUNZIONI GENERALI
    // =========================================

    function formatDate(value) {
        if (!value) return "";

        const parts = value.split("-");
        if (parts.length !== 3) return value;

        const year = Number(parts[0]);
        const month = Number(parts[1]);
        const day = Number(parts[2]);

        const date = new Date(year, month - 1, day);

        if (
            date.getFullYear() !== year ||
            date.getMonth() !== month - 1 ||
            date.getDate() !== day
        ) {
            return value;
        }

        const weekday = new Intl.DateTimeFormat("it-IT", {
            weekday: "long"
        }).format(date);

        const monthName = new Intl.DateTimeFormat("it-IT", {
            month: "long"
        }).format(date);

        return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${day} ${monthName} ${year}`;
    }

    function normalizeSongs(data) {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data?.songs)) return data.songs;
        return [];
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

    function getMomentName(item) {
        const possibleNames = [
            item.moment,
            item.momentName,
            item.momentTitle,
            item.name,
            item.title,
            item.label
        ];

        const name = possibleNames.find(value =>
            typeof value === "string" && value.trim()
        );

        return String(name || "Momento").toUpperCase();
    }

    function getFilename(title, extension) {
        const filename = (title || "Scaletta_Messa")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9_-]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .slice(0, 70);

        return `${filename || "Scaletta_Messa"}.${extension}`;
    }

    // =========================================
    // CARICAMENTO ARCHIVI
    // =========================================

    async function loadSongs() {
        const archiveResponse = await fetch(
            "./data/songs.json?t=" + Date.now(),
            { cache: "no-store" }
        );

        if (!archiveResponse.ok) {
            throw new Error("Impossibile caricare data/songs.json.");
        }

        const archiveData = await archiveResponse.json();

        let cantemusSongs = [];

        try {
            const cantemusResponse = await fetch(
                "./data/cantemus.json?t=" + Date.now(),
                { cache: "no-store" }
            );

            if (cantemusResponse.ok) {
                const cantemusData = await cantemusResponse.json();
                cantemusSongs = normalizeCantemus(cantemusData);
            }
        } catch (error) {
            console.warn(
                "Archivio Cantemus Domino non disponibile:",
                error
            );
        }

        return {
            archiveSongs: normalizeSongs(archiveData),
            cantemusSongs
        };
    }

    function findSong(item, data) {
        let list = [];

        if (item.source === "cantemus") {
            list = data.cantemusSongs;
        } else if (
            item.source === "all" ||
            String(item.source || "").startsWith("collection-")
        ) {
            list = data.archiveSongs;
        } else {
            list = [
                ...data.archiveSongs,
                ...data.cantemusSongs
            ];
        }

        return list.find(song =>
            String(song.id) === String(item.songId)
        ) || null;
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

    function getCurrentData() {
        if (typeof window.getCurrentSchedule !== "function") {
            throw new Error("La scaletta non è ancora pronta.");
        }

        const schedule = window.getCurrentSchedule();

        if (!schedule) {
            throw new Error("Impossibile recuperare la scaletta.");
        }

        if (!Array.isArray(schedule.moments)) {
            throw new Error("I dati della scaletta non sono validi.");
        }

        const selectedMoments = schedule.moments.filter(item =>
            item.songId || item.includeTitle !== false
        );

        if (!selectedMoments.length) {
            throw new Error(
                "Seleziona almeno un momento da inserire nella scaletta."
            );
        }

        return {
            schedule,
            selectedMoments
        };
    }

    // =========================================
    // CONTENUTO DEI CANTI
    // =========================================

    function getMomentContent(item, data) {
        const elements = [];

        const song = item.songId
            ? findSong(item, data)
            : null;

        if (item.includeTitle !== false) {
            elements.push({
                text: getMomentName(item),
                type: "moment"
            });
        }

        if (!song) return elements;

        const title = song.title ||
            song.titolo ||
            "Canto senza titolo";

        const number = song.number
            ? `${song.number} · `
            : "";

        elements.push({
            text: number + title,
            type: "song"
        });

        const selectedParts = Array.isArray(item.selectedParts)
            ? item.selectedParts
            : [];

        selectedParts.forEach(partIndex => {
            const index = Number(partIndex);

            if (!Array.isArray(song.parts)) return;

            const part = song.parts[index];
            if (!part) return;

            const content = String(
                part.content || part.text || ""
            ).trim();

            if (!content) return;

            let firstLine = true;

            content.split(/\r?\n/).forEach(line => {
                if (!line.trim()) return;

                elements.push({
                    text: line,
                    type: "lyrics",
                    refrain: isRefrain(part),
                    partStart: firstLine
                });

                firstLine = false;
            });
        });

        return elements;
    }

    // =========================================
    // FUNZIONI WORD
    // =========================================

    function createWordParagraph(text, docx, options = {}) {
        const { Paragraph, TextRun, AlignmentType } = docx;

        let alignment = AlignmentType.LEFT;

        if (options.center) {
            alignment = AlignmentType.CENTER;
        } else if (options.right) {
            alignment = AlignmentType.RIGHT;
        }

        return new Paragraph({
            alignment,

            indent: options.indent
                ? { left: 360 }
                : undefined,

            spacing: {
                before: options.before ?? 0,
                after: options.after ?? 45,
                line: 240
            },

            keepWithNext: Boolean(options.keepWithNext),

            children: [
                new TextRun({
                    text: String(text),
                    bold: Boolean(options.bold),
                    color: options.color || "352A2B",
                    size: options.size || 22,
                    font: "Arial"
                })
            ]
        });
    }

    function createWordMoment(item, data, docx) {
        const elements = getMomentContent(item, data);

        return elements.map(element => {
            if (element.type === "moment") {
                return createWordParagraph(element.text, docx, {
                    bold: true,
                    color: "511629",
                    size: 24,
                    before: 180,
                    after: 65,
                    keepWithNext: true
                });
            }

            if (element.type === "song") {
                return createWordParagraph(element.text, docx, {
                    bold: true,
                    color: "35101D",
                    size: 24,
                    after: 75,
                    keepWithNext: true
                });
            }

            return createWordParagraph(element.text, docx, {
                indent: true,
                bold: Boolean(element.refrain),
                size: 22,
                before: element.partStart ? 120 : 0,
                after: 20
            });
        });
    }

    async function exportWord() {
        if (!exportWordButton) return;

        try {
            if (!window.docx) {
                throw new Error(
                    "Libreria Word non caricata. Controlla la connessione Internet."
                );
            }

            const { schedule, selectedMoments } = getCurrentData();

            exportWordButton.disabled = true;

            const data = await loadSongs();

            const {
                Document,
                Packer,
                Paragraph,
                TextRun,
                SectionType
            } = window.docx;

            const headerContent = [];

            if (schedule.title) {
                headerContent.push(
                    createWordParagraph(schedule.title, window.docx, {
                        center: true,
                        bold: true,
                        color: "35101D",
                        size: 30,
                        after: 100
                    })
                );
            }

            if (schedule.date) {
                headerContent.push(
                    createWordParagraph(
                        formatDate(schedule.date),
                        window.docx,
                        {
                            right: true,
                            color: "777777",
                            size: 20,
                            after: 180
                        }
                    )
                );
            }

            const bodyContent = [];

            selectedMoments.forEach(item => {
                bodyContent.push(
                    ...createWordMoment(item, data, window.docx)
                );
            });

            const documentWord = new Document({
                creator: "Sacred Music Library",
                title: schedule.title || "Scaletta della Messa",
                description: "Scaletta musicale della celebrazione",

                sections: [
                    {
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
                            }
                        },
                        children: headerContent.length
                            ? headerContent
                            : [
                                new Paragraph({
                                    children: [
                                        new TextRun({ text: " " })
                                    ]
                                })
                            ]
                    },
                    {
                        properties: {
                            type: SectionType.CONTINUOUS,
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
                        children: bodyContent
                    }
                ]
            });

            const blob = await Packer.toBlob(documentWord);
            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = url;
            link.download = getFilename(schedule.title, "docx");

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 10000);

        } catch (error) {
            console.error("Errore esportazione Word:", error);

            alert(
                "Errore durante l'esportazione Word: " +
                error.message
            );

        } finally {
            exportWordButton.disabled = false;
        }
    }

    // =========================================
    // FUNZIONI PDF
    // =========================================

    function exportPdfDocument(schedule, selectedMoments, data) {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            throw new Error(
                "Libreria PDF non caricata. Controlla la connessione Internet."
            );
        }

        const { jsPDF } = window.jspdf;

        const pdf = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4"
        });

        const pageWidth = 210;
        const pageHeight = 297;

        const marginLeft = 14;
        const marginRight = 14;
        const marginTop = 15;
        const marginBottom = 14;
        const columnGap = 9;

        const columnWidth = (
            pageWidth -
            marginLeft -
            marginRight -
            columnGap
        ) / 2;

        const columns = [
            marginLeft,
            marginLeft + columnWidth + columnGap
        ];

        let columnIndex = 0;
        let y = marginTop;

        // INTESTAZIONE

        if (schedule.title) {
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(16);
            pdf.setTextColor(53, 16, 29);

            const titleLines = pdf.splitTextToSize(
                schedule.title,
                pageWidth - marginLeft - marginRight
            );

            pdf.text(titleLines, pageWidth / 2, y, {
                align: "center"
            });

            y += titleLines.length * 7 + 3;
        }

        if (schedule.date) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(10);
            pdf.setTextColor(119, 119, 119);

            pdf.text(
                formatDate(schedule.date),
                pageWidth - marginRight,
                y,
                { align: "right" }
            );

            y += 9;
        } else {
            y += 3;
        }

        const contentStartY = y;

        // GESTIONE COLONNE E PAGINE

        function nextColumn() {
            if (columnIndex === 0) {
                columnIndex = 1;
                y = contentStartY;
            } else {
                pdf.addPage();
                columnIndex = 0;
                y = marginTop;
            }
        }

        function ensureLineSpace(lineHeight) {
            if (y + lineHeight > pageHeight - marginBottom) {
                nextColumn();
            }
        }

        function drawText(text, options = {}) {
            const fontSize = options.fontSize || 11;
            const lineHeight = options.lineHeight || 4.5;
            const indent = options.indent || 0;
            const before = options.before || 0;

            y += before;

            pdf.setFont(
                "helvetica",
                options.bold ? "bold" : "normal"
            );

            pdf.setFontSize(fontSize);

            const color = options.color || [53, 42, 43];

            pdf.setTextColor(
                color[0],
                color[1],
                color[2]
            );

            const availableWidth = columnWidth - indent;

            const lines = pdf.splitTextToSize(
                String(text),
                availableWidth
            );

            // Ogni riga viene controllata singolarmente.
            // In questo modo anche i testi lunghi possono
            // proseguire correttamente nella colonna successiva.

            lines.forEach(line => {
                ensureLineSpace(lineHeight);

                pdf.text(
                    line,
                    columns[columnIndex] + indent,
                    y
                );

                y += lineHeight;
            });

            y += options.after ?? 1;
        }

        // CONTENUTO DELLA SCALETTA

        selectedMoments.forEach(item => {
            const elements = getMomentContent(item, data);

            elements.forEach(element => {
                if (element.type === "moment") {
                    drawText(element.text, {
                        bold: true,
                        fontSize: 12,
                        lineHeight: 5,
                        color: [81, 22, 41],
                        after: 2
                    });
                }

                if (element.type === "song") {
                    drawText(element.text, {
                        bold: true,
                        fontSize: 12,
                        lineHeight: 5,
                        color: [53, 16, 29],
                        after: 2
                    });
                }

                if (element.type === "lyrics") {
                    drawText(element.text, {
                        bold: Boolean(element.refrain),
                        fontSize: 11,
                        lineHeight: 4.5,
                        indent: 3,
                        color: [53, 42, 43],
                        before: element.partStart ? 3 : 0,
                        after: 0.5
                    });
                }
            });

            y += 3;
        });

        pdf.save(getFilename(schedule.title, "pdf"));
    }

    async function exportPdf() {
        if (!exportPdfButton) return;

        try {
            const { schedule, selectedMoments } = getCurrentData();

            exportPdfButton.disabled = true;

            const data = await loadSongs();

            exportPdfDocument(schedule, selectedMoments, data);

        } catch (error) {
            console.error("Errore esportazione PDF:", error);

            alert(
                "Errore durante l'esportazione PDF: " +
                error.message
            );

        } finally {
            exportPdfButton.disabled = false;
        }
    }

    // =========================================
    // EVENTI PULSANTI
    // =========================================

    if (exportWordButton) {
        exportWordButton.addEventListener("click", exportWord);
    }

    if (exportPdfButton) {
        exportPdfButton.addEventListener("click", exportPdf);
    }
});
