// Un solo follow-up, dopo N giorni senza risposta, solo se l'evento non è imminente.
const cfg = $('Config').first().json;
const ora = new Date();
const parseData = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + v * 86400000);
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d) ? null : d;
};
const giorni = (a, b) => (a - b) / 86400000;
const riempi = (t, l) => String(t ?? '')
  .replaceAll('{evento}', l.evento ?? '')
  .replaceAll('{data}', l.data_inizio ?? '')
  .replaceAll('{codice}', l.codice_sconto ?? '')
  .replaceAll('{sconto}', String(cfg.sconto_percentuale))
  .replaceAll('{hotel}', cfg.hotel_nome);

return $input.all().map((i) => i.json)
  .filter((l) => {
    if (!l.id || l.stato !== 'inviato' || !l.message_id || String(l.followup_inviato ?? '').trim()) return false;
    const inv = parseData(l.data_invio), ev = parseData(l.data_inizio);
    return inv && giorni(ora, inv) >= cfg.giorni_followup && (!ev || giorni(ev, ora) >= 3);
  })
  .slice(0, cfg.max_invii_per_run)
  .map((l) => ({
    json: {
      id: l.id,
      message_id: l.message_id,
      testo: [riempi(cfg.testo_followup, l).trim(), '', String(cfg.firma_email ?? '').trim(), '', String(cfg.riga_optout ?? '').trim()]
        .join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    },
  }));
