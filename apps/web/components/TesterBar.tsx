'use client';

import { isMarsFilm, setMarsFilm } from '@/lib/player/marsFilm';
import { brushChatOn, setBrushChat } from '@/lib/talk/chatStyle';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROUTES } from '@/lib/core/newWorld';
import { ARC_JA, CHAPTERS, chapter as chapterAt, chapterOf, opensBefore, type DachiThreadView, type Me } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useHalf } from '@/lib/half/useHalf';
import { setAcSample, useAcSample } from '@/lib/acHome/sample';

/**
 * The tester entrance (docs/本番の状態.md 「テスターの入口」): a small pill at the right edge, only for an account on the
 * server's allowlist (Me.tester). Client 2026-12-11: the journey is 24 chapters (shared/chapters.ts, the one table) —
 * its panel starts any chapter built so far (the account as if played up to just before it, with what is open listed),
 * 〔コスモス後〕 (everything open), 〔次の章へ〕, starts over, and goes straight to the Moon atelier / {bati}'s talk / the ダチ. Hidden while a
 * talk's keyboard is up (<html data-typing>), so it never sits over the input. Everything goes through the real API
 * (POST /me/tester/*): the daily caps stay on.
 */

/**
 * The member-facing screens of the new world (login / profile flow, plaza, friends, chat, profile sheet, account) never carry the tester pill: it drives the OLD journey
 * (chapters, mana top-up, look-again) and showed up as a black 「テスト」 tab at the right edge of the production profile screen for an account on the old allowlist.
 */
export const testerBarHiddenOn = (path: string | null): boolean => !!path && [ROUTES.login, ROUTES.enter, ROUTES.friends, ROUTES.chat, ROUTES.me, ROUTES.temple, '/account', '/recover-core', '/reset'].some((r) => path === r || path.startsWith(`${r}/`));

/** this device's story progress (the scene inside a day): a jumped-to day starts from its beginning */
const STORY_KEYS = [/^obolo\.story\.day/, /^obolo\.after\./, /^obolo\.lap2\./, /^obolo\.kororinArrived$/, /^obolo\.demo\.eggReady/];
/** kept by 〔最初から〕 on this device: the login, the operator token, the agreement and the sound settings */
const KEEP_ON_RESET = [/^obolo\.token$/, /^obolo\.lookAdmin$/, /^obolo\.admin/, /^obolo\.consent/, /^obolo\.birthYear$/, /^obolo\.talk\.muted$/, /^obolo\.story\.mix$/];

function forget(match: (k: string) => boolean) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('obolo.') && match(k)) localStorage.removeItem(k);
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('obolo.') && match(k)) sessionStorage.removeItem(k);
  } catch {
    /* storage unavailable */
  }
}

/** where the account is now, in the panel's words */
function where(me: Me, halfStep = 0): string {
  const n = chapterOf({ journeyDay: me.journeyDay, orderedAt: me.orderedAt, halfStep });
  const c = chapterAt(n);
  return `${n}章${c ? ` ${c.title}` : ''}${me.journeyCompletedAt ? '（おわり・つぎ待ち）' : ''}`;
}

const ARC_TONE = { first: 'bg-white/10', half: 'bg-sky-300/15', full: 'bg-violet-300/10' } as const;

export function TesterBar() {
  const { me, setMe } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [dachi, setDachi] = useState<DachiThreadView[]>([]);
  const [picked, setPicked] = useState<number | 'cosmos' | null>(null);
  const acSample = useAcSample();
  const { half } = useHalf();

  const path = usePathname();
  const tester = !!me?.tester;
  const batiAc = me?.story?.['sys.batiAc'] === '1';
  const acPersona = me?.story?.['sys.acPersona'] === '1';
  const persona7 = me?.story?.['sys.persona7'] === '1';
  const p7types = me?.story?.['sys.p7types'] === '1';
  const bankVoice = me?.story?.['sys.bankvoice'] === '1';
  // client 2026-12-13: this tester's own ポーチ (the 8-yen market), until the client's OK for everyone
  const pouchMine = me?.story?.['sys.pouch'] === '1';
  const [marsFilm, setMarsFilmState] = useState(false);
  useEffect(() => setMarsFilmState(isMarsFilm()), []);
  // client 2026-12-13: 「筆」のチャット — this device's switch (〔コスモス後〕 has it on already)
  const [brushChat, setBrushChatState] = useState(false);
  useEffect(() => setBrushChatState(brushChatOn()), []);
  useEffect(() => {
    if (!open || !tester) return;
    let alive = true;
    getApi()
      .dachiThreads()
      .then((l) => alive && setDachi(l))
      .catch(() => alive && setDachi([]));
    return () => {
      alive = false;
    };
  }, [open, tester, me?.journeyDay]);

  if (!me || !tester || testerBarHiddenOn(path)) return null;
  const now = chapterOf({ journeyDay: me.journeyDay, orderedAt: me.orderedAt, halfStep: half?.step ?? 0 });

  /** one action: the server first, then this device's story progress, then the top (the day starts from there) */
  const run = async (label: string, call: () => Promise<Me>, after: 'home' | 'stay', clear: 'story' | 'all' | 'none') => {
    setBusy(true);
    setMsg(null);
    try {
      const u = await call();
      setMe(u);
      if (clear !== 'none') forget(clear === 'all' ? (k) => !KEEP_ON_RESET.some((r) => r.test(k)) : (k) => STORY_KEYS.some((r) => r.test(k)));
      setMsg(`${label}：いま ${where(u)}`);
      if (after === 'home') window.location.assign('/');
    } catch (e) {
      setMsg(`できなかった：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
      setConfirmReset(false);
      setPicked(null);
    }
  };
  const api = getApi();
  const btn = 'rounded-full px-3 py-1.5 text-xs disabled:opacity-40';

  return (
    <div className="fixed right-0 top-[38%] z-[470] [html[data-typing]_&]:hidden">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          aria-label="テスター"
          className="rounded-l-full border border-r-0 border-amber-200/40 bg-black/70 px-2 py-1.5 text-[10px] font-bold tracking-widest text-amber-100/90 backdrop-blur"
        >
          テスト
        </button>
      ) : (
        <div className="mr-2 max-h-[70svh] w-[min(18rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-amber-200/30 bg-[#0b0a14]/95 p-3 text-white shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold tracking-widest text-amber-100">テスター</p>
            <button onClick={() => setOpen(false)} aria-label="とじる" className="h-7 w-7 rounded-full bg-white/10 text-sm">
              ×
            </button>
          </div>
          <p className="mt-1 text-[11px] text-white/60">いま：{where(me, half?.step ?? 0)}</p>

          <p className="mt-3 text-[11px] text-white/60">章から始める（その章の直前まで遊んだ状態にします）</p>
          {(['first', 'half', 'full'] as const).map((arc) => (
            <div key={arc} className="mt-1.5">
              <p className="text-[10px] text-white/45">{ARC_JA[arc]}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {CHAPTERS.filter((c) => c.arc === arc).map((c) => (
                  <button
                    key={c.n}
                    disabled={busy || c.status === 'not_yet'}
                    onClick={() => setPicked(c.n)}
                    title={c.status === 'not_yet' ? '未作成' : c.title}
                    data-testid={`tester-chapter-${c.n}`}
                    className={`${btn} h-8 min-w-8 px-1.5 ${now === c.n ? 'bg-amber-300 font-bold text-black' : ARC_TONE[arc]} ${c.status === 'not_yet' ? 'line-through' : ''}`}
                  >
                    {c.n}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button disabled={busy} onClick={() => setPicked('cosmos')} className={`${btn} mt-2 w-full bg-amber-400 font-bold text-black`} data-testid="tester-cosmos">
            コスモス後（全部の機能が開いた状態）
          </button>
          {picked !== null && (
            <div className="mt-2 rounded-xl border border-amber-200/30 bg-white/5 p-2" data-testid="tester-picked">
              <p className="text-xs font-bold text-amber-100">{picked === 'cosmos' ? 'コスモス後' : `${picked}章 ${chapterAt(picked)?.title ?? ''}`}</p>
              {picked !== 'cosmos' && <p className="mt-1 text-[10px] leading-relaxed text-white/60">{chapterAt(picked)?.summary}</p>}
              <p className="mt-1.5 text-[10px] text-white/50">この時点で開いているもの</p>
              <p className="text-[10px] leading-relaxed text-white/75">{(picked === 'cosmos' ? opensBefore(17) : opensBefore(picked)).join('・') || 'まだ何もない（最初）'}</p>
              {picked !== 'cosmos' && chapterAt(picked)?.todo && <p className="mt-1 text-[10px] text-sky-200/80">作りかけ：{chapterAt(picked)?.todo}</p>}
              <p className="mt-1.5 text-[10px] leading-relaxed text-rose-100/80">いまの旅・バティ・作品は消えて、この章の最初から始めます（アカウントとダチは残ります）。</p>
              <div className="mt-2 flex gap-2">
                <button
                  disabled={busy}
                  onClick={() => run(picked === 'cosmos' ? 'コスモス後にした' : `${picked}章から`, () => api.testerChapter(picked), 'home', 'all')}
                  className={`${btn} flex-1 bg-amber-300 font-bold text-black`}
                  data-testid="tester-start"
                >
                  ここから始める
                </button>
                <button disabled={busy} onClick={() => setPicked(null)} className={`${btn} flex-1 bg-white/10`}>
                  やめる
                </button>
              </div>
            </div>
          )}

          <button
            disabled={busy || now >= 16}
            onClick={() => (now < 8 ? run('次の章へ', () => api.testerNext(), 'home', 'story') : run(`${now + 1}章へ`, () => api.testerChapter(now + 1), 'home', 'all'))}
            className={`${btn} mt-3 w-full bg-white/15`}
          >
            次の章へ
          </button>

          <button disabled={busy} onClick={() => run('88マナ入れた', () => api.testerMana(), 'stay', 'none')} className={`${btn} mt-2 w-full bg-white/10 font-bold`}>
            マナ +88
          </button>
          <button disabled={busy} onClick={() => run('ペルソナを作り直せるようにした', () => api.testerLookAgain(), 'stay', 'none')} className={`${btn} mt-2 w-full bg-white/10 font-bold`}>
            ペルソナを作り直す
          </button>
          <p className="mt-1 text-[10px] leading-relaxed text-white/45">2章の器の水で、ペルソナをもう一度作れるようにします（日にちはそのまま）</p>
          {/* client 2026-12-11: this tester's own Bati births (1体目・2体目) in the new AC touch, before it is on for everyone */}
          <button
            disabled={busy}
            onClick={() => (batiAc ? run('バティを今の絵にもどした', () => api.testerBatiAc(false), 'stay', 'none') : run('バティを新しい絵にした', () => api.testerBatiAc(true), 'stay', 'none'))}
            className={`${btn} mt-2 w-full font-bold ${batiAc ? 'bg-sky-300 text-black' : 'bg-white/10'}`}
            data-testid="tester-bati-ac"
          >
            {batiAc ? 'バティを新しい絵で：オン' : 'バティを新しい絵で'}
          </button>
          <p className="mt-1 text-[10px] leading-relaxed text-white/45">これから生まれるバティ（1体目・2体目）を、新しい世界の絵で描きます（このアカウントだけ）</p>
          {/* client 2026-12-12 (AC art, step 3): this tester's own AC persona (the look gacha paints the planet's AC types) */}
          <button
            disabled={busy}
            onClick={() => (acPersona ? run('新しい世界の姿をオフにした', () => api.testerAcPersona(false), 'stay', 'none') : run('新しい世界の姿をオンにした', () => api.testerAcPersona(true), 'stay', 'none'))}
            className={`${btn} mt-2 w-full font-bold ${acPersona ? 'bg-sky-300 text-black' : 'bg-white/10'}`}
            data-testid="tester-ac-persona"
          >
            {acPersona ? '新しい世界の姿：オン' : '新しい世界の姿'}
          </button>
          {acPersona && (
            <button disabled={busy} onClick={() => run('新しい世界の姿を描きなおしている', () => api.testerAcPersona(true, true), 'stay', 'none')} className={`${btn} mt-2 w-full bg-white/10 font-bold`} data-testid="tester-ac-persona-again">
              新しい世界の姿を描きなおす
            </button>
          )}
          <p className="mt-1 text-[10px] leading-relaxed text-white/45">
            自分の姿を新しい世界の絵で作ります（立ち姿と飛ぶ姿、このアカウントだけ）。オンのあいだ、器の水の8つの姿も新しい世界の絵になります{me?.acPersona ? '（できています）' : ''}
          </p>

          {/* client 2026-12-13 (persona v7): this tester's own Day 2 personas made from their face (on in 〔コスモス後〕 anyway) */}
          <button
            disabled={busy}
            onClick={() => (persona7 ? run('新しいペルソナをオフにした', () => api.testerPersona7(false), 'stay', 'none') : run('新しいペルソナをオンにした', () => api.testerPersona7(true), 'stay', 'none'))}
            className={`${btn} mt-2 w-full font-bold ${persona7 ? 'bg-sky-300 text-black' : 'bg-white/10'}`}
            data-testid="tester-persona7"
          >
            {persona7 ? '新しいペルソナ：オン' : '新しいペルソナ'}
          </button>
          <p className="mt-1 text-[10px] leading-relaxed text-white/45">月の2日目で、顔をうつすとキモリンと同じフード姿が生まれます（フードの色・お面も選べる、このアカウントだけ。コスモス後はいつもオン）</p>
          {/* client 2026-12-14: the 16 persona types (kept for a later unlock) instead of the start look */}
          <button
            disabled={busy}
            onClick={() => (p7types ? run('8タイプをオフにした', () => api.testerP7Types(false), 'stay', 'none') : run('8タイプをオンにした', () => api.testerP7Types(true), 'stay', 'none'))}
            className={`${btn} mt-2 w-full font-bold ${p7types ? 'bg-sky-300 text-black' : 'bg-white/10'}`}
            data-testid="tester-p7types"
          >
            {p7types ? '8タイプ：オン' : '8タイプ'}
          </button>
          <p className="mt-1 text-[10px] leading-relaxed text-white/45">キモリンのフードのかわりに、8つのペルソナから選べます（あとで解放する予定のもの、このアカウントだけ）</p>

          {/* client 2026-12-14 〔声のバンク〕: chat read aloud in our stock voices (shared bankVoice.ts), this account only */}
          <button
            disabled={busy}
            onClick={() => (bankVoice ? run('声のバンクをオフにした', () => api.testerBankVoice(false), 'stay', 'none') : run('声のバンクをオンにした', () => api.testerBankVoice(true), 'stay', 'none'))}
            className={`${btn} mt-2 w-full font-bold ${bankVoice ? 'bg-sky-300 text-black' : 'bg-white/10'}`}
            data-testid="tester-bankvoice"
          >
            {bankVoice ? '声のバンク：オン' : '声のバンク'}
          </button>
          <p className="mt-1 text-[10px] leading-relaxed text-white/45">チャットの言葉を、うちで用意した声で読み上げます（声と高さ・はやさ・キャラはチャットの設定で選べます）</p>

          {/* client 2026-12-13: the ポーチ and the 8-yen market, this account only */}
          <div className="mt-3 border-t border-white/10 pt-3">
            <button
              disabled={busy}
              onClick={() => run(pouchMine ? 'ポーチをオフにした' : 'ポーチをオンにした', () => api.testerPouch(!pouchMine), 'stay', 'none')}
              className={`${btn} w-full font-bold ${pouchMine ? 'bg-amber-300 text-black' : 'bg-white/10'}`}
              data-testid="tester-pouch"
            >
              {pouchMine ? 'ポーチ：オン' : 'ポーチ'}
            </button>
            <p className="mt-1 text-[10px] leading-relaxed text-white/45">お財布（ポーチ）と、作品を8円で売り買いする仕組みを試します（このアカウントだけ・チャージにお金はかかりません）</p>
          </div>

          {/* client 2026-12-13: 「筆」のチャット — the new free chat style (the default where it is on), this device only */}
          <div className="mt-3 border-t border-white/10 pt-3" data-testid="tester-brush-chat">
            <button
              onClick={() => {
                setBrushChat(!brushChat);
                setBrushChatState(!brushChat);
              }}
              className={`${btn} w-full font-bold ${brushChat ? 'bg-amber-200 text-black' : 'bg-white/10'}`}
            >
              {brushChat ? '筆のチャット：オン' : '筆のチャット'}
            </button>
            <p className="mt-1 text-[10px] leading-relaxed text-white/45">チャットの演出に「筆」が増えて、はじめから「筆」になります（この端末だけ）</p>
          </div>

          {/* client 2026-12-12: 火星の「映画みたい」ためし — the drive-in and the UFO chase drawn as a film, this device only */}
          <div className="mt-3 border-t border-white/10 pt-3" data-testid="tester-mars-film">
            <button
              onClick={() => {
                setMarsFilm(!marsFilm);
                setMarsFilmState(!marsFilm);
              }}
              className={`${btn} w-full font-bold ${marsFilm ? 'bg-amber-200 text-black' : 'bg-white/10'}`}
            >
              {marsFilm ? '火星の映画モード：オン' : '火星の映画モード'}
            </button>
            <div className="mt-1.5 flex gap-1.5">
              <Link href="/mars" onClick={() => setOpen(false)} className={`${btn} flex-1 bg-white/10 text-center`}>
                火星へ
              </Link>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-white/45">火星の席（ドライブインシアター）と、乗り物の「旅」（3体のムーフォーから選ぶ）をためせます。この端末だけ。オフでいつもの絵にもどります</p>
          </div>

          {/* client 2026-12-11 (AC art, step 2): the new home template filled with the 8 sample personas, this device only */}
          <div className="mt-3 border-t border-white/10 pt-3" data-testid="tester-ac">
            <button onClick={() => setAcSample(!acSample)} className={`${btn} w-full font-bold ${acSample ? 'bg-sky-300 text-black' : 'bg-white/10'}`}>
              {acSample ? '新しいホームの見本：オン' : '新しいホームの見本（8人）'}
            </button>
            <div className="mt-1.5 flex gap-1.5">
              <Link href="/moon?tab=dachi" onClick={() => setOpen(false)} className={`${btn} flex-1 bg-white/10 text-center`}>
                月の神殿
              </Link>
              <Link href="/jupiter" onClick={() => setOpen(false)} className={`${btn} flex-1 bg-white/10 text-center`}>
                木星
              </Link>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-white/45">見本の8人を、月の神殿と木星のホームに並べます（この端末だけ。もう一度押すと元に戻ります）</p>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <p className="text-[11px] text-white/60">すぐ行く</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Link href="/moon" onClick={() => setOpen(false)} className={`${btn} bg-white/10`}>
                月（ダチとバティ）
              </Link>
              <Link href="/moon?thread=bati" onClick={() => setOpen(false)} className={`${btn} bg-white/10`}>
                バティと話す
              </Link>
              {dachi.map((t) => (
                <Link key={t.id} href={`/moon?thread=${encodeURIComponent(t.id)}`} onClick={() => setOpen(false)} className={`${btn} bg-white/10`}>
                  ダチ：{t.name}
                </Link>
              ))}
              <Link href="/earth" onClick={() => setOpen(false)} className={`${btn} bg-white/10`}>
                オボロカード
              </Link>
            </div>
            {dachi.length === 0 && <p className="mt-1 text-[10px] text-white/45">ダチは3日目から（〔全部ひらく〕でも出ます）</p>}
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            {!confirmReset ? (
              <button disabled={busy} onClick={() => setConfirmReset(true)} className={`${btn} w-full bg-rose-500/20 text-rose-100`}>
                最初から
              </button>
            ) : (
              <div className="rounded-xl bg-rose-500/10 p-2">
                <p className="text-[11px] leading-relaxed text-rose-100">
                  1日目の前に戻します。旅・バティ・バティとの話・月の作品・姿は消えます。アカウント・ログイン・ダチは残ります。いいですか？
                </p>
                <div className="mt-2 flex gap-2">
                  <button disabled={busy} onClick={() => run('最初からにした', () => api.testerReset(), 'home', 'all')} className={`${btn} flex-1 bg-rose-500 font-bold text-white`}>
                    消して最初から
                  </button>
                  <button disabled={busy} onClick={() => setConfirmReset(false)} className={`${btn} flex-1 bg-white/10`}>
                    やめる
                  </button>
                </div>
              </div>
            )}
          </div>

          {busy && <p className="mt-2 text-[11px] text-amber-100/80">少し待ってね…</p>}
          {msg && <p className="mt-2 text-[11px] text-white/70">{msg}</p>}
        </div>
      )}
    </div>
  );
}
