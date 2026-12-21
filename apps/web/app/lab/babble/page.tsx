'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BABBLE_PRESETS, createBabblePlayer, conversationPlan, type BabblePlayer, type BabbleProfile } from '@/lib/moonchat/babble';

/**
 * /lab/babble — audition page for the chat "babble" voices (design/spec/moon-core/VOICE-READING.md). Not linked from the app.
 * Each character plays a cute syllable-blip per character while the line appears; made in the browser with WebAudio (free, nothing is sent anywhere).
 */
const LINES = [
  'やっほ♪なにしたい？',
  'きょうは いい てんきだね。おさんぽに いこうよ。',
  'ほんとに？ すごい！',
  'あのね、きょうは ほんとうに いろんな ことが あって、まず あさに ねぼうして、それから まいごの ねこを たすけて、さいごに おほしさまを みたんだよ。すごいでしょ？',
];
const SHORT = ['やっほ', 'おさんぽ', 'ほんとに？', 'ながい'];
const TALK = [
  { who: 'bati', text: 'やっほ♪なにしたい？' },
  { who: 'maru', text: 'きょうは いい てんきだね。' },
  { who: 'bati', text: 'おさんぽに いこうよ！' },
  { who: 'maru', text: 'ほんとに？ すごい！' },
  { who: 'bati', text: 'うん、あっちの おほしさまを みにいこう。' },
  { who: 'maru', text: 'いいね、いこう。' },
];

const css = `
.bb{--ink:#3b2f2a;--sub:#7a6a60;--bg:#fbf6ee;--card:#fffdf8;--line:#e6d9c8;--acc:#b9805a;min-height:100dvh;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,'Hiragino Sans',sans-serif;padding:max(16px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom));max-width:520px;margin:0 auto;box-sizing:border-box}
@media (prefers-color-scheme:dark){.bb{--ink:#f1e8dc;--sub:#b3a698;--bg:#1c1713;--card:#272019;--line:#3a3128;--acc:#e0a97c}}
.bb h1{font-size:18px;margin:4px 0 2px}.bb p{font-size:13px;color:var(--sub);margin:4px 0;line-height:1.6}
.bb .box{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin:12px 0}
.bb .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.bb button{font:inherit;font-size:15px;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;min-height:44px;cursor:pointer;touch-action:manipulation}
.bb button[aria-pressed=true]{background:var(--acc);color:#fff;border-color:var(--acc)}
.bb button.go{background:var(--acc);color:#fff;border-color:var(--acc)}
.bb .ch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--line)}
.bb .ch:first-of-type{border-top:0}.bb .nm{font-size:16px}.bb .nt{font-size:12px;color:var(--sub)}
.bb label{font-size:14px;display:flex;align-items:center;gap:8px;min-height:36px}
.bb input[type=range]{width:100%}
.bb .say{min-height:3.2em;font-size:17px;line-height:1.7;white-space:pre-wrap}
.bb .who{font-size:12px;color:var(--sub)}
`;

type Shown = { who: string; chars: string[]; at: number[]; t0: number }[];

export default function BabbleLab() {
  const player = useRef<BabblePlayer | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const [vol, setVol] = useState(0.5);
  const [line, setLine] = useState(1);
  const [pop, setPop] = useState(false);
  const [sparkle, setSparkle] = useState(false);
  const [sparse, setSparse] = useState(false);
  const [now, setNow] = useState(0);
  const [shown, setShown] = useState<Shown>([]);
  const stopRef = useRef<() => void>(() => {});
  const t0Ref = useRef(0);
  const raf = useRef(0);

  useEffect(() => () => { cancelAnimationFrame(raf.current); player.current?.stopAll(); }, []);

  const ensure = useCallback(async () => {
    if (!player.current) player.current = createBabblePlayer(vol);
    const ok = await player.current.unlock(); // from a tap
    setReady(ok);
    return player.current;
  }, [vol]);

  const tick = useCallback(() => { setNow((performance.now() - t0Ref.current) / 1000); raf.current = requestAnimationFrame(tick); }, []);
  const stop = useCallback(() => { cancelAnimationFrame(raf.current); stopRef.current(); player.current?.stopAll(); }, []);

  const opts = { density: sparse ? ('sparse' as const) : ('normal' as const), bubblePop: pop, sparkle };

  const playOne = async (p: BabbleProfile, who: string, text: string) => {
    stop();
    const pl = await ensure();
    pl.setVolume(vol);
    const r = pl.play(text, p, opts);
    stopRef.current = r.stop;
    t0Ref.current = performance.now() + 30; setNow(-1);
    setShown([{ who, chars: [...text], at: r.schedule.charAt, t0: 0 }]);
    raf.current = requestAnimationFrame(tick);
    setTimeout(() => cancelAnimationFrame(raf.current), (r.duration + 1) * 1000);
  };

  const playTalk = async () => {
    stop();
    const pl = await ensure();
    pl.setVolume(vol);
    const byKey = new Map(BABBLE_PRESETS.map((x) => [x.key, x]));
    const plan = conversationPlan(TALK, (w) => byKey.get(w)!.profile, opts);
    const stops = plan.map((row) => pl.play(row.text, byKey.get(row.who)!.profile, { ...opts, delay: row.start }).stop);
    stopRef.current = () => stops.forEach((s) => s());
    t0Ref.current = performance.now() + 30; setNow(-1);
    setShown(plan.map((row) => ({ who: byKey.get(row.who)!.name, chars: [...row.text], at: row.schedule.charAt, t0: row.start })));
    raf.current = requestAnimationFrame(tick);
    const end = plan[plan.length - 1];
    setTimeout(() => cancelAnimationFrame(raf.current), (end.start + end.schedule.duration + 1.5) * 1000);
  };

  const text = LINES[line];

  return (
    <main className="bb">
      <style>{css}</style>
      <h1>おしゃべりの おと</h1>
      <p>ことばが でるとき、ぽこぽこ かわいい おとが なります。ききとれない おしゃべり。ぜんぶ この たんまつの なかで つくります。</p>

      <div className="box">
        <div className="row" role="group" aria-label="ぶん">
          {SHORT.map((s, i) => (<button key={i} aria-pressed={line === i} onClick={() => setLine(i)}>{s}</button>))}
        </div>
        <p style={{ marginTop: 8 }}>{text}</p>
      </div>

      <div className="box">
        {BABBLE_PRESETS.map((c) => (
          <div className="ch" key={c.key}>
            <div><div className="nm">{c.name}</div><div className="nt">{c.note}</div></div>
            <button className="go" onClick={() => playOne(c.profile, c.name, text)} aria-label={`${c.name} きく`}>きく</button>
          </div>
        ))}
      </div>

      <div className="box">
        <div className="row"><button className="go" onClick={playTalk}>かいわ</button><button onClick={stop}>とめる</button></div>
        <div className="say" aria-live="polite" style={{ marginTop: 10 }}>
          {shown.map((s, k) => (
            <div key={k} style={{ opacity: now >= s.t0 ? 1 : 0.15 }}>
              <span className="who">{s.who}</span>{' '}
              {s.chars.map((c, i) => (now - s.t0 >= s.at[i] ? c : '')).join('')}
            </div>
          ))}
        </div>
      </div>

      <div className="box">
        <label><span style={{ whiteSpace: 'nowrap' }}>おんりょう</span><input type="range" min={0} max={1} step={0.01} value={vol} onChange={(e) => { const v = Number(e.target.value); setVol(v); player.current?.setVolume(v); }} /></label>
        <label><input type="checkbox" checked={sparse} onChange={(e) => setSparse(e.target.checked)} />おとを すくなめに</label>
        <label><input type="checkbox" checked={pop} onChange={(e) => setPop(e.target.checked)} />ふきだしが でる「ぽん」</label>
        <label><input type="checkbox" checked={sparkle} onChange={(e) => setSparkle(e.target.checked)} />スタンプの「きらっ」</label>
      </div>

      <p>おとが でないときは、サイレント（マナーモード）の スイッチと おんりょうを たしかめてね。{ready === false ? ' いま おとを ならせない じょうたいです。もういちど おしてね。' : ''}</p>
    </main>
  );
}
