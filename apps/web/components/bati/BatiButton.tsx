'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { isManaAsk, lineOf, manaLeftLine, onFirstTrip, PLANET_JA, showLine, showRuleAct, type AssistPlanet, type BatiAct, type BatiAssistResponse, type BatiChoice, type HomePlanet, type ShowCmd } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { hear, type Hearing } from '@/lib/mic/hear';
import { micAdvice, nextMisses, offerTyping, type MicFault } from '@/lib/mic/core';
import { currentEnv } from '@/lib/mic/env';
import { buzz } from '@/lib/player/haptics';
import { InkIconButton } from '@/components/brushui';
import { speakChain, voiceParts } from '@/lib/voice/batiQuick';
import { batiVoiceUrl } from '@/lib/atelier/batiSpeak';
import { STAGE } from '@/lib/player/stage';
import { Warp, warpFromEl, type WarpFrom } from '@/components/player/stage';
import { assistScreen, cmdOfGo, popBack, pushBack, sendNav, useAnyFullscreen, type NavCmd } from '@/lib/bati/assistNav';
import { AUTO_SEND_MS, dragOf, firstTime, levelTip, MIC_TIPS, nameHints, placeholderOf, quickIntentOf, recentAsks, rememberAsk, screenChips, withName, bornPartners, partnerSwap, PARTNER_SWAP_CHIP, type MicTip } from '@/lib/bati/assistUi';
import { currentShow, holdShow, onBatiSays, realTimeOfDay, runShowCmd, setShowTime, showChips, showIn, useShowLook, useShowOpen, type ShowChip, type ShowReg } from '@/lib/bati/showBati';
import { ShowLookLayer } from './ShowLookLayer';
import { BatiPouch } from '@/components/pouch/Pouch';
import { activeQualities } from '@/lib/player/adaptiveQuality';
import s from './BatiButton.module.css';

/**
 * The planets' {bati} button (client 2026-12-07, バティに話すだけで phase 1; docs/bati-assistant/phase0.md): the member's
 * own {bati}, whole, standing on a glowing round base at the bottom right of every planet screen (the face in a circle
 * is the other look), and a keyboard always beside it. Hold to talk (slide up: hands free, slide left: throw away), or
 * tap to start and tap to send; a quiet of AUTO_SEND_MS after the words sends by itself (a ring fills meanwhile).
 * Bati answers at once with a recorded word (lib/voice/batiQuick speakChain) and the line's own voice after it, and the
 * app goes where was asked (lib/bati/assistNav).
 */

export interface BatiAssistSetup {
  bati: { image: string | null; egg?: 'moon' | 'sun' | null };
  /** the member's colour (the button's light, the meter) */
  colour: string;
  hrefOf: (p: HomePlanet) => string;
  /** 'body' (default): the whole {bati} on a base; 'face': the face in a circle */
  look?: 'body' | 'face';
  /** the preview pages only: open in one state with sample words (no mic, no request) */
  preview?: 'listening' | 'hold' | 'typing' | 'answer' | 'hint' | 'tip';
}

export const BatiAssistContext = createContext<BatiAssistSetup | null>(null);

type Mode = 'idle' | 'listening' | 'thinking' | 'answer' | 'typing';
const BARS = 9;
/** the sky's question is said aloud once a visit (shown each time) */
let skySpoken = false;

/**
 * `planet`: where the button is (a planet's home, or the Moon — client 2026-12-07); `fixed` + `lift`: on a screen with
 * its own bottom bar (the Moon's chat composer) the button sits fixed to the screen, `lift` px higher
 */
export function BatiButton({ planet: homePlanet, fixed = false, lift = 0 }: { planet: AssistPlanet; fixed?: boolean; lift?: number }) {
  const setup = useContext(BatiAssistContext);
  const router = useRouter();
  const { me, setMe } = useAuth();
  const fullscreen = useAnyFullscreen();
  // client 2026-12-08: inside a show / ride / the sky, Bati stands over it (its own layer) and speaks for it
  const show = useShowOpen();
  const tint = useShowLook();
  const planet: AssistPlanet = show?.planet ?? homePlanet;
  const [peek, setPeek] = useState(false);
  // client 2026-12-10 (キーボードとバティ): in a talk's dock the panel stands over the page, just above the dock
  const dockPanelEl = useRef<HTMLDivElement | null>(null);
  const [dockAt, setDockAt] = useState<{ right: number; bottom: number } | null>(null);
  const [mode, setMode] = useState<Mode>('idle');
  const [finals, setFinals] = useState('');
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [locked, setLocked] = useState(false);
  const [drag, setDrag] = useState<'lock' | 'cancel' | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [answer, setAnswer] = useState<BatiAssistResponse | null>(null);
  const [typed, setTyped] = useState('');
  const [quietTick, setQuietTick] = useState(0);
  const [warp, setWarp] = useState<{ from: WarpFrom | null; shape: (typeof STAGE)[keyof typeof STAGE]['shape'] } | null>(null);
  const hearing = useRef<Hearing | null>(null);
  const take = useRef({ t0: 0, peak: 0, loudMs: 0, lastLevelAt: 0, lastWordsAt: 0, cancelled: false, sent: false, down: 0, x0: 0, y0: 0, tapMode: false });
  const misses = useRef(0);
  const talk = useRef(0);
  const btn = useRef<HTMLButtonElement | null>(null);
  const rootEl = useRef<HTMLDivElement | null>(null);
  const textRef = useRef('');
  textRef.current = `${finals}${interim}`.trim();
  const colour = setup?.colour ?? '#9fd8ff';

  // the preview pages: one state with sample words
  useEffect(() => {
    const p = setup?.preview;
    if (!p) return;
    if (p === 'listening' || p === 'hold') {
      setMode('listening');
      setFinals('水星の、みきえどりるの');
      setInterim('島に行きたい');
      setLevel(0.55);
      setLocked(p === 'listening');
      if (p === 'listening') setQuietTick(1);
    } else if (p === 'tip') {
      setMode('listening');
      setLevel(0.04);
      setTip(MIC_TIPS.quiet);
    } else if (p === 'typing') setMode('typing');
    else if (p === 'answer') {
      setAnswer({ act: { kind: 'ask', choices: [{ label: 'ガリみ♡' }, { label: 'ガリガリ' }] }, say: 'どれにする？', quick: 'ask', heard: 'ガリの島', by: 'model' });
      setMode('answer');
    } else if (p === 'hint') {
      setAnswer({ act: { kind: 'cannot' }, say: 'ごめん、それはできないんだ。行きたい場所や会いたい人なら、すぐ連れていくよ！', quick: 'cannot', heard: '三木家ドリルの曲', by: 'model' });
      setMode('answer');
    }
  }, [setup?.preview]);

  // a fullscreen view hides the button; a tap anywhere shows it for a while
  useEffect(() => {
    if (!fullscreen) return setPeek(false);
    const on = () => {
      setPeek(true);
      const id = setTimeout(() => setPeek(false), 3200);
      return () => clearTimeout(id);
    };
    document.addEventListener('pointerdown', on, true);
    return () => document.removeEventListener('pointerdown', on, true);
  }, [fullscreen]);

  // Bati's answer steps away by itself (not while choices wait for a tap)
  useEffect(() => {
    // Bati's own question (the sky's 「ほかに行ってみたい…ある？」, nothing said yet) steps away too, a little later
    if (mode !== 'answer' || !answer || (answer.act.kind === 'ask' && answer.heard) || setup?.preview) return;
    // client 2026-12-10: a translation stays until it is tapped away; a long line stays long enough to read
    if (answer.act.kind === 'show' && answer.act.cmd.do === 'translate') return;
    const id = setTimeout(() => setMode('idle'), (answer.heard ? 6500 : 10000) + Math.max(0, answer.say.length - 20) * 120);
    return () => clearTimeout(id);
  }, [mode, answer]);

  // client 2026-12-10: a talk's own word back (「『夏の夜』は見つからなかった」) — said as Bati's answer, with its buttons
  useEffect(
    () =>
      onBatiSays((s) => {
        const my = ++talk.current;
        setAnswer({ act: { kind: 'ask', choices: s.choices }, say: s.say, quick: 'ask', heard: s.heard ?? ' ', by: 'rule' });
        setMode('answer');
        void speakChain({ egg: setup?.bati.egg, intent: 'ask', reply: s.say, said: '', parts: voiceParts(s.say).map((w) => batiVoiceUrl(w)), alive: () => my === talk.current });
      }),
    [setup?.bati.egg],
  );

  /** a show command: the look / sound / next … on the open show; 「この人のほかの作品」 leaves it for the maker's place */
  const runShow = useCallback((cmd: ShowCmd, r: ShowReg | null) => {
    // step 4 (時間帯): on a home (no show open) 「夜にして」 turns the home's painted band for the visit
    if (cmd.do === 'time' && !currentShow()) return void setShowTime(cmd.time);
    if (cmd.do !== 'maker') return void runShowCmd(cmd);
    const who = r?.now?.makerId ? { id: r.now.makerId, name: r.now.maker } : null;
    if (!r || !who || r.kind === 'sky') return;
    r.close?.();
    pushBack({ planet: r.planet, cmd: { kind: 'home' } });
    setTimeout(() => sendNav(r.planet, { kind: 'place', personId: who.id, name: who.name }), 120);
  }, []);

  const run = useCallback(
    (act: BatiAct) => {
      if (!setup) return;
      const scr = assistScreen();
      const here: Spot = { planet, cmd: scr.spot };
      const go = (to: AssistPlanet, cmd: NavCmd) => {
        if (to === 'moon') return router.push('/moon');
        if (to === planet) return void sendNav(planet, cmd);
        sendNav(to, cmd);
        // the warp from the button into the planet's own light, then the route
        setWarp({ from: warpFromEl(btn.current), shape: STAGE[to].shape });
        setTimeout(() => {
          router.push(setup.hrefOf(to));
          setTimeout(() => setWarp(null), 400);
        }, 650);
      };
      // client 2026-12-08: going somewhere from inside a show — the show closes first, so the move is seen
      const open = currentShow();
      const leaveShow = () => {
        if (open && open.kind !== 'sky') open.close?.();
      };
      switch (act.kind) {
        case 'show':
          return void runShow(act.cmd, open);
        case 'go':
          leaveShow();
          pushBack(here);
          return go(act.planet, cmdOfGo(act));
        case 'travel':
          // in the sky: its own 〔旅〕 (おまかせ)
          if (open?.kind === 'sky' && open.travel && (!act.planet || act.planet === open.planet)) return void open.travel();
          leaveShow();
          pushBack(here);
          // from the Moon: the first planet of the trip
          return go(act.planet ?? (planet === 'moon' ? 'saturn' : planet), { kind: 'sky' });
        case 'profile':
          leaveShow();
          pushBack(here);
          return void sendNav(planet, { kind: 'profile', personId: act.person.id, name: act.person.name });
        case 'help':
          // client 2026-12-11 (no 〔?〕 button — ask Bati): on a planet home, 「使い方」 starts the home's tour
          if (act.topic === 'home_tour' && planet !== 'moon' && !open) sendNav(planet, { kind: 'tour' });
          return;
        case 'back': {
          const b = popBack();
          return b ? go(b.planet, b.cmd) : void sendNav(planet, { kind: 'close' });
        }
        default:
          return;
      }
    },
    [planet, router, setup, runShow],
  );

  const ask = useCallback(
    async (text: string, via: 'voice' | 'text') => {
      const t = text.trim();
      if (!t) return;
      const my = ++talk.current;
      rememberAsk(t);
      setMode('thinking');
      setTip(null);
      const scr = assistScreen();
      let res: BatiAssistResponse;
      // step 4 (時間帯): on a home, 「夜にして」「朝にして」 are answered here (no request) — the home turns to that band
      const homeTime = !currentShow() ? showRuleAct(t, { can: ['time'] }) : null;
      // 半月編 HALF-S001: 「相方を入れかえて」 — the existing switch (no Bati room any more; {bati} does it)
      const swap = partnerSwap(t, me?.batis);
      if (swap) {
        res = { act: { kind: 'help', topic: 'what_bati_can' }, say: swap.say, quick: 'show', heard: t, by: 'rule' };
        if (my !== talk.current) return;
        setAnswer(res);
        setMode('answer');
        void speakChain({ egg: setup?.bati.egg, intent: quickIntentOf(res.quick), reply: res.say, said: t, parts: voiceParts(res.say).map((w) => batiVoiceUrl(w)), alive: () => my === talk.current });
        void getApi()
          .batiSwitch(swap.to.id)
          .then(setMe)
          .catch(() => undefined);
        return;
      }
      // client 2026-12-11 (no top bar): 「マナはいくつ？」 — the balance, answered here (no request)
      if (isManaAsk(t)) {
        const first = onFirstTrip(me);
        const mana = first ? null : await getApi().wallet().then((w) => w.manaBalance).catch(() => null);
        if (my !== talk.current) return;
        res = { act: { kind: 'help', topic: 'mana' }, say: manaLeftLine(mana, first), quick: 'help', heard: t, by: 'rule' };
        setAnswer(res);
        setMode('answer');
        void speakChain({ egg: setup?.bati.egg, intent: quickIntentOf(res.quick), reply: res.say, said: t, parts: voiceParts(res.say).map((w) => batiVoiceUrl(w)), alive: () => my === talk.current });
        return;
      }
      if (homeTime?.kind === 'show' && homeTime.cmd.do === 'time') {
        res = { act: homeTime, say: showLine(homeTime.cmd), quick: 'show', heard: t, by: 'rule' };
      } else try {
        const open = currentShow();
        res = await getApi().batiAssist({
          text: t,
          via,
          here: { planet: open?.planet ?? scr.planet ?? planet, viewing: scr.viewing, nowPlaying: open?.now ? { title: open.now.title.slice(0, 120), maker: open.now.maker.slice(0, 60) } : scr.nowPlaying, show: showIn(open) },
          recent: scr.recent,
          people: scr.people,
        });
      } catch {
        res = { act: { kind: 'ask', choices: [] }, say: 'ごめん、うまく届かなかった。もう一回言ってみて！', quick: 'again', heard: t, by: 'rest' };
      }
      if (my !== talk.current) return;
      setAnswer(res);
      setMode('answer');
      // the recorded word now, Bati's own voice for the line right after it
      void speakChain({
        egg: setup?.bati.egg,
        intent: quickIntentOf(res.quick),
        reply: res.say,
        said: t,
        parts: voiceParts(res.say).map((w) => batiVoiceUrl(w)),
        alive: () => my === talk.current,
      });
      setTimeout(() => run(res.act), res.act.kind === 'go' || res.act.kind === 'travel' || (res.act.kind === 'show' && res.act.cmd.do === 'maker') ? 450 : 0);
    },
    [planet, run, setup?.bati.egg, me?.batis, setMe],
  );

  // --- the mic ------------------------------------------------------------------------------------------------
  const finish = useCallback(
    (send: boolean) => {
      const h = hearing.current;
      if (!h) return;
      if (!send) {
        take.current.cancelled = true;
        h.abort();
        hearing.current = null;
        setMode('idle');
        setFinals('');
        setInterim('');
        buzz('tap');
        return;
      }
      h.stop();
    },
    [],
  );

  /**
   * Put Bati away (client 2026-12-08: opened by mistake, there was no way to tell how to close it): the panel's ×, a
   * tap outside, Esc, or a tap on Bati while a panel is open. A listening mic is stopped and nothing is sent.
   */
  const close = useCallback(() => {
    if (hearing.current) finish(false);
    talk.current++;
    setMode('idle');
    setTip(null);
    setTyped('');
  }, [finish]);

  // Esc or a tap anywhere outside Bati and its panel puts the panel away
  useEffect(() => {
    if (mode === 'idle' || mode === 'thinking' || setup?.preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    const onTap = (e: PointerEvent) => {
      const root = rootEl.current;
      if (root && e.target instanceof Node && root.contains(e.target)) return;
      // a talk's dock: the panel is drawn over the page, apart from the button
      if (dockPanelEl.current && e.target instanceof Node && dockPanelEl.current.contains(e.target)) return;
      close();
    };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onTap, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onTap, true);
    };
  }, [mode, close, setup?.preview]);

  // the dock's place on screen (its panel opens above it, over the page — clear of the talk's own layers)
  const dockEl = show?.dock ?? null;
  useEffect(() => {
    if (!dockEl || mode === 'idle') return;
    const at = () => {
      const r = dockEl.getBoundingClientRect();
      setDockAt({ right: Math.max(10, window.innerWidth - r.right), bottom: Math.max(10, window.innerHeight - r.top + 2) });
    };
    at();
    window.addEventListener('resize', at);
    return () => window.removeEventListener('resize', at);
  }, [dockEl, mode]);

  const start = useCallback(() => {
    if (hearing.current) return;
    talk.current++;
    setAnswer(null);
    setFinals('');
    setInterim('');
    setLocked(false);
    setDrag(null);
    setLevel(0);
    take.current = { ...take.current, t0: Date.now(), peak: 0, loudMs: 0, lastLevelAt: Date.now(), lastWordsAt: 0, cancelled: false, sent: false };
    setTip(firstTime() ? MIC_TIPS.first : null);
    setMode('listening');
    buzz('tap');
    hearing.current = hear({
      path: 'bati',
      onLevel: (l) => {
        const t = take.current;
        const now = Date.now();
        t.peak = Math.max(t.peak, l);
        if (l > 0.5) t.loudMs += now - t.lastLevelAt;
        t.lastLevelAt = now;
        setLevel(l);
        const tipNow = levelTip({ ms: now - t.t0, peak: t.peak, loudMs: t.loudMs, words: !!textRef.current });
        if (tipNow) setTip(MIC_TIPS[tipNow as MicTip]);
      },
      onInterim: (w) => {
        take.current.lastWordsAt = Date.now();
        setInterim(w);
        setQuietTick((n) => n + 1);
      },
      onFinal: (w) => {
        take.current.lastWordsAt = Date.now();
        setFinals((f) => f + w);
        setInterim('');
        setQuietTick((n) => n + 1);
      },
      onEnd: ({ fault, heard }) => {
        const t = take.current;
        hearing.current = null;
        buzz('tap');
        if (t.cancelled) return;
        const words = textRef.current;
        if (words && !t.sent) {
          t.sent = true;
          misses.current = 0;
          setFinals(words);
          setInterim('');
          void ask(words, 'voice');
          return;
        }
        const f: MicFault | null = fault ?? (heard ? null : 'empty');
        misses.current = nextMisses(misses.current, f);
        setMode(offerTyping(misses.current, f) ? 'typing' : 'idle');
        if (f) {
          setAnswer(null);
          setTip(micAdvice(f, currentEnv()).text);
          setMode((m) => (m === 'typing' ? m : 'answer'));
        }
      },
    });
  }, [ask]);

  // a quiet after the words sends by itself (hands-free and tap mode; holding: letting go sends)
  const autoSendOn = mode === 'listening' && (locked || take.current.tapMode) && !!textRef.current;
  useEffect(() => {
    if (!autoSendOn) return;
    const id = setTimeout(() => finish(true), AUTO_SEND_MS);
    return () => clearTimeout(id);
  }, [autoSendOn, quietTick, finish]);

  const onDown = (e: RPointerEvent<HTMLButtonElement>) => {
    if (mode === 'typing' || mode === 'answer') {
      // a panel is open: Bati puts it away (the typing bar has its own mic)
      close();
      return;
    }
    if (mode === 'listening') {
      // tap mode / hands free: a tap sends
      finish(true);
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    take.current.down = Date.now();
    take.current.x0 = e.clientX;
    take.current.y0 = e.clientY;
    take.current.tapMode = false;
    start();
  };
  const onMove = (e: RPointerEvent<HTMLButtonElement>) => {
    if (!hearing.current || locked || take.current.tapMode || !take.current.down) return;
    const d = dragOf(e.clientX - take.current.x0, e.clientY - take.current.y0);
    setDrag(d);
    if (d === 'lock') {
      setLocked(true);
      buzz('tap');
    }
  };
  const onUp = () => {
    const held = Date.now() - take.current.down;
    take.current.down = 0;
    if (!hearing.current) return;
    if (drag === 'cancel') return finish(false);
    if (locked) return;
    // a short press: tap-to-start (the next tap sends)
    if (held < 320) {
      take.current.tapMode = true;
      setQuietTick((n) => n + 1);
      return;
    }
    finish(true);
  };

  // --- inside a show (client 2026-12-08) -----------------------------------------------------------------------
  // the show waits while the member talks to Bati (listening, thinking, typing, a question of theirs open); a show act
  // answered lets it go on at once, so the change is seen
  const holding = !!show && (mode === 'listening' || mode === 'thinking' || mode === 'typing' || (mode === 'answer' && answer?.act.kind === 'ask' && !!answer.heard));
  useEffect(() => {
    holdShow(holding);
  }, [holding]);
  useEffect(() => () => holdShow(false), []);

  /** a chip / choice inside a show: run here at once (no request), with Bati's line and voice */
  const runLocal = useCallback(
    (label: string, act: BatiAct) => {
      if (hearing.current) finish(false);
      const r = currentShow();
      const my = ++talk.current;
      const line = lineOf(act, { here: planet, nowPlaying: r?.now ? { title: r.now.title, maker: r.now.maker } : null, place: r?.place ?? null });
      setAnswer({ act, ...line, heard: label, by: 'rule' });
      setMode('answer');
      void speakChain({ egg: setup?.bati.egg, intent: quickIntentOf(line.quick), reply: line.say, said: label, parts: voiceParts(line.say).map((w) => batiVoiceUrl(w)), alive: () => my === talk.current });
      setTimeout(() => run(act), act.kind === 'show' && act.cmd.do === 'maker' ? 450 : 0);
    },
    [finish, planet, run, setup?.bati.egg],
  );
  const runChip = useCallback((c: ShowChip) => runLocal(c.label, 'travel' in c ? { kind: 'travel', ...(planet !== 'moon' ? { planet } : {}) } : { kind: 'show', cmd: c.cmd }), [runLocal, planet]);

  // the sky: Bati asks where else the member would like to go (each time the sky opens; the voice once a visit)
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const skyKey = show?.kind === 'sky' ? show.planet : null;
  useEffect(() => {
    if (!skyKey || setup?.preview) return;
    const id = setTimeout(() => {
      const r = currentShow();
      if (!r || r.kind !== 'sky' || modeRef.current !== 'idle') return;
      const choices: BatiChoice[] = showChips(r).map((c) => ({ label: c.label, act: 'travel' in c ? ({ kind: 'travel', planet: r.planet } as BatiAct) : ({ kind: 'show', cmd: c.cmd } as BatiAct) }));
      const say = `ほかに行ってみたい${r.place ?? '場所'}ある？`;
      setAnswer({ act: { kind: 'ask', choices }, say, quick: 'ask', heard: '', by: 'rule' });
      setMode('answer');
      if (!skySpoken) {
        skySpoken = true;
        const my = ++talk.current;
        void speakChain({ egg: setup?.bati.egg, intent: 'ask', reply: say, said: '', parts: voiceParts(say).map((w) => batiVoiceUrl(w)), alive: () => my === talk.current });
      }
    }, 2600);
    return () => clearTimeout(id);
  }, [skyKey, setup?.preview, setup?.bati.egg]);

  if (!setup) return null;
  const hidden = fullscreen && !peek && mode === 'idle';
  if (hidden) return null;
  const scr = assistScreen();
  const heard = answer?.heard ?? textRef.current;
  const hints = answer && answer.act.kind !== 'go' && answer.act.kind !== 'profile' ? nameHints(heard, scr.people) : [];
  const vars = { '--c': colour, '--ms': `${AUTO_SEND_MS}ms` } as CSSProperties;
  const bars = Array.from({ length: BARS }, (_, i) => {
    const wave = Math.sin((i / (BARS - 1)) * Math.PI);
    return Math.max(4, Math.round(26 * Math.min(1, level * 2.4) * (0.45 + 0.55 * wave)));
  });

  const choice = (c: BatiChoice) => {
    setMode('idle');
    if (c.act?.kind === 'ask' || c.act?.kind === 'help') {
      // a choice that is itself a question (「ほかの人の島（名前で言ってね）」) or help: Bati says it
      const line = lineOf(c.act, { here: planet });
      setAnswer({ act: c.act, ...line, heard: c.label, by: 'rule' });
      setMode('answer');
      const my = ++talk.current;
      void speakChain({ egg: setup?.bati.egg, intent: quickIntentOf(line.quick), reply: line.say, said: c.label, parts: voiceParts(line.say).map((w) => batiVoiceUrl(w)), alive: () => my === talk.current });
    } else if (c.act && (c.act.kind === 'show' || (c.act.kind === 'travel' && show?.kind === 'sky'))) {
      runLocal(c.label, c.act);
    } else if (c.act) {
      const res = { act: c.act, say: '', quick: 'go' as const, heard: c.label, by: 'rule' as const };
      setAnswer(res);
      run(c.act);
    } else if (c.text) void ask(c.text, 'text');
  };

  // inside a show: the chips that fit it, and the button on its own layer above the show (clear of its controls)
  const chips = show ? showChips(show, tint) : [];
  // in a show or a ride: the smaller face, no keyboard beside it (its chips and 〔文字で打つ〕 are in the panel)
  const small = !!show && show.kind !== 'sky';
  const chipRow = show ? (
    <div className={s.chips} data-testid="bati-show-chips">
      {chips.map((c) => (
        <button key={c.label} type="button" className={s.chip} onClick={() => runChip(c)} data-testid="bati-show-chip">
          {c.label}
        </button>
      ))}
    </div>
  ) : null;
  // client 2026-12-10 (キーボードとバティ): a talk's dock — {bati} drawn beside the small keyboard, in the mic's gold
  const docked = !!show && show.dock !== undefined;
  const calm = docked && activeQualities().some((q) => q.fx < 1);
  const liftOf = show?.batiLift ?? SHOW_BATI_LIFT;
  const inShowStyle: CSSProperties | null = show ? { ...vars, bottom: `calc(${typeof liftOf === 'number' ? `${liftOf}px` : liftOf} + env(safe-area-inset-bottom))` } : null;

  // a talk's dock: the panels over the page, right above the dock (the composer's layer would put them under the talk's buttons)
  const dockPanels = (n: ReactNode): ReactNode =>
    docked && show?.dock && dockAt && typeof document !== 'undefined'
      ? createPortal(
          <div ref={dockPanelEl} className={`${s.root} ${s.docked} ${s.dockPanels}`} style={{ ...vars, '--c': '#e9c46f', position: 'fixed', right: dockAt.right, bottom: dockAt.bottom, zIndex: 1200 } as CSSProperties} data-testid="bati-dock-panels">
            {n}
          </div>,
          document.body,
        )
      : n;
  const tree = (
    <div ref={rootEl} className={`${s.root} ${small ? s.inShow : ''} ${docked ? s.docked : ''} ${calm ? s.calm : ''}`} style={docked ? { ...vars, '--c': '#e9c46f' } as CSSProperties : inShowStyle ?? (fixed ? { ...vars, position: 'fixed', bottom: `calc(${14 + lift}px + env(safe-area-inset-bottom))` } : vars)} data-testid="bati-assist" data-in-show={show ? show.kind : undefined}>
      {warp &&
        typeof document !== 'undefined' &&
        createPortal(<Warp dir="in" ms={650} from={warp.from} picture={setup.bati.image} glow={colour} shape={warp.shape} anchor={0.95} testId="bati-warp" />, document.body)}

      {dockPanels(<>
      {mode === 'listening' && (
        <div className={s.panel} data-testid="bati-listening">
          <div className={s.listenRow}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className={s.heard}>
                {finals}
                <span className={s.interim}>{interim}</span>
                {!finals && !interim && <span className={s.interim}>聞いてるよ…</span>}
              </div>
              <div className={s.meter} aria-hidden>
                {bars.map((h, i) => (
                  <span key={i} style={{ height: h }} />
                ))}
              </div>
            </div>
            {(locked || take.current.tapMode) && (
              <button type="button" className={s.send} aria-label="送る" onClick={() => finish(true)} data-testid="bati-send">
                {autoSendOn && (
                  <svg className={`${s.ring} ${s.ringRun}`} key={quietTick} viewBox="0 0 52 52" aria-hidden>
                    <circle cx="26" cy="26" r="24" />
                  </svg>
                )}
                <SendIcon />
              </button>
            )}
          </div>
          <div className={`${s.hint} ${drag === 'cancel' ? s.cancelling : ''}`}>
            {locked || take.current.tapMode ? (
              <>
                だまると送るよ・
                <button type="button" className={s.x} onClick={() => finish(false)} data-testid="bati-cancel">
                  やめる
                </button>
              </>
            ) : drag === 'cancel' ? (
              'はなすと、やめるよ'
            ) : (
              '↑ずらすと手をはなせる　←ずらすとやめる'
            )}
          </div>
          {tip && <div className={s.tip}>{tip}</div>}
          {chipRow}
          {show && (
            <div className={s.chips}>
              <button type="button" className={`${s.chip} ${s.chipQuiet}`} onClick={() => (finish(false), setTyped(''), setMode('typing'))} data-testid="bati-show-type">
                文字で打つ
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'thinking' && (
        <div className={s.panel} data-testid="bati-thinking">
          <div className={s.heard}>{heard}</div>
          <div className={s.say}>うんうん…</div>
        </div>
      )}

      {mode === 'answer' && (answer || tip) && (
        <div className={`${s.panel} ${s.closable}`} data-testid="bati-answer">
          <CloseX onClose={close} />
          {answer?.heard && (
            <div className={s.heard}>
              <button type="button" onClick={() => (setTyped(answer.heard), setMode('typing'))} aria-label="言ったことを直す">
                「{answer.heard}」
              </button>
            </div>
          )}
          {answer?.say && <div className={s.say}>{answer.say}</div>}
          {tip && <div className={s.tip}>{tip}</div>}
          {(answer?.act.kind === 'ask' && answer.act.choices.length > 0) || hints.length ? (
            <div className={s.chips}>
              {hints.map((h) => (
                <button key={h.person.id} type="button" className={s.chip} onClick={() => void ask(withName(answer!.heard, h.heard, h.person.name), 'text')}>
                  {h.person.name} のこと？
                </button>
              ))}
              {answer?.act.kind === 'ask' &&
                answer.act.choices.map((c) => (
                  <button key={c.label} type="button" className={s.chip} onClick={() => choice(c)} data-testid="bati-choice">
                    {c.label}
                  </button>
                ))}
            </div>
          ) : null}
          {/* inside a show: its chips stay under every answer (the mic failing still leaves them; one more after another) */}
          {show && !(answer?.act.kind === 'ask' && answer.act.choices.length > 0) && chipRow}
          {answer?.act.kind === 'ask' && answer.act.retype && (
            <div className={s.chips}>
              <button type="button" className={`${s.chip} ${s.chipQuiet}`} onClick={() => setMode('typing')}>
                文字で打つ
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'typing' && (
        <TypingBar
          planet={planet}
          initial={typed}
          onSend={(t) => {
            setTyped('');
            void ask(t, 'text');
          }}
          onMic={() => setMode('idle')}
          onClose={close}
          showChips={chipRow}
          partners={bornPartners(me?.batis).length > 1}
        />
      )}

      </>)}
      <div className={s.row}>
        {/* client 2026-12-13: the ポーチ lives in Bati's corner — the small painted bag, what is in it at a glance (pouch on only) */}
        {mode === 'idle' && !small && !docked && (
          <span className={s.pouch}>
            <BatiPouch tester={!!me?.tester} />
          </span>
        )}
        {mode !== 'typing' && !small && (
          <InkIconButton label="文字で打つ" size={40} className={s.keys} onClick={() => (setTyped(''), setMode('typing'))} data-testid="bati-keys">
            <KeysIcon />
          </InkIconButton>
        )}
        <button
          ref={btn}
          type="button"
          className={`${s.bati} ${mode !== 'idle' ? s.active : ''} ${mode === 'listening' ? s.listening : ''} ${mode === 'thinking' ? s.thinking : ''}`}
          aria-label={mode === 'listening' ? 'バティに送る' : `バティに話す（${PLANET_JA[planet]}）`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onContextMenu={(e) => e.preventDefault()}
          data-testid="bati-button"
          data-look="body"
          data-active={mode !== 'idle' ? '' : undefined}
        >
          {/* client 2026-12-08 (R59): always the whole {bati} on its glowing disc — never cropped into a circle */}
          {/* client 2026-12-13: Bati always floats over its own glowing 錬成陣 (painted once, turned and breathed in code) */}
          <span className={s.circle} aria-hidden>
            <span className={s.circleSpin}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={MAGIC_CIRCLE} alt="" draggable={false} />
            </span>
            <span className={s.circleGlow} />
          </span>
          <span className={s.base} />
          {docked && (
            <>
              <span className={s.halo} aria-hidden />
              <span className={s.pedestal} aria-hidden />
              <span className={s.ripple} aria-hidden />
              <span className={`${s.mote} ${s.mote1}`} aria-hidden />
              <span className={`${s.mote} ${s.mote2}`} aria-hidden />
              <span className={`${s.mote} ${s.mote3}`} aria-hidden />
            </>
          )}
          {setup.bati.image && <img className={s.figure} src={setup.bati.image} alt="" draggable={false} />}
          {docked && <span className={s.sparkle} aria-hidden />}
          {mode === 'listening' && (
            <span className={s.ear} aria-hidden>
              <EarIcon />
            </span>
          )}
        </button>
      </div>
    </div>
  );
  if (!show || typeof document === 'undefined') return tree;
  // a talk's dock: in the composer, beside the keyboard — hidden while the dock is not shown (listening, the keyboard open)
  if (docked) return show.dock ? createPortal(tree, show.dock) : null;
  // over a show: in the page itself (above the show's own layer), with the look the member asked for
  return createPortal(
    <>
      {show.planet !== 'moon' && <ShowLookLayer planet={show.planet} mood={tint.mood} time={tint.time} nudge={tint.time ? null : realTimeOfDay()} />}
      <div data-show-over="" style={{ position: 'fixed', inset: 0, zIndex: 1010, pointerEvents: 'none' }}>
        {tree}
      </div>
    </>,
    document.body,
  );
}

/** how high Bati stands over a show's bottom controls (a show can say its own: ShowReg.batiLift) */
export const SHOW_BATI_LIFT = 96;

/** the 錬成陣 under Bati (client 2026-12-13): one painting, design/style-ac-batic-queue.json */
const MAGIC_CIRCLE = '/bati/magic-circle.webp';

type Spot = { planet: AssistPlanet; cmd: NavCmd };

/** the panel's ×: 30 px to see, 44 px to tap */
function CloseX({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className={s.close} aria-label="とじる" onClick={onClose} data-testid="bati-close">
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </button>
  );
}

function TypingBar({ planet, initial, onSend, onMic, onClose, showChips, partners }: { planet: AssistPlanet; initial: string; onSend: (t: string) => void; onMic: () => void; onClose: () => void; /** inside a show: its chips instead of the planet's */ showChips?: ReactNode; /** 半月編: two partners born — 〔相方を入れかえる〕 */ partners?: boolean }) {
  const [v, setV] = useState(initial);
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => ref.current?.focus(), []);
  const scr = assistScreen();
  const chips = [...(partners ? [PARTNER_SWAP_CHIP] : []), ...screenChips(planet, !!scr.viewing)].slice(0, 5);
  const recent = recentAsks().filter((r) => !chips.includes(r)).slice(0, 3);
  return (
    <div className={`${s.panel} ${s.closable}`} style={{ width: 'min(330px, calc(100vw - 32px))' }} data-testid="bati-typing">
      <CloseX onClose={onClose} />
      <form
        className={s.bar}
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim()) onSend(v);
        }}
      >
        <input ref={ref} className={s.input} value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholderOf(planet)} enterKeyHint="send" aria-label="バティに頼む" maxLength={200} data-testid="bati-input" />
        <button type="submit" className={s.send} aria-label="送る" disabled={!v.trim()} style={{ opacity: v.trim() ? 1 : 0.45 }}>
          <SendIcon />
        </button>
        <button type="button" className={s.keys} style={{ margin: 0 }} aria-label="声で話す" onClick={onMic} data-testid="bati-mic">
          <MicIcon />
        </button>
      </form>
      {showChips ?? (
        <div className={s.chips}>
          {chips.map((c) => (
            <button key={c} type="button" className={s.chip} onClick={() => onSend(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
      {recent.length > 0 && (
        <>
          <div className={s.label}>さっき頼んだこと</div>
          <div className={s.chips}>
            {recent.map((c) => (
              <button key={c} type="button" className={`${s.chip} ${s.chipQuiet}`} onClick={() => onSend(c)}>
                {c}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const KeysIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
    <path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10" strokeLinecap="round" />
  </svg>
);
const MicIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" strokeLinecap="round" />
  </svg>
);
const SendIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
  </svg>
);
const EarIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" aria-hidden>
    <path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5.5 1.6M10 9.5a2 2 0 0 1 4 0" strokeLinecap="round" />
  </svg>
);
