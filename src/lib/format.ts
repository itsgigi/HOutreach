export function fmtDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  return isNaN(+d) ? iso : d.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtRange(a?: string, b?: string) {
  if (!a) return "";
  return !b || a === b ? fmtDate(a) : `${fmtDate(a)} → ${fmtDate(b)}`;
}
