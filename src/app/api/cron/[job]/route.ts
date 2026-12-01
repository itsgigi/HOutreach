import { NextResponse, type NextRequest } from "next/server";
import { discoveryRound, draftPending, checkReplies, sendFollowups, tidyUp, syncSent } from "@/lib/jobs";

export const maxDuration = 300;

/**
 * Lavori pianificati (vercel.json → crons). Vercel li chiama con
 * "Authorization: Bearer $CRON_SECRET" quando CRON_SECRET è impostato.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ job: string }> }) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ errore: "Non autorizzato" }, { status: 401 });
  }
  const { job } = await ctx.params;
  const deadline = Date.now() + 285_000;
  const log: Record<string, unknown> = { job, inizio: new Date().toISOString() };
  const step = async (nome: string, fn: () => Promise<unknown>) => {
    try {
      log[nome] = await fn();
    } catch (e) {
      log[nome] = { errore: (e as Error).message };
    }
  };

  if (job === "discovery") {
    await step("fonti", () => discoveryRound(deadline));
    await step("bozze", () => draftPending(deadline));
    await step("pulizia", () => tidyUp(deadline));
  } else if (job === "email") {
    await step("inviati", () => syncSent());
    await step("risposte", () => checkReplies());
    await step("followup", () => sendFollowups(deadline));
    await step("bozze", () => draftPending(deadline));
  } else {
    return NextResponse.json({ errore: "Job sconosciuto" }, { status: 404 });
  }
  console.log("[olimpia cron]", JSON.stringify(log));
  return NextResponse.json(log);
}
