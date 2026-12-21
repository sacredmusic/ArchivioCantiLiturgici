
document.addEventListener("DOMContentLoaded", function () {
    const exportButton = document.getElementById("export-word");

    if (!exportButton) {
        console.error("Pulsante export-word non trovato.");
        return;
    }

    const STORAGE_KEY = "archivioCantiScaletta";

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

    function leggiScaletta() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        } catch (error) {
            console.error("Errore nella lettura della scaletta:", error);
            return [];
        }
    }

    async function caricaCanti() {
        const [archiveResponse, cantemusResponse] = await Promise.all([
            fetch("./data/songs.json"),
            fetch("./data/cantemus.json")
        ]);

        if (!archiveResponse.ok || !cantemusResponse.ok) {
            throw new Error("Impossibile caricare i file dei canti.");
        }

        const archiveData = await archiveResponse.json();
        const cantemusData = await cantemusResponse.json();

        const archiveSongs = Array.isArray(archiveData)
            ? archiveData
            : archiveData.songs || [];

        let cantemusSongs = [];

        const sections = Array.isArray(cantemusData)
            ? cantemusData
            : cantemusData.sections || [];

        if (sections.length && sections[0].songs) {
            cantemusSongs = sections.flatMap(section =>
                (section.songs || []).map(song => ({
                    ...song,
                    sectionTitle: section.title || ""
                }))
            );
        } else if (Array.isArray(cantemusData.songs)) {
            cantemusSongs = cantemusData.songs;
        }

        return { archiveSongs, cantemusSongs };
    }

    function trovaCanto(item, dati) {
        const elenco = item.source === "cantemus"
            ? dati.cantemusSongs
            : dati.archiveSongs;

        return elenco.find(song => String(song.id) === String(item.songId));
    }

    function testoParte(part) {
        return part.content || part.text || "";
    }

    function creaParagrafi(item, dati, docx) {
        const { Paragraph, TextRun } = docx;
        const paragrafi = [];

        const titoloMomento = item.moment || momenti[item.index] || "Momento";

        paragrafi.push(
            new Paragraph({
                spacing: { before: 180, after: 80 },
                children: [
                    new TextRun({
                        text: titoloMomento.toUpperCase(),
                        bold: true,
                        color: "511629",
                        size: 25
                    })
                ]
            })
        );

        if (!item.songId) {
            if (item.showEmpty) {
                paragrafi.push(
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: "Momento senza canto",
                                italics: true,
                                color: "777777",
                                size: 20
                            })
                        ]
                    })
                );
            }

            return paragrafi;
        }

        const song = trovaCanto(item, dati);

        if (!song) {
            paragrafi.push(
                new Paragraph({
                    children: [
                        new TextRun({
                            text: "Canto non trovato nell'archivio.",
                            italics: true,
                            color: "B00020"
                        })
                    ]
                })
            );

            return paragrafi;
        }

        const titolo = song.title || song.titolo || "Canto senza titolo";
        const numero = song.number ? song.number + " – " : "";

        paragrafi.push(
            new Paragraph({
                spacing: { after: 100 },
                children: [
                    new TextRun({
                        text: numero + titolo,
                        bold: true,
                        color: "35101D",
                        size: 22
                    })
                ]
            })
        );

        const partiSelezionate = item.selectedParts || [];

        if (partiSelezionate.length > 0 && Array.isArray(song.parts)) {
            partiSelezionate.forEach(index => {
                const part = song.parts[Number(index)];

                if (!part) return;

                const etichetta =
                    part.part_label ||
                    part.part_type ||
                    part.label ||
                    `Parte ${Number(index) + 1}`;

                paragrafi.push(
                    new Paragraph({
                        spacing: { before: 60, after: 30 },
                        children: [
                            new TextRun({
                                text: etichetta,
                                bold: true,
                                color: "8B6B3F",
                                size: 19
                            })
                        ]
                    })
                );

                const contenuto = testoParte(part);

                if (contenuto) {
                    contenuto.split(/\r?\n/).forEach(riga => {
                        paragrafi.push(
                            new Paragraph({
                                spacing: { after: 30 },
                                children: [
                                    new TextRun({
                                        text: riga,
                                        size: 19
                                    })
                                ]
                            })
                        );
                    });
                }
            });
        }

        return paragrafi;
    }

    async function esportaWord() {
        try {
            if (!window.docx) {
                throw new Error("Libreria Word non caricata. Controlla il collegamento a docx.");
            }

            const docx = window.docx;

            const { Document, Packer, Paragraph, TextRun, AlignmentType } = docx;

            const scaletta = leggiScaletta();

            if (!scaletta.length) {
                alert("La scaletta è vuota. Seleziona almeno un canto.");
                return;
            }

            const dati = await caricaCanti();

            const contenuto = [];

            contenuto.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 80 },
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

            contenuto.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 300 },
                    children: [
                        new TextRun({
                            text: "ARCHIVIO CANTI LITURGICI",
                            color: "8B6B3F",
                            size: 20,
                            characterSpacing: 3
                        })
                    ]
                })
            );

            scaletta
                .sort((a, b) => a.index - b.index)
                .forEach(item => {
                    const haCanto = Boolean(item.songId);
                    const mostraVuoto = item.showEmpty;

                    if (haCanto || mostraVuoto) {
                        contenuto.push(...creaParagrafi(item, dati, docx));
                    }
                });

            const documento = new Document({
                creator: "Archivio Canti Liturgici",
                title: "Scaletta della Messa",
                description: "Scaletta liturgica",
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
                        children: contenuto
                    }
                ]
            });

            const blob = await Packer.toBlob(documento);
            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = url;
            link.download = "Scaletta_Messa.docx";

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            URL.revokeObjectURL(url);

        } catch (error) {
            console.error("Errore esportazione Word:", error);
            alert("Errore durante la creazione del documento Word: " + error.message);
        }
    }

    exportButton.addEventListener("click", esportaWord);
});
