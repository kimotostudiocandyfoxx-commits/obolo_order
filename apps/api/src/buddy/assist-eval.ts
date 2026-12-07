import { nameKey, resolveCall, ruleAct, type AssistCtx, type AssistPersonIn, type BatiAct } from '@obolo/shared';

/**
 * The phase-1 accuracy check of the {bati} button (docs/bati-assistant/intents.json): which of the 219 requests are
 * phase 1 (moving), the screen each is said on, and whether the act the app would run is the one expected. Used by
 * the CI test (the recorded model picks, assist-eval.test.ts) and the live run (scripts/bati-assist-eval.ts).
 */

export interface Utterance {
  from: string;
  said: string;
  action: string;
  params?: Record<string, unknown>;
  note?: string;
}

/** a recorded model pick for one request (null: no tool came back) */
export type Fixture = { said: string; call: { name: string; input: unknown } | null; ms: number };

/** the people the eval's screen knows: the cast, ダチ / 推し / members with the names the cases use */
export const EVAL_PEOPLE: AssistPersonIn[] = [
  ...[
    ['kimorin', 'KIMORIN⭐︎', 'dachi'],
    ['mikie', 'MIKIE⭐︎DRILL', 'dachi'],
    ['misako', 'MISAKO⭐︎', 'cast'],
    ['monban', 'MONBAN', 'cast'],
    ['ika', 'いかチョロ', 'cast'],
    ['bossg', 'ボスG', 'cast'],
    ['sapon', 'サーぽん', 'cast'],
    ['gari', 'ガリみ♡', 'cast'],
    ['ebi', 'えびすけ', 'cast'],
    ['croco', 'クロコパトラ', 'cast'],
    ['onimonk', 'オニモンク', 'cast'],
    ['brother', 'たこ焼きブラザー', 'cast'],
    ['sister', 'たこ焼きシスター', 'cast'],
    ['uni', 'ウニまる', 'cast'],
  ].map(([k, name, rel]) => ({ id: `cast-${k}`, name, rel: rel as AssistPersonIn['rel'] })),
  { id: 'm-garigari', name: 'ガリガリ', rel: 'member' },
  { id: 'm-yuto1', name: 'ゆうと', rel: 'dachi' },
  { id: 'm-yuto2', name: 'ゆうと', rel: 'member' },
  { id: 'm-hana', name: 'はな', rel: 'dachi' },
];
export const EVAL_ME = { id: 'me-eval', name: 'ミナト' };
const RECENT = 'cast-monban';
const VIEWING = 'cast-ebi';

/** the asks that are about finding works (phase 2): not phase 1 */
const FIND_ASKS = /夏っぽい|レトロ|ファンタジー|ゲームの話|元気出したい|泣きたい|エモい|なんかおすすめ|しんみり|なんか作りたい/;

/** the phase-1 cases, with the placeholders made into real words */
export function phase1(all: readonly Utterance[]): Utterance[] {
  return all
    .filter((u) => ['go', 'back', 'travel', 'open_profile', 'help', 'ask_back', 'cannot'].includes(u.action))
    .filter((u) => !(u.action === 'ask_back' && FIND_ASKS.test(u.said)))
    .filter((u) => u.said !== '（無音）') // nothing heard never leaves the phone: the button asks again itself
    .map((u) => ({
      ...u,
      said: u.said
        .replace('（だれにも当てはまらない名前）の島', 'ポンチョマンタロウの島')
        .replace('（まわりがうるさくて文字化けした言葉）', 'ずわぴ げげ ぷるるん ぽこ')
        .replace('〇〇の住所', 'ガリみの住所'),
    }));
}

/** the screen a case is said on */
export function ctxOf(u: Utterance): AssistCtx {
  const planetOf: [RegExp, AssistCtx['here']['planet']][] = [
    [/火星/, 'mars'],
    [/土星/, 'saturn'],
    [/水星/, 'mercury'],
    [/金星/, 'venus'],
    [/月/, 'moon'],
  ];
  const planet = planetOf.find(([r]) => r.test(u.from))?.[1] ?? 'jupiter';
  const viewing = /作品|再生/.test(u.from) ? VIEWING : null;
  return { here: { planet, viewing, nowPlaying: /再生/.test(u.from) ? { title: 'ハッピー', maker: 'えびすけ' } : null }, recent: RECENT, people: EVAL_PEOPLE, me: EVAL_ME };
}

const PERSON_OF: Record<string, string> = { '(ダチ:はな)': 'm-hana', '(直前に見た人)': RECENT, '(今見ている作品の人)': VIEWING, '(自分)': EVAL_ME.id };
const sameName = (a: string, b: string) => nameKey(a) === nameKey(b) || nameKey(a).startsWith(nameKey(b)) || nameKey(b).startsWith(nameKey(a));

/** is the act the expected one? (the words of Bati's line are ours, so only the act is compared) */
export function matches(u: Utterance, act: BatiAct): boolean {
  const p = u.params ?? {};
  switch (u.action) {
    case 'back':
      return act.kind === 'back';
    case 'travel':
      return act.kind === 'travel' && (!p.planet || act.planet === p.planet);
    case 'help': {
      const topic = String(p.topic ?? '');
      return act.kind === 'help' && act.topic === (topic.startsWith('planet:') ? 'planet' : topic);
    }
    case 'cannot':
      return act.kind === 'cannot';
    case 'ask_back':
      return act.kind === 'ask';
    case 'open_profile': {
      if (act.kind !== 'profile') return false;
      const want = String(p.person ?? '');
      return PERSON_OF[want] ? act.person.id === PERSON_OF[want] : sameName(act.person.name, want);
    }
    case 'go': {
      if (act.kind !== 'go' || act.planet !== p.planet) return false;
      const place = p.place === 'place' ? 'person' : ((p.place as string | undefined) ?? 'home');
      if (act.place !== place) return false;
      if (place !== 'person') return true;
      const want = String(p.person ?? '');
      return PERSON_OF[want] ? act.person?.id === PERSON_OF[want] : !!act.person && sameName(act.person.name, want);
    }
  }
  return false;
}

export interface EvalRow {
  said: string;
  from: string;
  expect: string;
  got: string;
  ok: boolean;
  by: 'rule' | 'model';
  ms: number;
}

/** run every phase-1 case: our rules first, else the model's pick (live or recorded) */
export async function runEval(all: readonly Utterance[], pick: (u: Utterance, ctx: AssistCtx) => Promise<Fixture | null>): Promise<{ rows: EvalRow[]; accuracy: number; modelMs: number[] }> {
  const rows: EvalRow[] = [];
  const modelMs: number[] = [];
  for (const u of phase1(all)) {
    const ctx = ctxOf(u);
    const rule = ruleAct(u.said, { here: ctx.here.planet, people: ctx.people });
    let act: BatiAct;
    let by: EvalRow['by'] = 'rule';
    let ms = 0;
    if (rule) act = rule;
    else {
      by = 'model';
      const f = await pick(u, ctx);
      ms = f?.ms ?? 0;
      if (f) modelMs.push(f.ms);
      act = f?.call ? resolveCall(f.call, ctx) : { kind: 'ask', choices: [] };
    }
    rows.push({ said: u.said, from: u.from, expect: `${u.action} ${JSON.stringify(u.params ?? {})}`, got: JSON.stringify(act), ok: matches(u, act), by, ms });
  }
  return { rows, accuracy: rows.filter((r) => r.ok).length / Math.max(1, rows.length), modelMs };
}
