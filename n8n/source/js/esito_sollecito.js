const src = $('Da sollecitare').all();
return $input.all().map((it, i) => {
  const l = src[i].json;
  const r = it.json ?? {};
  return r.error || !r.id
    ? { json: { id: l.id, note: 'Follow-up fallito: ' + JSON.stringify(r.error ?? r).slice(0, 200) } }
    : { json: { id: l.id, followup_inviato: new Date().toISOString() } };
});
