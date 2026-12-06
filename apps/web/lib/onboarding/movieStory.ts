/**
 * M-R407 (client 2026-12-04, D07-S004): the app's movie shape 「はじまり → 曲 → おわり」 — a story of about 10 seconds
 * (2–3 pictures, 1–2 lines), the song (about a minute), a story of about 10 seconds (2–3 pictures, 1 line). On the
 * first trip the lines are subtitles only (voices come after joining). {bati} makes 2–3 plans from the Saturn mutter
 * (d3.kororinWords), the Jupiter art (its title) and the Mercury lyrics; what is missing is skipped, and with nothing at
 * all the plans come from the song and {neo}'s space look. {neo} picks one, 〔おまかせ〕 (the best fit: the first plan)
 * or 〔物語なしで作る〕 (the song only). The chosen plan is kept with the day's answers (MOVIE_STORY_KEY) — the movie's
 * making and the eight-day book (bookSeed.ts movieSeed) read it.
 *
 * The plans are written here from fixed shapes (no model yet): the words of the member's own works are put into them.
 */
export type MovieStoryChoice = 'plan1' | 'plan2' | 'plan3' | 'auto' | 'none';

export interface MovieStoryPart {
  /** what the 2–3 pictures show (a picture's description, painted when the movie is made) */
  pictures: string[];
  /** the lines (subtitles on the first trip): 1–2 at the start, 1 at the end */
  lines: string[];
}
export interface MoviePlan {
  id: 'plan1' | 'plan2' | 'plan3';
  /** a short name for the card */
  title: string;
  start: MovieStoryPart;
  end: MovieStoryPart;
  /** what {neo} said to change it (f_d07_story_edited) */
  edit?: string;
}

/** the day's answers that keep the chosen plan (JSON of MoviePlan) — d6.f_d07_story_plan on later days */
export const MOVIE_STORY_KEY = 'f_d07_story_plan';
/** the words of earlier days the plans are made from (remembered by the making: StoryPlayer reportMade) */
export const ART_TITLE_KEY = 'f_d05_art_title';
export const LYRICS_KEY = 'f_d06_lyrics';

export interface MovieMaterial {
  /** the Saturn mutter (the kororin's words) */
  mutter?: string | null;
  /** the Jupiter art's title */
  art?: string | null;
  /** the Mercury song's lyrics (or what was said for them) */
  lyrics?: string | null;
  /** the song the movie is on */
  songTitle?: string | null;
  /** {neo} */
  neo: string;
}

const clean = (s: string | null | undefined, max = 24) =>
  (s ?? '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[「」『』\s]+/g, ' ')
    .trim()
    .slice(0, max);
/** the first phrase of a text (a line of lyrics, the start of a mutter) */
const phrase = (s: string | null | undefined, max = 16) => clean((s ?? '').replace(/\[[^\]]*\]/g, '').split(/[。！？!?\n、]/).map((x) => x.trim()).find((x) => x.length > 1) ?? '', max);

/** {bati}'s 2–3 plans (one per material there is, at least two) */
export function moviePlans(m: MovieMaterial): MoviePlan[] {
  const neo = m.neo || 'わたし';
  const mutter = phrase(m.mutter);
  const art = clean(m.art, 18);
  const lyric = phrase(m.lyrics);
  const song = clean(m.songTitle, 18);
  const plans: Omit<MoviePlan, 'id'>[] = [];
  if (mutter)
    plans.push({
      title: 'つぶやきが、旅になる',
      start: { pictures: [`土星の夜、${neo}が小さくつぶやく`, 'つぶやきが光の粒になって、空へ浮かぶ'], lines: [`「${mutter}」`] },
      end: { pictures: ['光の粒が星になって、ならぶ', `星を見上げる${neo}`], lines: ['あの言葉は、ちゃんと、届いていた。'] },
    });
  if (art)
    plans.push({
      title: '絵の中へ',
      start: { pictures: [`${neo}の部屋に、一枚の絵『${art}』`, '絵が光って、中から風が吹く', `${neo}が絵の中へ飛びこむ`], lines: ['この絵の向こうに、行ってみたい。'] },
      end: { pictures: ['絵の外に戻った部屋', `絵の中の景色が、${neo}の手のひらに残る`], lines: ['また、行こう。'] },
    });
  if (lyric)
    plans.push({
      title: '歌が、始まる前',
      start: { pictures: [`静かな朝、${neo}がひとり歩く`, '胸の中で、ことばが鳴りはじめる'], lines: [`「${lyric}」`, 'この気持ちを、歌にしたい。'] },
      end: { pictures: ['歌い終わって、空を見上げる', '遠くで、だれかが手をふる'], lines: ['ちゃんと、言えた。'] },
    });
  // nothing (or one thing) to make it from: from the song and {neo}'s space look
  if (plans.length < 2)
    plans.push({
      title: '宇宙の主役',
      start: { pictures: [`宇宙の姿の${neo}が、月の神殿で目を覚ます`, '遠くで、音楽が鳴っている'], lines: [song ? `『${song}』が、聞こえる。` : 'どこかで、曲が鳴っている。'] },
      end: { pictures: ['曲が終わって、星が一つ流れる', `${neo}が、ふり返って笑う`], lines: ['次は、どこへ行こう。'] },
    });
  if (plans.length < 2)
    plans.push({
      title: '星を、わたる',
      start: { pictures: ['ロケットの窓に、赤い星', `${neo}が、窓に手を当てる`], lines: ['あの星で、何が待っているんだろう。'] },
      end: { pictures: ['火星の塔に、灯りがともる', `${neo}の光の円盤が、空へのぼる`], lines: ['ここから、始まる。'] },
    });
  return plans.slice(0, 3).map((p, k) => ({ ...p, id: (['plan1', 'plan2', 'plan3'] as const)[k] }));
}

/** the plan taken for a choice (〔おまかせ〕: the best fit — the first; 〔物語なしで作る〕: none) */
export function planFor(choice: MovieStoryChoice, plans: readonly MoviePlan[]): MoviePlan | null {
  if (choice === 'none') return null;
  if (choice === 'auto') return plans[0] ?? null;
  return plans.find((p) => p.id === choice) ?? plans[0] ?? null;
}

/** a plan as words (the movie's making and the book's seed): はじまり / おわり, the lines and the pictures */
export function planText(p: MoviePlan): string {
  const part = (name: string, x: MovieStoryPart) => `${name}：${x.pictures.join('→')}。${x.lines.join('')}`;
  return [`『${p.title}』`, part('はじまり', p.start), part('おわり', p.end), p.edit ? `直したい所：${p.edit}` : ''].filter(Boolean).join(' ');
}

/** a plan as kept with the day's answers (JSON, at most `max` characters: shortened pictures first, then lines) */
export function keepPlan(p: MoviePlan, max = 600): string {
  let s = JSON.stringify(p);
  if (s.length <= max) return s;
  const cut = (x: MovieStoryPart, n: number): MovieStoryPart => ({ pictures: x.pictures.slice(0, n), lines: x.lines.slice(0, 1) });
  s = JSON.stringify({ ...p, start: cut(p.start, 2), end: cut(p.end, 2), edit: p.edit?.slice(0, 80) });
  if (s.length <= max) return s;
  return JSON.stringify({ ...p, start: cut(p.start, 1), end: cut(p.end, 1), edit: p.edit?.slice(0, 40) }).slice(0, max);
}

/** the kept plan (JSON) back, or null */
export function readPlan(raw: string | null | undefined): MoviePlan | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as MoviePlan;
    return p && p.start && p.end ? p : null;
  } catch {
    return null;
  }
}
