// Trasforma il tab "Config" (colonne: chiave | valore) in un unico oggetto.
const cfg = {};
for (const it of $input.all()) {
  const k = String(it.json.chiave ?? '').trim();
  if (k) cfg[k] = it.json.valore ?? '';
}
const num = (k, d) => {
  const v = parseFloat(String(cfg[k] ?? '').replace(',', '.'));
  return Number.isFinite(v) ? v : d;
};
return [{
  json: {
    ...cfg,
    hotel_nome: cfg.hotel_nome || 'Hotel Olimpia',
    hotel_citta: cfg.hotel_citta || 'Avezzano',
    hotel_lat: num('hotel_lat', 42.0311),
    hotel_lon: num('hotel_lon', 13.4258),
    raggio_km: num('raggio_km', 50),
    mesi_orizzonte: num('mesi_orizzonte', 6),
    punteggio_minimo: num('punteggio_minimo', 5),
    sconto_percentuale: num('sconto_percentuale', 10),
    giorni_followup: num('giorni_followup', 7),
    giorni_blocco_contatto: num('giorni_blocco_contatto', 60),
    max_bozze_per_run: num('max_bozze_per_run', 15),
    max_invii_per_run: num('max_invii_per_run', 10),
    prefisso_codice: cfg.prefisso_codice || 'OLIMPIA',
    modello_estrazione: cfg.modello_estrazione || 'claude-sonnet-5-5',
    modello_bozze: cfg.modello_bozze || 'claude-sonnet-5-5',
  },
}];
