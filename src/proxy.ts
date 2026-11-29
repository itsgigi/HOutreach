import { NextResponse, type NextRequest } from "next/server";

// Controllo "ottimistico": senza cookie si va al login.
// La verifica vera (firma, scadenza, email autorizzata) è in requireUser().
export function proxy(req: NextRequest) {
  if (process.env.DEMO === "1" || !process.env.SHEET_ID) return NextResponse.next();
  if (!req.cookies.get("olimpia_session")) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api/auth|_next|favicon.ico).*)"],
};
