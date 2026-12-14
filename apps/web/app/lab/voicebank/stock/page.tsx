'use client';

import { BANK_STYLE, BANK_VOICES, type BankReading, type BankVoiceId } from '@obolo/shared';
import { useRef, useState } from 'react';
import { loadBank2, plan2, render2, mouthOf } from '@/lib/voicebank/bank2';

/**
 * /lab/voicebank/stock (client 2026-12-14): chat lines in OUR stock voices (cute, slightly high; designed for the app, no
 * real person), made on this phone from each voice's bank — the clear style the client chose (「V6」: whole words, VCV
 * joins, clear onsets). Round 2: the banks are made in BANK_STYLE (higher, faster); here a little lower / as made / a
 * little higher to compare. The readings are the
 * server's (OpenJTalk) for these lines; in the app the server adds them to each spoken message.
 */
const SAMPLES: { text: string; reading: BankReading }[] = [
  {"text": "おはよう！今日もいい天気だね。", "reading": {"kana": "オハヨー！キョーモイイテンキダネ。", "accent": [0, 1, 1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0]}},
  {"text": "ねえ、さっきの曲すごくよかったよ！", "reading": {"kana": "ネー、サッキノキョクスゴクヨカッタヨ！", "accent": [1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0]}},
  {"text": "え、ほんとに？ありがとう。", "reading": {"kana": "エ、ホントニ？アリガトー。", "accent": [1, 0, 1, 1, 1, 0, 1, 0, 0, 0]}},
  {"text": "土星のライブ、一緒に行こうよ。", "reading": {"kana": "ドセーノライブ、イッショニイコーヨ。", "accent": [0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0]}},
  {"text": "ちょっと待ってて、すぐ戻るね。", "reading": {"kana": "チョットマッテテ、スグモドルネ。", "accent": [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0]}},
  {"text": "あしたの放課後、図書館で待ち合わせしよう。", "reading": {"kana": "アシタノホーカゴ、トショカンデマチアワセシヨー。", "accent": [0, 1, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0]}},
  {"text": "新しいスニーカーを買ったんだけど、色が派手すぎたかも。", "reading": {"kana": "アタラシイスニーカーヲカッタンダケド、イロガハデスギタカモ。", "accent": [0, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0]}},
  {"text": "駅前のパン屋さん、めっちゃおいしかった！", "reading": {"kana": "エキマエノパンヤサン、メッチャオイシカッタ！", "accent": [0, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 0]}},
  {"text": "宿題終わった？数学の問題むずかしくない？", "reading": {"kana": "シュクダイオワッタ？スーガクノモンダイムズカシクナイ？", "accent": [0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0]}},
  {"text": "週末は雨みたいだから、映画でも見に行かない？", "reading": {"kana": "シューマツワアメミタイダカラ、エーガデモミニイカナイ？", "accent": [0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 1]}},
];
const KEYS = [
  { label: `+${BANK_STYLE.key - 2}`, pitch: BANK_STYLE.key - 2 },
  { label: `+${BANK_STYLE.key}`, pitch: BANK_STYLE.key },
  { label: `+${BANK_STYLE.key + 2}`, pitch: BANK_STYLE.key + 2 },
];

export default function StockVoiceLab() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [voice, setVoice] = useState<BankVoiceId>('hoshi');
  const [key, setKey] = useState(1);
  const [speed, setSpeed] = useState<number>(BANK_STYLE.tempo);
  const [character, setCharacter] = useState(0);
  const [line, setLine] = useState(0);
  const [info, setInfo] = useState('');
  const [segs, setSegs] = useState(0);
  const [vowel, setVowel] = useState('');

  const play = async () => {
    const ctx = (ctxRef.current ??= new AudioContext());
    void ctx.resume();
    const t0 = performance.now();
    const bank = await loadBank2(ctx, voice);
    const t1 = performance.now();
    const spec = { pitch: KEYS[key].pitch, speed };
    const p = plan2(bank, SAMPLES[line].reading, spec);
    const start = ctx.currentTime + 0.05;
    render2(ctx, bank, p, character, ctx.destination, start);
    setSegs(p.segs.length);
    setInfo(`バンク ${Math.round(t1 - t0)} ms・合成 ${(performance.now() - t1).toFixed(1)} ms・${p.morae} 音・${p.segs.length} かけら・${p.total.toFixed(1)} 秒`);
    for (const m of mouthOf(p)) setTimeout(() => setVowel(m.vowel), (start - ctx.currentTime + m.t) * 1000);
    setTimeout(() => setVowel(''), (start - ctx.currentTime + p.total) * 1000);
  };

  const btn = (on: boolean) => ({ flex: 1, padding: 10, background: on ? '#c8553d' : '#3a2c3f', color: '#fff', border: 0, borderRadius: 8 });
  return (
    <main style={{ minHeight: '100dvh', padding: 16, background: '#1b1420', color: '#f4ead8', fontFamily: 'sans-serif' }}>
      <h1 style={{ fontSize: 20 }}>声のバンク（うちの声で読み上げ・1通0円）</h1>
      <p style={{ fontSize: 12, opacity: 0.7 }}>アプリのために作った声です（実在の人の声ではありません）。読み上げはこのスマホの中で作ります。</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, margin: '12px 0' }}>
        {BANK_VOICES.map((v) => (
          <button key={v.id} onClick={() => setVoice(v.id)} style={btn(voice === v.id)} title={v.note} data-testid={`stock-voice-${v.id}`}>
            {v.ja}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, margin: '8px 0' }}>
        {KEYS.map((k, i) => (
          <button key={k.label} onClick={() => setKey(i)} style={btn(key === i)} data-testid={`stock-key-${i}`}>
            キー {k.label}
          </button>
        ))}
      </div>
      <label style={{ display: 'block', fontSize: 13 }}>
        はやさ {speed.toFixed(2)}
        <input type="range" min={1} max={1.6} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ width: '100%' }} />
      </label>
      <label style={{ display: 'block', fontSize: 13 }}>
        キャラ（まるく ↔ きらっと） {character.toFixed(1)}
        <input type="range" min={-1} max={1} step={0.1} value={character} onChange={(e) => setCharacter(Number(e.target.value))} style={{ width: '100%' }} />
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
        {SAMPLES.map((s, i) => (
          <button key={s.text} onClick={() => setLine(i)} style={{ fontSize: 12, padding: '4px 8px', background: line === i ? '#e0b04a' : undefined }}>
            {s.text.slice(0, 10)}…
          </button>
        ))}
      </div>
      <p style={{ fontSize: 16, margin: '8px 0' }}>{SAMPLES[line].text}</p>
      <button onClick={() => void play()} style={{ width: '100%', padding: 14, fontSize: 18, background: '#e0b04a', border: 0, borderRadius: 10 }} data-testid="stock-play" data-segs={segs}>
        読み上げる
      </button>
      <p style={{ fontSize: 12, marginTop: 8 }} data-testid="stock-info">{info}</p>
      <div style={{ fontSize: 40, textAlign: 'center', height: 56 }} data-vowel={vowel}>
        {vowel && vowel !== 'rest' ? vowel : ' '}
      </div>
    </main>
  );
}
