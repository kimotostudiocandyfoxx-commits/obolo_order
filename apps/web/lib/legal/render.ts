/**
 * The legal texts are written as small markdown. A sentence that needs the owner's or the lawyer's decision carries [[TODO: what is needed]];
 * the page shows it as a clearly marked box ("要確認"), never as raw brackets, and `todosOf` lists them all for the one TODO document.
 */
export type Block = { kind: 'h1' | 'h2' | 'p' | 'li'; parts: Part[] };
export type Part = { text: string; todo?: false } | { text: string; todo: true };

const TODO_RE = /\[\[TODO:\s*([^\]]*?)\s*\]\]/g;
export function parseInline(s: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of s.matchAll(TODO_RE)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[1], todo: true });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
export function parseLegal(md: string): Block[] {
  return md.split('\n').map((l) => l.trimEnd()).filter(Boolean).map((l): Block => {
    if (l.startsWith('# ')) return { kind: 'h1', parts: parseInline(l.slice(2)) };
    if (l.startsWith('## ')) return { kind: 'h2', parts: parseInline(l.slice(3)) };
    if (l.startsWith('- ')) return { kind: 'li', parts: parseInline(l.slice(2)) };
    return { kind: 'p', parts: parseInline(l) };
  });
}
export function todosOf(md: string): string[] {
  return [...md.matchAll(TODO_RE)].map((m) => m[1]);
}
