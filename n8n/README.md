# Hotel Olimpia · Outreach eventi (n8n)

Automazione che ogni settimana trova eventi entro ~50 km da Avezzano, individua l'organizzatore e gli propone una convenzione (10% di sconto con codice dedicato) per partecipanti, atleti, staff e troupe.

**Principio:** il Google Sheet è il cervello. Fonti, soglie, istruzioni per Claude, testi e approvazioni stanno lì. Per migliorare il sistema modifichi il foglio, non i workflow.

```
01 Discovery (lun 7:00)  →  Lead [nuovo]
02 Bozze (ogni ora)      →  Lead [da_approvare]  →  tu metti approvato = SI
03 Invio (feriali)       →  Lead [inviato]  →  1 follow-up dopo 7 giorni
04 Risposte (15 min)     →  Lead [risposto | opt_out]
```

## File

| File | Cosa fa |
|---|---|
| `Hotel_Olimpia_outreach_eventi.xlsx` | Modello del Google Sheet: Config, Fonti (15 fonti iniziali), Lead, Scarti, Fonti_suggerite, Legenda |
| `01_discovery_eventi.json` | Claude legge le fonti (pagine, PDF, ricerche web) ed estrae gli eventi; il codice filtra per date, raggio e punteggio, toglie i doppioni e salva |
| `02_bozze_mail.json` | Scrive oggetto e corpo per ogni lead e genera il codice sconto |
| `03_invio_e_followup.json` | Invia da Gmail solo i lead approvati, poi un solo promemoria nello stesso thread |
| `04_risposte.json` | Riconosce le risposte e gli opt-out |

## Setup (circa 30 minuti)

1. **Foglio.** Su Google Drive: Nuovo → Caricamento file → `Hotel_Olimpia_outreach_eventi.xlsx`, poi *Apri con Fogli Google* e *File → Salva come Fogli Google*. Copia l'ID dall'URL (`docs.google.com/spreadsheets/d/`**`QUESTO`**`/edit`).
2. **Compila Config** (celle gialle): `hotel_email`, coordinate esatte dell'hotel, `hotel_info` (servizi reali: è l'unica cosa che Claude può dire dell'hotel) e `firma_email`.
3. **ID nei workflow.** In ognuno dei 4 JSON sostituisci `ID_DEL_TUO_GOOGLE_SHEET` con l'ID del foglio (trova e sostituisci), poi importali in n8n (*Workflows → Import from file*).
4. **Credenziali in n8n:**
   - **Google Sheets OAuth2** su tutti i nodi Sheets.
   - **Gmail OAuth2** sui nodi Gmail, con l'account dell'hotel da cui vuoi far partire le mail.
   - **Header Auth** per Claude: nome `x-api-key`, valore la tua API key Anthropic (console.anthropic.com). Assegnala ai nodi "Claude: …".
5. **Primo test (non attivare ancora niente):**
   - Nel tab Fonti lascia `TRUE` solo su F01 e F05.
   - Apri il workflow 01 e premi *Execute workflow*.
   - Controlla Lead, Scarti e le colonne statistiche di Fonti.
   - Esegui a mano il 02 e leggi le bozze.
   - Metti `approvato = SI` su un lead con la **tua** email in `email_contatto`, esegui il 03 e verifica la mail ricevuta. Poi rispondi e prova il 04.
6. Se tutto torna, riattiva le fonti e **attiva** i 4 workflow (toggle Active).

> **Codici sconto:** i codici tipo `OLIMPIA-ORSELL27` vanno comunicati alla reception o caricati nel booking engine, altrimenti chi prenota non li vede riconosciuti. Sono anche il modo più semplice per misurare quante prenotazioni porta ogni contatto.

## Routine settimanale (~10 minuti, lunedì)

1. **Lead → stato `da_approvare`**: rileggi, correggi oggetto/corpo se serve, metti `approvato` = SI o NO.
2. **Lead → `senza_email`**: se l'evento merita, cerca il contatto a mano, scrivilo e metti lo stato a `nuovo`.
3. **Fonti_suggerite**: le fonti buone copiale in Fonti come nuova riga.
4. **Scarti**: un'occhiata veloce. Se vedi eventi buoni scartati, abbassa `punteggio_minimo` o spiega a Claude in `istruzioni_extra_estrazione`.

## Dashboard web

I workflow 01 e 02 hanno anche un nodo **Webhook** ("Dashboard: …"), usato dal bottone *Cerca eventi ora* e da *Rigenera* della dashboard. Se non usi la dashboard, ignoralo: senza credenziale Header Auth non è raggiungibile da nessuno. Il setup della dashboard è nel suo README.

## Come migliorarla nel tempo

- **Nuova fonte** = nuova riga in Fonti, nient'altro. `tipo = url` per una pagina o PDF da leggere ogni settimana, `tipo = ricerca` per una query web. Nelle query puoi usare `{anno}`, `{anno_prossimo}`, `{mese}`, `{mese_prossimo}`, `{mese_dopo}`.
- **Spegni le fonti che non rendono**: le colonne `lead_totali`, `lead_approvati` e `risposte` si calcolano da sole. Dopo 1–2 mesi metti `FALSE` dove sono a zero e prova nuove query.
- **Affina senza toccare n8n**: `istruzioni_extra_estrazione` (es. "le gare Pulcini non portano pernottamenti", "per i concerti cerca l'agenzia di booking") e `istruzioni_extra_bozze` (es. "cita il deposito sci e la colazione dalle 6:30").
- **Prossimi passi possibili:** notifica Telegram quando ci sono bozze da approvare o risposte; un tab "Prenotazioni" per incrociare i codici usati con i lead e calcolare il ritorno di ogni fonte; fonti stagionali (trail e ciclismo da aprile).

## Costi indicativi

Un run del workflow 01 fa una chiamata a Claude per fonte, con ricerca e lettura di pagine. Con 13 fonti attive parliamo di pochi euro a settimana, ma dipende da quanto sono lunghe le pagine lette. Dopo il primo run controlla il consumo su console.anthropic.com. Puoi abbassare i costi usando un modello più piccolo in `modello_estrazione` o spegnendo fonti. Le bozze costano pochissimo.

## Regole da non togliere

- Si scrive **solo agli organizzatori** (associazioni, sci club, produzioni, segreterie), mai ai singoli partecipanti. Il prompt lo impone e scarta le email di privati.
- Ogni mail ha la riga di opt-out; chi risponde "rimuovi" passa a `opt_out` e non viene **mai** ricontattato.
- Un solo follow-up, e lo stesso indirizzo non viene ricontattato prima di `giorni_blocco_contatto` giorni.
- L'invio è sempre manuale-approvato (`approvato = SI`). Lo terrei così almeno all'inizio.

Questo non è un parere legale: per l'invio a freddo B2B in Italia il riferimento è il Codice Privacy e le linee del Garante.

## Se qualcosa non va

- **Nodo Sheets in rosso dopo l'import:** riapri il nodo e riseleziona documento e tab dalla tendina.
- **Errore 400 su "Claude: cerca eventi" che cita `anthropic-beta`:** il web fetch è uscito dalla beta. Togli quell'header dal nodo.
- **Errore 404 sul modello:** metti in Config il nome di un modello disponibile sul tuo account.
- **Una fonte va in errore:** non blocca le altre; il motivo finisce in `errore_ultimo_run` nel tab Fonti.
- **Date strane nel foglio:** i workflow scrivono testo grezzo (RAW). Se hai inserito date a mano, il codice accetta sia `2027-01-30` sia `30/01/2027`.
