/**
 * Bati chat history (pure): the conversations list for the rail / strip / drawer, and which one is open. Lab mock data; the real list comes from
 * the core 'bati' threads (BATI-TALK-MAKE.md 2.1) and Bluena. Never numbers for unread: a crescent mark only.
 */
export type ThreadItem =
  | { kind: 'bati' | 'me'; text: string }
  | { kind: 'result'; title: string; pic?: string }
  | { kind: 'cards'; cards: { id: string; title: string; kind: 'art' | 'song' | 'bundle'; imageUrl?: string }[] };
export type Thread = {
  id: string; title: string;
  /** local day 'YYYY-MM-DD' and the time of its last line (ms since epoch) */
  at: number;
  /** a round picture: its latest result; null = Bati's face */
  thumb: string | null;
  unread: boolean;
  items: ThreadItem[];
};

export const dayKey = (ms: number): string => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dayLabel = (ms: number, now: number): string => {
  const a = dayKey(ms), n = dayKey(now), y = dayKey(now - 86_400_000);
  if (a === n) return 'きょう';
  if (a === y) return 'きのう';
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
export type DayGroup = { key: string; label: string; threads: Thread[] };
/** newest first; threads of one day together (newest first inside) */
export function groupByDay(threads: readonly Thread[], now: number): DayGroup[] {
  const sorted = [...threads].sort((a, b) => b.at - a.at);
  const out: DayGroup[] = [];
  for (const t of sorted) {
    const k = dayKey(t.at);
    const g = out.find((x) => x.key === k);
    if (g) g.threads.push(t); else out.push({ key: k, label: dayLabel(t.at, now), threads: [t] });
  }
  return out;
}

export type RailState = { current: string; drawer: boolean; /** counts up on every switch (the brush wipe restarts) */ wipe: number; threads: Thread[] };
export type RailAction = { t: 'select'; id: string } | { t: 'new'; id: string; at: number; title?: string } | { t: 'drawer'; open: boolean };
export function railReducer(s: RailState, a: RailAction): RailState {
  if (a.t === 'drawer') return a.open === s.drawer ? s : { ...s, drawer: a.open };
  if (a.t === 'select') {
    if (!s.threads.some((x) => x.id === a.id)) return s;
    // choosing the open one only closes the drawer (no wipe)
    if (a.id === s.current) return s.drawer ? { ...s, drawer: false } : s;
    return { ...s, current: a.id, drawer: false, wipe: s.wipe + 1, threads: s.threads.map((x) => (x.id === a.id ? { ...x, unread: false } : x)) };
  }
  // a new conversation gets a distinct working title (auto-titles from the first exchange come later): おはなし 1, おはなし 2 ...
  const n = s.threads.filter((x) => /^おはなし \d+$/.test(x.title)).length + 1;
  const t: Thread = { id: a.id, title: a.title ?? `おはなし ${n}`, at: a.at, thumb: null, unread: false, items: [] };
  return { ...s, current: a.id, drawer: false, wipe: s.wipe + 1, threads: [t, ...s.threads] };
}
/** the title shown for a thread: its own, else the first line of the conversation */
export const threadTitle = (t: Thread): string => t.title || (t.items.find((i) => i.kind === 'me' || i.kind === 'bati') as { text: string } | undefined)?.text.slice(0, 12) || 'おはなし';

const D = 86_400_000;
/** 6 mock past conversations (pictures from the lab's art / jacket mocks); `now` is the clock of the mock */
export function mockThreads(now: number): Thread[] {
  const art = (n: string) => `/art/${n}.jpg`;
  return [
    { id: 't1', title: 'ゆめの海', at: now - 3 * 3600_000, thumb: art('cover-ocean'), unread: true, items: [
      { kind: 'me', text: 'うみの えを つくって' }, { kind: 'bati', text: 'いいね。ゆめみたいな うみに するね。' }, { kind: 'result', title: 'ゆめの海', pic: art('cover-ocean') }, { kind: 'bati', text: 'どうかな？ すきな ところ、おしえてね。' } ] },
    { id: 't2', title: 'ひかりのうた', at: now - 5 * 3600_000, thumb: '/planets/cast/bossg/jacket-2.webp', unread: false, items: [
      { kind: 'me', text: 'ひかりの うたの ジャケットが ほしい' }, { kind: 'bati', text: 'わかった。やさしい ひかりに するよ。' }, { kind: 'result', title: 'ひかりのうた', pic: '/planets/cast/bossg/jacket-2.webp' } ] },
    { id: 't3', title: 'ほしのまち', at: now - D - 2 * 3600_000, thumb: art('cover-city'), unread: false, items: [
      { kind: 'me', text: 'よるの まちを みたい' }, { kind: 'bati', text: 'ほしが ちかい まちに しよう。' }, { kind: 'result', title: 'ほしのまち', pic: art('cover-city') } ] },
    { id: 't4', title: 'ねむる森', at: now - D - 6 * 3600_000, thumb: art('cover-forest'), unread: false, items: [
      { kind: 'bati', text: 'きのうの つづき、する？' }, { kind: 'me', text: 'うん、もりを もっと くらく' }, { kind: 'bati', text: 'まかせて。' }, { kind: 'result', title: 'ねむる森', pic: art('cover-forest') } ] },
    { id: 't5', title: 'さくらの みち', at: now - 3 * D, thumb: art('cover-sakura'), unread: false, items: [
      { kind: 'me', text: 'さくらの えを おねがい' }, { kind: 'bati', text: 'ひらひら ちる ところを かくね。' }, { kind: 'result', title: 'さくらの みち', pic: art('cover-sakura') } ] },
    { id: 't6', title: 'はなしただけ', at: now - 5 * D, thumb: null, unread: false, items: [
      { kind: 'me', text: 'きょうは さむいね' }, { kind: 'bati', text: 'あったかく してね。' } ] },
  ];
}
