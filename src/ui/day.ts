/** Local date as YYYY-MM-DD (moved here from the check-in screen in 1.10.0-alpha.36, so that screen loads on first use). */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
