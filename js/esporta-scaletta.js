
document.addEventListener("DOMContentLoaded", function () {

    const exportButton = document.getElementById("export-word");

    if (!exportButton) {
        return;
    }

    const {
        Document,
        Packer,
        Paragraph,
        TextRun,
        Table,
        TableRow,
        TableCell,
        WidthType,
        AlignmentType,
        BorderStyle,
        VerticalAlign
    } = window.docx;

    const BORDEAUX = "511629";
    const GOLD = "C6A36A";
    const DARK = "352A2B";

    function creaParagrafo(testo, options = {}) {
        return new Paragraph({
            spacing: {
                before: options.before || 0,
                after: options.after ?? 70
            },
            alignment: options.alignment || AlignmentType.LEFT,
            children: [
                new TextRun({
                    text: String(testo || ""),
                    bold: Boolean(options.bold),
                    color: options.color || DARK,
                    size: options.size || 20,
                    font: "Cormorant Garamond"
                })
            ]
        });
    }

    function creaBloccoMomento(card) {

        const titolo = card.querySelector("h2")?.textContent.trim() || "";

        const source = card.querySelector('[data-role="source"]')?.value || "archivio";

        const songSelect = card.querySelector('[data-role="song"]');

        const songId = songSelect?.value || "";

        const songName = songId
            ? songSelect.options[songSelect.selectedIndex]?.textContent.trim()
            : "";

        const showEmpty = card.querySelector('[data-role="show-empty"]')?.checked || false;

        const selectedParts = Array.from(
            card.querySelectorAll(
                '[data-role="parts"] input[type="checkbox"]:checked'
            )
        );

        if (!songId && !showEmpty) {
            return null;
        }

        const paragraphs = [];

        paragraphs.push(
            new Paragraph({
                spacing: {
                    before: 100,
                    after: 60
                },
                children: [
                    new TextRun({
                        text: titolo,
                        bold: true,
                        color: BORDEAUX,
                        size: 25,
                        font: "Cormorant Garamond"
                    })
                ]
            })
        );

        if (!songId) {
            return paragraphs;
        }

        paragraphs.push(
            creaParagrafo(songName, {
                bold: true,
                color: DARK,
                size: 21,
                after: 60
            })
        );

        if (selectedParts.length > 0) {

            selectedParts.forEach(input => {

                const label = input.closest("label");

                const partTitle = label?.querySelector("strong")?.textContent.trim() || "";

                const content = label?.querySelector(".part-preview")?.textContent.trim() || "";

                paragraphs.push(
                    creaParagrafo(partTitle, {
                        bold: true,
                        color: BORDEAUX,
                        size: 18,
                        after: 20
                    })
                );

                if (content) {
                    paragraphs.push(
                        creaParagrafo(content, {
                            size: 18,
                            after: 60
                        })
                    );
                }

            });

        }

        return paragraphs;
    }

    function creaCella(paragraphs) {

        return new TableCell({
            width: {
                size: 50,
                type: WidthType.PERCENTAGE
            },
            verticalAlign: VerticalAlign.TOP,
            borders: {
                top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }
            },
            margins: {
                top: 100,
                bottom: 100,
                left: 140,
                right: 140
            },
            children: paragraphs.length ? paragraphs : [new Paragraph("")]
        });
    }

    async function esportaWord() {

        try {

            if (!window.docx) {
                alert("La libreria Word non è stata caricata correttamente.");
                return;
            }

            const cards = Array.from(
                document.querySelectorAll(".schedule-moment")
            );

            const blocchi = cards
                .map(creaBloccoMomento)
                .filter(Boolean);

            if (blocchi.length === 0) {
                alert("Seleziona almeno un canto oppure includi un momento vuoto.");
                return;
            }

            const colonne = [[], []];

            blocchi.forEach((blocco, index) => {
                colonne[index < 6 ? 0 : 1].push(...blocco);
            });

            const righe = [];

            const maxRighe = Math.max(colonne[0].length, colonne[1].length);

            const sinistra = colonne[0];
            const destra = colonne[1];

            const cellaSinistra = creaCella(sinistra);
            const cellaDestra = creaCella(destra);

            righe.push(
                new TableRow({
                    children: [cellaSinistra, cellaDestra]
                })
            );

            const tabella = new Table({
                width: {
                    size: 100,
                    type: WidthType.PERCENTAGE
                },
                columnWidths: [4800, 4800],
                rows: righe
            });

            const titolo = new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: {
                    before: 100,
                    after: 60
                },
                children: [
                    new TextRun({
                        text: "SCALETTA DELLA MESSA",
                        bold: true,
                        color: BORDEAUX,
                        size: 34,
                        font: "Cormorant Garamond"
                    })
                ]
            });

            const sottotitolo = new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: {
                    after: 250
                },
                children: [
                    new TextRun({
                        text: "ARCHIVIO CANTI LITURGICI",
                        color: GOLD,
                        bold: true,
                        size: 20,
                        font: "Montserrat"
                    })
                ]
            });

            const documento = new Document({

                sections: [{
                    properties: {
                        page: {
                            size: {
                                width: 11906,
                                height: 16838
                            },
                            margin: {
                                top: 700,
                                bottom: 700,
                                left: 700,
                                right: 700
                            }
                        }
                    },

                    children: [
                        titolo,
                        sottotitolo,
                        tabella
                    ]
                }]

            });

            const blob = await Packer.toBlob(documento);

            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = url;
            link.download = "Scaletta_Messa.docx";

            document.body.appendChild(link);
            link.click();
            link.remove();

            URL.revokeObjectURL(url);

        } catch (error) {

            console.error("Errore esportazione Word:", error);

            alert("Si è verificato un errore durante la creazione del documento Word. Controlla la console.");

        }

    }

    exportButton.addEventListener("click", esportaWord);

});
