'use client';

import { AnimeCutIn } from '@/components/player/stage/AnimeCutIn';
import { useEffect, useRef, useState } from 'react';
import {
  BrushUi,
  InkButton,
  InkChips,
  InkCoach,
  InkCutIn,
  InkGoldCutIn,
  InkIconButton,
  InkPanel,
  InkProgress,
  InkSpinner,
  InkToastHost,
  InkTransition,
  inkToast,
  playSe,
  BRUSHUI_SE,
  useInkGesture,
  type UiPlanet,
} from '@/components/brushui';

/**
 * /lab/brushui — the brush UI kit on every planet, for checking the look, the touch and the sounds at phone and iPad size
 * (not linked from the app). ?p=<planet> picks the planet; ?shot=1 hides the planet switcher; ?part=<id> shows one part
 * alone (buttons, chips, panel, toast, cutin, progress, coach, gesture, icons) for the screenshots.
 */
const PLANETS: UiPlanet[] = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const NAMES: Record<UiPlanet, string> = { earth: '地球', moon: '月', mercury: '水星', venus: '金星', mars: '火星', jupiter: '木星', saturn: '土星', uranus: '天王星', neptune: '海王星', pluto: '冥王星' };
const bg = (p: UiPlanet) => (p === 'uranus' || p === 'neptune' ? `/ac/stage/clean/${p}.webp` : `/ac/stage/${p === 'earth' ? 'moon' : p}.webp`);

export default function BrushUiLab() {
  const [p, setP] = useState<UiPlanet | null>(null);
  const [shot, setShot] = useState(false);
  const [part, setPart] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const pl = q.get('p') as UiPlanet | null;
    setP(pl && PLANETS.includes(pl) ? pl : 'mars');
    setShot(q.get('shot') === '1');
    setPart(q.get('part'));
  }, []);
  if (!p) return <main className="h-svh bg-[#0b0716]" />;
  return (
    <main style={{ position: 'relative', minHeight: '100svh', overflowX: 'clip', background: `#0b0716 url(${bg(p)}) center / cover fixed` }}>
      <BrushUi planet={p} style={{ position: 'relative', minHeight: '100svh', paddingBottom: 'calc(40px + env(safe-area-inset-bottom))' }}>
        {!shot && (
          <nav aria-label="星を切りかえる" style={{ position: 'sticky', top: 0, zIndex: 20, display: 'flex', gap: 4, overflowX: 'auto', padding: '8px 8px', background: 'rgba(8,6,16,.55)' }}>
            {PLANETS.map((k) => (
              <a key={k} href={`?p=${k}`} style={{ flex: 'none', padding: '6px 10px', borderRadius: 99, fontSize: 12, fontWeight: 700, color: k === p ? '#000' : '#fff', background: k === p ? '#fff' : 'rgba(255,255,255,.12)' }}>
                {NAMES[k]}
              </a>
            ))}
          </nav>
        )}
        <Parts planet={p} only={part} />
        <InkToastHost />
      </BrushUi>
    </main>
  );
}

function Section({ id, only, title, children }: { id: string; only: string | null; title: string; children: React.ReactNode }) {
  if (only && only !== id) return null;
  return (
    <div data-part={id} style={{ padding: 'calc(18px * var(--bu, 1)) calc(16px * var(--bu, 1))' }}>
      <InkPanel title={title} id={`panel-${id}`} appear={false}>
        {children}
      </InkPanel>
    </div>
  );
}

function Parts({ planet, only }: { planet: UiPlanet; only: string | null }) {
  const [chip, setChip] = useState<string | string[]>('all');
  const [multi, setMulti] = useState<string | string[]>(['song']);
  const [cut, setCut] = useState(0);
  const [sweep, setSweep] = useState(0);
  const [v, setV] = useState(0.35);
  const [lane, setLane] = useState(1);
  const [drag, setDrag] = useState(0);
  const [log, setLog] = useState('ここをスワイプ・タップ・長押し');
  const pad = useRef<HTMLDivElement>(null);
  useInkGesture(pad, {
    swipeX: true,
    swipeY: true,
    onDrag: (d, axis) => axis === 'x' && setDrag(d),
    onRelease: () => setDrag(0),
    onSwipe: (dir) => {
      setLog(`スワイプ：${{ left: '左', right: '右', up: '上', down: '下' }[dir]}`);
      if (dir === 'left') setLane((l) => Math.max(0, l - 1));
      if (dir === 'right') setLane((l) => Math.min(2, l + 1));
    },
    onTap: () => (setLog('タップ'), playSe('tap')),
    onHold: () => setLog('長押し'),
  });
  useEffect(() => {
    if (only !== 'progress') return;
    const id = setInterval(() => setV((x) => (x >= 1 ? 0 : Math.min(1, x + 0.07))), 600);
    return () => clearInterval(id);
  }, [only]);
  return (
    <>
      <Section id="buttons" only={only} title="ボタン">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'calc(14px * var(--bu, 1))', alignItems: 'center' }}>
          <InkButton size="lg" breathe onClick={() => inkToast('中に入ったよ')}>
            中に入る
          </InkButton>
          <div style={{ display: 'flex', gap: 'calc(10px * var(--bu, 1))', flexWrap: 'wrap', justifyContent: 'center' }}>
            <InkButton variant="secondary" onClick={() => inkToast('あとで見るに入れたよ')}>
              あとで見る
            </InkButton>
            <InkButton onClick={() => setCut((n) => n + 1)}>今すぐ見る</InkButton>
          </div>
          <div style={{ display: 'flex', gap: 'calc(10px * var(--bu, 1))' }}>
            <InkButton variant="quiet" size="sm" sound="cancel">
              とじる
            </InkButton>
            <InkButton variant="secondary" size="sm" disabled>
              まだ開いていない
            </InkButton>
          </div>
        </div>
      </Section>
      <Section id="icons" only={only} title="アイコンのボタン">
        <div style={{ display: 'flex', gap: 'calc(10px * var(--bu, 1))', justifyContent: 'center' }}>
          <InkIconButton label="文字で打つ">
            <Icon d="M3 7h18v10H3zM6 10h1M9 10h1M12 10h1M15 10h1M18 10h1M7 14h10" />
          </InkIconButton>
          <InkIconButton label="音を消す">
            <Icon d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6" />
          </InkIconButton>
          <InkIconButton label="もどる" sound="cancel">
            <Icon d="M15 5l-7 7 7 7" />
          </InkIconButton>
          <InkIconButton label="バティに話す" tone="light" size={56}>
            <Icon d="M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v3" />
          </InkIconButton>
        </div>
      </Section>
      <Section id="chips" only={only} title="えらぶ">
        <InkChips
          label="見るもの"
          value={chip}
          onChange={setChip}
          chips={[
            { id: 'all', label: 'みんな' },
            { id: 'oshi', label: '推し' },
            { id: 'new', label: '新着' },
            { id: 'mine', label: '自分' },
          ]}
        />
        <div style={{ height: 'calc(10px * var(--bu, 1))' }} />
        <InkChips
          multi
          label="作品の種類"
          value={multi}
          onChange={setMulti}
          chips={[
            { id: 'song', label: '曲' },
            { id: 'mv', label: 'MV' },
            { id: 'art', label: '絵' },
            { id: 'game', label: 'ゲーム' },
            { id: 'book', label: '本' },
          ]}
        />
      </Section>
      <Section id="panel" only={only} title={`ミナト★の${NAMES[planet]}のへや`}>
        <p style={{ margin: 0 }}>パネルの縁は筆のストローク。絵の上に、絵の具がひと塗り置かれたように見せる。</p>
        <div style={{ marginTop: 'calc(12px * var(--bu, 1))' }}>
          <InkPanel tone="light" title="新しい作品がとどいた" appear={false}>
            3つの作品が、あなたを待っている。
          </InkPanel>
        </div>
      </Section>
      <Section id="toast" only={only} title="おしらせ・カットイン・場面転換">
        <div style={{ display: 'flex', gap: 'calc(10px * var(--bu, 1))', flexWrap: 'wrap', justifyContent: 'center' }}>
          <InkButton variant="secondary" size="sm" onClick={() => inkToast('レコードにしまったよ')}>
            おしらせ
          </InkButton>
          <InkButton variant="secondary" size="sm" onClick={() => inkToast('推しに入れたよ', { tone: 'light' })}>
            明るいおしらせ
          </InkButton>
          <InkButton size="sm" onClick={() => setCut((n) => n + 1)}>
            カットイン
          </InkButton>
          <InkButton variant="secondary" size="sm" onClick={() => setSweep((n) => n + 1)}>
            場面転換
          </InkButton>
        </div>
      </Section>
      <Section id="progress" only={only} title="待つあいだ">
        <InkProgress value={v} label={`絵を描いているところ ${Math.round(v * 100)}%`} />
        <div style={{ display: 'flex', justifyContent: 'center', gap: 'calc(10px * var(--bu, 1))', marginTop: 'calc(14px * var(--bu, 1))' }}>
          <InkButton variant="quiet" size="sm" onClick={() => setV((x) => Math.max(0, x - 0.15))}>
            へらす
          </InkButton>
          <InkButton variant="quiet" size="sm" onClick={() => setV((x) => Math.min(1, x + 0.15))}>
            ふやす
          </InkButton>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 'calc(14px * var(--bu, 1))' }}>
          <InkSpinner label="読みこみ中" />
        </div>
      </Section>
      <Section id="coach" only={only} title="はじめてのヒント">
        <div style={{ position: 'relative', height: 'calc(170px * var(--bu, 1))' }}>
          <InkCoach text="すわると、ショーがはじまるよ" step={1} total={3} at={{ x: 0, y: 0 }} style={{ left: '50%', top: 'calc(96px * var(--bu, 1))' }} />
        </div>
      </Section>
      <Section id="gesture" only={only} title="スワイプ（左右でレーン移動）">
        <div ref={pad} data-pad style={{ position: 'relative', height: 'calc(170px * var(--bu, 1))', borderRadius: 14, background: 'rgba(0,0,0,.25)', overflow: 'hidden', userSelect: 'none' }}>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', opacity: 0.35, pointerEvents: 'none' }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ borderRight: i < 2 ? '1px dashed rgba(255,255,255,.5)' : undefined }} />
            ))}
          </div>
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: '38%',
              left: `calc(${(lane + 0.5) * 33.333}% + ${drag * 0.6}px)`,
              width: 'calc(46px * var(--bu, 1))',
              height: 'calc(46px * var(--bu, 1))',
              transform: 'translate(-50%, -50%)',
              transition: drag ? 'none' : 'left 220ms cubic-bezier(.2,.8,.2,1)',
              borderRadius: 99,
              background: 'var(--bu-light)',
              boxShadow: '0 4px 14px rgba(0,0,0,.4)',
            }}
          />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 10, textAlign: 'center', fontWeight: 700, fontSize: 'calc(13px * var(--bu, 1))', pointerEvents: 'none' }}>{log}</div>
        </div>
      </Section>
      <Section id="sounds" only={only} title="効果音">
        <div style={{ display: 'flex', gap: 'calc(6px * var(--bu, 1))', flexWrap: 'wrap', justifyContent: 'center' }}>
          {BRUSHUI_SE.map((s) => (
            <InkButton key={s} variant="quiet" size="sm" sound={null} onClick={() => playSe(s)}>
              {s}
            </InkButton>
          ))}
        </div>
      </Section>
      {/* a show's everyday anime cut-in (?part=anime; ?part=anime-out shows it leaving); ?part=anime-special: a special
          moment's, opening with the gold storm (chat climaxes only: design/quality/kit.md) */}
      {(only === 'anime' || only === 'anime-out' || only === 'anime-special') && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
          <AnimeCutIn special={only === 'anime-special'} out={only === 'anime-out'} name="ミナト★" face="/talk/user/stand.webp" colour="#e0a040" words="ゲート・オブ・マーズ" wordsKey="demo" style={{ top: '30%', left: 0, height: 'clamp(150px,30vh,300px)' }} testId="demo-anime" />
        </div>
      )}
      {/* the gold storm cut-in (client 2026-12-14); ?only=cutin-ink shows the quieter ink one (the reduced-motion fallback) */}
      {only === 'cutin-ink' ? (
        <InkCutIn run={1} title="ミナト★の新作" sub={`${NAMES[planet]}で、いま上映中`} image="/talk/user/stand.webp" ms={600000} />
      ) : (
        <InkGoldCutIn run={only === 'cutin' || only === 'cutin-text' ? 1 : cut} title="ミナト★の新作" sub={`${NAMES[planet]}で、いま上映中`} image={only === 'cutin-text' ? undefined : '/talk/user/stand.webp'} ms={only === 'cutin' || only === 'cutin-text' ? 600000 : 2400} />
      )}
      <InkTransition run={sweep} planet={planet === 'earth' ? 'moon' : planet} />
    </>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
