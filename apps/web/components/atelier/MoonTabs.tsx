'use client';

import { MicMark } from '@/components/dachi/ChatDock';
import { useEffect, useRef, useState } from 'react';
import { HALL_ROWS, MOON_ZONES, MOON_ZONES_EYE, strollSlots } from '@/lib/talk/zones';
import { placeLabels, type LabelFig, type LabelSpot, type Rect } from '@/lib/talk/labels';
import { SelfBack, selfBackRects } from '@/components/talk/SelfBack';
import { dachiZones } from '@obolo/shared';
import { OboloCardPanel } from '@/components/dachi/OboloCardPanel';
import { GLASS } from '@/components/talk/TalkScene';
import { useAuth } from '@/lib/auth';
import { characterLook, PLACE_BG, toneOf } from '@/lib/talk/looks';
import { isFriendStandIn, silhouetteLook } from '@/lib/talk/silhouette';
import { MoonShelf } from './Drawers';
import type { ViewItem } from './BluenaView';
import { filterShelf, kindsPresent, madeWhen, rowActions, SHELF_WORD, type ShelfKind } from '@/lib/bluena/find';
import { markOf } from '@/lib/finds/marks';
import { useClips } from '@/lib/clip/useClip';
import { DeviceButton } from './DeviceButton';
import { BluenaClip, ClipRows } from './BluenaClip';
import { StorageBar, STORAGE_EVENT } from '@/components/bluena/StorageBar';
import { DachiHistory } from './DachiHistory';
import type { Work } from './work';
import { KindMark } from './WorkCard';
import { KIND_WORD } from './intent';
import { findAll, KIND_PLANET, PLANET_COLOR, type Found } from '@/lib/finds/works';
import { useMarks } from '@/lib/finds/marks';
import { StarButton, useMarkRing } from '@/components/finds/MarkRing';
import { openKinds } from '@/lib/atelier/unlock';
import { useAtelierCtx } from './ctx';
import type { RenderThread, ThreadInfo } from './threads';
import { ownBack } from '@/lib/talk/ownBack';
import { MoonLetter } from '@/components/dachi/MoonLetter';
import { getApi } from '@/lib/api';
import type { DachiGroupView, DachiHistoryRow } from '@obolo/shared';
import { CreateGroupSheet, GroupLantern, type GroupFriend } from '@/components/dachi/GroupSheets';
import { groupThreadId } from '@/lib/dachi/groupThread';
import { useHeads, type Head } from '@/lib/talk/figureBox';
import { BluenaCarousel } from '@/components/bluena/BluenaCarousel';
import { whenShort } from './DachiHistory';
import { AcHomeScene, specialHasPersona, type AcMember } from '@/components/acHome/AcHomeScene';
import { acShownCount } from '@/lib/acHome/layout';
import { acStageFor } from '@/lib/acHome/stages';
import { SAMPLE_AC_PEOPLE } from '@/lib/acHome/personas';
import { useAcSample } from '@/lib/acHome/sample';

/** the Moon chat's three tabs (client 2026-11-24), kept in the URL as ?tab= (none = {bati}) */
export type MoonTab = 'bati' | 'dachi' | 'bluena';
export const tabOf = (v: string | null): MoonTab => (v === 'dachi' || v === 'bluena' ? v : 'bati');

/**
 * The small segmented control under the Moon chat's bar: ダチ | {bati}'s name | ブルーナ (R9). ブルーナ only once Bluena is
 * handed over (day 3, D04-S002; there is no Bluena before — M-R212).
 */
export function MoonTabs({ tab, bati, unread, onTab }: { tab: MoonTab; bati: string; /** a ダチ thread not heard yet */ unread?: boolean; onTab: (t: MoonTab) => void }) {
  // R10 (client): ダチ | {bati}, {bati} the default — Bluena is a device now (BluenaDevice, from the header's button)
  const tabs: [MoonTab, string][] = [
    ['dachi', 'ダチ'],
    ['bati', bati || 'バティ'],
  ];
  return (
    <div role="tablist" aria-label="月の会話" className="flex h-[44px] items-stretch rounded-full border border-[rgba(240,215,150,.35)] bg-[rgba(10,14,44,.6)] p-[3px] shadow-[0_0_18px_rgba(160,180,255,.18)] backdrop-blur-[10px]" data-testid="moon-tabs">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          role="tab"
          aria-selected={tab === id}
          onClick={() => tab !== id && onTab(id)}
          className={`relative min-w-[84px] max-w-[140px] truncate rounded-full px-4 text-[14px] font-bold tracking-[0.06em] transition-colors ${tab === id ? 'bg-[linear-gradient(180deg,#fff6dc,#e9d7a6)] text-[#1a1430] shadow-[0_0_12px_rgba(255,220,150,.35)]' : 'text-[#dfe4ff]/85'}`}
        >
          {label}
          {id === 'dachi' && unread && tab !== 'dachi' && <span className="absolute right-2 top-1.5 h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(255,210,120,.9)]" aria-label="まだ読んでいない" />}
        </button>
      ))}
    </div>
  );
}

/** the small bar of a tab that is not a talk: ← back, the title, and the tabs under it (the same place as the talk's) */
function TabBar({ title, onBack, banner, right, onList, listNew }: { title: string; onBack?: () => void; banner: React.ReactNode; right?: React.ReactNode; /** R10: ≡ the conversations (as the Bati tab's) */ onList?: () => void; /** client 2026-12-09: new lines in some talk since you last looked (a glow on ≡, never a read mark to anyone) */ listNew?: boolean }) {
  return (
    <div className="relative z-[20] shrink-0">
      <header className="flex items-center gap-2.5 px-3.5 py-2.5">
        {onBack ? (
          <button onClick={onBack} aria-label="もどる" className={GLASS}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : (
          <span className="w-[42px]" />
        )}
        {onList && (
          <button onClick={onList} aria-label={listNew ? '会話の一覧を開く（新しい便りあり）' : '会話の一覧を開く'} className={`${GLASS} relative`} data-testid="dachi-history-button">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d="M4 7h16M4 12h11M4 17h7" />
            </svg>
            {listNew && <span aria-hidden data-testid="history-new" className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-amber-200 shadow-[0_0_10px_rgba(255,214,140,.95)] motion-safe:animate-pulse" />}
          </button>
        )}
        <b className="min-w-0 flex-1 truncate text-center text-[15px] font-black tracking-[0.04em] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">{title}</b>
        {right ?? <span className={onList ? 'w-[94px]' : 'w-[42px]'} />}
      </header>
      <div className="-mt-1 flex justify-center px-3.5">{banner}</div>
    </div>
  );
}

/**
 * ダチ tab: your ダチ stand in a row on the Moon (the same backdrop as the talk). A tap opens the two-person talk with
 * them — the ダチ thread as it is (DachiThread: the side-by-side talk, voice and text messages, works; the server keeps
 * the under-15 rules), with ← back to the row. KIMORIN⭐︎ is always there (everyone's ダチ, client 2026-11-24); with no
 * real ダチ yet 〔🤝 オボロカード〕 sits under the row (client 2026-11-29).
 */
export function DachiTab({ threads, open, onOpen, onBack, banner, renderThread, onDevice, groups = [], friends = [] }: { threads: ThreadInfo[]; open: string | null; onOpen: (id: string | null) => void; onBack?: () => void; banner: React.ReactNode; renderThread?: RenderThread; /** R10: the Bluena device */ onDevice?: () => void; /** client 2026-12-08: group talks (lanterns on the plaza) */ groups?: DachiGroupView[]; friends?: GroupFriend[] }) {
  const [invite, setInvite] = useState(false);
  const [making, setMaking] = useState(false);
  const { me } = useAuth();
  const acSample = useAcSample();
  const scroller = useRef<HTMLDivElement>(null);
  const [history, setHistory] = useState(false);
  // R10 (client): your own back, big and blurred at the lower right, as in the {bati} talk (SelfBack)
  const host = useRef<HTMLDivElement>(null);
  const [hs, setHs] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHs({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);
  // client 2026-12-08: the quick look (a long press on a ダチ) — their last message from the talks' list
  const [peek, setPeek] = useState<string | null>(null);
  const [rows, setRows] = useState<Record<string, DachiHistoryRow>>({});
  useEffect(() => {
    if (open) return;
    let live = true;
    void getApi()
      .dachiHistory(null)
      .then((p) => live && setRows(Object.fromEntries(p.items.map((r) => [r.id, r]))))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [open, threads.map((t) => `${t.id}:${t.unread ? 1 : 0}:${t.lastAt ?? ''}`).join('|')]);
  // who walked into the plaza since the last time it was drawn (not on the first draw)
  const seen = useRef<Set<string> | null>(null);
  const [arrived, setArrived] = useState<Set<string>>(new Set());
  const hallKey = frontLetters(dachiZones(threads).hall, dachiZones(threads).outside).hall.map((t) => t.id).join('|');
  useEffect(() => {
    const now = new Set(hallKey ? hallKey.split('|') : []);
    if (seen.current) {
      const fresh = [...now].filter((id) => !seen.current!.has(id));
      if (fresh.length) setArrived(new Set(fresh));
    }
    seen.current = now;
  }, [hallKey]);
  if (open && renderThread)
    return (
      <div className="relative flex min-h-0 flex-1 flex-col">
        {renderThread(open, { openList: () => onOpen(null), back: () => onOpen(null), banner, openDevice: onDevice, open: (id) => onOpen(id) })}
      </div>
    );
  const zones = dachiZones(threads);
  // client 2026-12-08: a ダチ with a letter not heard yet comes in from outside to the plaza and to the front of it
  const front = frontLetters(zones.hall, zones.outside);
  const lonely = !threads.some((t) => t.id !== 'kimorin' && t.id !== 'mikie') && (me?.journeyDay ?? 0) >= 3;
  // the back stands as in the talk, only on a short screen a little lower, its head no higher than 72% down (so the
  // hall's middle row stays clear of it; the front row keeps out of its way, Strollers' `back`)
  // client 2026-11-25: your look's own back view when it is made (Me.lookBack), else the talk cast's
  // client 2026-12-03: else their own look as a silhouette — never the cast's back (lib/talk/ownBack.ts)
  const own = ownBack(me);
  const lift = hs.h ? -Math.max(0, hs.h * 0.72 - (selfBackRects(hs.w, hs.h, 0, own)[0]?.y ?? hs.h)) : 0;
  // client 2026-12-11 (AC art, step 2): the great hall as the crystal temple with the AC home template (lib/acHome) —
  // your back is not drawn there (the nearest ダチ stands large in front instead)
  const acStage = acStageFor('moon', acSample);
  const hallAll: AcMember[] = front.hall.map((t) => ({ id: t.id, name: t.name, persona: t.acPersona ?? null, fallback: standOf(t), unread: !!t.unread }));
  // the AC hall shows at most 7 (6 without a portrait): the ones it cannot show walk on the plain with everyone else
  const acN = acShownCount(hallAll.length, specialHasPersona(hallAll), acStage);
  const hall = acStage ? front.hall.slice(0, acN) : front.hall;
  const outside = acStage ? [...front.hall.slice(acN), ...front.outside] : front.outside;
  const acMembers: AcMember[] = acSample ? SAMPLE_AC_PEOPLE.map((p) => ({ id: p.id, name: p.name, persona: p.persona })) : hallAll.slice(0, acN);
  const back = !acStage && (hall.length || outside.length) ? { rects: selfBackRects(hs.w, hs.h, lift, own), host } : undefined;
  return (
    <div ref={host} className="relative flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="dachi-tab">
      <div className="absolute inset-x-0 top-0 z-[20]">
        <TabBar title="ダチ" onBack={onBack} banner={banner} onList={() => setHistory(true)} listNew={threads.some((t) => !!t.unread) || groups.some((g) => g.unread > 0)} />
      </div>
      {/* R9 (client): the temple's great hall (the ダチ you talk with most, at most 8), and below its front stairs the
          plain (everyone else) — a scroll / swipe down is a smooth camera move between them */}
      <div ref={scroller} className="no-scrollbar absolute inset-0 snap-y snap-mandatory overflow-y-auto overscroll-contain" data-testid="dachi-zones">
        <section className="relative h-full snap-start overflow-hidden" data-zone="hall">
          {acStage ? (
            <AcHomeScene
              stage={acStage}
              members={acMembers}
              className="absolute inset-0 z-[5]"
              // the sample's people have no talk: a tap does nothing
              onOpen={(id) => !acSample && onOpen(id)}
              onPeek={acSample ? undefined : setPeek}
              testId="ac-hall"
            />
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={MOON_ZONES.hall} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: 'center 30%' }} />
              <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to bottom,rgba(7,11,36,.55) 0%,rgba(7,11,36,0) 22%,rgba(7,11,36,0) 62%,rgba(7,11,36,.7) 100%)' }} />
            </>
          )}
          {/* client 2026-12-08: each group stands on the plaza as its members' minis in a ring around a lantern; 〔＋〕 makes one */}
          {(groups.length > 0 || friends.length > 0) && (
            <div className="no-scrollbar absolute inset-x-0 top-[calc(env(safe-area-inset-top)+118px)] z-[14] flex gap-3 overflow-x-auto px-4 pb-1" data-testid="group-row">
              {groups.map((g) => (
                <GroupLantern key={g.id} group={g} size={78} onOpen={() => onOpen(groupThreadId(g.id))} />
              ))}
              {friends.length > 0 && (
                <button onClick={() => setMaking(true)} className="flex shrink-0 flex-col items-center" aria-label="グループをつくる" data-testid="group-new">
                  <span className="grid h-[78px] w-[78px] place-items-center rounded-full border border-dashed border-[rgba(240,215,150,.45)] bg-[rgba(10,14,44,.35)] text-[26px] font-light text-[#f6eccd] backdrop-blur-[6px]">＋</span>
                  <span className="mt-1 text-[12px] font-bold text-[#f4f1ff]/85 [text-shadow:0_1px_6px_#000]">グループ</span>
                </button>
              )}
            </div>
          )}
          {acStage ? (
            !hall.length && !acSample && (
              <div className="absolute inset-x-0 bottom-[14%] z-[6] flex flex-col items-center gap-4 px-8 text-center">
                {/* PLACEHOLDER (P-MOON-TABS-1): the words when there is no ダチ yet */}
                <p className="rounded-2xl bg-[rgba(10,14,44,.6)] px-4 py-2.5 text-[14px] font-bold leading-relaxed text-[#f4f1ff] backdrop-blur">
                  {(me?.journeyDay ?? 0) < 3 ? 'ダチとは、もう少しあとで話せるようになるよ' : 'まだ、ダチはいないみたい。本当に知っている人に、オボロカードを見せてみよう'}
                </p>
              </div>
            )
          ) : hall.length ? (
            <Strollers threads={hall} onOpen={onOpen} onPeek={setPeek} arrived={arrived} rowsAt={[0.11, 0.29, 0.355]} eye={MOON_ZONES_EYE.hall} back={back} />
          ) : (
            <div className="absolute inset-x-0 bottom-[14%] z-[5] flex flex-col items-center gap-4 px-8 text-center">
              {/* PLACEHOLDER (P-MOON-TABS-1): the words when there is no ダチ yet */}
              <p className="rounded-2xl bg-[rgba(10,14,44,.6)] px-4 py-2.5 text-[14px] font-bold leading-relaxed text-[#f4f1ff] backdrop-blur">
                {(me?.journeyDay ?? 0) < 3 ? 'ダチとは、もう少しあとで話せるようになるよ' : 'まだ、ダチはいないみたい。本当に知っている人に、オボロカードを見せてみよう'}
              </p>
              {/* client 2026-12-02: no 〔オボロカード〕 down here — it is the card button at the top (CardScanButton) */}
            </div>
          )}
          {/* the way down the stairs: 「みんな」 */}
          {!!outside.length && (
            <button
              onClick={() => scroller.current?.scrollTo({ top: scroller.current.clientHeight, behavior: 'smooth' })}
              className="absolute bottom-[2.5%] left-1/2 z-[12] flex -translate-x-1/2 flex-col items-center text-[12px] font-bold tracking-[0.2em] text-[#f4f1ff]/90 [text-shadow:0_1px_6px_#000]"
              data-testid="dachi-everyone"
            >
              みんな
              <svg viewBox="0 0 24 24" className="h-5 w-5 animate-bounce" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
          )}
        </section>
        {!!outside.length && (
          <section className="relative h-full snap-start overflow-hidden" data-zone="outside">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MOON_ZONES.outside} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: 'center 60%' }} />
            <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to bottom,rgba(7,11,36,.45) 0%,rgba(7,11,36,0) 25%,rgba(7,11,36,0) 70%,rgba(7,11,36,.5) 100%)' }} />
            <p className="absolute inset-x-0 top-[13.5%] z-[12] text-center text-[12px] font-bold tracking-[0.3em] text-[#f4f1ff]/80 [text-shadow:0_1px_6px_#000]">みんな</p>
            <Strollers threads={outside} onOpen={onOpen} onPeek={setPeek} far ground={0.1} backRow={0.28} eye={MOON_ZONES_EYE.outside} back={back} />
          </section>
        )}
      </div>
      {/* R10 (client): your back in front, over the ダチ (never in the way of a tap); their names stay above it */}
      {back && <SelfBack w={hs.w} h={hs.h} lift={lift} own={own} className="z-[18]" />}
      {/* R10: the Bluena device, bottom left, where it sits beside the mic in a talk */}
      {onDevice && <DeviceButton onClick={onDevice} floating />}
      {/* R10: ≡ every ダチ talk, newest first (like a chat app's list) */}
      {history && <DachiHistory groups={groups} onClose={() => setHistory(false)} onOpen={(id) => (setHistory(false), onOpen(id))} />}
      {making && <CreateGroupSheet friends={friends} onClose={() => setMaking(false)} onMade={(g) => (setMaking(false), onOpen(groupThreadId(g.id)))} />}
      {peek && (() => {
        const t = threads.find((x) => x.id === peek);
        if (!t) return null;
        const p = rows[peek]?.preview;
        const line = !p ? 'まだ、話していない' : p.kind === 'voice' ? p.text : p.kind === 'work' ? `✦ ${p.text}` : p.text;
        return (
          <div className="absolute inset-0 z-[42] flex items-end justify-center bg-[rgba(5,7,24,.45)] p-3 pb-[calc(16px+env(safe-area-inset-bottom))]" onClick={() => setPeek(null)} data-testid="dachi-peek">
            <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-sm overflow-hidden rounded-[26px] border border-[rgba(240,215,150,.35)] bg-[linear-gradient(180deg,rgba(28,34,82,.94),rgba(12,15,44,.96))] p-4 shadow-[0_0_40px_rgba(160,180,255,.25)] backdrop-blur-xl" style={{ animation: 'bluena-in .25s ease-out both' }}>
              <style>{'@keyframes bluena-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'}</style>
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={standOf(t)} alt="" className="h-20 w-16 shrink-0 object-contain object-bottom drop-shadow-[0_6px_10px_rgba(0,0,0,.5)]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <b className="min-w-0 flex-1 truncate text-[17px] text-[#f4f1ff]">{t.name}</b>
                    {!!t.unread && <MoonLetter size={22} label="新しい便り" />}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-amber-100/70">{whenShort(rows[peek]?.lastAt ?? t.lastAt ?? null)}</p>
                  <p className={`mt-1.5 line-clamp-3 text-[15px] leading-snug ${t.unread ? 'font-bold text-[#f4f1ff]' : 'text-[#dfe4ff]/80'}`}>
                    {p?.fromMe ? 'あなた：' : ''}
                    {p?.kind === 'voice' && <MicMark className="mr-1" />}
                    {line}
                  </p>
                </div>
              </div>
              <div className="mt-3.5 flex gap-2">
                <button onClick={() => setPeek(null)} className="h-11 flex-1 rounded-full border border-white/20 text-[14px] font-bold text-[#dfe4ff]">
                  とじる
                </button>
                <button onClick={() => (setPeek(null), onOpen(t.id))} className="h-11 flex-[2] rounded-full bg-[linear-gradient(180deg,#fff6dc,#e9d7a6)] text-[15px] font-black text-[#1a1430] shadow-[0_0_16px_rgba(255,220,150,.35)]">
                  {t.unread ? '便りをひらく' : '話す'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {invite && (
        <div className="absolute inset-0 z-[40] flex items-end justify-center bg-black/55 p-3" onClick={() => setInvite(false)}>
          <div className="max-h-[80%] w-full max-w-md overflow-y-auto rounded-3xl bg-[#121a3a] p-4" onClick={(e) => e.stopPropagation()}>
            <OboloCardPanel />
            <button onClick={() => setInvite(false)} className="mt-3 w-full rounded-full bg-white/10 py-2.5 text-[13px] text-white/80">
              とじる
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * R10 (client): Bluena is a device. Opened from the header's button over whatever is on screen (the Bati chat, the ダチ
 * hall or plain, a ダチ talk) — the place behind blurs; the works float as icons in a column with their short line
 * (what it is called, what it is and when it was made). A tap outside or ✕ closes it. Your looks and {bati} are behind
 * 〔姿とバティ〕.
 * R16 (client 2026-11-25): a tap on a work always opens it (BluenaView: listen / look / read / play, 〔バティといじる〕);
 * 〔送る〕 is a small second button, only when Bluena was opened in a talk (in a ダチ talk to that friend as a work card,
 * in the Bati chat to {bati} as material). At the top: the kinds you have (すべて・曲・絵・動画・本・ゲーム・写真), ★, and a
 * search box (its title and its spell's words).
 */
export function BluenaDevice({ onClose, onSend, sendTo, onView, dachi = null }: { onClose: () => void; onSend?: (w: Work) => void; sendTo: 'bati' | 'dachi'; /** R16: a work tapped — its viewer */ onView: (x: ViewItem) => void; /** the open ダチ talk (its 〔惑星でキープした作品〕) */ dachi?: string | null }) {
  const { me } = useAuth();
  const ctx = useAtelierCtx();
  const [found, setFound] = useState<Found[] | null>(null);
  const [line, setLine] = useState('');
  const [shelf, setShelf] = useState(false);
  // R10: starring lives here only (the works' ★, kept in item_marks as before), with its filter
  const [starOnly, setStarOnly] = useState(false);
  const [kind, setKind] = useState<ShelfKind>('all');
  const [q, setQ] = useState('');
  const clips = useClips();
  const ring = useMarkRing();
  const marks = useMarks();
  useEffect(() => {
    let live = true;
    const load = () =>
      void findAll({})
        .then((x) => live && setFound(x))
        .catch(() => live && setFound([]));
    load();
    // R18: a work thrown away from its viewer (〔消す〕) leaves the list
    window.addEventListener(STORAGE_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(STORAGE_EVENT, load);
    };
  }, []);
  // the ★ shown now (a star given here counts at once)
  const withStars = (found ?? []).map((x) => ({ ...x, stars: markOf(x.kind, x.id).stars }));
  void marks;
  const photos = (clips ?? []).filter((f) => f.kind === 'photo').length;
  const kinds = kindsPresent(withStars, photos);
  const shown = kind === 'photo' ? [] : filterShelf(withStars, { kind, star: starOnly, q });
  const clipsShown = !starOnly && (kind === 'all' || kind === 'photo');
  // R16: a tap views; 〔送る〕 only in a talk (lib/bluena/find rowActions)
  const send = onSend && rowActions(!!onSend).send
    ? (w: Work) => {
        onSend(w);
        onClose();
      }
    : undefined;
  return (
    <div className="absolute inset-0 z-[45] flex flex-col" data-testid="bluena-device" role="dialog" aria-label="ブルーナ">
      <style>{'@keyframes bluena-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}@keyframes bluena-in{from{opacity:0}to{opacity:1}}'}</style>
      {/* the place behind, blurred and dimmed; a tap outside closes */}
      <button aria-label="とじる" onClick={onClose} className="absolute inset-0 cursor-default bg-[rgba(7,11,36,.5)] backdrop-blur-[8px]" style={{ animation: 'bluena-in .3s ease-out both', WebkitBackdropFilter: 'blur(8px)' }} />
      <div className="pointer-events-none relative z-[1] flex min-h-0 flex-1 flex-col pt-safe" style={{ animation: 'bluena-in .3s ease-out both' }}>
        <header className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5">
          <span className="block h-11 w-11">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/ui/bluena/orb-closed.webp" alt="" className="h-full w-full object-contain drop-shadow-[0_0_6px_rgba(180,200,255,.55)]" />
          </span>
          <b className="min-w-0 flex-1 truncate text-center text-[15px] font-black tracking-[0.04em] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">ブルーナ</b>
          <button onClick={onClose} aria-label="とじる" className={GLASS}>
            ✕
          </button>
        </header>
        {/* R18: the room, calm and small (a row of bags, 1袋 = 1GB; no numbers) */}
        <StorageBar className="-mt-1.5 mb-1.5 px-4" />
        {/* client 2026-12-08: in a talk, Bluena opens as an orbit of cards (BluenaCarousel) — the planets' kept works
            stay one tap above it; elsewhere the list as before */}
        {send ? (
          <>
            {sendTo === 'dachi' && dachi && (
              <div className="pointer-events-auto px-4 pt-1">
                <button
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('obolo:dachi-kept', { detail: { to: dachi } }));
                    onClose();
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl border border-[rgba(240,215,150,.35)] bg-[linear-gradient(90deg,rgba(240,215,150,.16),rgba(16,22,64,.55))] px-3.5 text-left text-[14px] font-bold text-amber-50 backdrop-blur"
                  data-testid="bluena-kept"
                >
                  <span className="text-amber-300">★</span>
                  <span className="flex-1">惑星でキープした作品</span>
                  <span className="text-[12px] text-amber-100/70">ひらく ›</span>
                </button>
              </div>
            )}
            <BluenaCarousel items={withStars} onSend={send} onClose={onClose} onView={(x) => onView({ key: `${x.kind}:${x.id}`, work: x.work, title: x.title || x.work.title || x.work.prompt || KIND_WORD[x.work.kind], createdAt: x.createdAt, mark: { kind: x.kind, id: x.id } })} />
          </>
        ) : (
          <>
        {/* the search box, ★, 〔姿とバティ〕 */}
        <div className="pointer-events-auto flex items-center gap-1.5 px-4">
          <label className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-full border border-[rgba(210,220,255,.3)] bg-[rgba(16,22,64,.6)] px-3 backdrop-blur">
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-sky-100/70" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="なまえ・スペルでさがす" aria-label="さがす" className="min-w-0 flex-1 bg-transparent text-[14px] text-[#f4f1ff] outline-none placeholder:text-[#b9bde6]/60" data-testid="bluena-search" />
            {q && (
              <button onClick={() => setQ('')} aria-label="けす" className="text-[12px] text-sky-100/70">
                ✕
              </button>
            )}
          </label>
          <button onClick={() => setStarOnly((v) => !v)} aria-pressed={starOnly} aria-label="お気に入りだけ" className={`h-9 min-w-9 shrink-0 rounded-full border px-2.5 text-[14px] ${starOnly ? 'border-amber-200/70 bg-amber-300/25' : 'border-[rgba(210,220,255,.3)] bg-[rgba(16,22,64,.6)]'}`} data-testid="bluena-star-filter">
            <span className="text-amber-300">★</span>
          </button>
          <button onClick={() => setShelf(true)} className="h-9 shrink-0 rounded-full border border-[rgba(210,220,255,.3)] bg-[rgba(16,22,64,.6)] px-3 text-[12px] font-bold text-[#f4f1ff] backdrop-blur">
            ペルソナとバティ
          </button>
        </div>
        {/* client 2026-12-08: the works favourited on the planets are in Bluena too — in a ダチ talk they are picked here
            (the talk's KeptPicker, which knows who may see each; the old 〔Bluenaから送る〕 pill is gone) */}
        {send && sendTo === 'dachi' && dachi && (
          <div className="pointer-events-auto px-4 pt-2">
            <button
              onClick={() => {
                window.dispatchEvent(new CustomEvent('obolo:dachi-kept', { detail: { to: dachi } }));
                onClose();
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl border border-[rgba(240,215,150,.35)] bg-[linear-gradient(90deg,rgba(240,215,150,.16),rgba(16,22,64,.55))] px-3.5 text-left text-[14px] font-bold text-amber-50 backdrop-blur"
              data-testid="bluena-kept"
            >
              <span className="text-amber-300">★</span>
              <span className="flex-1">惑星でキープした作品</span>
              <span className="text-[12px] text-amber-100/70">ひらく ›</span>
            </button>
          </div>
        )}
        {/* the kinds you have */}
        {kinds.length > 2 && (
          <div className="no-scrollbar pointer-events-auto flex gap-1.5 overflow-x-auto px-4 pt-2" role="tablist" aria-label="しゅるい" data-testid="bluena-kinds">
            {kinds.map((k) => (
              <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition-colors ${kind === k ? 'bg-[rgba(223,230,255,.92)] text-[#070b24]' : 'border border-[rgba(210,220,255,.25)] bg-[rgba(10,14,44,.55)] text-[#dfe4ff]/85 backdrop-blur'}`}>
                {SHELF_WORD[k]}
              </button>
            ))}
          </div>
        )}
        <p className="min-h-[18px] px-4 pt-1.5 text-center text-[11px] text-sky-100/75 [text-shadow:0_1px_4px_#000]">{line || (send ? (sendTo === 'dachi' ? 'タップで見る・〔送る〕でこの会話に' : 'タップで見る・〔送る〕でバティに材料を') : 'タップで、見たり聴いたり')}</p>
        <div className="no-scrollbar pointer-events-auto min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-1">
          {found === null && <p className="py-10 text-center text-xs text-white/60">…</p>}
          <ul className="space-y-3.5">
            {/* 📎: pictures, films, sounds, files from this phone / iPad, first in the list; then the ones kept (BluenaClip) */}
            {(kind === 'all' || kind === 'photo') && !q && <BluenaClip mode={send ? sendTo : 'keep'} onSent={onClose} onLine={setLine} />}
            {clipsShown && <ClipRows mode={send ? sendTo : 'keep'} onSent={onClose} only={kind === 'photo' ? 'photo' : undefined} q={q} />}
            {shown.map((x, k) => (
              <li key={`${x.kind}:${x.id}`} className="flex items-center gap-2">
                <button onClick={() => onView({ key: `${x.kind}:${x.id}`, work: x.work, title: x.title || x.work.title || x.work.prompt || KIND_WORD[x.work.kind], createdAt: x.createdAt, mark: { kind: x.kind, id: x.id } })} className="flex min-w-0 flex-1 items-center gap-3 text-left" data-testid="bluena-work">
                  <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 shadow-[0_6px_16px_rgba(0,0,0,.45)]" style={{ borderColor: PLANET_COLOR[x.planet], background: '#141b44', animation: `bluena-bob ${3.2 + (k % 3) * 0.5}s ease-in-out ${(k % 5) * 0.4}s infinite` }}>
                    {x.image && !x.image.startsWith('idb:') ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={x.image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center" style={{ color: PLANET_COLOR[x.planet] }}>
                        <KindMark kind={x.work.kind} className="h-6 w-6" />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 rounded-2xl bg-[rgba(10,14,44,.6)] px-3 py-1.5 backdrop-blur-sm">
                    <span className="block truncate text-[13.5px] font-bold text-[#f4f1ff]">{x.title || x.work.prompt || KIND_WORD[x.work.kind]}</span>
                    <span className="block text-[11px] text-[#c9cff5]/80">
                      {KIND_WORD[x.work.kind]}・{madeWhen(x.createdAt)}
                    </span>
                  </span>
                </button>
                <StarButton kind={x.kind} id={x.id} onRing={(at) => ring.open(x.kind, x.id, at)} />
              </li>
            ))}
          </ul>
          {/* Moon UI round 3: the empty line under the 📎 tile (it read as if the tile were empty too) */}
          {found !== null && !shown.length && !(clipsShown && (clips?.length ?? 0) > 0) && <p className="py-8 text-center text-[13.5px] leading-relaxed text-white/75 [text-shadow:0_1px_4px_#000]">{q || starOnly || kind !== 'all' ? 'みつからなかった' : 'つくった作品と、惑星で★した作品が、ここにたまるよ'}</p>}
        </div>
          </>
        )}
      </div>
      {ring.node}
      {shelf && (
        <div className="absolute inset-0 z-[30] flex flex-col bg-[rgba(8,12,36,.94)] px-4 pb-4 pt-3 backdrop-blur">
          <div className="flex items-center pb-2">
            <button onClick={() => setShelf(false)} aria-label="もどる" className="flex h-8 w-8 items-center justify-center rounded-full text-lg text-sky-100/80">
              ‹
            </button>
            <b className="flex-1 text-center text-[14px] text-[#f4f1ff]">ペルソナとバティ</b>
            <span className="w-8" />
          </div>
          <MoonShelf kinds={openKinds(me?.journeyDay).filter((k) => !KIND_PLANET[k])} ctx={ctx} />
        </div>
      )}
    </div>
  );
}

/** when a work was made (R16: lib/bluena/find) */
export { madeWhen };


/** the plaza holds at most this many (the rest stroll outside; phones stay smooth) */
export const HALL_MAX = 8;

/**
 * client 2026-12-08: the ダチ with a letter not heard yet walk into the plaza (from outside, taking the place of the
 * plaza's quietest one) and stand at its front; otherwise the order is the server's (most talked with first).
 */
export function frontLetters(hall: ThreadInfo[], outside: ThreadInfo[]): { hall: ThreadInfo[]; outside: ThreadInfo[] } {
  const comers = outside.filter((t) => !!t.unread);
  if (!comers.length && !hall.some((t) => t.unread)) return { hall, outside };
  const all = [...hall, ...comers];
  const lettered = all.filter((t) => !!t.unread);
  const quiet = all.filter((t) => !t.unread);
  const inside = [...lettered, ...quiet].slice(0, Math.max(HALL_MAX, Math.min(lettered.length, HALL_MAX)));
  const ids = new Set(inside.map((t) => t.id));
  return { hall: inside, outside: [...all.filter((t) => !ids.has(t.id)), ...outside.filter((t) => !t.unread)] };
}

/** a ダチ's full figure (their look's standing picture; KIMORIN⭐︎'s sprite; else the talk cast's friend) */
const standOf = (t: ThreadInfo) => (t.stand && !isFriendStandIn(t) ? t.stand : null) || (t.id === 'kimorin' ? characterLook('kimorin')?.stand : t.id === 'mikie' ? characterLook('mikie')?.stand : undefined) || silhouetteLook(t.id, toneOf(t.id).line).stand;

/**
 * R9 (client): the ダチ stroll on the Moon — each in a stretch of ground of its own (so they never stand on each other),
 * walking slowly left and right with a small bob, facing the way they walk, stopping now and then. Many: in rows, the
 * back ones higher and smaller (further away). One rAF loop moves them by transform only (no React render per frame:
 * 60 fps on the iPad). Reduced motion: standing, a gentle idle. Their names under their feet; a tap opens the talk; the
 * unread dot by the head. `far`: the plain outside (smaller, more of them).
 */
/** the strollers' box: the lower 78% of the zone (the tab bar above) */
const BOX = 0.78;

/**
 * Where a standing picture's figure begins (its head): the top of its opaque pixels and the middle of that top row, as
 * fractions of the picture, with its natural aspect (width / height) — so the unread dot sits by the head, not in the
 * picture's empty padding. Measured once per picture on a small canvas.
 */

/** where a figure's picture lies in its W × H box (contained, at the bottom) and the unread dot by its head */
function pictureIn(W: number, H: number, hd: Head | undefined) {
  const dw = hd ? (hd.aspect < W / H ? H * hd.aspect : W) : W;
  const dh = hd ? (hd.aspect < W / H ? H : W / hd.aspect) : H;
  const dot = hd ? { top: H - dh + hd.top * dh, left: (W - dw) / 2 + hd.cx * dw + Math.max(6, W * 0.1) } : { top: H * 0.06, left: W * 0.72 };
  return { dw, dh, dot };
}

function Strollers({ threads, onOpen, onPeek, arrived, far = false, ground = 0.1, backRow = 0.28, eye, rowsAt, back }: {
  threads: ThreadInfo[];
  onOpen: (id: string) => void;
  /** client 2026-12-08: a long press — the quick look (their last message, 〔話す〕) without opening the talk */
  onPeek?: (id: string) => void;
  /** the ones who just walked in (a little arrival: they come down the stairs in a glow) */
  arrived?: Set<string>;
  far?: boolean;
  /** where the front row's feet are, the farthest row's, and the plate's horizon (eye level): fractions of the zone's height from its bottom */
  ground?: number;
  backRow?: number;
  eye: number;
  /** the hall: its three depth rows' feet (front, middle, back), with HALL_ROWS' places in each, instead of ground / backRow */
  rowsAt?: readonly number[];
  /** R10: your back in front (SelfBack): its visible parts in `host`'s coordinates — a row it would cover keeps left of it, and the names keep off it */
  back?: { rects: Rect[]; host: React.RefObject<HTMLDivElement | null> };
}) {
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<number | undefined>(undefined);
  const held = useRef<string | null>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const figs = useRef<(HTMLImageElement | null)[]>([]);
  const labs = useRef<(HTMLSpanElement | null)[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const n = threads.length;
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // the rows (0 = nearest): the hall in three depths by rank (client: the top 2 large in front, ranks 3–6 in the middle,
  // 7–8 far at the back, filled front first); the plain in up to three rows, dealt in turn
  const slots = strollSlots(n, rowsAt ? HALL_ROWS : null);
  const rows = Math.max(1, ...slots.map((x) => x.r + 1));
  const rowOf = (i: number) => slots[i]?.r ?? 0;
  const perRow = (r: number) => slots.filter((x) => x.r === r).length;
  // the plates are eye-level (moon-zone-*): a row further back stands higher, toward the horizon, and is smaller by just
  // as much (its height is in proportion to its feet's distance below the horizon), so they all stand on the floor
  const zoneH = size.h / BOX;
  const at = (r: number) => (rowsAt ? rowsAt[Math.min(r, rowsAt.length - 1)] : ground + (rows > 1 ? ((backRow - ground) * r) / (rows - 1) : 0));
  const feetOf = (r: number) => zoneH * at(r);
  const scaleOf = (r: number) => (eye - at(r)) / (eye - at(0));
  // your back, in this box's coordinates once the zone fills the screen (the box is the zone's lower BOX)
  const backRects = (back?.rects ?? []).map((q) => ({ ...q, y: q.y - zoneH * (1 - BOX) }));
  // a row the back would cover walks only left of it (a figure may reach a third of its width behind it, on the plain more)
  const widthOf = (r: number, h0: number) => {
    const H = h0 * scaleOf(r);
    const top = size.h - feetOf(r) - H;
    const bottom = size.h - feetOf(r);
    let right = size.w;
    // (the plain's crowd may stand further behind it: squeezed, they would stand on each other)
    for (const q of backRects) if (q.y < bottom - 4 && q.y + q.h > top) right = Math.min(right, q.x + H * 0.62 * (far ? 0.6 : 0.3));
    return Math.max(size.w * 0.55, perRow(r) * H * 0.62 * 0.8, right);
  };
  // as tall as the ground allows, but never wider than a figure's own stretch in its row (they must not stand on each other)
  const tall = (wOf: (r: number) => number) => {
    const fit = Math.min(...Array.from({ length: rows }, (_, r) => ((wOf(r) / Math.max(1, perRow(r))) * 1.25) / 0.62 / scaleOf(r)));
    return Math.round(Math.min(zoneH * (eye - at(0)) * (far ? 0.55 : 0.47), far ? 220 : 320, fit));
  };
  const H1 = tall(() => size.w);
  const rowW = Array.from({ length: rows }, (_, r) => widthOf(r, H1));
  const H0 = tall((r) => rowW[r]);
  const key = threads.map((t) => t.id).join('|');
  const heads = useHeads(threads.map(standOf));
  const headsRef = useRef(heads);
  headsRef.current = heads;
  const rowWKey = rowW.map((x) => Math.round(x)).join(',');
  useEffect(() => {
    if (!size.w || !H0) return;
    // the names, in a layer of their own above every figure (and above your back): under each one's feet, and where
    // that would lie on another figure, another name or your back, beside it, above its head or higher (lib/talk/labels)
    const xs: number[] = [];
    const dirs: number[] = [];
    const place = (i: number, x: number, bob: number, dir: number, half: number) => {
      const b = els.current[i];
      const f = figs.current[i];
      if (b) b.style.transform = `translate3d(${(x - half).toFixed(1)}px, ${bob.toFixed(1)}px, 0)`;
      if (f) f.style.transform = dir < 0 ? 'scaleX(-1)' : 'none';
      xs[i] = x;
      dirs[i] = dir;
    };
    const sizes: { w: number; h: number }[] = [];
    let prev: (LabelSpot | undefined)[] = [];
    const order = threads.map((_, i) => i).sort((a, b) => rowOf(a) - rowOf(b) || a - b);
    const bodyOf = (i: number): Rect => {
      const r = rowOf(i);
      const H = Math.round(H0 * scaleOf(r));
      const W = Math.round(H * 0.62);
      const feet = size.h - feetOf(r);
      const hd = headsRef.current[standOf(threads[i])];
      const { dw, dh, dot } = pictureIn(W, H, hd);
      const left = xs[i] - W / 2;
      let body: Rect;
      if (hd) {
        const [l, rr] = dirs[i] < 0 ? [1 - hd.r, 1 - hd.l] : [hd.l, hd.r];
        const px = left + (W - dw) / 2;
        const py = feet - dh;
        body = { x: px + l * dw, y: py + hd.top * dh, w: (rr - l) * dw, h: (hd.b - hd.top) * dh };
      } else body = { x: xs[i] - W * 0.3, y: feet - H * 0.95, w: W * 0.6, h: H * 0.95 };
      if (threads[i].unread) {
        // the unread dot (14 px, by the head) is part of the figure
        const d = { x: left + dot.left - 7, y: feet - H + Math.max(0, dot.top - 4), w: 14, h: 14 };
        const x0 = Math.min(body.x, d.x);
        const y0 = Math.min(body.y, d.y);
        body = { x: x0, y: y0, w: Math.max(body.x + body.w, d.x + d.w) - x0, h: Math.max(body.y + body.h, d.y + d.h) - y0 };
      }
      return body;
    };
    const names = () => {
      const figsNow: LabelFig[] = [];
      for (let i = 0; i < threads.length; i++) {
        const l = labs.current[i];
        if (!l || xs[i] == null) continue;
        if (!sizes[i]?.w) sizes[i] = { w: l.offsetWidth, h: l.offsetHeight };
        figsNow[i] = { cx: xs[i], feet: size.h - feetOf(rowOf(i)), body: bodyOf(i), w: sizes[i].w, h: sizes[i].h };
      }
      // your back where it is now (it stays put while the zones scroll under it)
      let soft: Rect[] = [];
      const hostEl = back?.host.current;
      if (back?.rects.length && hostEl && box.current) {
        const a = box.current.getBoundingClientRect();
        const o = hostEl.getBoundingClientRect();
        soft = back.rects.map((q) => ({ ...q, x: q.x + o.left - a.left, y: q.y + o.top - a.top }));
      }
      prev = placeLabels(figsNow, { width: size.w, height: size.h, soft, prev, order: order.filter((i) => figsNow[i]) });
      prev.forEach((sp, i) => {
        const l = labs.current[i];
        if (l && sp) l.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, 0)`;
      });
    };
    const st = threads.map((_, i) => {
      const { r, k } = slots[i];
      const w = rowW[r] ?? size.w;
      const lane = w / Math.max(1, perRow(r));
      const half = (H0 * scaleOf(r) * 0.62) / 2;
      // the hall's big front pair strolls only a little, in the gaps between the middle row (so it never stands on their names)
      // and the far pair near the back of the hall, either side of the entrance (the middle of the picture)
      const farPair = !!rowsAt && rows === 3 && r === 2;
      const roam = rowsAt && r === 0 && rows > 1 ? lane * 0.14 : farPair ? size.w * 0.05 : null;
      const mid = farPair ? size.w * (0.5 + (k - (perRow(r) - 1) / 2) * 0.3) : lane * (k + 0.5);
      return { r, lane, half, w, lo: roam ? mid - roam - half : lane * k, hi: roam ? mid + roam + half : lane * (k + 1), roam: !!roam, x: mid + (!rowsAt && r % 2 ? lane * 0.25 : 0), dir: i % 2 ? -1 : 1, pause: 0.6 + (i % 5) * 0.6, speed: (14 + ((i * 7) % 5) * 2) * scaleOf(r), t: i * 1.7 };
    });
    if (reduced) {
      st.forEach((s, i) => place(i, Math.max(s.half, Math.min(s.w - s.half, s.x)), 0, 1, s.half));
      names();
      // (the names keep clear of your back as the zones scroll)
      const sc = box.current?.closest('[data-testid=dachi-zones]');
      const onScroll = () => names();
      sc?.addEventListener('scroll', onScroll, { passive: true });
      return () => sc?.removeEventListener('scroll', onScroll);
    }
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      st.forEach((s, i) => {
        // each in its own stretch, the figure's half-width kept inside it (and inside the screen, left of your back)
        const lo = Math.max(s.half + 6, s.lo + (s.roam ? s.half : Math.min(s.half, s.lane * 0.3)));
        const hi = Math.min(s.w - s.half - 6, s.hi - (s.roam ? s.half : Math.min(s.half, s.lane * 0.3)));
        let walking = false;
        if (s.pause > 0) s.pause -= dt;
        else if (hi - lo < 8) s.x = (lo + hi) / 2;
        else {
          walking = true;
          s.t += dt;
          s.x += s.dir * s.speed * dt;
          if (s.x <= lo || s.x >= hi) {
            s.x = Math.max(lo, Math.min(hi, s.x));
            s.dir = -s.dir;
            s.pause = 0.9 + Math.random() * 1.8;
          } else if (Math.random() < dt * 0.12) s.pause = 0.8 + Math.random() * 1.6;
        }
        place(i, s.x, walking ? -Math.abs(Math.sin(s.t * 5.2)) * 4 * scaleOf(s.r) : 0, s.dir, s.half);
      });
      names();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size.w, size.h, H0, reduced, rowWKey, back?.rects.map((q) => q.y.toFixed(0)).join(',')]);
  return (
    <div ref={box} className="absolute inset-x-0 bottom-0" style={{ top: `${(1 - BOX) * 100}%` }} data-testid={far ? 'dachi-outside' : 'dachi-strollers'}>
      <style>{'@keyframes dachi-idle{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.012)}}@keyframes dachi-arrive{0%{opacity:0;transform:translateY(-38%) scale(.55);filter:brightness(2.2) blur(2px)}55%{opacity:1;filter:brightness(1.5)}100%{opacity:1;transform:none;filter:none}}'}</style>
      {threads.map((t, i) => {
        const r = rowOf(i);
        const H = Math.round(H0 * scaleOf(r));
        const W = Math.round(H * 0.62);
        // the unread dot by the head: the picture is contained at the bottom of its W × H box
        const { dot } = pictureIn(W, H, heads[standOf(t)]);
        return (
          <button
            key={t.id}
            ref={(el) => void (els.current[i] = el)}
            onClick={() => {
              // a long press opened the quick look: this tap is not a second open
              if (held.current === t.id) return void (held.current = null);
              onOpen(t.id);
            }}
            onPointerDown={() => {
              if (!onPeek) return;
              clearTimeout(press.current);
              press.current = window.setTimeout(() => {
                held.current = t.id;
                onPeek(t.id);
              }, 480);
            }}
            onPointerUp={() => clearTimeout(press.current)}
            onPointerLeave={() => clearTimeout(press.current)}
            onPointerCancel={() => clearTimeout(press.current)}
            onContextMenu={(e) => onPeek && e.preventDefault()}
            aria-label={`${t.name}と話す`}
            className="absolute left-0 flex flex-col items-center will-change-transform"
            style={{ bottom: feetOf(r), width: W, zIndex: 10 - r, filter: r ? `brightness(${1 - r * 0.1})` : undefined, transform: `translate3d(${((rowW[r] ?? size.w) / Math.max(1, perRow(r))) * ((slots[i]?.k ?? 0) + 0.5) - W / 2}px,0,0)` }}
          >
            <span className="relative block" style={{ width: W, height: H, animation: arrived?.has(t.id) && !reduced ? 'dachi-arrive 1.1s cubic-bezier(.2,.8,.3,1) both' : reduced ? 'dachi-idle 4.5s ease-in-out infinite' : undefined, transformOrigin: '50% 100%' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={(el) => void (figs.current[i] = el)} src={standOf(t)} alt="" draggable={false} className="h-full w-full select-none object-contain object-bottom drop-shadow-[0_8px_10px_rgba(0,0,0,.35)]" />
              {/* client 2026-12-08: a ダチ who sent something not heard yet holds up a sealed moon-letter, glowing over their head */}
              {!!t.unread && (
                <span className="absolute -translate-x-1/2" style={{ top: Math.max(0, dot.top - 16), left: dot.left - 4 }}>
                  <MoonLetter size={r ? 20 : 26} bob={!reduced} label="新しい便り" />
                </span>
              )}
            </span>
            {/* the shadow on the ground (the name is in the layer above) */}
            <span className="-mt-2 block h-2 rounded-[50%] bg-black/35 blur-[2px]" style={{ width: W * 0.55 }} aria-hidden />
          </button>
        );
      })}
      {/* the names, above every figure and your back; placed each frame so none lies on a figure or another name */}
      {threads.map((t, i) => (
        <span
          key={`n-${t.id}`}
          ref={(el) => void (labs.current[i] = el)}
          className={`pointer-events-none absolute left-0 top-0 z-[19] max-w-[40%] truncate whitespace-nowrap rounded-full bg-[rgba(10,14,44,.72)] px-2 py-0.5 font-bold text-[#f4f1ff] backdrop-blur will-change-transform ${far || rowOf(i) ? 'text-[10px]' : 'text-[11px]'}`}
          style={{ transform: `translate3d(${((rowW[rowOf(i)] ?? size.w) / Math.max(1, perRow(rowOf(i)))) * ((slots[i]?.k ?? 0) + 0.5)}px,${(size.h - feetOf(rowOf(i)) + 3).toFixed(1)}px,0)` }}
          aria-hidden
        >
          {t.name}
        </span>
      ))}
    </div>
  );
}
