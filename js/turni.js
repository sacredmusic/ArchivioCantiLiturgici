
document.addEventListener("DOMContentLoaded", () => {

    "use strict";

    const yearSelector = document.getElementById("year-selector");
    const turniList = document.getElementById("turni-list");
    const exportButton = document.getElementById("export-turni-pdf");

    let turniData = { years: [] };

    const mesi = [
        "GENNAIO", "FEBBRAIO", "MARZO", "APRILE",
        "MAGGIO", "GIUGNO", "LUGLIO", "AGOSTO",
        "SETTEMBRE", "OTTOBRE", "NOVEMBRE", "DICEMBRE"
    ];

    // Contiene gli indici dei mesi selezionati.
    let mesiSelezionati = new Set();

    // =========================================
    // CARICAMENTO DATI
    // =========================================

    async function caricaTurni() {

        try {

            const response = await fetch("./data/turni.json");

            if (!response.ok) {
                throw new Error("Impossibile caricare il calendario.");
            }

            turniData = await response.json();

            if (!Array.isArray(turniData.years) || turniData.years.length === 0) {

                yearSelector.innerHTML = "";

                mostraMessaggio("Non sono ancora disponibili turni.");

                return;
            }

            popolaAnni();

        } catch (error) {

            console.error("Errore nel caricamento dei turni:", error);

            yearSelector.innerHTML = "";

            mostraMessaggio("Non è stato possibile caricare i turni.");

        }
    }

    // =========================================
    // SELEZIONE ANNO
    // =========================================

    function popolaAnni() {

        yearSelector.innerHTML = "";

        const anni = [...turniData.years]
            .map(elemento => Number(elemento.year))
            .filter(anno => Number.isInteger(anno))
            .sort((a, b) => a - b);

        anni.forEach(anno => {

            const option = document.createElement("option");

            option.value = anno;
            option.textContent = anno;

            yearSelector.appendChild(option);

        });

        const annoCorrente = new Date().getFullYear();

        yearSelector.value = anni.includes(annoCorrente)
            ? annoCorrente
            : anni[anni.length - 1];

        mostraTurni();

    }

    // =========================================
    // VISUALIZZAZIONE TURNI
    // =========================================

    function mostraTurni() {

        const annoSelezionato = Number(yearSelector.value);

        const annoData = turniData.years.find(
            elemento => Number(elemento.year) === annoSelezionato
        );

        turniList.innerHTML = "";

        // Ogni cambio di anno azzera la selezione.
        mesiSelezionati.clear();

        aggiornaPulsanteExport();

        if (!annoData || !Array.isArray(annoData.turns)) {

            mostraMessaggio("Non sono presenti turni per questo anno.");

            return;
        }

        const turni = [...annoData.turns]

            .filter(turno => turno.date && turno.time)

            .sort((a, b) => {

                const confrontoDate = a.date.localeCompare(b.date);

                if (confrontoDate !== 0) {
                    return confrontoDate;
                }

                return a.time.localeCompare(b.time);

            });

        if (turni.length === 0) {

            mostraMessaggio(
                "Non sono ancora stati inseriti turni per questo anno."
            );

            return;
        }

        const turniPerMese = {};

        turni.forEach(turno => {

            const data = creaData(turno.date);

            if (!data) {
                return;
            }

            const mese = data.getMonth();

            if (!turniPerMese[mese]) {
                turniPerMese[mese] = {};
            }

            if (!turniPerMese[mese][turno.date]) {
                turniPerMese[mese][turno.date] = [];
            }

            turniPerMese[mese][turno.date].push(turno);

        });

        Object.keys(turniPerMese)

            .map(Number)

            .sort((a, b) => a - b)

            .forEach(mese => {

                const meseSection = document.createElement("section");

                meseSection.className = "turni-month";

                // =================================
                // INTESTAZIONE MESE E CHECKBOX
                // =================================

                const intestazioneMese = document.createElement("div");

                intestazioneMese.className = "turni-month-heading";

                const titoloMese = document.createElement("h2");

                titoloMese.className = "turni-month-title";

                titoloMese.textContent = mesi[mese];

                const labelCheckbox = document.createElement("label");

                labelCheckbox.className = "turni-month-checkbox";

                const checkbox = document.createElement("input");

                checkbox.type = "checkbox";

                checkbox.value = mese;

                checkbox.addEventListener("change", () => {

                    if (checkbox.checked) {

                        mesiSelezionati.add(mese);

                    } else {

                        mesiSelezionati.delete(mese);

                    }

                    aggiornaPulsanteExport();

                });

                const testoCheckbox = document.createElement("span");

                testoCheckbox.textContent = "Seleziona per il PDF";

                labelCheckbox.appendChild(checkbox);

                labelCheckbox.appendChild(testoCheckbox);

                intestazioneMese.appendChild(titoloMese);

                intestazioneMese.appendChild(labelCheckbox);

                meseSection.appendChild(intestazioneMese);

                // =================================
                // ORGANIZZAZIONE SETTIMANE
                // =================================

                const settimane = {};

                Object.keys(turniPerMese[mese])

                    .sort()

                    .forEach(dataStringa => {

                        const data = creaData(dataStringa);

                        if (!data) {
                            return;
                        }

                        // La settimana inizia di lunedì.
                        const lunedi = new Date(data);

                        const giorno = lunedi.getDay();

                        lunedi.setDate(
                            lunedi.getDate() -
                            (giorno === 0 ? 6 : giorno - 1)
                        );

                        const domenica = new Date(lunedi);

                        domenica.setDate(lunedi.getDate() + 6);

                        const chiaveSettimana =
                            lunedi.getFullYear() + "-" +
                            String(lunedi.getMonth() + 1).padStart(2, "0") + "-" +
                            String(lunedi.getDate()).padStart(2, "0");

                        if (!settimane[chiaveSettimana]) {

                            settimane[chiaveSettimana] = {
                                inizio: lunedi,
                                fine: domenica,
                                giorni: []
                            };

                        }

                        settimane[chiaveSettimana].giorni.push({

                            dataStringa,
                            data,
                            turni: turniPerMese[mese][dataStringa]

                        });

                    });

                Object.values(settimane)

                    .sort((a, b) => a.inizio - b.inizio)

                    .forEach((settimana, indice) => {

                        const settimanaSection =
                            document.createElement("section");

                        settimanaSection.className = "turni-week";

                        const titoloSettimana =
                            document.createElement("h3");

                        titoloSettimana.className = "turni-week-title";

                        titoloSettimana.textContent =
                            "SETTIMANA " + (indice + 1) +
                            " · " +
                            settimana.inizio.toLocaleDateString(
                                "it-IT",
                                { day: "numeric" }
                            ) +
                            " – " +
                            settimana.fine.toLocaleDateString(
                                "it-IT",
                                {
                                    day: "numeric",
                                    month: "long"
                                }
                            );

                        settimanaSection.appendChild(titoloSettimana);

                        const griglia = document.createElement("div");

                        griglia.className = "turni-week-grid";

                        settimana.giorni

                            .sort((a, b) => a.data - b.data)

                            .forEach(giornata => {

                                const blocco = document.createElement("article");

                                blocco.className = "turni-day-card";

                                const intestazione =
                                    document.createElement("h4");

                                intestazione.className =
                                    "turni-day-card-title";

                                const nomeGiorno =
                                    new Intl.DateTimeFormat(
                                        "it-IT",
                                        { weekday: "long" }
                                    ).format(giornata.data);

                                intestazione.textContent =
                                    nomeGiorno.toUpperCase() +
                                    " " +
                                    giornata.data.getDate();

                                blocco.appendChild(intestazione);

                                const elencoTurni =
                                    document.createElement("div");

                                elencoTurni.className =
                                    "turni-day-card-list";

                                giornata.turni.forEach(turno => {

                                    const elemento =
                                        document.createElement("div");

                                    elemento.className =
                                        "turni-day-card-item";

                                    const orario =
                                        document.createElement("strong");

                                    orario.className = "turni-card-time";

                                    orario.textContent = turno.time;

                                    const incaricato =
                                        document.createElement("span");

                                    incaricato.className =
                                        "turni-card-person";

                                    incaricato.textContent =
                                        turno.person && turno.person.trim()
                                            ? turno.person
                                            : "Da assegnare";

                                    elemento.appendChild(orario);

                                    elemento.appendChild(incaricato);

                                    if (
                                        turno.description &&
                                        turno.description.trim()
                                    ) {

                                        const descrizione =
                                            document.createElement("p");

                                        descrizione.className =
                                            "turni-card-description";

                                        descrizione.textContent =
                                            turno.description;

                                        elemento.appendChild(descrizione);

                                    }

                                    elencoTurni.appendChild(elemento);

                                });

                                blocco.appendChild(elencoTurni);

                                griglia.appendChild(blocco);

                            });

                        settimanaSection.appendChild(griglia);

                        meseSection.appendChild(settimanaSection);

                    });

                turniList.appendChild(meseSection);

            });

        if (!turniList.hasChildNodes()) {

            mostraMessaggio(
                "Non sono presenti turni da visualizzare."
            );

        }

    }

    // =========================================
    // FUNZIONI DI SUPPORTO
    // =========================================

    function creaData(dataStringa) {

        if (!dataStringa) {
            return null;
        }

        const parti = dataStringa.split("-");

        if (parti.length !== 3) {
            return null;
        }

        const anno = Number(parti[0]);
        const mese = Number(parti[1]);
        const giorno = Number(parti[2]);

        const data = new Date(anno, mese - 1, giorno, 12, 0, 0);

        if (
            Number.isNaN(data.getTime()) ||
            data.getFullYear() !== anno ||
            data.getMonth() !== mese - 1 ||
            data.getDate() !== giorno
        ) {
            return null;
        }

        return data;

    }

    function mostraMessaggio(messaggio) {

        turniList.innerHTML = "";

        const elemento = document.createElement("p");

        elemento.className = "turni-empty";

        elemento.textContent = messaggio;

        turniList.appendChild(elemento);

        mesiSelezionati.clear();

        aggiornaPulsanteExport();

    }

    // =========================================
    // PULSANTE ESPORTAZIONE
    // =========================================

    function aggiornaPulsanteExport() {

        exportButton.disabled = mesiSelezionati.size === 0;

    }

    // =========================================
    // ESPORTAZIONE PDF
    // =========================================

    function esportaPDF() {

        if (mesiSelezionati.size === 0) {

            alert("Seleziona almeno un mese da esportare.");

            return;
        }

        if (!window.jspdf || !window.jspdf.jsPDF) {

            alert(
                "Non è stato possibile caricare la libreria PDF. " +
                "Controlla la connessione a Internet e riprova."
            );

            return;
        }

        const annoSelezionato = Number(yearSelector.value);

        const annoData = turniData.years.find(
            elemento => Number(elemento.year) === annoSelezionato
        );

        if (!annoData || !Array.isArray(annoData.turns)) {

            alert("Non sono disponibili turni da esportare.");

            return;
        }

        const turni = annoData.turns

            .filter(turno => {

                if (!turno.date || !turno.time) {
                    return false;
                }

                const data = creaData(turno.date);

                return data && mesiSelezionati.has(data.getMonth());

            })

            .sort((a, b) => {

                const confrontoDate = a.date.localeCompare(b.date);

                if (confrontoDate !== 0) {
                    return confrontoDate;
                }

                return a.time.localeCompare(b.time);

            });

        if (turni.length === 0) {

            alert("Non ci sono turni nei mesi selezionati.");

            return;
        }

        const { jsPDF } = window.jspdf;

        const pdf = new jsPDF({
            orientation: "landscape",
            unit: "mm",
            format: "a4"
        });

        const larghezzaPagina = pdf.internal.pageSize.getWidth();

        const altezzaPagina = pdf.internal.pageSize.getHeight();

        const margine = 10;

        const colonne = [
            { titolo: "DATA", larghezza: 38 },
            { titolo: "ORARIO", larghezza: 25 },
            { titolo: "INCARICATO", larghezza: 70 },
            { titolo: "DESCRIZIONE", larghezza: 154 }
        ];

        let posizioneY = 20;

        let meseCorrente = null;

        // =================================
        // INTESTAZIONE PAGINA
        // =================================

        function intestazionePagina() {

            pdf.setFont("helvetica", "bold");

            pdf.setFontSize(15);

            pdf.text(
                "SACRED MUSIC LIBRARY",
                margine,
                10
            );

            pdf.setFont("helvetica", "normal");

            pdf.setFontSize(10);

            pdf.text(
                "Turni animazione · " + annoSelezionato,
                margine,
                15
            );

            pdf.setDrawColor(200, 200, 200);

            pdf.line(
                margine,
                18,
                larghezzaPagina - margine,
                18
            );

            posizioneY = 24;

        }

        // =================================
        // TITOLO MESE
        // =================================

        function titoloMesePDF(mese) {

            pdf.setFont("helvetica", "bold");

            pdf.setFontSize(12);

            pdf.text(
                mesi[mese],
                margine,
                posizioneY
            );

            posizioneY += 7;

        }

        // =================================
        // INTESTAZIONE TABELLA
        // =================================

        function intestazioneTabella() {

            let x = margine;

            const altezza = 9;

            pdf.setFillColor(235, 239, 244);

            pdf.rect(
                margine,
                posizioneY,
                larghezzaPagina - margine * 2,
                altezza,
                "F"
            );

            pdf.setFont("helvetica", "bold");

            pdf.setFontSize(8);

            colonne.forEach(colonna => {

                pdf.text(
                    colonna.titolo,
                    x + 2,
                    posizioneY + 5.8
                );

                x += colonna.larghezza;

            });

            pdf.setDrawColor(190, 190, 190);

            pdf.rect(
                margine,
                posizioneY,
                larghezzaPagina - margine * 2,
                altezza
            );

            posizioneY += altezza;

        }

        // =================================
        // NUOVA PAGINA
        // =================================

        function nuovaPagina(mese) {

            pdf.addPage();

            intestazionePagina();

            titoloMesePDF(mese);

            intestazioneTabella();

        }

        // =================================
        // RIGHE DELLA TABELLA
        // =================================

        function disegnaRiga(turno) {

            const data = creaData(turno.date);

            if (!data) {
                return;
            }

            const nomeGiorno = new Intl.DateTimeFormat(
                "it-IT",
                { weekday: "long" }
            ).format(data);

            const dataFormattata =
                nomeGiorno.charAt(0).toUpperCase() +
                nomeGiorno.slice(1) +
                " " +
                data.getDate() +
                " " +
                mesi[data.getMonth()].toLowerCase();

            const incaricato =
                turno.person && turno.person.trim()
                    ? turno.person.trim()
                    : "Da assegnare";

            const descrizione =
                turno.description && turno.description.trim()
                    ? turno.description.trim()
                    : "";

            const contenuti = [
                dataFormattata,
                turno.time,
                incaricato,
                descrizione
            ];

            pdf.setFont("helvetica", "normal");

            pdf.setFontSize(8);

            const testi = contenuti.map((testo, indice) => {

                return pdf.splitTextToSize(
                    String(testo),
                    colonne[indice].larghezza - 4
                );

            });

            const numeroRighe = Math.max(
                ...testi.map(righe => righe.length)
            );

            const altezzaRiga = Math.max(
                9,
                numeroRighe * 4 + 4
            );

            // Se la riga non entra, crea una nuova pagina.
            if (posizioneY + altezzaRiga > altezzaPagina - 12) {

                nuovaPagina(data.getMonth());

            }

            let x = margine;

            testi.forEach((righe, indice) => {

                pdf.text(
                    righe,
                    x + 2,
                    posizioneY + 5
                );

                x += colonne[indice].larghezza;

            });

            pdf.setDrawColor(220, 220, 220);

            pdf.line(
                margine,
                posizioneY + altezzaRiga,
                larghezzaPagina - margine,
                posizioneY + altezzaRiga
            );

            posizioneY += altezzaRiga;

        }

        // =================================
        // GENERAZIONE DOCUMENTO
        // =================================

        intestazionePagina();

        const mesiDaEsportare = [...mesiSelezionati].sort(
            (a, b) => a - b
        );

        mesiDaEsportare.forEach(mese => {

            const turniDelMese = turni.filter(turno => {

                const data = creaData(turno.date);

                return data && data.getMonth() === mese;

            });

            if (turniDelMese.length === 0) {
                return;
            }

            if (posizioneY + 25 > altezzaPagina - 12) {

                pdf.addPage();

                intestazionePagina();

            }

            titoloMesePDF(mese);

            intestazioneTabella();

            meseCorrente = mese;

            turniDelMese.forEach(turno => {

                disegnaRiga(turno);

            });

            posizioneY += 8;

        });

        // =================================
        // NUMERAZIONE PAGINE
        // =================================

        const numeroPagine = pdf.internal.getNumberOfPages();

        for (let pagina = 1; pagina <= numeroPagine; pagina++) {

            pdf.setPage(pagina);

            pdf.setFont("helvetica", "normal");

            pdf.setFontSize(8);

            pdf.setTextColor(120, 120, 120);

            pdf.text(
                "Pagina " + pagina + " di " + numeroPagine,
                larghezzaPagina - margine,
                altezzaPagina - 5,
                { align: "right" }
            );

        }

        // =================================
        // SALVATAGGIO
        // =================================

        const mesiNomeFile = mesiDaEsportare
            .map(mese => mesi[mese].toLowerCase())
            .join("-");

        pdf.save(
            "turni-animazione-" +
            annoSelezionato +
            "-" +
            mesiNomeFile +
            ".pdf"
        );

    }

    // =========================================
    // EVENTI
    // =========================================

    yearSelector.addEventListener("change", mostraTurni);

    exportButton.addEventListener("click", esportaPDF);

    // Avvio
    caricaTurni();

});
