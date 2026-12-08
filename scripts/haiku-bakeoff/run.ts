/**
 * Model bake-off (client 2026-12-08): where Claude Haiku 5.5 is about as good as Gemini, use the cheaper Haiku.
 * The app's own prompt builders (novel / lyrics / spell / MV storyboard / game) → the same request to each model on
 * Runware; prints latency, tokens, cost and the answers (text only, no keys). Games are also checked: the app's
 * validator, a compile, and a short headless run in a mock of the harness's G.
 *   run: npx tsx scripts/haiku-bakeoff/run.ts   (RUNWARE_API_KEY set; ONLY=novel,lyrics,… to pick)
 */
// the built packages by path (the repo root has no workspace links; `pnpm build:packages` first)
import { gameSystem, gameUser, novelSystem, novelUser, validateGameCode, type SpellTag } from '../../packages/shared/dist/index.js';
import { lyricsRequest, lyricsSystem, spellRequest, spellSystem } from '../../packages/ai/dist/index.js';
import { storyPrompt, STORY_SCHEMA, type StoryInput } from '../../apps/api/src/mv/storyboard';

const KEY = process.env.RUNWARE_API_KEY ?? '';
if (!KEY) throw new Error('RUNWARE_API_KEY missing');
const ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);

// USD per 1M tokens (Runware model pages, 2026-12-08; Gemini 3.1 Pro: page price not readable — Google's list price as an estimate)
const PRICE: Record<string, [number, number]> = {
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-sonnet-5-5': [2, 10],
  'google:gemini@3.8-flash': [0.75, 3.75],
  'google:gemini@3.1-pro': [2, 12],
};
const usd = (m: string, i: number, o: number) => ((PRICE[m]?.[0] ?? 0) * i + (PRICE[m]?.[1] ?? 0) * o) / 1e6;

type Ans = { model: string; ms: number; inTok: number; outTok: number; usd: number; text: string; stop: string; error?: string };

async function claude(model: string, system: string, user: string, maxTokens: number, effort: 'low' | 'medium' | 'high', json: boolean): Promise<Ans> {
  const t0 = Date.now();
  try {
    const res = await fetch('https://api.runware.ai/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system: json ? `${system}\n\nReply with the JSON object only: no code fence, no words before or after it.` : system, messages: [{ role: 'user', content: user }], output_config: { effort } }),
      signal: AbortSignal.timeout(420_000),
    });
    const j = (await res.json()) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; stop_reason?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(`HTTP ${res.status} ${j.error?.message ?? ''}`);
    const text = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('').trim();
    const i = j.usage?.input_tokens ?? 0;
    const o = j.usage?.output_tokens ?? 0;
    return { model, ms: Date.now() - t0, inTok: i, outTok: o, usd: usd(model, i, o), text, stop: j.stop_reason ?? '' };
  } catch (e) {
    return { model, ms: Date.now() - t0, inTok: 0, outTok: 0, usd: 0, text: '', stop: 'error', error: String(e).slice(0, 300) };
  }
}

async function gemini(model: string, system: string, user: string, maxTokens: number, json: boolean): Promise<Ans> {
  const t0 = Date.now();
  try {
    const lite = /lite/i.test(model);
    const res = await fetch('https://api.runware.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        max_tokens: maxTokens + (lite ? 0 : 4096),
        ...(lite ? {} : { reasoning_effort: 'low' }),
        // Gemini Pro on Runware refuses json_object without a jsonSchema (first run): the instructions ask for JSON
        ...(json && !/pro/i.test(model) ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(420_000),
    });
    const j = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } };
    if (!res.ok) throw new Error(`HTTP ${res.status} ${j.error?.message ?? ''}`);
    const text = (j.choices?.[0]?.message?.content ?? '').trim();
    const i = j.usage?.prompt_tokens ?? 0;
    const o = j.usage?.completion_tokens ?? 0;
    return { model, ms: Date.now() - t0, inTok: i, outTok: o, usd: usd(model, i, o), text, stop: j.choices?.[0]?.finish_reason ?? '' };
  } catch (e) {
    return { model, ms: Date.now() - t0, inTok: 0, outTok: 0, usd: 0, text: '', stop: 'error', error: String(e).slice(0, 300) };
  }
}

const parse = (raw: string): Record<string, unknown> | null => {
  try {
    return JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) as Record<string, unknown>;
  } catch {
    try {
      return JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? 'null') as Record<string, unknown> | null;
    } catch {
      return null;
    }
  }
};

const T = (ja: string, en: string, group: SpellTag['group']): SpellTag => ({ ja, en, group });
const rows: string[] = [];
function show(task: string, name: string, a: Ans, check: string) {
  rows.push(`| ${task} | ${name} | ${a.model} | ${(a.ms / 1000).toFixed(1)} s | ${a.inTok}/${a.outTok} | $${a.usd.toFixed(5)} | ${a.stop} | ${check} |`);
  console.log(`\n===== ${task} / ${name} / ${a.model} — ${(a.ms / 1000).toFixed(1)} s, in ${a.inTok} out ${a.outTok}, $${a.usd.toFixed(5)}, stop ${a.stop}${a.error ? `, ERROR ${a.error}` : ''}`);
  console.log(`check: ${check}`);
  console.log(a.text.length > 6000 ? `${a.text.slice(0, 6000)}\n…(${a.text.length} chars)` : a.text);
}

async function pair(task: string, name: string, system: string, user: string, max: number, judge: (j: Record<string, unknown> | null, raw: string) => string) {
  const [g, h] = await Promise.all([gemini('google:gemini@3.8-flash', system, user, max, true), claude('claude-haiku-5-5', system, user, Math.max(1200, max * 2), 'low', true)]);
  for (const a of [g, h]) show(task, name, a, a.error ? 'error' : judge(parse(a.text), a.text));
}

// --- novel: chapter 1 of three books ---
const BOOKS: { name: string; book: SpellTag[]; said: string }[] = [
  { name: 'fantasy', book: [T('ファンタジー', 'fantasy adventure', 'genre'), T('空に浮かぶ島', 'floating sky islands', 'world'), T('見習い魔法使いの少女', 'apprentice witch girl', 'hero'), T('わくわく', 'exciting, hopeful', 'mood'), T('短編', 'short, 5 chapters', 'length')], said: '空飛ぶほうきで配達してる女の子の冒険がいい' },
  { name: 'school', book: [T('青春', 'coming-of-age', 'genre'), T('高校の軽音部', 'high school band club', 'world'), T('ベースの少年', 'shy bassist boy', 'hero'), T('せつない', 'bittersweet', 'mood'), T('中編', 'medium, 10 chapters', 'length')], said: '文化祭のライブまでの話' },
  { name: 'sf-mystery', book: [T('SFミステリー', 'sci-fi mystery', 'genre'), T('海底都市', 'undersea city', 'world'), T('探偵ロボット', 'detective robot', 'hero'), T('ふしぎ', 'mysterious', 'mood'), T('短編', 'short, 5 chapters', 'length')], said: '' },
];
const novelJudge = (j: Record<string, unknown> | null) => {
  if (!j) return 'NOT JSON';
  const text = String(j.text ?? '');
  return `JSON ok; keys ${Object.keys(j).join(',')}; text ${text.length} chars; title「${String(j.title ?? '')}」chapter「${String(j.chapterTitle ?? '')}」`;
};

// --- lyrics ---
const LYRICS: { name: string; tags: SpellTag[]; said: string }[] = [
  { name: 'anison', tags: [T('アニソン', 'anime song, J-pop', 'genre'), T('アップテンポ', 'upbeat, 170 BPM', 'tempo'), T('熱い', 'energetic, heroic', 'mood'), T('女性ボーカル', 'female vocal', 'voice')], said: '夢に向かって走るアニメのオープニングみたいな曲' },
  { name: 'ballad', tags: [T('バラード', 'piano ballad', 'genre'), T('ゆっくり', 'slow, 70 BPM', 'tempo'), T('せつない', 'bittersweet, nostalgic', 'mood'), T('ピアノ', 'piano', 'instrument')], said: '卒業式の帰り道、友だちと別れるときの気持ち' },
  { name: 'psytrance', tags: [T('サイケデリックトランス', 'psytrance', 'genre'), T('はやい', 'fast, 145 BPM', 'tempo'), T('トリップ', 'hypnotic, cosmic', 'mood')], said: '宇宙にとけていく感じのサイトラ' },
];
const lyricsJudge = (j: Record<string, unknown> | null) => {
  if (!j) return 'NOT JSON';
  const blocks = Array.isArray((j as { blocks?: unknown[] }).blocks) ? (j as { blocks: { lines?: unknown[] }[] }).blocks : null;
  const lines = blocks ? blocks.reduce((n, b) => n + (Array.isArray(b.lines) ? b.lines.length : 0), 0) : -1;
  return `JSON ok; keys ${Object.keys(j).join(',')}; blocks ${blocks?.length ?? '?'}; sung lines ${lines}`;
};

// --- spell ---
const SPELLS: { name: string; kind: 'song' | 'art' | 'novel'; said: string }[] = [
  { name: 'song-anison', kind: 'song', said: 'アニソン作りたい！かっこいい感じで' },
  { name: 'art-whale', kind: 'art', said: '夜の海にでっかいくじらが光ってるやつ' },
  { name: 'song-psy', kind: 'song', said: 'サイケデリックトランスの曲' },
];
const spellJudge = (j: Record<string, unknown> | null) => {
  if (!j) return 'NOT JSON';
  const tags = Array.isArray((j as { tags?: unknown[] }).tags) ? (j as { tags: { ja?: string; en?: string; group?: string }[] }).tags : [];
  return `JSON ok; ${tags.length} tags: ${tags.map((t) => `${t.ja}(${t.group})`).join(' ')}`;
};

// --- MV storyboard ---
const STORIES: { name: string; i: StoryInput }[] = [
  {
    name: 'anison-60s',
    i: {
      title: '夢のスタートライン', seconds: 60, bpm: 170, mood: '', music: 'anime song, energetic', hero: '1girl, solo, short hair, orange hoodie, bright eyes', maxScenes: 8, scenes: 8,
      lyrics: [
        { t: 4, text: 'まだ見ぬ空へ', chorus: false }, { t: 9, text: 'はしりだした朝', chorus: false }, { t: 15, text: 'こわくてもいい', chorus: false }, { t: 21, text: 'ひかりをつかめ', chorus: false },
        { t: 28, text: 'とどけ ゆめのうた', chorus: true }, { t: 34, text: 'このこえ ひびけ', chorus: true }, { t: 40, text: 'どこまでも いこう', chorus: true }, { t: 47, text: 'ぼくらの あした', chorus: true },
      ],
    },
  },
  {
    name: 'ballad-45s',
    i: {
      title: 'さよならの坂道', seconds: 45, bpm: 72, mood: '卒業の帰り道、夕焼け', music: 'piano ballad', hero: '1boy, solo, black hair, school uniform', maxScenes: 6, scenes: 6,
      lyrics: [
        { t: 3, text: 'ゆうやけの坂道', chorus: false }, { t: 10, text: 'きみとならんだ', chorus: false }, { t: 18, text: 'ありがとうって', chorus: true }, { t: 26, text: 'いえなかったね', chorus: true }, { t: 34, text: 'またあえるよね', chorus: true },
      ],
    },
  },
];
const storySystem = `Reply with JSON only, matching this schema (Gemini schema notation):\n${JSON.stringify(STORY_SCHEMA)}`;
const storyJudge = (s: StoryInput) => (j: Record<string, unknown> | null) => {
  if (!j) return 'NOT JSON';
  const scenes = Array.isArray(j.scenes) ? (j.scenes as { dur?: number; motion?: string; effect?: string }[]) : [];
  const dur = scenes.reduce((n, x) => n + (Number(x.dur) || 0), 0);
  const lyrics = Array.isArray(j.lyrics) ? j.lyrics.length : -1;
  return `JSON ok; ${scenes.length} scenes (asked ${s.scenes}); sum ${dur.toFixed(1)} s of ${s.seconds}; lyric effects ${lyrics} of ${s.lyrics.length}; note「${String(j.note ?? '').slice(0, 60)}」`;
};

// --- game: validate, compile, run 900 frames in a mock harness ---
function runGame(code: string): string {
  const v = validateGameCode(code);
  if (!v.ok) return `validator: ${v.reason}`;
  let make: (G: unknown) => { start: () => void; update: (dt: number) => void; draw: () => void };
  try {
    make = new Function(`return (${v.code})`)() as typeof make;
  } catch (e) {
    return `compile: ${String(e).slice(0, 120)}`;
  }
  const noop = () => undefined;
  const ctx = new Proxy({}, { get: (_t, p) => (p === 'measureText' ? () => ({ width: 10 }) : p === 'createLinearGradient' || p === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true });
  let score = 0;
  let overs = 0;
  let wins = 0;
  const input = { left: false, right: false, up: false, down: false, action: false, x: 180, y: 320, pressed: false, tapped: false, dir: () => (input.left ? -1 : input.right ? 1 : 0) };
  const G = {
    W: 360, H: 640, ctx, input, level: 2, time: 0, color: { bg: '#000', fg: '#fff', accent: '#f80', good: '#0f0', bad: '#f00' },
    get score() { return score; },
    addScore: (n: number) => (score += n), over: () => overs++, win: () => wins++,
    rand: (a: number, b: number) => a + Math.random() * (b - a), clamp: (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)),
    hit: (a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r,
    circle: noop, rect: noop, text: noop, hero: noop,
  };
  try {
    const g = make(G);
    g.start();
    for (let f = 0; f < 900; f++) {
      G.time = f / 60;
      input.left = f % 120 < 40; input.right = f % 120 > 80; input.action = f % 30 < 5; input.pressed = input.action; input.tapped = f % 30 === 0;
      input.x = 180 + Math.sin(f / 20) * 150; input.y = 320 + Math.cos(f / 25) * 250;
      g.update(1 / 60);
      g.draw();
      if (overs || wins) { g.start(); overs = 0; wins = 0; }
    }
  } catch (e) {
    return `runtime: ${String(e).slice(0, 160)}`;
  }
  return `ok: ${v.code.length} chars, ran 900 frames, score ${score}`;
}
const GAMES: { name: string; tags: SpellTag[]; said: string }[] = [
  { name: 'dodge', tags: [T('よけゲー', 'dodge falling objects', 'rule'), T('60秒生きのこる', 'survive 60 seconds', 'goal'), T('ふつう', 'normal difficulty', 'level'), T('宇宙', 'outer space', 'world')], said: '隕石をよけるゲーム' },
  { name: 'catch', tags: [T('キャッチ', 'catch falling items', 'rule'), T('スコアアタック', 'score attack', 'goal'), T('かんたん', 'easy', 'level'), T('おすし', 'sushi', 'theme')], said: 'おすしをキャッチするゲーム、たまにわさびが落ちてくる' },
];

async function main() {
  const want = (t: string) => !ONLY.length || ONLY.includes(t);
  if (want('novel')) for (const b of BOOKS) await pair('novel', b.name, novelSystem(), novelUser({ book: b.book, n: 1, before: [], said: b.said || undefined }), 6000, novelJudge);
  if (want('lyrics')) for (const l of LYRICS) await pair('lyrics', l.name, lyricsSystem(), lyricsRequest({ mode: 'new', said: l.said, tags: l.tags }), 2000, lyricsJudge);
  if (want('spell')) for (const s of SPELLS) await pair('spell', s.name, spellSystem(s.kind), spellRequest({ kind: s.kind, said: s.said }), 900, spellJudge);
  if (want('story')) for (const s of STORIES) await pair('story', s.name, storySystem, storyPrompt(s.i), 8192, storyJudge(s.i));
  if (want('game'))
    for (const g of GAMES) {
      const sys = gameSystem();
      const user = gameUser({ tags: g.tags, said: g.said });
      const answers = await Promise.all([
        claude('claude-haiku-5-5', sys, user, 32_000, 'medium', true),
        claude('claude-sonnet-5-5', sys, user, 32_000, 'medium', true),
        gemini('google:gemini@3.1-pro', sys, user, 24_000, true),
      ]);
      for (const a of answers) {
        const j = parse(a.text);
        const check = a.error ? 'error' : !j ? 'NOT JSON' : `title「${String(j.title ?? '')}」howTo「${String(j.howTo ?? '')}」→ ${runGame(String(j.code ?? ''))}`;
        rows.push(`| game | ${g.name} | ${a.model} | ${(a.ms / 1000).toFixed(1)} s | ${a.inTok}/${a.outTok} | $${a.usd.toFixed(5)} | ${a.stop} | ${check} |`);
        console.log(`\n===== game / ${g.name} / ${a.model} — ${(a.ms / 1000).toFixed(1)} s, in ${a.inTok} out ${a.outTok}, $${a.usd.toFixed(5)}, stop ${a.stop}${a.error ? `, ERROR ${a.error}` : ''}\ncheck: ${check}`);
        console.log(String(j?.code ?? a.text).slice(0, 1500));
      }
    }
  console.log('\n\n##### TABLE\n| task | case | model | latency | tokens in/out | cost | stop | check |\n|---|---|---|---|---|---|---|---|');
  console.log(rows.join('\n'));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
