# Olimpia · Outreach eventi — dashboard

Interfaccia web per gestire l'automazione n8n dell'Hotel Olimpia. Usa lo **stesso Google Sheet** dei workflow come database: niente da sincronizzare, e il foglio resta comunque consultabile.

| Pagina | Cosa fai |
|---|---|
| **Da approvare** | Rileggi e correggi le bozze, poi *Approva e invia*, *Rigenera* o *Scarta*. Aggiungi a mano l'email agli eventi buoni che ne sono senza. Finché non partono, puoi annullare le approvazioni. |
| **Lead** | Pipeline completa filtrabile per stato (inviati, risposte, opt-out…) con ricerca, note e risposte ricevute. |
| **Fonti** | Accendi e spegni le fonti, le modifichi, ne aggiungi di nuove, vedi lead/approvati/risposte per fonte e approvi le fonti suggerite da Claude. |
| **Scarti** | Gli eventi esclusi e perché, raggruppati per motivo. |
| **Impostazioni** | Il tab Config come form: sconto, raggio, testi, istruzioni extra per Claude. |
| **Cerca eventi ora** | Lancia subito il workflow di discovery via webhook. |

Stack: Next.js 16 (App Router, Server Actions, Route Handlers), Tailwind 4, Google Sheets API via service account, login Google con lista di email autorizzate, API di Claude (ricerca web + lettura pagine), SMTP/IMAP per invio e risposte. Nessun database e nessun n8n: tutto gira su Vercel.

## Come lavora

| Cosa | Quando |
|---|---|
| **Ricerca eventi** | Ogni notte (cron `/api/cron/discovery`, 04:00 UTC) Claude analizza a turno le fonti attive non lette da 6+ giorni, finché c'è tempo (5 min per esecuzione sul piano Hobby). Con **Cerca eventi ora** le analizzi tutte subito, una alla volta, con l'avanzamento a schermo. |
| **Bozze** | Scritte subito dopo la ricerca per ogni nuovo lead con email; *Rigenera* e *Aggiungi email* le riscrivono al momento. |
| **Invio** | Immediato quando premi *Approva e invia*. |
| **Follow-up e risposte** | Ogni mattina (cron `/api/cron/email`, 07:00 UTC): legge la casella via IMAP, segna *risposto* / *opt_out*, manda un solo promemoria dopo `giorni_followup` giorni. *Controlla risposte* nella pagina Lead lo fa subito. |

## Variabili d'ambiente

Vedi `.env.example`. Oltre a quelle di Google:

- `ANTHROPIC_API_KEY`: chiave da console.anthropic.com.
- `SMTP_USER` / `SMTP_PASS`: casella da cui partono le mail. Con Gmail serve una **password per le app** (Account Google → Sicurezza → Verifica in due passaggi → Password per le app). Gli stessi dati servono a leggere le risposte via IMAP.
- `SMTP_HOST`, `SMTP_PORT`, `IMAP_HOST`, `IMAP_PORT`: solo se la casella **non** è Gmail/Google Workspace (default: smtp.gmail.com:465, imap.gmail.com:993).
- `CRON_SECRET`: stringa casuale (`openssl rand -base64 32`). Vercel la usa per chiamare i cron; senza, i cron rispondono 401.

## Sviluppo

```bash
npm install
DEMO=1 npm run dev   # dati finti, niente login né servizi esterni
npm test             # test della logica (filtri, doppioni, bozze, follow-up, risposte)
```

La cartella `n8n/` contiene la versione precedente basata su n8n, lasciata come alternativa: la web app non ne ha più bisogno.
