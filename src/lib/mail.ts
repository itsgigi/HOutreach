import "server-only";
import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import type { InboundMsg } from "./email-core";

export const hasSmtp = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

// Default per Gmail / Google Workspace; per altri provider imposta SMTP_HOST e IMAP_HOST
const host = (kind: "smtp" | "imap") =>
  kind === "smtp" ? process.env.SMTP_HOST || "smtp.gmail.com" : process.env.IMAP_HOST || "imap.gmail.com";

export async function sendMail(opts: {
  fromName: string;
  from?: string;
  to: string;
  subject: string;
  text: string;
  inReplyTo?: string;
}) {
  if (!hasSmtp()) throw new Error("Invio mail non configurato: mancano SMTP_USER e SMTP_PASS su Vercel.");
  const port = Number(process.env.SMTP_PORT ?? 465);
  const t = nodemailer.createTransport({
    host: host("smtp"),
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  const from = opts.from || process.env.SMTP_USER!;
  const info = await t.sendMail({
    from: { name: opts.fromName, address: from },
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    ...(opts.inReplyTo ? { inReplyTo: opts.inReplyTo, references: opts.inReplyTo } : {}),
  });
  return { messageId: String(info.messageId ?? "") };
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
  const client = new ImapFlow({
    host: host("imap"),
    port: Number(process.env.IMAP_PORT ?? 993),
    secure: true,
    auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! },
    logger: false,
  });
  await client.connect();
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
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }
  return out;
}
