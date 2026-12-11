import { CAST_NAME_ALIASES, nameKey, PLACE_OF, PLANET_JA, type AssistPersonIn, type AssistPlanet, type QuickIntent as AssistQuick } from '@obolo/shared';
import type { QuickIntent } from '@/lib/voice/batiQuickLines';

/**
 * The planets' {bati} button, the parts without a screen (tested): what to say while listening, the names a heard
 * phrase may mean, the chips the keyboard bar offers, the recent requests, and which quick line plays first.
 */

/** the mic's tips — never the app's fault, never the member's (client 2026-12-07) */
export const MIC_TIPS = {
  // client 2026-12-10: the mic is tap to start / tap again (or a quiet) to send — like every mic in the app
  first: 'タップして話してね。話しおわったら、もう一度タップ（だまっても送るよ）',
  quiet: 'もう少しマイクに近づけて、ゆっくり話してね',
  noisy: 'まわりが少しにぎやかみたい',
} as const;
export type MicTip = keyof typeof MIC_TIPS;

/**
 * what the take sounds like so far: `quiet` (a voice too far from the mic: some sound but low, after a short warm-up),
 * `noisy` (loud all along with no words coming), else null
 */
export function levelTip(s: { ms: number; peak: number; loudMs: number; words: boolean }): Exclude<MicTip, 'first'> | null {
  if (!s.words && s.loudMs > 2500) return 'noisy';
  if (s.ms > 1800 && !s.words && s.peak > 0.004 && s.peak < 0.05) return 'quiet';
  return null;
}

/** the silence after the last words that sends by itself (a ring fills meanwhile) */
export const AUTO_SEND_MS = 1200;

/** the drag of a held mic: up past LOCK_PX locks it on (hands free), left past CANCEL_PX throws the take away */
export const LOCK_PX = 70;
export const CANCEL_PX = 90;
export function dragOf(dx: number, dy: number): 'lock' | 'cancel' | null {
  if (dx < -CANCEL_PX && Math.abs(dx) > Math.abs(dy)) return 'cancel';
  if (dy < -LOCK_PX && Math.abs(dy) > Math.abs(dx)) return 'lock';
  return null;
}

/** a heard phrase that sounds like someone's name but is not written as it: 「MIKIE⭐︎DRILL のこと？」 */
export function nameHints(text: string, people: readonly AssistPersonIn[]): { person: AssistPersonIn; heard: string }[] {
  const t = nameKey(text);
  const out: { person: AssistPersonIn; heard: string }[] = [];
  for (const p of people) {
    if (text.includes(p.name)) continue;
    const forms = [p.reading ?? '', ...(CAST_NAME_ALIASES[p.name] ?? [])].filter((f) => f && nameKey(f).length >= 2);
    const hit = forms.find((f) => t.includes(nameKey(f)) && f !== p.name);
    if (hit && !out.some((o) => o.person.id === p.id)) out.push({ person: p, heard: hit });
  }
  return out.slice(0, 2);
}

/** the heard words with the heard form of a name replaced by the name itself */
export function withName(text: string, heard: string, name: string): string {
  if (text.includes(heard)) return text.replace(heard, name);
  return `${name} ${text}`;
}

/** the keyboard bar's chips: what is often asked from here */
export function screenChips(planet: AssistPlanet | null, viewing: boolean): string[] {
  if (!planet || planet === 'moon') return ['水星に行きたい', '火星に行きたい', '旅に出たい', '何ができるの？'];
  const mine = PLACE_OF[planet].mine;
  const next: Record<string, string> = { saturn: '木星', jupiter: '水星', mercury: '火星', mars: '金星', venus: '冥王星', pluto: '海王星', neptune: '天王星', uranus: '土星' };
  return [
    ...(viewing ? ['この人のプロフィール', '戻って'] : []),
    // client 2026-12-11 (AC homes): the seat and the vehicle by Bati too (a second route besides tapping them)
    'すわってショーを見たい',
    'のりものに乗りたい',
    // client 2026-12-11 (no 〔?〕 button): the home's tour is asked of Bati
    '使い方おしえて',
    `${mine}を開いて`,
    '空から見たい',
    `${next[planet]}に行きたい`,
    '旅に出たい',
  ].slice(0, 5);
}

/**
 * 半月編 (HALF-S001, client 2026-12-11): 「〔相方を入れかえる〕で、いつでも替えられます」 — the latest app has no Bati room any more
 * (the Moon's バティ tab + the corner {bati}), so the swap is a request to {bati}: the chip shows once a second partner
 * is born, and 「相方を入れかえて」「〇〇に交代」 switch to it (the existing POST /me/bati/switch)
 */
export const PARTNER_SWAP_CHIP = '相方を入れかえる';
type Partner = { id: string; name: string | null; imageUrl: string | null; active: boolean };
const SWAP_WORDS = /(相方|あいかた).*(入れか|いれか|入れ替|交代|こうたい|替え|かえて|かえたい|チェンジ|ちぇんじ)|(相方|あいかた|バティ|ばてぃ)(を|の)?(交代|こうたい|入れか|いれか|入れ替|チェンジ)/u;
export function bornPartners(batis: readonly Partner[] | null | undefined): Partner[] {
  return (batis ?? []).filter((b) => !!b.imageUrl && !!b.name);
}
export function partnerSwap(text: string, batis: readonly Partner[] | null | undefined): { to: Partner; say: string } | null {
  const t = text.normalize('NFKC').replace(/[\s、。！!？?]/g, '');
  const born = bornPartners(batis);
  if (born.length < 2) return null;
  // a partner named in the request (「ルカに交代」) — else the next one after the active
  const named = born.find((b) => b.name && t.includes(b.name.normalize('NFKC')) && !b.active);
  if (!named && !SWAP_WORDS.test(t)) return null;
  if (named && !/(交代|こうたい|入れか|いれか|入れ替|かえ|替え|チェンジ|ちぇんじ|話したい|はなしたい)/u.test(t)) return null;
  const i = Math.max(0, born.findIndex((b) => b.active));
  const to = named ?? born[(i + 1) % born.length];
  if (to.active) return null;
  return { to, say: `${to.name}に交代するね！` };
}

/** the planet's name for the bar's placeholder */
export const placeholderOf = (planet: AssistPlanet | null) => (planet ? `${PLANET_JA[planet]}で、どこに行く？` : 'どこに行く？');

const RECENT_KEY = 'bati-assist-recent';
export function recentAsks(store: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): string[] {
  try {
    const v = JSON.parse(store?.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}
export function rememberAsk(text: string, store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage) {
  try {
    const list = [text, ...recentAsks(store).filter((x) => x !== text)].slice(0, 5);
    store?.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // no storage: nothing remembered
  }
}

/** the act's quick line (lib/voice/batiQuick) — the one recorded word that plays the moment Bati answers */
export function quickIntentOf(q: AssistQuick): QuickIntent {
  switch (q) {
    case 'go':
    case 'travel':
    case 'profile':
      return 'go';
    case 'back':
    case 'show':
      return 'ack';
    case 'help':
      return 'answer';
    case 'ask':
    case 'again':
      return 'ask';
    default:
      return 'sorry';
  }
}

const FIRST_KEY = 'bati-assist-first';
/** the first time the button opens: Bati's one line about it and the voice (phase0 §3-7, §3-9) */
export function firstTime(store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): boolean {
  try {
    if (store?.getItem(FIRST_KEY)) return false;
    store?.setItem(FIRST_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
