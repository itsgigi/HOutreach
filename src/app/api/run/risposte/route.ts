import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { checkReplies, syncSent } from "@/lib/jobs";

export const maxDuration = 120;

export async function POST() {
  if (!(await getUser())) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  try {
    let copiate = 0, erroreInviati = "";
    try {
      copiate = await syncSent();
    } catch (e) {
      erroreInviati = (e as Error).message;
    }
    return NextResponse.json({ aggiornati: await checkReplies(), copiate, ...(erroreInviati ? { erroreInviati } : {}) });
  } catch (e) {
    return NextResponse.json({ errore: (e as Error).message }, { status: 500 });
  }
}
