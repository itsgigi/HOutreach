from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter

wb = Workbook()
HEAD = PatternFill("solid", fgColor="1F3A5F")
HFONT = Font(bold=True, color="FFFFFF")
TODO = PatternFill("solid", fgColor="FFF2CC")


def tab(title, headers, widths=None, first=False):
    ws = wb.active if first else wb.create_sheet()
    ws.title = title
    ws.append(headers)
    for i, h in enumerate(headers, 1):
        c = ws.cell(row=1, column=i)
        c.fill, c.font = HEAD, HFONT
        ws.column_dimensions[get_column_letter(i)].width = (widths or {}).get(h, max(12, len(h) + 2))
    ws.freeze_panes = "A2"
    return ws


# ---- Config ----
cfg = tab("Config", ["chiave", "valore", "descrizione"], {"chiave": 28, "valore": 60, "descrizione": 60}, first=True)
rows = [
    ("hotel_nome", "Hotel Olimpia", "Nome usato nelle mail", False),
    ("hotel_citta", "Avezzano", "", False),
    ("hotel_email", "DA_COMPILARE@...", "Indirizzo Gmail da cui partono le mail (serve per riconoscere le risposte)", True),
    ("hotel_lat", "42.0311", "Latitudine dell'hotel (ora: centro di Avezzano, metti quella esatta)", True),
    ("hotel_lon", "13.4258", "Longitudine dell'hotel", True),
    ("hotel_info", "DA COMPILARE: indirizzo, numero camere, servizi (parcheggio, ristorante, sala riunioni, deposito sci...), telefono, sito, link prenotazione",
     "Unica fonte di verità per le mail: Claude non inventa nulla oltre a questo", True),
    ("firma_email", "Cordiali saluti\nDA COMPILARE Nome Cognome\nHotel Olimpia · Avezzano\nTel. ... · www....", "Aggiunta in fondo a ogni mail", True),
    ("riga_optout", "Se preferisce non ricevere altre proposte da noi, basta rispondere \"rimuovi\" e non la contatteremo più.", "Obbligatoria: tienila", False),
    ("testo_followup", "Buongiorno, riprendo la mia mail di qualche giorno fa sulla convenzione per {evento} del {data}: lo sconto del {sconto}% con codice {codice} è ancora valido e siamo disponibili per un preventivo di gruppo.",
     "Segnaposto: {evento} {data} {codice} {sconto} {hotel}", False),
    ("sconto_percentuale", "10", "", False),
    ("prefisso_codice", "OLIMPIA", "I codici sono tipo OLIMPIA-ORSELL27: comunicali alla reception / booking engine", False),
    ("raggio_km", "50", "Distanza massima in linea d'aria", False),
    ("mesi_orizzonte", "6", "Quanto avanti cercare", False),
    ("punteggio_minimo", "5", "Soglia 0-10 di probabilità di pernottamento", False),
    ("giorni_followup", "7", "Dopo quanti giorni senza risposta mandare il promemoria (uno solo)", False),
    ("giorni_blocco_contatto", "60", "Non ricontattare lo stesso indirizzo prima di N giorni", False),
    ("max_bozze_per_run", "15", "", False),
    ("max_invii_per_run", "10", "Limite di sicurezza per ogni giro di invio", False),
    ("modello_estrazione", "claude-sonnet-5-5", "Modello per leggere fonti ed estrarre eventi", False),
    ("modello_bozze", "claude-sonnet-5-5", "Modello per scrivere le mail", False),
    ("istruzioni_extra_estrazione", "", "Qui affini la ricerca senza toccare n8n (es. 'ignora le gare Pulcini')", False),
    ("istruzioni_extra_bozze", "", "Qui affini lo stile delle mail (es. 'cita il deposito sci')", False),
]
for k, v, d, todo in rows:
    cfg.append([k, v, d])
    if todo:
        cfg.cell(row=cfg.max_row, column=2).fill = TODO
for r in cfg.iter_rows(min_row=2):
    for c in r:
        c.alignment = Alignment(wrap_text=True, vertical="top")
        c.number_format = "@"

# ---- Lead ----
lead_cols = ["id", "stato", "approvato", "punteggio", "evento", "tipo", "data_inizio", "data_fine", "comune",
             "distanza_km", "organizzatore", "email_contatto", "url_contatto", "url_evento", "partecipanti_stimati",
             "motivazione", "fonte_id", "trovato_il", "codice_sconto", "oggetto", "corpo", "data_invio",
             "message_id", "thread_id", "followup_inviato", "data_risposta", "ultima_risposta", "note"]
L = {c: get_column_letter(i + 1) for i, c in enumerate(lead_cols)}
lead = tab("Lead", lead_cols, {"id": 30, "evento": 32, "organizzatore": 24, "email_contatto": 28, "motivazione": 36,
                               "oggetto": 36, "corpo": 60, "ultima_risposta": 36})
dv = DataValidation(type="list", formula1='"SI,NO"', allow_blank=True)
lead.add_data_validation(dv)
dv.add(f"{L['approvato']}2:{L['approvato']}2000")
for col in range(1, len(lead_cols) + 1):
    for row in range(2, 400):
        lead.cell(row=row, column=col).number_format = "@"

# ---- Fonti ----
fonti_cols = ["id", "attiva", "tipo", "valore", "categoria", "note", "ultimo_run", "eventi_ultimo_run",
              "lead_ultimo_run", "errore_ultimo_run", "lead_totali", "lead_approvati", "risposte"]
fonti = tab("Fonti", fonti_cols, {"valore": 60, "note": 44, "errore_ultimo_run": 30})
seed = [
    ("F01", "TRUE", "ricerca", "regolamento gara sci Campo Felice {anno_prossimo}", "sport neve",
     "Sci club FISI Lazio-Sardegna: i regolamenti PDF hanno email organizzatore e spesso elencano hotel convenzionati"),
    ("F02", "TRUE", "ricerca", "regolamento gara sci Ovindoli Monte Magnola {anno_prossimo}", "sport neve", "Come F01"),
    ("F03", "TRUE", "ricerca", "FISI Lazio Sardegna calendario gare sci alpino stagione {anno}-{anno_prossimo}", "sport neve",
     "Calendario stagionale: utile per scoprire le gare prima dei regolamenti"),
    ("F04", "TRUE", "ricerca", "Criterium Interappenninico sci {anno_prossimo} Campo Felice Ovindoli", "sport neve",
     "Gara di più giorni con squadre da varie regioni"),
    ("F05", "TRUE", "url", "https://www.ticketone.it/venue/teatro-dei-marsi-23270/", "spettacolo",
     "Contattare la produzione/agenzia della tournée (troupe e tecnici), non il pubblico"),
    ("F06", "TRUE", "url", "https://www.ticketone.it/en/cityd/avezzano-1323/", "spettacolo", "Tutti gli spettacoli in vendita ad Avezzano"),
    ("F07", "TRUE", "ricerca", "congresso Avezzano {mese_prossimo} {anno}", "congresso",
     "Congressi medici/professionali: contatto = segreteria organizzativa"),
    ("F08", "TRUE", "ricerca", "convegno nazionale Marsica Avezzano Celano {anno_prossimo}", "congresso", ""),
    ("F09", "TRUE", "ricerca", "torneo nazionale giovanile Avezzano {anno_prossimo}", "sport", "Pallavolo, basket, calcio, danza: squadre da fuori"),
    ("F10", "TRUE", "ricerca", "campionato italiano {anno_prossimo} Abruzzo L'Aquila Avezzano Ovindoli", "sport", ""),
    ("F11", "TRUE", "ricerca", "raduno auto moto Ovindoli Marsica {anno_prossimo}", "raduno", ""),
    ("F12", "TRUE", "ricerca", "Telespazio Fucino Space Centre evento conferenza {anno_prossimo}", "business", ""),
    ("F13", "TRUE", "url", "https://gotrail.run/calendario-trail/italia/abruzzo/laquila", "sport outdoor", "Più utile da primavera"),
    ("F14", "FALSE", "url", "https://iltaccodibacco.it/celano/pdf/", "generico",
     "Molti eventi per pubblico locale: attivala solo se gli Scarti mostrano qualcosa di utile"),
    ("F15", "FALSE", "url", "https://www.eventiesagre.it/cerca/cat/sez/mesi/Abruzzo/AQ/cit/rilib", "generico", "Soprattutto sagre: tenuta spenta"),
]
for r in seed:
    n = fonti.max_row + 1
    fonti.append(list(r) + ["", "", "", "",
                            f'=COUNTIF(Lead!{L["fonte_id"]}:{L["fonte_id"]},A{n})',
                            f'=COUNTIFS(Lead!{L["fonte_id"]}:{L["fonte_id"]},A{n},Lead!{L["approvato"]}:{L["approvato"]},"SI")',
                            f'=COUNTIFS(Lead!{L["fonte_id"]}:{L["fonte_id"]},A{n},Lead!{L["stato"]}:{L["stato"]},"risposto")'])
dv2 = DataValidation(type="list", formula1='"TRUE,FALSE"', allow_blank=False)
dv3 = DataValidation(type="list", formula1='"url,ricerca"', allow_blank=False)
fonti.add_data_validation(dv2)
fonti.add_data_validation(dv3)
dv2.add("B2:B500")
dv3.add("C2:C500")

tab("Scarti", ["trovato_il", "fonte_id", "evento", "data_inizio", "comune", "distanza_km", "motivo"], {"evento": 36, "motivo": 40})
tab("Fonti_suggerite", ["trovato_il", "da_fonte", "url", "motivo", "gestita"], {"url": 60, "motivo": 50})

leg = tab("Legenda", ["stato", "significato", "chi agisce"], {"stato": 16, "significato": 70, "chi agisce": 30})
for r in [
    ("nuovo", "Lead trovato con email, in attesa della bozza", "Workflow 02 (automatico)"),
    ("senza_email", "Evento buono ma senza email: cerca il contatto a mano, scrivilo in email_contatto e cambia stato in 'nuovo'", "Tu"),
    ("da_approvare", "Bozza pronta: rileggi/modifica oggetto e corpo, poi metti approvato = SI", "Tu"),
    ("inviato", "Mail partita; follow-up automatico dopo giorni_followup", "Workflow 03"),
    ("risposto", "L'organizzatore ha risposto: continua tu da Gmail", "Tu"),
    ("opt_out", "Ha chiesto di non essere contattato: non verrà mai ricontattato", "-"),
    ("scartato", "Usalo tu per lead che non ti convincono (approvato = NO funziona uguale)", "Tu"),
    ("errore_bozza / errore_invio", "Qualcosa è andato storto, dettagli in 'note'. Rimetti lo stato precedente per riprovare", "Tu"),
]:
    leg.append(r)

import pathlib
wb.save(pathlib.Path(__file__).parent.parent / "Hotel_Olimpia_outreach_eventi.xlsx")
print("ok", L["fonte_id"], L["approvato"], L["stato"])
