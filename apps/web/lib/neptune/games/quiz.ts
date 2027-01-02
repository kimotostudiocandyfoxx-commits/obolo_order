import type { Art } from './art';
import { Fx } from './fx';
import { clamp, LH, LW, PAL, rng, roundRect, sea, text, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * QUIZ: うみのクイズ (sea quiz). Ten questions about the sea, three short answers each (two for a yes / no). Left / right picks, A answers; or just touch an answer. 8 seconds per question. A right answer is +100 and up to +40 for speed; a wrong one shows the right answer
 * kindly and costs nothing. The questions are picked from a small checked set (QUESTIONS) and their order and the answers' places are mixed by the seed.
 */
export type Question = { q: string; a: string[]; right: number };
/** every fact here was checked: a = the answers as shown, right = the index of the true one */
export const QUESTIONS: readonly Question[] = [
  { q: 'タコの あしは なん本？', a: ['6本', '8本', '10本'], right: 1 }, // an octopus has 8 arms
  { q: 'イカの あしは なん本？', a: ['8本', '10本', '12本'], right: 1 }, // a squid has 10 (8 arms + 2 tentacles)
  { q: 'クラゲの からだは ほとんど なに？', a: ['みず', 'ほね', 'すな'], right: 0 }, // about 95 % water
  { q: 'うみで いちばん おおきい いきものは？', a: ['サメ', 'シロナガスクジラ', 'イルカ'], right: 1 }, // the blue whale
  { q: 'ウミガメは どこに たまごを うむ？', a: ['すなはま', 'うみの なか', 'いわの うえ'], right: 0 }, // on sandy beaches
  { q: 'タツノオトシゴの あかちゃんを うむのは？', a: ['おかあさん', 'おとうさん', 'うみ'], right: 1 }, // the male carries and gives birth
  { q: 'サンゴは なかまの どれ？', a: ['どうぶつ', 'くさ', 'いし'], right: 0 }, // corals are animals (cnidarians)
  { q: 'イルカは なかまの どれ？', a: ['さかな', 'ほにゅうるい', 'かいるい'], right: 1 }, // a mammal
  { q: 'カニの あしは ぜんぶで なん本？', a: ['6本', '8本', '10本'], right: 2 }, // 10 legs, the front pair being claws
  { q: 'うみの みずは どんな あじ？', a: ['しょっぱい', 'あまい', 'すっぱい'], right: 0 }, // salty
  { q: 'サカナは なにで いきを する？', a: ['はな', 'えら', 'ひれ'], right: 1 }, // gills
  { q: 'くらい ふかい うみで ひかる さかなは いる？', a: ['いる', 'いない'], right: 0 }, // for example anglerfish
  { q: 'ホタテや アサリは なかまの どれ？', a: ['かい', 'カニ', 'さかな'], right: 0 }, // shellfish (molluscs)
  { q: 'クラゲに のうみそは ある？', a: ['ある', 'ない'], right: 1 }, // jellyfish have no brain
  { q: 'ラッコは ねる とき どうする？', a: ['てを つなぐ', 'たって ねる', 'およぎ つづける'], right: 0 }, // sea otters hold hands
  { q: 'ジンベエザメは なにを たべる？', a: ['プランクトン', 'にんげん', 'いし'], right: 0 }, // whale sharks eat plankton
];
export const QUIZ = { count: 10, seconds: 8, feedback: 1.3 } as const;
type Item = { q: string; a: string[]; right: number };
/** the ten questions of a round: a seeded pick and order, and the answers of every 3-choice question mixed */
export function pickQuestions(seed: number, n: number = QUIZ.count): Item[] {
  const r = rng(seed), pool = QUESTIONS.map((q, i) => ({ q, i })); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, n).map(({ q }) => { const idx = q.a.map((_, k) => k); if (q.a.length > 2) for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return { q: q.q, a: idx.map((k) => q.a[k]), right: idx.indexOf(q.right) }; });
}
export class SeaQuiz implements MiniGame {
  readonly genre = 'quiz' as const; readonly name = 'うみのクイズ'; readonly hint = 'ひだり みぎ で えらんで おす（タッチでも）'; readonly duration = 120;
  items: Item[] = []; n = 0; sel = 0; left: number = QUIZ.seconds; pts = 0; right = 0; picked: number | null = null; fb = 0; end = false; private sfx: GameSound[] = []; private fx = new Fx(); private art: Art | null = null; private t = 0;
  setArt(a: Art): void { this.art = a; }
  init(seed: number): void { this.items = pickQuestions(seed); this.n = 0; this.sel = 0; this.left = QUIZ.seconds; this.pts = 0; this.right = 0; this.picked = null; this.fb = 0; this.end = false; this.sfx = []; this.fx.clear(); this.t = 0; }
  get cur(): Item { return this.items[Math.min(this.n, this.items.length - 1)]; }
  /** answers question `k` (or -1 = time ran out): right = +100 and a speed bonus */
  answer(k: number): void {
    if (this.picked !== null || this.end) return; this.picked = k; this.fb = QUIZ.feedback;
    if (k === this.cur.right) { this.right++; const gain = 100 + Math.round((this.left / QUIZ.seconds) * 40); this.pts += gain; this.sfx.push('chime'); this.fx.burst(LW / 2, 60, PAL.lamp, 12, 55, 'star'); this.fx.float(LW / 2, 50, `+${gain}`, '#ffffff'); } else this.sfx.push(k < 0 ? 'tick' : 'poyo');
  }
  private boxX(i: number, cnt: number): number { const w = cnt === 2 ? 96 : 68, gap = 8, total = cnt * w + (cnt - 1) * gap; return (LW - total) / 2 + i * (w + gap); }
  private boxW(cnt: number): number { return cnt === 2 ? 96 : 68; }
  update(dt: number, c: Ctl): void {
    this.fx.update(dt); this.t += dt; if (this.end) return; const cnt = this.cur.a.length;
    if (this.picked === null) {
      this.left -= dt; if (this.left <= 0) { this.left = 0; this.answer(-1); return; }
      if (c.hit.left) this.sel = (this.sel + cnt - 1) % cnt; if (c.hit.right) this.sel = (this.sel + 1) % cnt; if (c.hit.a || c.hit.b || c.hit.up || c.hit.down) this.answer(this.sel);
      if (c.pointer.pressed) for (let i = 0; i < cnt; i++) { const x = this.boxX(i, cnt); if (c.pointer.x >= x && c.pointer.x <= x + this.boxW(cnt) && c.pointer.y >= 64 && c.pointer.y <= 108) { this.sel = i; this.answer(i); } }
    } else { this.fb -= dt; if (this.fb <= 0) { this.n++; this.picked = null; this.left = QUIZ.seconds; this.sel = 0; if (this.n >= this.items.length) this.end = true; } }
  }
  score(): number { return this.pts; }
  done(): boolean { return this.end; }
  extra(): string { return `${this.right} もん せいかい（${this.items.length}もん）`; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  draw(g: CanvasRenderingContext2D): void {
    sea(g, this.t, '#bfe8f0', '#a9b4ea'); if (this.end) return; const it = this.cur, cnt = it.a.length;
    g.fillStyle = 'rgba(255,255,255,0.55)'; roundRect(g, 14, 20, LW - 28, 38, 9); g.fill();
    const words = it.q.length > 15 ? [it.q.slice(0, Math.ceil(it.q.length / 2)), it.q.slice(Math.ceil(it.q.length / 2))] : [it.q]; words.forEach((w, i) => text(g, w, LW / 2, (words.length === 1 ? 39 : 31) + i * 14, 11.5));
    if (!this.art?.draw(g, 'book', 24, 104, 18)) { /* the book icon is optional */ } text(g, `${Math.min(this.n + 1, this.items.length)}/${this.items.length}`, LW - 26, 112, 10, PAL.ink);
    for (let i = 0; i < cnt; i++) {
      const x = this.boxX(i, cnt), w = this.boxW(cnt), show = this.picked !== null, isRight = i === it.right, isPick = this.picked === i; let fill = 'rgba(255,255,255,0.85)'; if (show && isRight) fill = '#c9efc0'; else if (show && isPick) fill = '#f8d2d8'; else if (!show && this.sel === i) fill = '#fdf6d8';
      g.fillStyle = fill; roundRect(g, x, 64, w, 42, 10); g.fill(); if (!show && this.sel === i) { g.strokeStyle = PAL.coral; g.lineWidth = 2; roundRect(g, x, 64, w, 42, 10); g.stroke(); }
      const a = it.a[i], size = a.length > 6 ? 9.5 : 12; text(g, a, x + w / 2, 85, size); if (show && isRight) text(g, 'せいかい', x + w / 2, 98, 9, '#4f8a4a');
    }
    g.fillStyle = 'rgba(255,255,255,0.4)'; roundRect(g, 60, 112, LW - 130, 4, 2); g.fill(); g.fillStyle = this.left < 3 ? PAL.coral : PAL.lamp; roundRect(g, 60, 112, (LW - 130) * clamp(this.left / QUIZ.seconds, 0, 1), 4, 2); g.fill();
    this.fx.draw(g); void LH;
  }
}
