// Abbina il risultato di Gmail al lead e prepara l'aggiornamento.
const src = $('Da inviare').all();
return $input.all().map((it, i) => {
  const l = src[i].json;
  const r = it.json ?? {};
  if (r.error || !r.id) {
    return { json: { id: l.id, stato: 'errore_invio', note: 'Invio fallito: ' + JSON.stringify(r.error ?? r).slice(0, 200) } };
  }
  return { json: { id: l.id, stato: 'inviato', data_invio: new Date().toISOString(), message_id: r.id, thread_id: r.threadId ?? '' } };
});
