import Link from 'next/link';
import { ARC_JA, CHAPTERS, opensBefore, type ChapterArc } from '@obolo/shared';

/**
 * /kakunin-5798f28713 — client 2026-12-11: the journey in 24 chapters (shared/chapters.ts, the one table). Each built
 * chapter can be watched here on its own in this browser (nothing touches the account). To play a chapter on the
 * account as the members get it, a tester uses the 〔テスト〕 panel's 「N章」 (it seeds the account as if played up to
 * just before it). Chapters not written yet are greyed out.
 */
const P = '/kakunin-5798f28713/play?day=';

/** the review player's start of each chapter (the play page takes days and scene names) */
const WATCH: Record<number, { href: string; label: string }[]> = {
  1: [
    { href: `${P}1&gate=1`, label: 'チェック画面とオープニング映像から' },
    { href: `${P}1`, label: '招待状から' },
  ],
  2: [{ href: `${P}2`, label: '最初から' }],
  3: [{ href: `${P}3`, label: '最初から' }],
  4: [{ href: `${P}4`, label: '最初から' }],
  5: [{ href: `${P}5`, label: '最初から' }],
  6: [{ href: `${P}6`, label: '最初から' }],
  7: [{ href: `${P}7`, label: '最初から（ラジオはDJブースの物語モード）' }],
  8: [
    { href: `${P}8`, label: '早送り（冥王星・海王星・天王星）→ 10日目の夜' },
    { href: `${P}11`, label: '地球の神殿 → 88円 → 支払い（デモ）→ 太陽 → エクリプス → 本部の門' },
    { href: `${P}fv-pluto`, label: '入会後：はじめての冥王星' },
    { href: `${P}fv-neptune`, label: '入会後：はじめての海王星' },
    { href: `${P}fv-uranus`, label: '入会後：はじめての天王星' },
  ],
  9: [
    { href: `${P}half-S001`, label: '冬と夏のたまご（バティ2）' },
    { href: `${P}half-S002`, label: '中級ボイス（声のたね）' },
  ],
  10: [{ href: `${P}half-S003`, label: '中級アート' }],
  11: [{ href: `${P}half-S004`, label: '中級ソング' }],
  12: [{ href: `${P}half-S005`, label: '中級ムービー' }],
  13: [{ href: `${P}half-S006`, label: '中級ラジオ' }],
  14: [{ href: `${P}half-S007`, label: '中級ブック' }],
  15: [{ href: `${P}half-S008`, label: '中級ゲーム' }],
  16: [
    { href: `${P}half-S009`, label: '中級クラフト' },
    { href: `${P}half-S010`, label: 'ハーフムーン' },
  ],
};

const TOOLS: { href: string; label: string }[] = [
  { href: '/kakunin-5798f28713/parts', label: '物語の部品（会話の枠・名前札・テロップ・選択肢・ボタン・舞台）' },
  { href: '/kakunin-5798f28713/story', label: '台本（全場面・どの場面からでも）' },
  { href: '/kakunin-5798f28713/story-assets', label: '物語の素材（人物・場所・声・効果音）' },
  { href: '/lab/dj-booth?story=first', label: 'DJブースの物語モード（7章のラジオ）' },
  { href: '/lab/dj-booth?story=half', label: 'DJブースの物語モード（13章の中級ラジオ）' },
  { href: '/kakunin-5798f28713/card', label: 'オボロカード（名刺・まるいコード・ダチの申しこみ）' },
  { href: '/kakunin-5798f28713/bati-chat', label: 'バティとの会話だけ' },
  { href: '/kakunin-5798f28713/talk', label: '会話の演出（話す人のズーム・カメラ）' },
  { href: '/kakunin-5798f28713/spellbook', label: 'スペルブック' },
];

const STATUS: Record<string, string> = { built: '', partly: '作りかけ', not_yet: '未作成' };
const TONE: Record<ChapterArc, string> = { first: 'border-amber-200/30', half: 'border-sky-200/30', full: 'border-violet-200/20' };

export default function PreviewIndex() {
  return (
    <main className="min-h-svh bg-[#07060d] px-5 pb-16 pt-[calc(24px+env(safe-area-inset-top))] text-white">
      <h1 className="text-center text-lg tracking-[0.4em] text-amber-100">確認用ページ</h1>
      <p className="mt-2 text-center text-xs leading-relaxed text-white/50">
        旅は24の章です。ここでは、このブラウザだけで章を見られます（アカウントには影響しません）。
        <br />
        アカウントで本番と同じように遊ぶ時は、テスターの〔テスト〕から「N章」を選んでください。
      </p>
      {(['first', 'half', 'full'] as const).map((arc) => (
        <section key={arc} className="mt-8">
          <h2 className="mb-2 text-xs tracking-widest text-white/50">{ARC_JA[arc]}</h2>
          <div className="grid gap-2">
            {CHAPTERS.filter((c) => c.arc === arc).map((c) => (
              <div key={c.n} className={`rounded-2xl border ${TONE[arc]} bg-white/5 px-4 py-3 ${c.status === 'not_yet' ? 'opacity-40' : ''}`} data-testid={`chapter-${c.n}`}>
                <p>
                  <span className="text-amber-100">{c.n}章</span>
                  <span className="ml-2 text-sm text-white/85">{c.title}</span>
                  {STATUS[c.status] && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{STATUS[c.status]}</span>}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-white/55">{c.summary}</p>
                {c.status !== 'not_yet' && (
                  <>
                    <p className="mt-1.5 text-[10px] text-white/45">ひらく：{c.opens.join('・')}</p>
                    <p className="text-[10px] text-white/45">使う部品：{c.parts.join('・')}</p>
                    <p className="text-[10px] text-white/45">待ち時間：{c.wait}</p>
                    {c.todo && <p className="text-[10px] text-sky-200/80">作りかけ：{c.todo}</p>}
                    <p className="text-[10px] text-white/35">この章の前に開いている：{opensBefore(c.n).join('・') || 'なし'}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(WATCH[c.n] ?? []).map((w) => (
                        <Link key={w.href} href={w.href} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs">
                          ▶ {w.label}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      <h2 className="mb-2 mt-10 text-xs tracking-widest text-white/50">部品と道具</h2>
      <div className="grid gap-2">
        {TOOLS.map((j) => (
          <Link key={j.href} href={j.href} className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm">
            {j.label}
          </Link>
        ))}
      </div>
    </main>
  );
}
