// Legge le risposte di Claude (una per fonte, stesso ordine di "Prepara richieste")
// ed emette: un item per evento, uno per fonte suggerita, e sempre un item "meta" con le statistiche.
const prep = $('Prepara richieste').all();
const out = [];
const meta = {};

const estraiJson = (testo) => {
  const m = testo.match(/<json>([\s\S]*?)<\/json>/) || testo.match(/```json([\s\S]*?)```/);
  let s = m ? m[1] : testo;
  if (!m) {
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a >= 0 && b > a) s = s.slice(a, b + 1);
  }
  return JSON.parse(s.trim());
};

$input.all().forEach((it, i) => {
  const fid = prep[i]?.json?.fonte_id ?? `sconosciuta_${i}`;
  meta[fid] = { eventi: 0, errore: '' };
  const r = it.json ?? {};
  if (r.error || !Array.isArray(r.content)) {
    const e = r.error ?? r;
    meta[fid].errore = (typeof e === 'string' ? e : JSON.stringify(e)).slice(0, 300);
    return;
  }
  const testo = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  let dati;
  try {
    dati = estraiJson(testo);
  } catch (e) {
    meta[fid].errore = 'Risposta senza JSON valido: ' + testo.slice(0, 200);
    return;
  }
  for (const ev of Array.isArray(dati.eventi) ? dati.eventi : []) {
    out.push({ json: { _tipo: 'evento', fonte_id: fid, ...ev } });
    meta[fid].eventi++;
  }
  for (const s of Array.isArray(dati.nuove_fonti) ? dati.nuove_fonti : []) {
    if (s && s.url) out.push({ json: { _tipo: 'fonte', fonte_id: fid, url: s.url, motivo: s.motivo ?? '' } });
  }
});

out.push({ json: { _tipo: 'meta', meta } });
return out;
