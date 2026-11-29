// Abbina le mail in arrivo ai lead tramite il thread di Gmail.
const cfg = $('Config').first().json;
const msgs = $('Gmail Trigger').all().map((i) => i.json);
const lead = $('Leggi Lead').all().map((i) => i.json).filter((l) => l.id && l.thread_id);
const perThread = Object.fromEntries(lead.map((l) => [String(l.thread_id), l]));
const mioIndirizzo = String(cfg.hotel_email ?? '').trim().toLowerCase();
const OPTOUT = /(rimuov|cancell|non (ci |mi )?(scriv|contatt)|disiscriv|unsubscribe)/i;

const out = {};
for (const m of msgs) {
  const l = perThread[String(m.threadId ?? '')];
  if (!l) continue;
  const da = String(m.From ?? m.from ?? '').toLowerCase();
  if (mioIndirizzo && da.includes(mioIndirizzo)) continue; // è un nostro messaggio
  const testo = String(m.snippet ?? m.text ?? '');
  out[l.id] = {
    id: l.id,
    stato: OPTOUT.test(testo) ? 'opt_out' : 'risposto',
    data_risposta: new Date().toISOString(),
    ultima_risposta: testo.slice(0, 300),
  };
}
return Object.values(out).map((json) => ({ json }));
