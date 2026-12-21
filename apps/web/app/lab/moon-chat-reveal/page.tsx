'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { TYPE_CSS, TypeLine, FONT } from '@/components/moonchat/TypeLine';
import { renderPlan } from '@/lib/moonchat/adapter';
import { LINE_GAP_S, revealPlan, splitDisplayLines } from '@/lib/moonchat/reveal';
import { DEFAULT_REVEAL, REVEAL_STYLES, SPEED_PRESETS, STYLE_INFO, readStyle, saveStyle, type RevealStyle } from '@/lib/moonchat/revealStyle';
import { parseSky, skyBackground } from '@/lib/moonchat/sky';

/**
 * /lab/moon-chat-reveal (lab only): the same three lines revealed with each of the five styles side by side on the Moon-sky backdrop.
 * Tap a panel to choose it (saved in this browser; the chat uses it when no ?reveal= is given). ?auto=1 replays on load (for recordings); ?speed=1|1.6|2.5.
 */
const SAMPLES = ['こんにちは！', 'きょうは月が、とてもきれいだよ。あとで一緒に見にいこうね。', 'バティ、ありがとう！うれしいな。'];

function Lab() {
  const [pick, setPick] = useState<RevealStyle>(DEFAULT_REVEAL);
  const [speed, setSpeed] = useState<number>(1.6);
  const [run, setRun] = useState(0);
  const [only, setOnly] = useState<string | null>(null);
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const sp = Number(q.get('speed'));
    if (sp > 0) setSpeed(sp);
    setOnly(q.get('only'));
    setPick(readStyle() ?? DEFAULT_REVEAL);
    const f = () => setPortrait(window.innerHeight > window.innerWidth);
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const choose = (s: RevealStyle) => { setPick(s); saveStyle(s); };
  const again = () => setRun((n) => n + 1);
  const styles = REVEAL_STYLES.filter((s) => !only || only.split(',').includes(s));
  const solo = styles.length === 1; // one big panel (for recordings)
  const cpl = solo ? 16 : 10;
  const lines = useMemo(() => SAMPLES.map((t) => splitDisplayLines(t, cpl)), [cpl]);
  return (
    <div style={{ position: 'fixed', inset: 0, background: skyBackground(parseSky('still'), portrait), fontFamily: FONT, color: '#fff3d4', display: 'flex', flexDirection: 'column' }}>
      <style>{TYPE_CSS}</style>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '10px 14px' }}>
        <button data-replay onClick={again} style={btn(false)}>もういちど</button>
        {SPEED_PRESETS.map((p) => <button key={p.id} data-speed={p.id} onClick={() => { setSpeed(p.speed); again(); }} style={btn(Math.abs(speed - p.speed) < 0.05)}>{p.label}</button>)}
        <span style={{ fontSize: 13, opacity: 0.85 }}>えらぶ：パネルを タップ</span>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: `repeat(${portrait ? 2 : Math.min(5, styles.length)}, minmax(0, 1fr))`, gap: 10, padding: '0 14px 14px', overflowY: 'auto' }}>
        {styles.map((s) => (
          <button key={`${s}.${run}.${speed}`} data-panel={s} data-chosen={pick === s ? 1 : 0} onClick={() => choose(s)} style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', fontFamily: FONT, background: 'rgba(14,12,40,.55)', border: `3px solid ${pick === s ? '#fff3d4' : 'rgba(255,243,212,.25)'}`, borderRadius: 18, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 300 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{STYLE_INFO[s].label}{pick === s ? '　✓ えらんだ' : ''}</div>
            <div style={{ fontSize: 11, opacity: 0.75, lineHeight: 1.4 }}>{STYLE_INFO[s].blurb}</div>
            <Panel style={s} speed={speed} lines={lines} base={solo ? 36 : 20} />
          </button>
        ))}
      </div>
    </div>
  );
}

function Panel({ style, speed, lines, base }: { style: RevealStyle; speed: number; lines: string[][]; base: number }) {
  const flat = useMemo(() => lines.flat(), [lines]);
  const plan = useMemo(() => revealPlan([flat], { gap: LINE_GAP_S + 0.25, style, speed }), [flat, style, speed]);
  const ends = useMemo(() => { const e = new Set<number>(); let acc = 0; for (const m of lines) { acc += m.length; e.add(acc - 1); } return e; }, [lines]);
  return (
    <div style={{ marginTop: 6 }}>
      {plan.map((l, i) => (
        <div key={i} style={{ marginBottom: ends.has(i) ? 14 : 2 }}>
          <TypeLine plan={renderPlan({ text: l.text, speaker: { id: 'e01' }, meta: { v: 1, mood: 'calm' } })} base={base} delay={l.start} rv={{ style, speed }} />
        </div>
      ))}
    </div>
  );
}
const btn = (on: boolean): React.CSSProperties => ({ padding: '8px 14px', minHeight: 40, borderRadius: 999, border: '2px solid #fff3d4', background: on ? '#fff3d4' : 'transparent', color: on ? '#1d1633' : '#fff3d4', fontFamily: FONT, fontSize: 14, cursor: 'pointer' });

export default function MoonChatRevealPage() {
  return <Suspense fallback={null}><Lab /></Suspense>;
}
