import json, uuid, pathlib

JS = pathlib.Path(__file__).parent / "js"
OUT = pathlib.Path(__file__).parent.parent / "workflows"
SHEET_ID = "ID_DEL_TUO_GOOGLE_SHEET"


def js(name):
    return (JS / f"{name}.js").read_text()


def node(name, typ, ver, pos, params, **extra):
    n = {"parameters": params, "id": str(uuid.uuid4()), "name": name, "type": typ,
         "typeVersion": ver, "position": pos}
    n.update(extra)
    return n


def code(name, pos, src, **extra):
    return node(name, "n8n-nodes-base.code", 2, pos, {"jsCode": src}, **extra)


def sheet_ref(tab):
    return {
        "documentId": {"__rl": True, "mode": "id", "value": SHEET_ID},
        "sheetName": {"__rl": True, "mode": "name", "value": tab},
    }


def leggi(name, tab, pos):
    p = {"operation": "read", **sheet_ref(tab), "options": {}}
    return node(name, "n8n-nodes-base.googleSheets", 4.5, pos, p,
                executeOnce=True, alwaysOutputData=True)


def scrivi(name, tab, pos, op):
    cols = {"mappingMode": "autoMapInputData", "value": {}, "matchingColumns": ["id"] if op == "update" else [],
            "schema": []}
    p = {"operation": op, **sheet_ref(tab), "columns": cols, "options": {"cellFormat": "RAW"}}
    return node(name, "n8n-nodes-base.googleSheets", 4.5, pos, p)


def claude(name, pos, beta_web=False):
    headers = [{"name": "anthropic-version", "value": "2023-06-01"}]
    if beta_web:
        headers.append({"name": "anthropic-beta", "value": "web-fetch-2025-09-10"})
    p = {
        "method": "POST",
        "url": "https://api.anthropic.com/v1/messages",
        "authentication": "genericCredentialType",
        "genericAuthType": "httpHeaderAuth",
        "sendHeaders": True,
        "headerParameters": {"parameters": headers},
        "sendBody": True,
        "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify($json.richiesta) }}",
        "options": {"batching": {"batch": {"batchSize": 1, "batchInterval": 2000}}, "timeout": 300000},
    }
    return node(name, "n8n-nodes-base.httpRequest", 4.2, pos, p,
                retryOnFail=True, maxTries=3, waitBetweenTries=5000, onError="continueRegularOutput")


def schedule(name, pos, cron):
    p = {"rule": {"interval": [{"field": "cronExpression", "expression": cron}]}}
    return node(name, "n8n-nodes-base.scheduleTrigger", 1.2, pos, p)


def filtro(dest):
    return ("return $input.all().filter((i) => i.json._dest === '%s')\n"
            "  .map((i) => { const { _dest, ...r } = i.json; return { json: r }; });\n" % dest)


def webhook(name, pos, path):
    return node(name, "n8n-nodes-base.webhook", 2, pos,
                {"httpMethod": "POST", "path": path, "authentication": "headerAuth", "responseMode": "onReceived", "options": {}},
                webhookId=str(uuid.uuid4()))


def note(text, pos, w=520, h=260):
    return node("Nota", "n8n-nodes-base.stickyNote", 1, pos, {"content": text, "width": w, "height": h})


def workflow(name, nodes, links):
    conns = {}
    for a, b in links:
        conns.setdefault(a, {"main": [[]]})["main"][0].append({"node": b, "type": "main", "index": 0})
    return {"name": name, "nodes": nodes, "connections": conns, "settings": {"executionOrder": "v1"},
            "pinData": {}, "active": False}


def chain(*names):
    return list(zip(names, names[1:]))


# ---------- 01 Discovery ----------
x = lambda i: 220 * i
wf1_nodes = [
    schedule("Ogni lunedì 7:00", [0, 0], "0 7 * * 1"),
    webhook("Dashboard: cerca ora", [0, 200], "olimpia-discovery"),
    leggi("Leggi Config", "Config", [x(1), 0]),
    code("Config", [x(2), 0], js("config")),
    leggi("Leggi Fonti", "Fonti", [x(3), 0]),
    code("Prepara richieste", [x(4), 0], js("prepara_richieste")),
    claude("Claude: cerca eventi", [x(5), 0], beta_web=True),
    code("Parse eventi", [x(6), 0], js("parse_eventi")),
    leggi("Leggi Lead", "Lead", [x(7), 0]),
    leggi("Leggi Fonti suggerite", "Fonti_suggerite", [x(8), 0]),
    code("Classifica", [x(9), 0], js("classifica")),
    code("Solo lead", [x(10), -300], filtro("lead")),
    code("Solo scarti", [x(10), -100], filtro("scarto")),
    code("Solo fonti suggerite", [x(10), 100], filtro("suggerita")),
    code("Solo statistiche", [x(10), 300], filtro("stats")),
    scrivi("Aggiungi a Lead", "Lead", [x(11), -300], "append"),
    scrivi("Aggiungi a Scarti", "Scarti", [x(11), -100], "append"),
    scrivi("Aggiungi a Fonti suggerite", "Fonti_suggerite", [x(11), 100], "append"),
    scrivi("Aggiorna statistiche Fonti", "Fonti", [x(11), 300], "update"),
    note("## 01 · Discovery eventi\nOgni lunedì legge il tab **Fonti**, chiede a Claude di leggere le pagine o fare ricerche, "
         "filtra per date/raggio/punteggio, toglie i doppioni e scrive:\n- nuovi lead in **Lead**\n- eventi scartati (con motivo) in **Scarti**\n"
         "- nuove fonti proposte in **Fonti_suggerite**\n- statistiche per fonte in **Fonti**\n\n"
         "Per migliorare: aggiungi righe in Fonti, modifica `istruzioni_extra_estrazione` in Config.", [0, -420], 600, 300),
]
wf1_links = chain("Ogni lunedì 7:00", "Leggi Config", "Config", "Leggi Fonti", "Prepara richieste",
                  "Claude: cerca eventi", "Parse eventi", "Leggi Lead", "Leggi Fonti suggerite", "Classifica")
wf1_links += [("Dashboard: cerca ora", "Leggi Config"), ("Classifica", "Solo lead"), ("Classifica", "Solo scarti"), ("Classifica", "Solo fonti suggerite"),
              ("Classifica", "Solo statistiche"), ("Solo lead", "Aggiungi a Lead"), ("Solo scarti", "Aggiungi a Scarti"),
              ("Solo fonti suggerite", "Aggiungi a Fonti suggerite"), ("Solo statistiche", "Aggiorna statistiche Fonti")]

# ---------- 02 Bozze ----------
wf2_nodes = [
    schedule("Ogni ora", [0, 0], "15 8-20 * * *"),
    webhook("Dashboard: bozze ora", [0, 200], "olimpia-bozze"),
    leggi("Leggi Config", "Config", [x(1), 0]),
    code("Config", [x(2), 0], js("config")),
    leggi("Leggi Lead", "Lead", [x(3), 0]),
    code("Da bozzare", [x(4), 0], js("da_bozzare")),
    claude("Claude: scrivi mail", [x(5), 0]),
    code("Salva bozza", [x(6), 0], js("salva_bozza")),
    scrivi("Aggiorna Lead", "Lead", [x(7), 0], "update"),
    note("## 02 · Bozze\nPer ogni lead con stato **nuovo** scrive oggetto e corpo della mail, genera il codice sconto e mette lo stato a "
         "**da_approvare**.\n\nNel foglio puoi correggere oggetto/corpo a mano, poi scrivi **SI** nella colonna `approvato`.",
         [0, -320], 520, 220),
]
wf2_links = chain("Ogni ora", "Leggi Config", "Config", "Leggi Lead", "Da bozzare", "Claude: scrivi mail",
                  "Salva bozza", "Aggiorna Lead") + [("Dashboard: bozze ora", "Leggi Config")]

# ---------- 03 Invio + follow-up ----------
gmail_opts = {"appendAttribution": False}
wf3_nodes = [
    schedule("Feriali ogni 30 min", [0, 0], "*/30 9-18 * * 1-5"),
    leggi("Leggi Config", "Config", [x(1), 0]),
    code("Config", [x(2), 0], js("config")),
    leggi("Leggi Lead", "Lead", [x(3), 0]),
    code("Da inviare", [x(4), -150], js("da_inviare")),
    node("Gmail: invia", "n8n-nodes-base.gmail", 2.1, [x(5), -150],
         {"sendTo": "={{ $json.email_contatto }}", "subject": "={{ $json.oggetto }}", "emailType": "text",
          "message": "={{ $json.corpo }}", "options": {**gmail_opts, "senderName": "={{ $('Config').first().json.hotel_nome }}"}},
         onError="continueRegularOutput"),
    code("Esito invio", [x(6), -150], js("esito_invio")),
    scrivi("Aggiorna Lead (invio)", "Lead", [x(7), -150], "update"),
    code("Da sollecitare", [x(4), 150], js("da_sollecitare")),
    node("Gmail: follow-up", "n8n-nodes-base.gmail", 2.1, [x(5), 150],
         {"operation": "reply", "messageId": "={{ $json.message_id }}", "emailType": "text",
          "message": "={{ $json.testo }}", "options": {**gmail_opts}},
         onError="continueRegularOutput"),
    code("Esito follow-up", [x(6), 150], js("esito_sollecito")),
    scrivi("Aggiorna Lead (follow-up)", "Lead", [x(7), 150], "update"),
    note("## 03 · Invio e follow-up\nInvia solo i lead con `approvato` = **SI** e stato **da_approvare** (max `max_invii_per_run` per giro). "
         "Dopo `giorni_followup` giorni senza risposta manda **un solo** promemoria nello stesso thread.",
         [0, -420], 560, 200),
]
wf3_links = chain("Feriali ogni 30 min", "Leggi Config", "Config", "Leggi Lead")
wf3_links += [("Leggi Lead", "Da inviare"), ("Leggi Lead", "Da sollecitare")]
wf3_links += chain("Da inviare", "Gmail: invia", "Esito invio", "Aggiorna Lead (invio)")
wf3_links += chain("Da sollecitare", "Gmail: follow-up", "Esito follow-up", "Aggiorna Lead (follow-up)")

# ---------- 04 Risposte ----------
wf4_nodes = [
    node("Gmail Trigger", "n8n-nodes-base.gmailTrigger", 1.2, [0, 0],
         {"pollTimes": {"item": [{"mode": "everyX", "value": 15, "unit": "minutes"}]}, "simple": True,
          "filters": {}, "options": {}}),
    leggi("Leggi Config", "Config", [x(1), 0]),
    code("Config", [x(2), 0], js("config")),
    leggi("Leggi Lead", "Lead", [x(3), 0]),
    code("Abbina risposte", [x(4), 0], js("abbina_risposte")),
    scrivi("Aggiorna Lead", "Lead", [x(5), 0], "update"),
    note("## 04 · Risposte\nOgni 15 minuti guarda le mail in arrivo: se una appartiene a un thread di un lead, lo segna **risposto** "
         "(o **opt_out** se chiede di non essere più contattato). Gli opt-out non vengono mai più ricontattati.",
         [0, -300], 520, 200),
]
wf4_links = chain("Gmail Trigger", "Leggi Config", "Config", "Leggi Lead", "Abbina risposte", "Aggiorna Lead")

OUT.mkdir(exist_ok=True)
for fname, title, n, l in [
    ("01_discovery_eventi.json", "Hotel Olimpia · 01 Discovery eventi", wf1_nodes, wf1_links),
    ("02_bozze_mail.json", "Hotel Olimpia · 02 Bozze mail", wf2_nodes, wf2_links),
    ("03_invio_e_followup.json", "Hotel Olimpia · 03 Invio e follow-up", wf3_nodes, wf3_links),
    ("04_risposte.json", "Hotel Olimpia · 04 Risposte", wf4_nodes, wf4_links),
]:
    names = {node_["name"] for node_ in n}
    for a, b in l:
        assert a in names and b in names, (fname, a, b)
    # nomi unici (le note si chiamano tutte "Nota": rinomina)
    for k, node_ in enumerate([q for q in n if q["name"] == "Nota"]):
        node_["name"] = "Nota" if k == 0 else f"Nota {k}"
    (OUT / fname).write_text(json.dumps(workflow(title, n, l), indent=2, ensure_ascii=False))
    print("ok", fname, len(n), "nodi")
