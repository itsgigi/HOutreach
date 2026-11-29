// Lead approvati (approvato = SI) con bozza pronta: da inviare.
const cfg = $('Config').first().json;
const si = (v) => ['si', 'sì', 'yes', 'x', 'true', 'ok'].includes(String(v ?? '').trim().toLowerCase());
return $input.all().map((i) => i.json)
  .filter((l) => l.id && l.stato === 'da_approvare' && si(l.approvato) && l.email_contatto && l.oggetto && l.corpo)
  .slice(0, cfg.max_invii_per_run)
  .map((l) => ({ json: { id: l.id, email_contatto: l.email_contatto, oggetto: l.oggetto, corpo: l.corpo } }));
