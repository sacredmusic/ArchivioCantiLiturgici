document.addEventListener("DOMContentLoaded", () => {

    const yearSelector = document.getElementById("year-selector");
    const turniList = document.getElementById("turni-list");

    let turniData = { years: [] };

    const mesi = [
        "GENNAIO", "FEBBRAIO", "MARZO", "APRILE",
        "MAGGIO", "GIUGNO", "LUGLIO", "AGOSTO",
        "SETTEMBRE", "OTTOBRE", "NOVEMBRE", "DICEMBRE"
    ];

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

    function mostraTurni() {
        const annoSelezionato = Number(yearSelector.value);

        const annoData = turniData.years.find(
            elemento => Number(elemento.year) === annoSelezionato
        );

        turniList.innerHTML = "";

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
            mostraMessaggio("Non sono ancora stati inseriti turni per questo anno.");
            return;
        }

        const turniPerMese = {};

        turni.forEach(turno => {
            const data = new Date(turno.date + "T12:00:00");

            if (Number.isNaN(data.getTime())) {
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

                const titoloMese = document.createElement("h2");
                titoloMese.className = "turni-month-title";
                titoloMese.textContent = mesi[mese];

                meseSection.appendChild(titoloMese);

                const settimane = {};

                Object.keys(turniPerMese[mese])
                    .sort()
                    .forEach(dataStringa => {

                        const data = new Date(dataStringa + "T12:00:00");

                        // La settimana inizia di lunedì.
                        const lunedi = new Date(data);
                        const giorno = lunedi.getDay();
                        lunedi.setDate(lunedi.getDate() - (giorno === 0 ? 6 : giorno - 1));

                        const domenica = new Date(lunedi);
                        domenica.setDate(lunedi.getDate() + 6);

                        const chiaveSettimana = lunedi.toISOString().slice(0, 10);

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

                        const settimanaSection = document.createElement("section");
                        settimanaSection.className = "turni-week";

                        const titoloSettimana = document.createElement("h3");
                        titoloSettimana.className = "turni-week-title";

                        const formatoBreve = { day: "numeric" };

                        titoloSettimana.textContent =
                            "SETTIMANA " + (indice + 1) +
                            " · " +
                            settimana.inizio.toLocaleDateString("it-IT", formatoBreve) +
                            " – " +
                            settimana.fine.toLocaleDateString("it-IT", {
                                day: "numeric",
                                month: "long"
                            });

                        settimanaSection.appendChild(titoloSettimana);

                        const griglia = document.createElement("div");
                        griglia.className = "turni-week-grid";

                        settimana.giorni
                            .sort((a, b) => a.data - b.data)
                            .forEach(giornata => {

                                const blocco = document.createElement("article");
                                blocco.className = "turni-day-card";

                                const intestazione = document.createElement("h4");
                                intestazione.className = "turni-day-card-title";

                                const nomeGiorno = new Intl.DateTimeFormat(
                                    "it-IT",
                                    { weekday: "long" }
                                ).format(giornata.data);

                                intestazione.textContent =
                                    nomeGiorno.toUpperCase() +
                                    " " +
                                    giornata.data.getDate();

                                blocco.appendChild(intestazione);

                                const elencoTurni = document.createElement("div");
                                elencoTurni.className = "turni-day-card-list";

                                giornata.turni.forEach(turno => {

                                    const elemento = document.createElement("div");
                                    elemento.className = "turni-day-card-item";

                                    const orario = document.createElement("strong");
                                    orario.className = "turni-card-time";
                                    orario.textContent = turno.time;

                                    const incaricato = document.createElement("span");
                                    incaricato.className = "turni-card-person";
                                    incaricato.textContent =
                                        turno.person && turno.person.trim()
                                            ? turno.person
                                            : "Da assegnare";

                                    elemento.appendChild(orario);
                                    elemento.appendChild(incaricato);

                                    if (turno.description && turno.description.trim()) {
                                        const descrizione = document.createElement("p");
                                        descrizione.className = "turni-card-description";
                                        descrizione.textContent = turno.description;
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
            mostraMessaggio("Non sono presenti turni da visualizzare.");
        }
    }

    function mostraMessaggio(messaggio) {
        turniList.innerHTML = "";

        const elemento = document.createElement("p");
        elemento.className = "turni-empty";
        elemento.textContent = messaggio;

        turniList.appendChild(elemento);
    }

    yearSelector.addEventListener("change", mostraTurni);

    caricaTurni();

});