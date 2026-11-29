// Simula l'esecuzione dei Code node n8n con dati finti.
const fs = require('fs');
const path = require('path');
const AsyncFn = Object.getPrototypeOf(async function () {}).constructor;
const wrap = (arr) => arr.map((json) => ({ json }));

async function run(name, input, nodes) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');
  const $ = (n) => {
    if (!(n in nodes)) throw new Error('nodo mancante: ' + n);
    const items = nodes[n];
    return { all: () => items, first: () => items[0] };
  };
  const $input = { all: () => input };
  const res = await new AsyncFn('$', '$input', src)($, $input);
  return res;
}

(async () => {
  const assert = require('assert');
  const N = {};
  const configRows = wrap([
    { chiave: 'hotel_nome', valore: 'Hotel Olimpia' },
    { chiave: 'raggio_km', valore: '50' },
    { chiave: 'punteggio_minimo', valore: '5' },
    { chiave: 'hotel_email', valore: 'info@hotelolimpia.it' },
    { chiave: 'firma_email', valore: 'Cordiali saluti\nHotel Olimpia' },
    { chiave: 'riga_optout', valore: 'Se non desidera altre comunicazioni, risponda "rimuovi".' },
    { chiave: 'testo_followup', valore: 'Riprendo la proposta per {evento} ({data}): codice {codice}, sconto {sconto}%.' },
  ]);
  N['Config'] = await run('config', configRows, N);
  assert.equal(N['Config'][0].json.raggio_km, 50);

  N['Leggi Fonti'] = wrap([
    { id: 'F01', attiva: 'TRUE', tipo: 'ricerca', valore: 'gare sci Campo Felice {anno}', categoria: 'sport' },
    { id: 'F02', attiva: 'TRUE', tipo: 'url', valore: 'https://www.ticketone.it/venue/teatro-dei-marsi-23270/' },
    { id: 'F03', attiva: 'FALSE', tipo: 'url', valore: 'https://x.it' },
  ]);
  N['Prepara richieste'] = await run('prepara_richieste', N['Leggi Fonti'], N);
  assert.equal(N['Prepara richieste'].length, 2);
  assert(!N['Prepara richieste'][0].json.richiesta.messages[0].content.includes('{anno}'));

  const y = new Date().getFullYear() + 1;
  const evs = {
    eventi: [
      { nome: '17° Orsello Cup', tipo: 'sport', data_inizio: `${y}-01-30`, data_fine: `${y}-01-31`, comune: 'Rocca di Cambio', lat: 42.236, lon: 13.488, organizzatore: 'Sci Club Orsello', email_contatto: 'info@scicluborsello.it', pernottamento_probabile: 8, partecipanti_stimati: 120 },
      { nome: 'Orsello Cup', data_inizio: `${y}-01-30`, comune: 'Rocca di Cambio', lat: 42.236, lon: 13.488, email_contatto: 'info@scicluborsello.it', pernottamento_probabile: 8 },
      { nome: 'Sagra locale', data_inizio: `${y}-02-10`, comune: 'Celano', lat: 42.08, lon: 13.54, pernottamento_probabile: 2 },
      { nome: 'Gara a Roccaraso', data_inizio: `${y}-02-10`, comune: 'Roccaraso', lat: 41.85, lon: 14.08, pernottamento_probabile: 9 },
      { nome: 'Congresso senza email', data_inizio: `${y}-03-05`, comune: 'Avezzano', lat: 42.03, lon: 13.43, pernottamento_probabile: 7, url_contatto: 'https://x.it/contatti' },
      { nome: 'Spettacolo opt-out', data_inizio: `${y}-02-09`, comune: 'Avezzano', lat: 42.03, lon: 13.43, email_contatto: 'prod@tour.it', pernottamento_probabile: 7 },
    ],
    nuove_fonti: [{ url: 'https://www.fisicls.it/calendario/', motivo: 'calendario' }, { url: 'https://www.ticketone.it/venue/teatro-dei-marsi-23270', motivo: 'dup' }],
  };
  const http = [
    { content: [{ type: 'server_tool_use' }, { type: 'text', text: 'Ecco:\n<json>' + JSON.stringify(evs) + '</json>' }] },
    { error: { message: 'timeout' } },
  ];
  N['Parse eventi'] = await run('parse_eventi', wrap(http), N);
  assert.equal(N['Parse eventi'].filter((i) => i.json._tipo === 'evento').length, 6);

  N['Leggi Lead'] = wrap([{ id: 'vecchio', stato: 'opt_out', email_contatto: 'prod@tour.it', evento: 'X', data_inizio: '2026-01-01' }]);
  N['Leggi Fonti suggerite'] = wrap([{}]);
  const cl = (await run('classifica', [], N)).map((i) => i.json);
  const by = (d) => cl.filter((i) => i._dest === d);
  console.log('LEAD', by('lead').map((l) => [l.id, l.stato, l.distanza_km]));
  console.log('SCARTI', by('scarto').map((l) => [l.evento, l.motivo]));
  console.log('SUGGERITE', by('suggerita').map((l) => l.url));
  console.log('STATS', by('stats'));
  assert.equal(by('lead').length, 2);
  assert(by('lead').some((l) => l.stato === 'senza_email'));
  assert.equal(by('suggerita').length, 1);
  assert(by('scarto').some((s) => /opt|contattato/.test(s.motivo)));
  assert(by('scarto').some((s) => /fuori raggio/.test(s.motivo)));
  assert(by('stats').find((s) => s.id === 'F02').errore_ultimo_run.includes('timeout'));

  // WF2
  const leadRows = by('lead').map(({ _dest, ...r }) => r);
  N['Da bozzare'] = await run('da_bozzare', wrap(leadRows), N);
  assert.equal(N['Da bozzare'].length, 1);
  console.log('CODICE', N['Da bozzare'][0].json.codice_sconto);
  const bozza = await run('salva_bozza', wrap([{ content: [{ type: 'text', text: '<json>{"oggetto":"Convenzione hotel per la Orsello Cup","corpo":"Gentili organizzatori, ..."}</json>' }] }]), N);
  console.log('BOZZA', bozza[0].json);
  assert.equal(bozza[0].json.stato, 'da_approvare');

  // WF3
  const lead = { ...leadRows[0], ...bozza[0].json, approvato: 'SI' };
  N['Da inviare'] = await run('da_inviare', wrap([lead]), N);
  assert.equal(N['Da inviare'].length, 1);
  const inv = await run('esito_invio', wrap([{ id: 'm1', threadId: 't1' }]), N);
  assert.equal(inv[0].json.stato, 'inviato');
  const vecchio = new Date(Date.now() - 8 * 86400000).toISOString();
  N['Da sollecitare'] = await run('da_sollecitare', wrap([{ ...lead, ...inv[0].json, data_invio: vecchio }]), N);
  assert.equal(N['Da sollecitare'].length, 1);
  console.log('FOLLOWUP', N['Da sollecitare'][0].json.testo);

  // WF4
  N['Gmail Trigger'] = wrap([
    { threadId: 't1', From: 'Sci Club <info@scicluborsello.it>', snippet: 'Grazie, giriamo la proposta agli atleti' },
    { threadId: 'altro', From: 'x@y.it', snippet: 'spam' },
  ]);
  N['Leggi Lead'] = wrap([{ ...lead, ...inv[0].json }]);
  const risp = await run('abbina_risposte', [], N);
  console.log('RISPOSTE', risp.map((r) => r.json));
  assert.equal(risp.length, 1);
  assert.equal(risp[0].json.stato, 'risposto');
  console.log('\nTUTTI I TEST PASSATI');
})().catch((e) => { console.error(e); process.exit(1); });
