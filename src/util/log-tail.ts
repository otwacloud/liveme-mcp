// Following an app's output: each poll returns the LAST n lines, so the new ones are what comes after the longest
// overlap between the previous tail and this one. (A copy of liveme-api src/common/log-tail.ts.)
export function newLogLines(prev: string[], next: string[]): string[] {
  if (!prev.length) return next;
  for (let start = 0; start < prev.length; start++) {
    const overlap = prev.length - start;
    if (overlap > next.length) continue;
    let same = true;
    for (let i = 0; i < overlap; i++) if (prev[start + i] !== next[i]) { same = false; break; }
    if (same) return next.slice(overlap);
  }
  return next;   // no overlap: the output moved on further than one tail (or the app restarted) — all of it is new
}
