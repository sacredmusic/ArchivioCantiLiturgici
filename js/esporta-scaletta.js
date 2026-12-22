
document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    const exportButton = document.getElementById("export-word");

    if (!exportButton) return;

    function formatDate(value) {
        if (!value) return "";

        const parts = value.split("-");

        if (parts.length !== 3) return value;

        return `${parts[2]}/${parts[1]}/${parts[0]}`;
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

    async function loadSongs() {
        const responses = await Promise.all([
            fetch("./data/songs.json?t=" + Date.now(), {
                cache: "no-store"
            }),
            fetch("./data/cantemus.json?t=" + Date.now(), {
                cache: "no-store"
            })
        ]);

        if (responses.some(response => !response.ok)) {
            throw new Error("Impossibile caricare gli archivi dei canti.");
        }

        const [archiveData, cantemusData] = await Promise.all(
            responses.map(response => response.json())
        );

        return {
            archiveSongs: normalizeSongs(archiveData),
            cantemusSongs: normalizeCantemus(cantemusData)
        };
    }

    function findSong(item, data) {
        let list = [];

        if (item.source === "cantemus") {
            list = data.cantemusSongs;
        } else if (item.source === "all") {
            list = data.archiveSongs;
        } else if (String(item.source).startsWith("collection-")) {
            list = data.archiveSongs;
        }

        return list.find(song =>
            String(song.id) === String(item.songId)
        ) || null;
    }

    function getPartLabel(part, index) {
        return part.part_label ||
            part.part_type ||
            part.label ||
            `Parte ${index + 1}`;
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

    function createParagraph(text, docx, options = {}) {
        const { Paragraph, TextRun, AlignmentType } = docx;

        return new Paragraph({
            alignment: options.center
                ? AlignmentType.CENTER
                : AlignmentType.LEFT,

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
                    italics: Boolean(options.italics),
                    color: options.color || "352A2B",
                    size: options.size || 19,
                    font: "Arial"
                })
            ]
        });
    }

    function createMomentContent(item, data, docx) {
        const paragraphs = [];

        const song = item.songId
            ? findSong(item, data)
            : null;

        // Titolo del momento: solo se la spunta è attiva.
        if (item.includeTitle !== false) {
            paragraphs.push(
                createParagraph(
                    String(item.moment || "Momento").toUpperCase(),
                    docx,
                    {
                        bold: true,
                        color: "511629",
                        size: 25,
                        before: 180,
                        after: song ? 65 : 100,
                        keepWithNext: Boolean(song)
                    }
                )
            );
        }

        // Se non c'è un canto, il solo titolo è sufficiente.
        if (!song) {
            return paragraphs;
        }

        const title = song.title ||
            song.titolo ||
            "Canto senza titolo";

        const number = song.number
            ? `${song.number} · `
            : "";

        paragraphs.push(
            createParagraph(number + title, docx, {
                bold: true,
                color: "35101D",
                size: 21,
                after: 75,
                keepWithNext: Array.isArray(item.selectedParts) &&
                    item.selectedParts.length > 0
            })
        );

        const selectedParts = Array.isArray(item.selectedParts)
            ? item.selectedParts
            : [];

        selectedParts.forEach(partIndex => {
            const index = Number(partIndex);

            if (!Array.isArray(song.parts)) return;

            const part = song.parts[index];

            if (!part) return;

            const label = getPartLabel(part, index);
            const content = String(part.content || part.text || "").trim();

            if (label) {
                paragraphs.push(
                    createParagraph(label, docx, {
                        bold: true,
                        color: isRefrain(part) ? "511629" : "8B6B3F",
                        size: 19,
                        before: 65,
                        after: 35,
                        keepWithNext: Boolean(content)
                    })
                );
            }

            if (content) {
                content.split(/\r?\n/).forEach(line => {
                    paragraphs.push(
                        createParagraph(line, docx, {
                            indent: true,
                            bold: isRefrain(part),
                            size: 19,
                            after: 20
                        })
                    );
                });
            }
        });

        return paragraphs;
    }

    async function exportWord() {
        const originalText = exportButton.textContent;

        try {
            if (!window.docx) {
                throw new Error(
                    "Libreria Word non caricata. Controlla la connessione Internet."
                );
            }

            if (typeof window.getCurrentSchedule !== "function") {
                throw new Error("La scaletta non è ancora pronta.");
            }

            const schedule = window.getCurrentSchedule();

            if (!Array.isArray(schedule.moments)) {
                throw new Error("I dati della scaletta non sono validi.");
            }

            const selectedMoments = schedule.moments.filter(item =>
                item.songId || item.includeTitle !== false
            );

            if (!selectedMoments.length) {
                alert("Seleziona almeno un momento da inserire nella scaletta.");
                return;
            }

            exportButton.disabled = true;
            exportButton.textContent = "Preparazione Word...";

            const data = await loadSongs();

            const {
                Document,
                Packer,
                Paragraph,
                TextRun,
                AlignmentType
            } = window.docx;

            const content = [];

            content.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 100 },
                    children: [
                        new TextRun({
                            text: "SCALETTA DELLA MESSA",
                            bold: true,
                            color: "511629",
                            size: 34,
                            font: "Arial"
                        })
                    ]
                })
            );

            if (schedule.title) {
                content.push(
                    createParagraph(schedule.title, window.docx, {
                        center: true,
                        bold: true,
                        color: "35101D",
                        size: 27,
                        after: 80
                    })
                );
            }

            if (schedule.date) {
                content.push(
                    createParagraph(formatDate(schedule.date), window.docx, {
                        center: true,
                        color: "777777",
                        size: 20,
                        after: 180
                    })
                );
            }

            content.push(
                createParagraph("SACRED MUSIC LIBRARY", window.docx, {
                    center: true,
                    color: "8B6B3F",
                    size: 18,
                    after: 230
                })
            );

            selectedMoments.forEach(item => {
                content.push(
                    ...createMomentContent(item, data, window.docx)
                );
            });

            const documentWord = new Document({
                creator: "Sacred Music Library",
                title: schedule.title || "Scaletta della Messa",
                description: "Scaletta musicale della celebrazione",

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

                    children: content
                }]
            });

            const blob = await Packer.toBlob(documentWord);
            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = url;

            const filename = (schedule.title || "Scaletta_Messa")
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-zA-Z0-9_-]+/g, "_")
                .replace(/^_+|_+$/g, "")
                .slice(0, 70);

            link.download = `${filename || "Scaletta_Messa"}.docx`;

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
            exportButton.disabled = false;
            exportButton.textContent = originalText;
        }
    }

    exportButton.addEventListener("click", exportWord);
});
