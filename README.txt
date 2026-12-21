ARCHIVIO CANTI LITURGICI - GUIDA RAPIDA
=======================================

REQUISITI
- Python 3.10 o superiore
- PyCharm
- Connessione Internet solo per installare Flask

AVVIO SU WINDOWS / PYCHARM
1. Estrai la cartella ArchivioCantiLiturgici.
2. Apri PyCharm e scegli Open, quindi seleziona la cartella estratta.
3. Apri il terminale integrato di PyCharm.
4. Crea un ambiente virtuale:
      python -m venv .venv
5. Attiva l'ambiente:
   PowerShell:
      .\.venv\Scripts\Activate.ps1
   Prompt dei comandi:
      .venv\Scripts\activate.bat
6. Installa Flask:
      pip install -r requirements.txt
7. Avvia il sito:
      python app.py
8. Apri il browser su:
      http://127.0.0.1:5000

ACCESSO AMMINISTRATORE LOCALE
- Apri http://127.0.0.1:5000/login
- Password iniziale: cambia-questa-password
- Cambiala prima di pubblicare il sito.

Per impostare una password diversa in PowerShell, prima di avviare:
      $env:ADMIN_PASSWORD="scrivi-qui-una-password-lunga"
      $env:SECRET_KEY="inserisci-una-chiave-casuale-lunga"
      python app.py

COME SI USA
- Entra in Amministratore.
- Seleziona "Nuovo canto".
- Inserisci titolo, descrizione e categorie.
- Carica uno o più spartiti, audio e testi.
- Salva: la scheda del canto sarà subito visibile nell'archivio pubblico.
- Per aggiungere altri file o correggere i dati, usa "Modifica".

FORMATI SUPPORTATI
Spartiti: PDF, PNG, JPG, JPEG
Audio: MP3, WAV, OGG, M4A
Testi: PDF, TXT, DOC, DOCX, ODT
Limite upload attuale: 100 MB per richiesta.

DATI E FILE
- archivio.db contiene il database.
- uploads/ contiene i file caricati.
Non eliminare questi elementi: contengono l'archivio.

IMPORTANTE PRIMA DELLA PUBBLICAZIONE
Questo progetto è una prima versione funzionante per sviluppo locale.
Per renderlo pubblico su Internet serve un hosting che supporti Python/Flask e
spazio persistente per database e cartella uploads. Non usare il server di
sviluppo di Flask come server pubblico. In produzione occorre configurare
HTTPS, SECRET_KEY e ADMIN_PASSWORD robuste, backup e limiti di caricamento.
Verifica di avere i diritti necessari per pubblicare spartiti, testi e registrazioni.
