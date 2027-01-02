import type { Art } from './art';
import { Fx } from './fx';
import { LH, LW, PAL, pearl, roundRect, sea, text, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * STORY: ものがたり (a short branching tale, kind tone). "ちいさな ほしと くらげ": the member's own animal finds a little warm star under the sea. A page of three short lines and two choices; left / right + A, or touch a choice. Every path ends kindly in one of
 * three endings (なかよし, ひかりの よる, ぐっすり), after about five pages (well under two minutes). The score is 20 per choice and 100 to 200 for the ending; the end card says which ending you found and that there are others.
 */
export type Scene = 'star' | 'jelly' | 'sleep' | 'light' | 'friends' | 'sea';
export type Node = { id: string; lines: string[]; scene: Scene; choices?: { label: string; to: string }[]; end?: { title: string; points: number } };
export const NODES: readonly Node[] = [
  { id: 'start', lines: ['うみの そこで', 'ちいさな ほしを', 'みつけたよ。'], scene: 'star', choices: [{ label: 'ひろう', to: 'pick' }, { label: 'そっと みる', to: 'look' }] },
  { id: 'pick', lines: ['ほしは ぽかぽか', 'あったかい。', 'だれの ほしかな？'], scene: 'star', choices: [{ label: 'さがしに いく', to: 'cry' }, { label: 'いっしょに ねる', to: 'sleep' }] },
  { id: 'look', lines: ['ほしは ゆらゆら', 'ひかって、おいでと', 'よんでいる。'], scene: 'star', choices: [{ label: 'ついていく', to: 'cry' }, { label: 'てを ふる', to: 'drift' }] },
  { id: 'drift', lines: ['ほしは ふわりと', 'およいで いった。', 'どこへ いくのかな。'], scene: 'sea', choices: [{ label: 'おいかける', to: 'cry' }, { label: 'みおくる', to: 'sleep' }] },
  { id: 'cry', lines: ['なみの むこうで', 'ちいさな くらげが', 'ないていた。'], scene: 'jelly', choices: [{ label: 'そばに いる', to: 'near' }, { label: 'ほしを あげる', to: 'gift' }] },
  { id: 'near', lines: ['くらげは ひとりで', 'さみしかった。', 'ふたりで ならんだ。'], scene: 'friends', choices: [{ label: 'うたを うたう', to: 'endFriends' }, { label: 'ほしを みせる', to: 'gift' }] },
  { id: 'gift', lines: ['ほしを あげると', 'くらげが ぴかぴか', 'ひかりだした！'], scene: 'light', choices: [{ label: 'いっしょに かえる', to: 'endLight' }, { label: 'うみを てらす', to: 'endLight' }] },
  { id: 'sleep', lines: ['ほしを だいて', 'すなの ベッドで', 'うとうと…'], scene: 'sleep', choices: [{ label: 'おやすみ', to: 'endSleep' }] },
  { id: 'endFriends', lines: ['ふたりの うたが', 'うみに ひろがる。', 'あたたかい よる。'], scene: 'friends', end: { title: 'なかよし', points: 200 } },
  { id: 'endLight', lines: ['ほしの ひかりで', 'うみが きらきら。', 'みんな にっこり。'], scene: 'light', end: { title: 'ひかりの よる', points: 200 } },
  { id: 'endSleep', lines: ['いい ゆめを', 'みたよ。', 'おしまい。'], scene: 'sleep', end: { title: 'ぐっすり', points: 150 } },
];
export const nodeOf = (id: string): Node => NODES.find((n) => n.id === id)!;
export const ENDINGS = NODES.filter((n) => n.end).map((n) => n.end!.title);
export class SeaStory implements MiniGame {
  readonly genre = 'story' as const; readonly name = 'ものがたり'; readonly hint = 'ひだり みぎ で えらんで おす（タッチでも）'; readonly duration = 120;
  node = 'start'; sel = 0; pts = 0; steps = 0; finished = false; private sfx: GameSound[] = []; private fx = new Fx(); private art: Art | null = null; t = 0; page = 0; path: string[] = [];
  setArt(a: Art): void { this.art = a; }
  init(_seed: number): void { this.node = 'start'; this.sel = 0; this.pts = 0; this.steps = 0; this.finished = false; this.sfx = []; this.fx.clear(); this.t = 0; this.page = 0; this.path = ['start']; }
  get cur(): Node { return nodeOf(this.node); }
  choose(i: number): boolean {
    const c = this.cur.choices?.[i]; if (!c || this.finished) return false; this.steps++; this.pts += 20; this.node = c.to; this.path.push(c.to); this.sel = 0; this.page = this.t; this.sfx.push('tick'); const n = this.cur;
    if (n.end) { this.pts += n.end.points; this.finished = true; this.sfx.push('chime'); this.fx.burst(LW / 2, 40, PAL.lamp, 14, 55, 'star'); }
    return true;
  }
  update(dt: number, c: Ctl): void {
    this.fx.update(dt); this.t += dt; if (this.finished) return; const n = this.cur.choices?.length ?? 0; if (!n || this.t - this.page < 0.7) return; // a page is shown a moment before it can be answered (no accidental double taps)
    if (c.hit.left || c.hit.up) this.sel = (this.sel + n - 1) % n; if (c.hit.right || c.hit.down) this.sel = (this.sel + 1) % n; if (c.hit.a || c.hit.b) this.choose(this.sel);
    if (c.pointer.pressed) for (let i = 0; i < n; i++) { const b = this.btn(i, n); if (c.pointer.x >= b.x && c.pointer.x <= b.x + b.w && c.pointer.y >= b.y && c.pointer.y <= b.y + b.h) { this.sel = i; this.choose(i); } }
  }
  private btn(i: number, n: number): { x: number; y: number; w: number; h: number } { const w = n === 1 ? 120 : 100, gap = 10, x = (LW - (n * w + (n - 1) * gap)) / 2 + i * (w + gap); return { x, y: 86, w, h: 24 }; }
  score(): number { return this.pts; }
  done(): boolean { return this.finished && this.t - this.page > 1.6; }
  extra(): string { const e = this.cur.end; return e ? `「${e.title}」の おわり（おわりは ${ENDINGS.length}つ）` : ''; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  private picture(g: CanvasRenderingContext2D, scene: Scene): void {
    const cx = 178, cy = 42, bob = Math.sin(this.t * 2) * 2;
    // the member's animal on the left of every page
    if (!this.art?.drawHero(g, 52, 58 + bob, 34)) pearl(g, 52, 58 + bob, 13, PAL.pink);
    const sprite = (name: string, w: number): boolean => !!this.art?.draw(g, name, cx, cy + bob, w);
    if (scene === 'star' || scene === 'sea') { if (!sprite('badge', 26)) { g.fillStyle = PAL.lamp; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 7 : 16; g.lineTo(cx + Math.cos(a) * r, cy + bob + Math.sin(a) * r); } g.closePath(); g.fill(); } }
    else if (scene === 'jelly' || scene === 'friends') { if (!sprite('jelly1', 30)) { g.fillStyle = PAL.lilac; g.beginPath(); g.arc(cx, cy + bob, 13, Math.PI, 0); g.lineTo(cx + 13, cy + bob + 2); g.lineTo(cx - 13, cy + bob + 2); g.closePath(); g.fill(); g.strokeStyle = PAL.lilac; g.lineWidth = 2; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx + k * 6, cy + bob + 2); g.quadraticCurveTo(cx + k * 6 + 3, cy + bob + 10, cx + k * 6, cy + bob + 17); g.stroke(); } } }
    else if (scene === 'light') { for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(255,247,207,${0.5 - k * 0.08})`; g.beginPath(); g.arc(cx, cy + bob, 10 + k * 7, 0, Math.PI * 2); g.fill(); } sprite('jelly3', 26); }
    else { g.fillStyle = 'rgba(255,255,255,0.55)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(cx + k * 12, cy - 10 - k * 9 - ((this.t * 8 + k * 7) % 10), 3 + k, 0, Math.PI * 2); g.fill(); } }
  }
  draw(g: CanvasRenderingContext2D): void {
    const n = this.cur; sea(g, this.t, n.scene === 'sleep' ? '#9fb2e2' : '#bfe8f0', n.scene === 'sleep' ? '#7f8ed0' : '#a9b4ea'); this.picture(g, n.scene);
    g.fillStyle = 'rgba(255,255,255,0.7)'; roundRect(g, 96, 14, 128, 58, 9); g.fill(); n.lines.forEach((l, i) => text(g, l, 160, 28 + i * 15, 11, PAL.ink));
    const ch = n.choices ?? []; ch.forEach((c, i) => { const b = this.btn(i, ch.length), on = this.sel === i; g.fillStyle = on ? '#fdf6d8' : 'rgba(255,255,255,0.85)'; roundRect(g, b.x, b.y, b.w, b.h, 11); g.fill(); if (on) { g.strokeStyle = PAL.coral; g.lineWidth = 2; roundRect(g, b.x, b.y, b.w, b.h, 11); g.stroke(); } text(g, c.label, b.x + b.w / 2, b.y + b.h / 2 + 1, c.label.length > 7 ? 9.5 : 11.5); });
    this.fx.draw(g); void LH;
  }
}
