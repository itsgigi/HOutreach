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

Stack: Next.js 16 (App Router, Server Actions), Tailwind 4, Google Sheets API via service account, login Google con lista di email autorizzate. Nessun database.

## Provarla subito in locale

```bash
npm install
DEMO=1 npm run dev
```

Apri http://localhost:3000. Gira con dati finti in memoria, senza login e senza collegamenti.

## Messa online (circa 30 minuti)

### 1. Google Cloud (un progetto qualsiasi, anche quello che usi per n8n)
1. **API e servizi → Libreria:** attiva **Google Sheets API**.
2. **Accesso al foglio.** Vai su *IAM → Account di servizio → Crea*, poi *Chiavi → Aggiungi chiave → JSON*. Dal JSON ti servono `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL` e `private_key` → `GOOGLE_PRIVATE_KEY`.
3. **Condividi il Google Sheet** con l'email del service account come **Editor**.
4. **Login.** In *API e servizi → Credenziali → Crea credenziali → ID client OAuth*, tipo *Applicazione web*:
   - URI di reindirizzamento autorizzato: `https://<tuo-dominio>/api/auth/callback`
   - Copia ID e secret in `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.
   - Nella *schermata consenso OAuth* va bene "Esterno" in modalità test, aggiungendo come utenti di test le email che devono entrare.

### 2. n8n
I workflow 01 e 02 aggiornati hanno un nodo **Webhook** ("Dashboard: …").
1. Crea una credenziale **Header Auth** con nome `x-olimpia-secret` e come valore una stringa casuale. È il tuo `N8N_WEBHOOK_SECRET`.
2. Assegnala ai due nodi webhook, attiva i workflow e copia gli URL *Production* in `N8N_DISCOVERY_WEBHOOK_URL` e `N8N_BOZZE_WEBHOOK_URL`.

### 3. Vercel
1. Carica il progetto su un repo GitHub privato e importalo su Vercel.
2. In *Settings → Environment Variables* inserisci tutte le variabili di `.env.example`, **senza** `DEMO`. Per `GOOGLE_PRIVATE_KEY` incolla la chiave così com'è, con i `\n`.
3. Deploy. Imposta `APP_URL` con il dominio finale e verifica che coincida con l'URI di reindirizzamento OAuth.

Per dare accesso a qualcuno in hotel: aggiungi la sua email in `ALLOWED_EMAILS` (e tra gli utenti di test OAuth), poi rifai il deploy. Toglierla revoca l'accesso subito.

## Note

- **Sicurezza.** Ogni pagina e ogni azione verifica la sessione lato server (`requireUser`): il `proxy.ts` fa solo il redirect veloce al login. Il cookie è firmato HMAC, `httpOnly`, e dura 30 giorni.
- **Concorrenza.** Gli aggiornamenti scrivono solo le celle modificate, quindi app e workflow n8n possono lavorare sullo stesso foglio senza sovrascriversi le colonne.
- **Rigenera.** Rimette il lead in stato `nuovo` e chiama il webhook bozze: la nuova bozza arriva in circa un minuto (ricarica la pagina).
- La colonna `gestita` nel tab **Fonti_suggerite** serve alla dashboard. Se il tuo foglio è stato creato dal modello precedente, aggiungila a mano come ultima colonna.

## Struttura del repo

```
/                 dashboard Next.js (root del progetto Vercel)
n8n/workflows/    i 4 workflow da importare in n8n
n8n/Hotel_Olimpia_outreach_eventi.xlsx   modello del Google Sheet
n8n/README.md     setup e uso dell'automazione
n8n/source/       sorgenti dei Code node (js/), generatore dei workflow (build.py),
                  generatore del foglio (sheet.py) e test (test/harness.js)
```

Per modificare la logica dei workflow: modifica `n8n/source/js/*.js`, poi esegui `node n8n/source/test/harness.js` e `python3 n8n/source/build.py`, e reimporta i JSON in n8n.
