// Prende i lead "nuovi" e prepara la richiesta per scrivere la mail.
const cfg = $('Config').first().json;
const lead = $input.all().map((i) => i.json)
  .filter((l) => l.id && l.stato === 'nuovo' && l.email_contatto)
  .slice(0, cfg.max_bozze_per_run);

const codice = (l) => {
  const pezzo = String(l.evento ?? '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(\d+\S*|TROFEO|GARA|EDIZIONE|DI|DEL|DELLA|DEI|IL|LA|LE|E)\b/g, ' ')
    .replace(/[^A-Z]/g, '').slice(0, 6);
  const anno = String(l.data_inizio ?? '').slice(2, 4);
  return `${cfg.prefisso_codice}-${pezzo || 'EVENTO'}${anno}`;
};

const sistema = `Scrivi email commerciali brevi e cortesi per conto dell'${cfg.hotel_nome} di ${cfg.hotel_citta}.
Destinatario: l'organizzatore di un evento (non i partecipanti). Obiettivo: proporre una convenzione per partecipanti, atleti, staff, tecnici o relatori dell'evento.

Informazioni sull'hotel (usa SOLO queste, non inventare servizi, prezzi o distanze in minuti):
${cfg.hotel_info || '-'}

Regole:
- Italiano, tono professionale e caldo, dare del Lei o del voi a seconda del contesto (associazione/società: "voi").
- Massimo 130 parole nel corpo.
- Cita l'evento per nome e le date, e la distanza in km dall'hotel se fornita.
- Offri il ${cfg.sconto_percentuale}% di sconto con il codice indicato, valido per le notti dell'evento, e la disponibilità a preparare un preventivo per gruppi.
- Chiedi di girare la proposta a partecipanti/staff o di inserirla tra gli alloggi consigliati.
- Niente firma, niente saluti finali con nome: li aggiungo io. Niente oggetto nel corpo.
- Oggetto breve, specifico, senza punti esclamativi.
${cfg.istruzioni_extra_bozze ? `\nIstruzioni aggiuntive:\n${cfg.istruzioni_extra_bozze}\n` : ''}
Rispondi SOLO con <json>{"oggetto":"","corpo":""}</json>`;

return lead.map((l) => {
  const cod = codice(l);
  const dati = [
    `Evento: ${l.evento}`,
    `Tipo: ${l.tipo || '-'}`,
    `Date: ${l.data_inizio}${l.data_fine && l.data_fine !== l.data_inizio ? ' - ' + l.data_fine : ''}`,
    `Luogo: ${l.comune || '-'} (${l.distanza_km !== '' ? l.distanza_km + ' km dall\'hotel' : 'distanza non nota'})`,
    `Organizzatore: ${l.organizzatore || '-'}`,
    `Persone che potrebbero dormire fuori (stima): ${l.partecipanti_stimati || 'non nota'}`,
    `Perché è rilevante: ${l.motivazione || '-'}`,
    `Codice sconto: ${cod}`,
  ].join('\n');
  return {
    json: {
      id: l.id,
      codice_sconto: cod,
      richiesta: {
        model: cfg.modello_bozze,
        max_tokens: 1500,
        system: sistema,
        messages: [{ role: 'user', content: dati }],
      },
    },
  };
});
