// Per ogni fonte attiva costruisce la richiesta all'API di Claude.
// Claude legge la pagina (web_fetch) o fa ricerche (web_search) ed estrae gli eventi in JSON.
const cfg = $('Config').first().json;
const oggi = new Date();
const fine = new Date(oggi);
fine.setMonth(fine.getMonth() + cfg.mesi_orizzonte);
const iso = (d) => d.toISOString().slice(0, 10);
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio',
  'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

// Segnaposto utilizzabili nelle query del tab Fonti
const sost = (s) => String(s ?? '')
  .replaceAll('{anno}', String(oggi.getFullYear()))
  .replaceAll('{anno_prossimo}', String(oggi.getFullYear() + 1))
  .replaceAll('{mese}', MESI[oggi.getMonth()])
  .replaceAll('{mese_prossimo}', MESI[(oggi.getMonth() + 1) % 12])
  .replaceAll('{mese_dopo}', MESI[(oggi.getMonth() + 2) % 12]);

const attiva = (v) => v === true ||
  ['true', 'vero', 'si', 'sì', '1', 'x', 'yes'].includes(String(v ?? '').trim().toLowerCase());

const sistema = `Sei un assistente commerciale dell'${cfg.hotel_nome} di ${cfg.hotel_citta} (Abruzzo).
Il tuo compito: trovare eventi che porteranno persone da fuori zona e che quindi avranno bisogno di dormire vicino a ${cfg.hotel_citta}, e il contatto dell'ORGANIZZATORE (associazione, società sportiva, sci club, produzione dello spettacolo, segreteria del congresso, ente, azienda).

Oggi è ${iso(oggi)}. Considera solo eventi tra ${iso(oggi)} e ${iso(fine)}, entro circa ${cfg.raggio_km} km da ${cfg.hotel_citta}.

Regole:
- Non inventare nulla. Se un dato non c'è, lascia "" o null.
- Email: solo indirizzi pubblicati dall'organizzatore per l'evento o per l'organizzazione. Mai email di partecipanti o privati non legati all'organizzazione. Se l'email non c'è ma c'è una pagina contatti, mettila in url_contatto.
- Date in formato YYYY-MM-DD. Se è un evento ricorrente (es. stagione teatrale), crea un elemento per ogni data rilevante.
- lat/lon: coordinate approssimative del comune o della località dell'evento.
- pernottamento_probabile (0-10): alto per eventi su più giorni, gare con atleti/squadre da altre regioni, troupe e tecnici di spettacoli in tournée, congressi con relatori da fuori, raduni, fiere con espositori; basso per sagre, feste patronali, eventi con pubblico solo locale.
- partecipanti_stimati: numero di persone che potrebbero dormire fuori (atleti+staff, troupe, relatori, espositori), non il pubblico.
- In nuove_fonti segnala URL di calendari/elenchi ricorrenti che hai incontrato e che varrebbe la pena monitorare ogni settimana (massimo 3).
${cfg.istruzioni_extra_estrazione ? `\nIstruzioni aggiuntive:\n${cfg.istruzioni_extra_estrazione}\n` : ''}
Alla fine rispondi SOLO con un blocco <json>...</json> in questo formato:
<json>{"eventi":[{"nome":"","tipo":"sport|spettacolo|congresso|fiera|raduno|formazione|altro","data_inizio":"YYYY-MM-DD","data_fine":"YYYY-MM-DD","comune":"","lat":0,"lon":0,"organizzatore":"","email_contatto":"","url_contatto":"","url_evento":"","partecipanti_stimati":null,"pernottamento_probabile":0,"motivazione":"una frase"}],"nuove_fonti":[{"url":"","motivo":""}]}</json>
Se non trovi nulla: <json>{"eventi":[],"nuove_fonti":[]}</json>`;

const fonti = $input.all().map((i) => i.json).filter((f) => f.id && attiva(f.attiva));

return fonti.map((f) => {
  const tipo = String(f.tipo ?? '').trim().toLowerCase();
  const valore = sost(f.valore);
  const compito = tipo === 'ricerca'
    ? `Fai ricerche web partendo da questa query (puoi riformularla e fare più ricerche): "${valore}". Apri le pagine più promettenti, anche PDF di regolamenti o programmi, per trovare date e contatti degli organizzatori.`
    : `Apri e leggi questa pagina: ${valore}\nSe contiene link a dettagli, regolamenti o PDF di eventi pertinenti, aprine al massimo 3 per trovare date e contatti.`;
  return {
    json: {
      fonte_id: String(f.id),
      fonte_valore: valore,
      richiesta: {
        model: cfg.modello_estrazione,
        max_tokens: 8000,
        system: sistema,
        tools: [
          { type: 'web_search_20250305', name: 'web_search', max_uses: 5 },
          { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 6, max_content_tokens: 30000 },
        ],
        messages: [{
          role: 'user',
          content: `${compito}\n\nCategoria fonte: ${f.categoria || '-'}\nNote: ${f.note || '-'}`,
        }],
      },
    },
  };
});
