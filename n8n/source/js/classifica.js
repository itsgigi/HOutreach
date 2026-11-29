// Cuore della logica: filtra, deduplica e smista gli eventi.
// Output: item con _dest = lead | scarto | suggerita | stats
const cfg = $('Config').first().json;
const items = $('Parse eventi').all().map((i) => i.json);
const leadEsistenti = $('Leggi Lead').all().map((i) => i.json).filter((l) => l.id);
const fontiEsistenti = $('Leggi Fonti').all().map((i) => i.json);
const suggEsistenti = $('Leggi Fonti suggerite').all().map((i) => i.json);

const ora = new Date();
const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate());
const limite = new Date(oggi);
limite.setMonth(limite.getMonth() + cfg.mesi_orizzonte);
const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const adesso = ora.toISOString();

// Accetta YYYY-MM-DD, DD/MM/YYYY, ISO completo, numero seriale di Sheets
const parseData = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + v * 86400000);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d) ? null : d;
};
const norm = (s) => String(s ?? '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\b(\d+\s*[°ªa]?\s*(edizione|ed\.)?|edizione|trofeo|gara|20\d\d)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/\s+/g, '-');
const kmDa = (lat, lon) => {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(lat - cfg.hotel_lat), dLon = rad(lon - cfg.hotel_lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(cfg.hotel_lat)) * Math.cos(rad(lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};
const emailOk = (e) => /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(e);
const normUrl = (u) => String(u ?? '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');

// Indici sullo storico
const idVisti = new Set(leadEsistenti.map((l) => String(l.id)));
const chiaviViste = new Set(leadEsistenti.map((l) => `${norm(l.evento)}|${isoD(parseData(l.data_inizio) ?? new Date(0))}`));
const perEmail = {};
for (const l of leadEsistenti) {
  const e = String(l.email_contatto ?? '').trim().toLowerCase();
  if (!e) continue;
  const p = perEmail[e] ?? { optout: false, ultimoInvio: null };
  if (l.stato === 'opt_out') p.optout = true;
  const di = parseData(l.data_invio);
  if (di && (!p.ultimoInvio || di > p.ultimoInvio)) p.ultimoInvio = di;
  perEmail[e] = p;
}
const urlFonti = new Set([...fontiEsistenti.map((f) => normUrl(f.valore)), ...suggEsistenti.map((s) => normUrl(s.url))]);

const out = [];
const leadPerFonte = {};

for (const ev of items.filter((x) => x._tipo === 'evento')) {
  const di = parseData(ev.data_inizio);
  const df = parseData(ev.data_fine) ?? di;
  const lat = parseFloat(ev.lat), lon = parseFloat(ev.lon);
  const dist = Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0) ? Math.round(kmDa(lat, lon)) : null;
  const punteggio = parseFloat(ev.pernottamento_probabile) || 0;
  let email = String(ev.email_contatto ?? '').trim().toLowerCase().replace(/^mailto:/, '');
  if (email && !emailOk(email)) email = '';

  const base = {
    trovato_il: adesso, fonte_id: ev.fonte_id, evento: ev.nome ?? '',
    data_inizio: di ? isoD(di) : String(ev.data_inizio ?? ''), comune: ev.comune ?? '',
    distanza_km: dist ?? '',
  };

  // Doppioni (già in Lead o già visti in questo run): nessun log, sarebbero ripetuti ogni settimana
  const chiave = di ? `${norm(ev.nome)}|${isoD(di)}` : null;
  const id = di ? `${slug(ev.nome).slice(0, 40)}_${isoD(di)}` : null;
  if (id && (idVisti.has(id) || chiaviViste.has(chiave))) continue;

  let motivo = null;
  if (!ev.nome) motivo = 'nome mancante';
  else if (!di) motivo = 'data mancante o non leggibile';
  else if (df < oggi) motivo = 'evento già passato';
  else if (di > limite) motivo = 'oltre l\'orizzonte temporale';
  else if (dist === null) motivo = 'posizione sconosciuta';
  else if (dist > cfg.raggio_km) motivo = `fuori raggio (${dist} km)`;
  else if (punteggio < cfg.punteggio_minimo) motivo = `pernottamento improbabile (${punteggio}/10)`;

  if (!motivo && email) {
    const p = perEmail[email];
    if (p?.optout) motivo = 'organizzatore ha chiesto di non essere contattato';
    else if (p?.ultimoInvio && (ora - p.ultimoInvio) / 86400000 < cfg.giorni_blocco_contatto) motivo = 'organizzatore contattato di recente';
  }

  if (motivo) {
    if (id) { idVisti.add(id); chiaviViste.add(chiave); } // evita doppioni di scarto nello stesso run
    out.push({ json: { _dest: 'scarto', ...base, motivo } });
    continue;
  }

  idVisti.add(id);
  chiaviViste.add(chiave);
  leadPerFonte[ev.fonte_id] = (leadPerFonte[ev.fonte_id] ?? 0) + 1;
  out.push({
    json: {
      _dest: 'lead',
      id,
      stato: email ? 'nuovo' : 'senza_email',
      approvato: '',
      punteggio,
      evento: ev.nome,
      tipo: ev.tipo ?? '',
      data_inizio: isoD(di),
      data_fine: df ? isoD(df) : isoD(di),
      comune: ev.comune ?? '',
      distanza_km: dist,
      organizzatore: ev.organizzatore ?? '',
      email_contatto: email,
      url_contatto: ev.url_contatto ?? '',
      url_evento: ev.url_evento ?? '',
      partecipanti_stimati: ev.partecipanti_stimati ?? '',
      motivazione: ev.motivazione ?? '',
      fonte_id: ev.fonte_id,
      trovato_il: adesso,
    },
  });
}

for (const s of items.filter((x) => x._tipo === 'fonte')) {
  const u = normUrl(s.url);
  if (!u || urlFonti.has(u)) continue;
  urlFonti.add(u);
  out.push({ json: { _dest: 'suggerita', trovato_il: adesso, da_fonte: s.fonte_id, url: s.url, motivo: s.motivo ?? '' } });
}

const meta = items.find((x) => x._tipo === 'meta')?.meta ?? {};
for (const [fid, m] of Object.entries(meta)) {
  out.push({
    json: {
      _dest: 'stats', id: fid, ultimo_run: adesso,
      eventi_ultimo_run: m.eventi, lead_ultimo_run: leadPerFonte[fid] ?? 0,
      errore_ultimo_run: m.errore ?? '',
    },
  });
}
return out;
