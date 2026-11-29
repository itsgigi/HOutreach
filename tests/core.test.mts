import assert from "node:assert";
import { buildDiscoveryRequest, classify, placeholders } from "../src/lib/discovery-core.ts";
import { buildDraftRequest, codiceSconto, dueFollowups, finalizeBody, followupText, matchReplies } from "../src/lib/email-core.ts";

const cfg = {
  hotel_nome: "Hotel Olimpia", hotel_citta: "Avezzano", hotel_lat: 42.0311, hotel_lon: 13.4258, raggio_km: 50,
  mesi_orizzonte: 6, punteggio_minimo: 5, giorni_blocco_contatto: 60, modello_estrazione: "claude-sonnet-5-5",
  sconto_percentuale: 10, prefisso_codice: "OLIMPIA", modello_bozze: "claude-sonnet-5-5", giorni_followup: 7,
  firma_email: "Cordiali saluti\nHotel Olimpia", riga_optout: 'Rispondi "rimuovi".', testo_followup: "Riprendo {evento} ({data}) codice {codice} {sconto}%",
};
const ora = new Date(2026, 10, 29, 12);
const y = 2027;

// placeholder e richiesta
assert.equal(placeholders("gara {anno_prossimo} {mese_prossimo}", ora), "gara 2027 dicembre");
const req = buildDiscoveryRequest(cfg, { id: "F01", tipo: "ricerca", valore: "sci {anno_prossimo}" }, ora);
assert.ok(JSON.stringify(req).includes("sci 2027"));
assert.equal(req.tools.length, 2);

// classificazione
const dati = {
  eventi: [
    { nome: "17° Orsello Cup", data_inizio: `${y}-01-30`, data_fine: `${y}-01-31`, comune: "Rocca di Cambio", lat: 42.236, lon: 13.488, email_contatto: "INFO@scicluborsello.it", pernottamento_probabile: 8 },
    { nome: "Orsello Cup", data_inizio: `${y}-01-30`, comune: "Rocca di Cambio", lat: 42.236, lon: 13.488, pernottamento_probabile: 8 },
    { nome: "Sagra", data_inizio: `${y}-02-10`, lat: 42.08, lon: 13.54, pernottamento_probabile: 2 },
    { nome: "Gara Roccaraso", data_inizio: `${y}-02-10`, lat: 41.85, lon: 14.08, pernottamento_probabile: 9 },
    { nome: "Congresso", data_inizio: `${y}-03-05`, lat: 42.03, lon: 13.43, pernottamento_probabile: 7 },
    { nome: "Spettacolo", data_inizio: `${y}-02-09`, lat: 42.03, lon: 13.43, email_contatto: "prod@tour.it", pernottamento_probabile: 7 },
    { nome: "Passato", data_inizio: "2026-01-01", lat: 42.03, lon: 13.43, pernottamento_probabile: 9 },
  ],
  nuove_fonti: [{ url: "https://www.fisicls.it/calendario/" }, { url: "https://x.it/gia" }],
};
const c = classify(cfg, [{ fonte_id: "F01", dati }], [{ id: "v", stato: "opt_out", email_contatto: "prod@tour.it", evento: "X", data_inizio: "2026-01-01" }], ["http://x.it/gia/"], ora);
assert.equal(c.eventiTrovati, 7);
assert.deepEqual(c.lead.map((l) => [l.stato, l.email_contatto]), [["nuovo", "info@scicluborsello.it"], ["senza_email", ""]]);
assert.equal(c.scarti.length, 4, JSON.stringify(c.scarti));
assert.ok(c.scarti.some((s) => String(s.motivo).startsWith("fuori raggio")));
assert.ok(c.scarti.some((s) => String(s.motivo).includes("non essere contattato")));
assert.equal(c.suggerite.length, 1);
// rieseguendo con i lead già salvati non deve ricreare nulla
const optout = { id: "v", stato: "opt_out", email_contatto: "prod@tour.it", evento: "X", data_inizio: "2026-01-01" };
const c2 = classify(cfg, [{ fonte_id: "F01", dati }], [optout, ...c.lead.map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, String(v)])))], [], ora);
assert.equal(c2.lead.length, 0, JSON.stringify(c2.lead.map((l) => l.id)) + " vs " + JSON.stringify(c.lead.map((l) => l.id)));

// bozze e follow-up
const lead = { ...c.lead[0], codice_sconto: "" } as Record<string, string>;
const cod = codiceSconto(cfg, lead);
assert.equal(cod, "OLIMPIA-ORSELL27");
assert.ok(JSON.stringify(buildDraftRequest(cfg, lead, cod)).includes(cod));
assert.ok(finalizeBody(cfg, "Ciao").endsWith('Rispondi "rimuovi".'));
const sent = { ...lead, stato: "inviato", message_id: "<abc@olimpia>", data_invio: new Date(2026, 10, 20).toISOString(), codice_sconto: cod };
assert.equal(dueFollowups(cfg, [sent], (v) => (v ? new Date(String(v)) : null), ora).length, 1);
assert.ok(followupText(cfg, sent).includes(cod));

// risposte
const r = matchReplies(
  [
    { from: "Sci Club <info@scicluborsello.it>", inReplyTo: "<ABC@olimpia>", date: new Date(2026, 10, 25), text: "Grazie, giriamo la proposta" },
    { from: "altro <a@b.it>", date: new Date(2026, 10, 25), text: "spam" },
    { from: "hotel <info@hotelolimpia.it>", inReplyTo: "<abc@olimpia>", text: "nostro" },
  ],
  [sent], "info@hotelolimpia.it",
);
assert.deepEqual(r.map((x) => x.stato), ["risposto"]);
const o = matchReplies([{ from: "info@scicluborsello.it", date: new Date(2026, 10, 25), text: "Per favore rimuovete il nostro indirizzo" }], [sent], "");
assert.equal(o[0].stato, "opt_out");
console.log("TUTTI I TEST PASSATI");
