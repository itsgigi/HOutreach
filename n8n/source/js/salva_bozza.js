// Estrae oggetto e corpo, aggiunge firma e riga di opt-out, prepara l'aggiornamento del lead.
const cfg = $('Config').first().json;
const src = $('Da bozzare').all();

return $input.all().map((it, i) => {
  const l = src[i].json;
  const r = it.json ?? {};
  try {
    if (r.error || !Array.isArray(r.content)) throw new Error(JSON.stringify(r.error ?? r).slice(0, 200));
    const testo = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    const m = testo.match(/<json>([\s\S]*?)<\/json>/);
    const d = JSON.parse((m ? m[1] : testo.slice(testo.indexOf('{'), testo.lastIndexOf('}') + 1)).trim());
    const corpo = [String(d.corpo).trim(), '', String(cfg.firma_email ?? '').trim(), '', String(cfg.riga_optout ?? '').trim()]
      .join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return { json: { id: l.id, stato: 'da_approvare', codice_sconto: l.codice_sconto, oggetto: String(d.oggetto).trim(), corpo } };
  } catch (e) {
    return { json: { id: l.id, stato: 'errore_bozza', note: 'Bozza non generata: ' + String(e.message ?? e).slice(0, 200) } };
  }
});
