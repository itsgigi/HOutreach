import "server-only";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import { randomUUID } from "node:crypto";
import { ImapFlow } from "imapflow";
import type { InboundMsg } from "./email-core";

export const hasSmtp = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

// Default per Gmail / Google Workspace; per altri provider imposta SMTP_HOST e IMAP_HOST
const host = (kind: "smtp" | "imap") =>
  kind === "smtp" ? process.env.SMTP_HOST || "smtp.gmail.com" : process.env.IMAP_HOST || "imap.gmail.com";

type Outgoing = {
  fromName: string;
  from?: string;
  to: string;
  subject: string;
  text: string;
  inReplyTo?: string;
};

const fromAddr = (o: Outgoing) => o.from || process.env.SMTP_USER!;
const mailOptions = (o: Outgoing, messageId: string, date?: Date) => ({
  from: { name: o.fromName, address: fromAddr(o) },
  to: o.to,
  subject: o.subject,
  text: o.text,
  messageId,
  ...(date ? { date } : {}),
  ...(o.inReplyTo ? { inReplyTo: o.inReplyTo, references: o.inReplyTo } : {}),
});

/** Il messaggio in formato grezzo (RFC 822), identico a quello spedito: serve per salvarlo in "Inviati". */
export async function rawMessage(o: Outgoing, messageId: string, date?: Date): Promise<Buffer> {
  return new MailComposer(mailOptions(o, messageId, date)).compile().build();
}

export async function sendMail(opts: Outgoing) {
  if (!hasSmtp()) throw new Error("Invio mail non configurato: mancano SMTP_USER e SMTP_PASS su Vercel.");
  const port = Number(process.env.SMTP_PORT ?? 465);
  const t = nodemailer.createTransport({
    host: host("smtp"),
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  const dominio = fromAddr(opts).split("@")[1] || "localhost";
  const messageId = `<${randomUUID()}@${dominio}>`;
  const date = new Date();
  await t.sendMail(mailOptions(opts, messageId, date));
  // Copia nella cartella "Inviati" della casella (l'invio SMTP non la salva da solo). Se fallisce, l'invio resta valido.
  let salvataInInviati = false;
  try {
    await appendToSent([await rawMessage(opts, messageId, date)], date);
    salvataInInviati = true;
  } catch (e) {
    console.error("[olimpia] copia in Inviati non riuscita", (e as Error).message);
  }
  return { messageId, salvataInInviati };
}

/** Messaggio leggibile per gli errori IMAP (imapflow mette i dettagli in responseText). */
export function imapErr(e: unknown) {
  const x = e as { message?: string; responseText?: string; serverResponseCode?: string; authenticationFailed?: boolean };
  if (x?.authenticationFailed)
    return `IMAP: accesso rifiutato da ${host("imap")}${x.responseText ? ` (risposta del server: ${x.responseText})` : ""}`;
  return ["IMAP", x?.message, x?.serverResponseCode, x?.responseText].filter(Boolean).join(": ");
}

const METODI = ["AUTH=PLAIN", "LOGIN", "AUTH=LOGIN"];
let metodoOk: string | undefined;

function imapClient(loginMethod?: string) {
  return new ImapFlow({
    host: host("imap"),
    port: Number(process.env.IMAP_PORT ?? 993),
    secure: true,
    auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS!, ...(loginMethod ? { loginMethod } : {}) },
    logger: false,
  });
}

/** Connessione IMAP: prova i metodi di login finché uno funziona (alcuni server ne rifiutano qualcuno). */
async function connectImap() {
  const ordine = metodoOk ? [metodoOk, ...METODI.filter((m) => m !== metodoOk)] : METODI;
  let ultimo: unknown;
  for (const m of ordine) {
    const c = imapClient(m);
    try {
      await c.connect();
      metodoOk = m;
      return c;
    } catch (e) {
      ultimo = e;
      if (!(e as { authenticationFailed?: boolean }).authenticationFailed) break; // errore di rete: inutile riprovare
    }
  }
  throw new Error(imapErr(ultimo));
}

/** Diagnosi senza segreti: quale metodo di login funziona e cosa risponde il server. */
export async function diagnoseImap() {
  const out: Record<string, string> = { host: host("imap"), port: String(process.env.IMAP_PORT ?? 993), utente: process.env.SMTP_USER ?? "" };
  // stessa password sull'SMTP: se qui funziona e su IMAP no, il problema è lato casella, non la password
  try {
    const port = Number(process.env.SMTP_PORT ?? 465);
    await nodemailer.createTransport({ host: host("smtp"), port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }).verify();
    out.smtp = `OK (${host("smtp")})`;
  } catch (e) {
    out.smtp = `${host("smtp")}: ${(e as Error).message}`.slice(0, 300);
  }
  out.lunghezza_password = String((process.env.SMTP_PASS ?? "").length);
  out.spazi_ai_bordi = String((process.env.SMTP_PASS ?? "") !== (process.env.SMTP_PASS ?? "").trim());
  for (const m of METODI) {
    const c = imapClient(m);
    try {
      await c.connect();
      out[m] = "OK";
      out.capability = [...(c.capabilities?.keys?.() ?? [])].join(" ").slice(0, 300);
      await c.logout().catch(() => {});
    } catch (e) {
      const x = e as { message?: string; responseText?: string; code?: string };
      out[m] = [x.code, x.message, x.responseText].filter(Boolean).join(" · ").slice(0, 300);
    }
  }
  return out;
}

/** Salva uno o più messaggi grezzi nella cartella Inviati (riconosciuta da IMAP o per nome). */
export async function appendToSent(raws: Buffer[], date?: Date | Date[]) {
  if (!raws.length) return;
  const client = await connectImap();
  try {
    const cartelle = await client.list();
    const sent =
      cartelle.find((c) => c.specialUse === "\\Sent") ??
      cartelle.find((c) => /^(inbox[./])?(sent|inviat[ie]|posta inviata|sent items|sent messages)$/i.test(c.path));
    if (!sent) throw new Error("Cartella Inviati non trovata");
    for (let i = 0; i < raws.length; i++) {
      const d = Array.isArray(date) ? date[i] : date;
      await client.append(sent.path, raws[i], ["\\Seen"], d);
    }
  } catch (e) {
    throw new Error(imapErr(e));
  } finally {
    await client.logout().catch(() => {});
  }
}

function bodyPreview(source?: Buffer) {
  if (!source) return "";
  const raw = source.toString("utf8");
  const i = raw.search(/\r?\n\r?\n/);
  let body = i >= 0 ? raw.slice(i) : raw;
  // togli eventuali header MIME interni e decodifica quoted-printable in modo semplice
  body = body.replace(/^--.*$/gm, "").replace(/^Content-[\w-]+:.*$/gim, "")
    .replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/<[^>]+>/g, " ");
  const righe = body.split(/\r?\n/).filter((r) => !r.trim().startsWith(">"));
  const stop = righe.findIndex((r) => /^(Il|On) .+(scritto|wrote):?\s*$/i.test(r.trim()));
  return (stop > 0 ? righe.slice(0, stop) : righe).join(" ");
}

/** Legge le mail arrivate in INBOX dalla data indicata. */
export async function fetchInbound(since: Date): Promise<InboundMsg[]> {
  if (!hasSmtp()) throw new Error("Lettura risposte non configurata: mancano SMTP_USER e SMTP_PASS su Vercel.");
  const client = await connectImap();
  try {
  } catch (e) {
    throw new Error(imapErr(e));
  }
  const out: InboundMsg[] = [];
  const lock = await client.getMailboxLock("INBOX");
  try {
    const uids = await client.search({ since }, { uid: true });
    if (uids && uids.length) {
      for await (const m of client.fetch(uids.slice(-300), { envelope: true, headers: ["references"], source: { maxLength: 12000 } }, { uid: true })) {
        const refs = m.headers?.toString("utf8").replace(/^references:\s*/i, "").replace(/\r?\n\s+/g, " ").trim();
        out.push({
          from: (m.envelope?.from ?? []).map((a) => `${a.name ?? ""} <${a.address ?? ""}>`).join(", "),
          inReplyTo: m.envelope?.inReplyTo,
          references: refs,
          date: m.envelope?.date ? new Date(m.envelope.date) : undefined,
          text: bodyPreview(m.source),
        });
      }
    }
  } catch (e) {
    throw new Error(imapErr(e));
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }
  return out;
}
