document.addEventListener("DOMContentLoaded", function () {

    const exportButton = document.getElementById("export-word");

    if (!exportButton) return;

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

        if (sections.length) {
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

        return normalizeSongs(data);
    }

    async function loadSongs() {
        const responses = await Promise.all([
            fetch("./data/songs.json"),
            fetch("./data/cantemus.json")
        ]);

        if (responses.some(response => !response.ok)) {
            throw new Error("Impossibile caricare gli archivi.");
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
        const list = item.source === "cantemus"
            ? data.cantemusSongs
            : data.archiveSongs;

        return list.find(song =>
            String(song.id) === String(item.songId)
        );
    }

    function getPartLabel(part, index) {
        return part.part_label ||
            part.part_type ||
            part.label ||
            `Parte ${index + 1}`;
    }

    function formatDate(value) {
        if (!value) return "";

        const parts = value.split("-");

        if (parts.length !== 3) return value;

        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    function createMomentParagraphs(item, data, docx) {
        const { Paragraph, TextRun } = docx;
        const paragraphs = [];

        const momentTitle = moments[item.index] || item.moment || "Momento";

        paragraphs.push(
            new Paragraph({
                spacing: { before: 220, after: 90 },
                keepWithNext: true,
                children: [
                    new TextRun({
                        text: momentTitle.toUpperCase(),
                        bold: true,
                        color: "511629",
                        size: 25
                    })
                ]
            })
        );

        if (!item.songId) {
            paragraphs.push(
                new Paragraph({
                    children: [
                        new TextRun({
                            text: "Momento senza canto",
                            italics: true,
                            color: "777777",
                            size: 19
                        })
                    ]
                })
            );

            return paragraphs;
        }

        const song = findSong(item, data);

        if (!song) {
            paragraphs.push(
                new Paragraph({
                    children: [
                        new TextRun({
                            text: "Canto non trovato nell'archivio.",
                            color: "B00020",
                            italics: true
                        })
                    ]
                })
            );

            return paragraphs;
        }

        const title = song.title || song.titolo || "Canto senza titolo";
        const number = song.number ? `${song.number} · ` : "";

        paragraphs.push(
            new Paragraph({
                spacing: { after: 110 },
                keepWithNext: true,
                children: [
                    new TextRun({
                        text: number + title,
                        bold: true,
                        color: "35101D",
                        size: 23
                    })
                ]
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
            const content = String(part.content || part.text || "");

            paragraphs.push(
                new Paragraph({
                    spacing: { before: 100, after: 40 },
                    keepWithNext: Boolean(content),
                    children: [
                        new TextRun({
                            text: label,
                            bold: true,
                            color: "8B6B3F",
                            size: 20
                        })
                    ]
                })
            );

            if (content) {
                content.split(/\r?\n/).forEach(line => {
                    paragraphs.push(
                        new Paragraph({
                            spacing: { after: 25 },
                            children: [
                                new TextRun({
                                    text: line,
                                    size: 20
                                })
                            ]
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
                throw new Error(
                    "La scaletta non è ancora pronta."
                );
            }

            const schedule = window.getCurrentSchedule();

            const selectedMoments = schedule.moments.filter(
                item => item.songId || item.showEmpty
            );

            if (!selectedMoments.length) {
                alert("Seleziona almeno un canto prima di esportare.");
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
                            size: 34
                        })
                    ]
                })
            );

            if (schedule.title) {
                content.push(
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 80 },
                        children: [
                            new TextRun({
                                text: schedule.title,
                                bold: true,
                                color: "35101D",
                                size: 27
                            })
                        ]
                    })
                );
            }

            if (schedule.date) {
                content.push(
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 180 },
                        children: [
                            new TextRun({
                                text: formatDate(schedule.date),
                                color: "777777",
                                size: 21
                            })
                        ]
                    })
                );
            }

            content.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 250 },
                    children: [
                        new TextRun({
                            text: "SACRED MUSIC LIBRARY",
                            color: "8B6B3F",
                            size: 19
                        })
                    ]
                })
            );

            selectedMoments
                .sort((a, b) => a.index - b.index)
                .forEach(item => {
                    content.push(
                        ...createMomentParagraphs(
                            item,
                            data,
                            window.docx
                        )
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
                                    top: 900,
                                    bottom: 900,
                                    left: 1000,
                                    right: 1000
                                }
                            }
                        },
                        children: content
                    }
                ]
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