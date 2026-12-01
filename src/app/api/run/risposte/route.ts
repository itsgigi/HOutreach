import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { checkReplies, syncSent } from "@/lib/jobs";

export const maxDuration = 120;

export async function POST() {
  if (!(await getUser())) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  try {
    const copiate = await syncSent().catch((e) => { console.error("[olimpia] syncSent", e); return 0; });
    return NextResponse.json({ aggiornati: await checkReplies(), copiate });
  } catch (e) {
    return NextResponse.json({ errore: (e as Error).message }, { status: 500 });
  }
}
