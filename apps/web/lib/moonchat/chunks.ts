/**
 * A long message floats as short lines (the chat keeps lines short): cut after 。！？… and line breaks, then pack up to `max` characters;
 * a run with no stop is cut at a comma or, last, at `max`. Joined, the chunks give the text back (whitespace at the cuts aside).
 */
export function chunkText(text: string, max = 44): string[] {
  const t = (text ?? '').replace(/\r/g, '').trim();
  if (!t) return [];
  const sentences = t.split(/(?<=[。！？!?…\n])/u).map((s) => s.replace(/\n/g, '').trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  const push = () => { if (cur) out.push(cur); cur = ''; };
  const add = (s: string) => {
    if ([...cur].length + [...s].length <= max) cur += s;
    else { push(); cur = s; }
  };
  for (const s of sentences) {
    if ([...s].length <= max) { add(s); continue; }
    // a long sentence: at commas, else by length
    for (const part of s.split(/(?<=[、，,])/u)) {
      const cs = [...part];
      if (cs.length <= max) add(part);
      else for (let i = 0; i < cs.length; i += max) add(cs.slice(i, i + max).join(''));
    }
  }
  push();
  return out;
}
