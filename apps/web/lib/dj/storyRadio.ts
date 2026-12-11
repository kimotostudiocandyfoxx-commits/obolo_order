/**
 * The story's radio shows run on the Moon DJ booth itself (components/dj/MoonDjBooth.tsx, client 2026-12-11: 「最新のDJ
 * ブースがあるのでそっちを使って」) — no second booth. This file is the booth's story layer, pure and tested:
 *   - the steps {bati} / {bati2} guide (the script's own lines), what each points at, and when each is done
 *   - the first radio (M-R497, D07V-S003): 録音開始 → the left disc (the member's first Saturn kororin, else {bati} reading
 *     the song's title) → the right disc (the Mercury song) → 録音停止, no mic, a small 錬成陣 that draws itself at the end
 *   - the 中級 radio (HALF-S006): 録音開始 → the left (the first trip's song, at 135) → つなぐ (joins by itself near the end)
 *     → the pads (as you like) → 録音停止, no mic, no circle
 */
export type StoryRadioStepId = 'onair' | 'playA' | 'playB' | 'mix' | 'pads' | 'stop';
export type StoryRadioStep = { id: StoryRadioStepId; line: string; sub?: string };
export type StoryRadioState = { phase: 'cold' | 'ready' | 'onair' | 'saving' | 'done'; aPlayed: boolean; bPlayed: boolean; mixed: boolean; padsDone: boolean };

/** the step now (its index), else null when every step is done (or the booth is not started) */
export function storyRadioAt(steps: readonly StoryRadioStep[], s: StoryRadioState): number | null {
  if (s.phase === 'cold' || s.phase === 'saving' || s.phase === 'done') return null;
  const done = (id: StoryRadioStepId): boolean => {
    switch (id) {
      case 'onair':
        return s.phase === 'onair';
      case 'playA':
        return s.aPlayed;
      case 'playB':
        return s.bPlayed;
      case 'mix':
        return s.mixed;
      case 'pads':
        return s.padsDone;
      case 'stop':
        return false;
    }
  };
  const i = steps.findIndex((st) => !done(st.id));
  return i < 0 ? null : i;
}

/** the control a story step points at (the booth's data-ctl marks) */
export function storyRadioTarget(id: StoryRadioStepId): { ctl: 'onair' | 'play' | 'auto' | 'pads'; deck?: 0 | 1 } {
  if (id === 'onair' || id === 'stop') return { ctl: 'onair' };
  if (id === 'playA') return { ctl: 'play', deck: 0 };
  if (id === 'playB') return { ctl: 'play', deck: 1 };
  if (id === 'mix') return { ctl: 'auto' };
  return { ctl: 'pads', deck: 1 };
}

/** pure: the four guide lines out of the step's lines (said in order), by what they say (tested) */
export function radioGuide(lines: readonly string[]): { intro?: string; start?: string; left?: string; right?: string; stop?: string } {
  return {
    intro: lines.find((l) => /ボタン4つ/.test(l)),
    start: lines.find((l) => /録音開始/.test(l)),
    left: lines.find((l) => /左のディスク/.test(l)),
    right: lines.find((l) => /右のディスク/.test(l)),
    stop: lines.find((l) => /録音停止/.test(l)),
  };
}

/** M-R497: the first radio's four steps from {bati}'s lines (the intro said with the first) */
export function firstRadioSteps(g: ReturnType<typeof radioGuide>): StoryRadioStep[] {
  return [
    { id: 'onair', line: g.start ?? 'まず、右上の、録音開始！', sub: g.intro ?? '〔ON AIR〕を押すと、録音がはじまるよ' },
    { id: 'playA', line: g.left ?? '左のディスクを、再生！', sub: '左のデッキの ▶' },
    { id: 'playB', line: g.right ?? 'つぎ、右のディスクを、再生！', sub: '右のデッキの ▶（パッドは、曲の間に好きなだけ）' },
    { id: 'stop', line: g.stop ?? '最後に、録音停止！', sub: 'もう一度〔ON AIR〕を押すと、録音おわり' },
  ];
}

/** HALF-S006: the 中級 radio's five steps from {bati2}'s lines (in the script's order) */
export function halfRadioSteps(lines: readonly string[]): StoryRadioStep[] {
  const at = (re: RegExp, or: string) => lines.find((l) => re.test(l)) ?? or;
  return [
    { id: 'onair', line: at(/録音開始/, '右上の、録音開始を押して。'), sub: '〔ON AIR〕を押すと、録音がはじまるよ' },
    { id: 'playA', line: at(/左/, '左を、再生。'), sub: '左のデッキの ▶（最初の旅の曲が、135でながれる）' },
    { id: 'mix', line: at(/シンク/, '終わりが近づいたら……シンクを押して。'), sub: '〔つなぐ〕を押すと、ビートをそろえて、となりの曲につながるよ（押さなくても、最後でつながる）' },
    { id: 'pads', line: at(/パッド/, 'パッドも、好きな所で。'), sub: 'パッドをたたいてみよう' },
    { id: 'stop', line: at(/録音停止/, '最後に、録音停止。'), sub: 'もう一度〔ON AIR〕を押すと、録音おわり' },
  ];
}

/** a mono PCM (the mini voice) as a WAV file — so {bati}'s read title can sit on a deck like any song */
export function pcmToWav(samples: Float32Array, rate: number): ArrayBuffer {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return buf;
}
