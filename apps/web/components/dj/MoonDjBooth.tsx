'use client';

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { halfTempoRatio, isActiveMember, type RadioDeckSong } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { DjEngine } from '@/lib/dj/engine';
import { EngineShow } from '@/lib/dj/show';
import { COHOST_LINES, cohostStart, cohostStep, deckOrder, onAirClock, pickLine, type CohostState } from '@/lib/dj/cohost';
import { MINI_RATE, miniVoiceOf } from '@/lib/voice/miniVoice';
import { micFailText } from '@/lib/mic/env';
import { songCover } from '@/lib/songCover';
import { alignment, DEFAULT_PREFS, EXPLAIN, finishLesson, lessonStep, lessonTick, LESSONS, mergePrefs, nextLesson, parsePrefs, readLocalPrefs, samePrefs, savePrefs, type BoothMode, type BoothPrefs, type BoothSnapshot, type ControlId, type LessonState, FREE_MODE, lessonsOpen, LESSON_LOCKED_NOTE, radioGuideStep, RADIO_GUIDE, radioIntroLine, type RadioGuideStep, lessonSkip } from '@/lib/dj/moonBooth';
import { autoMixAt, autoMixFrom, autoMixSeconds, beatsAt, challengeTick, CHALLENGES, crowdMood, dayOf, hypeAdd, hypeDecay, keepStars, LOW_CUT, PAD_UNLOCKS, phraseAt, shouldOffer, todaysChallenge, totalStars, unlockedPads, waitToGrid, type Challenge, type HypeEvent } from '@/lib/dj/beginner';
import { storyRadioAt, storyRadioTarget, type StoryRadioStep } from '@/lib/dj/storyRadio';
import { RenseiCircle } from '@/components/spell/RenseiCircle';
import { DjConsole, type MoonConsole } from './DjConsole';
import type { DjTrack } from './DjController';
import './fonts';
import { ART, FONT_NUM, FONT_UI, NEON, neon } from './skin';

/**
 * The Moon radio magic's DJ booth. Client 2026-12-09: 「金星のDJブースのボタン配置と雰囲気が好き — そのまま持ってきて」 — so
 * this IS the old Venus DJ (DjController's start screen, then DjConsole on a DjEngine: the three circles, both decks, the
 * mixer, its pads, the VJ screen) as it was, with only what the Moon flow needs laid over its free corners:
 *   - the member's songs on the decks (Bluena via radioDeck; the app's tracks when there are none) — jackets on the platters
 *   - up to 3 of their kororin voices as extra pads (top-left, under {bati})
 *   - ON AIR (top-right): records the mix + the mic into the radio work (lib/dj/show.ts; no mic when Me.mediaOk is false)
 *   - {bati} as co-host (top-left, his own figure, mini voice lines: lib/dj/cohost.ts)
 *   - 「放送できたよ」 and 飛ばす / しまう / もう一回 at the end.
 * Client 2026-12-09 (the rework): three modes (かんたん / ふつう / プロ — lib/dj/moonBooth.ts) over the same console, the real
 * names kept with a long-press explanation, the one LOOP button, the pads' HOT CUE / SAMPLER / FX, a large BPM + beat
 * meter, {bati}'s lesson (lights the control in use, opens the next mode) and the Moon's navy / gold. The decks come
 * loaded with the first two songs. Like the Venus DJ it plays in landscape; a phone held upright gets 「横にすると…」.
 */

const MOON_GOLD = '#f2c66d';

/** {bati}'s voice in the booth (fixed, bright) */
const BATI_SPEC = { animal: 'risu', pitch: 'high', seed: 88 } as const;
/** no songs of your own yet (or the list did not come): the booth still plays — the app's own tracks */
const BOOTH_SAMPLES: RadioDeckSong[] = [
  { id: 'booth-practice', title: '練習用のリズム', url: '/onboarding/bgm-dj-practice.m4a', bpm: null, seconds: 0, by: 'OBOLO', byId: null, from: 'sample' },
  { id: 'booth-venus', title: '金星のテーマ', url: '/onboarding/bgm-venus.m4a', bpm: null, seconds: 0, by: 'OBOLO', byId: null, from: 'sample' },
  { id: 'booth-kimorin', title: 'KIMORIN⭐︎の推しの歌', url: '/onboarding/kimorin-mercury-2.m4a', bpm: null, seconds: 0, by: 'KIMORIN⭐︎', byId: null, from: 'sample' },
];

type Phase = 'cold' | 'ready' | 'onair' | 'saving' | 'done';
type VoicePad = { id: string; label: string; url: string };

/**
 * client 2026-12-11 (「最新のDJブースを使って」): the story's radio shows run on this booth — its own decks, its steps
 * ({bati} / {bati2}'s lines, pointed at like the radio guide), no mic, no co-host chatter, no lessons or challenges
 * (lib/dj/storyRadio.ts). M-R497's first radio: the kororin / the read title on A, the Mercury song on B, a small
 * 錬成陣 drawing itself on the stop. HALF-S006: the first trip's song on A at 135, the 中級 song on B, 〔つなぐ〕 (joins by
 * itself near A's end).
 */
export type BoothStory = {
  steps: StoryRadioStep[];
  decks: [DjTrack, DjTrack];
  /** deck A played at this BPM (the 中級 radio: 135), the pitch kept */
  tempoA?: number;
  /** the 'mix' step joins by itself near the end of deck A when not pressed */
  autoJoin?: boolean;
  /** a small 錬成陣 draws itself on the stop before the take goes on */
  circle?: boolean;
  /** who guides (the picture on the cards): {bati} by default, {bati2} in the 半月編 */
  guidePic?: string | null;
};

export type MoonDjBoothProps = {
  open: boolean;
  title: string;
  /** the song brought in as material (goes on deck A first) */
  song?: { url: string; title: string };
  /** the card's state: 'ready' once the take is kept */
  ready: boolean;
  onRecorded: (blob: Blob, seconds: number) => void;
  onClose: () => void;
  /** 〔飛ばす〕 */
  onFly?: () => void;
  /** 〔もう一回〕 (the card goes back to recording) */
  onAgain?: () => void;
  /** the story's show (first radio / 中級 radio) on this booth */
  story?: BoothStory;
  /** the lab page only: the screen to show first */
  start?: 'done';
  /** the lab page only: the tracks to use instead of asking the server */
  tracks?: DjTrack[];
  /** the lab page only: the mode to open in, and lessons counted as done (so {bati} starts none by himself) */
  labMode?: BoothMode;
  labNoLesson?: boolean;
  /** the lab page only: {bati}'s once-a-day challenge offer at once */
  labOffer?: boolean;
  /** the lab page only: the member is (true) / is not (false) Obolo Order (lessons and challenges open with Order) */
  labMember?: boolean;
};

export function MoonDjBooth({ open, ...props }: MoonDjBoothProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !open) return null;
  return createPortal(<Booth {...props} />, document.body);
}

/** a deck song as the Venus console's track (the jacket for the platter when the song has no MV) */
export function deckTrack(s: RadioDeckSong): DjTrack {
  return { title: s.title, url: s.url, bpm: s.bpm, coverUrl: s.from === 'sample' ? null : songCover(s.id) };
}

function Booth({ title, song: given, ready, onRecorded, onClose, onFly, onAgain, start, tracks: labTracks, labMode, labNoLesson, labOffer, labMember, story }: Omit<MoonDjBoothProps, 'open'>) {
  const tracks = labTracks ?? story?.decks;
  const [engine, setEngine] = useState<DjEngine | null>(null);
  const show = useRef<EngineShow | null>(null);
  const [starting, setStarting] = useState(false);
  const [phase, setPhase] = useState<Phase>(start ?? 'cold');
  const [songs, setSongs] = useState<DjTrack[]>(tracks ?? []);
  const [pads, setPads] = useState<VoicePad[]>([]);
  const [mediaOk, setMediaOk] = useState(true);
  // client 2026-12-09: {bati}'s lessons and the challenges open once the member is Obolo Order
  const [orderMember, setOrderMember] = useState(labMember ?? false);
  const open = lessonsOpen(orderMember) && !story;
  // the radio flow's guide: ① talk (ON AIR) → ② play the song → ③ ON AIR again
  const [songStarted, setSongStarted] = useState(false);
  const [guideOff, setGuideOff] = useState(false);
  // the story's show: what has been done (lib/dj/storyRadio.ts)
  const [sto, setSto] = useState({ aPlayed: false, bPlayed: false, mixed: false, padsDone: false });
  const [circleTake, setCircleTake] = useState<{ blob: Blob; seconds: number } | null>(null);
  const [lockNote, setLockNote] = useState(false);
  const [batiPic, setBatiPic] = useState<string | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [sec, setSec] = useState(0);
  const [taken, setTaken] = useState(0);
  const [level, setLevel] = useState(0);
  const [hit, setHit] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const host = useRef<CohostState>(cohostStart());
  // the modes and {bati}'s lessons (kept on this phone per member)
  const [member, setMember] = useState('');
  const [prefs, setPrefs] = useState<BoothPrefs>(DEFAULT_PREFS);
  const [lesson, setLesson] = useState<LessonState>(null);
  const [menu, setMenu] = useState(false);
  const [card, setCard] = useState<string | null>(null);
  /** a lesson's last line, shown in the lesson band for a while after it ends */
  const [endLine, setEndLine] = useState<string | null>(null);
  const showEnd = (line: string) => {
    setEndLine(line);
    window.setTimeout(() => setEndLine((l) => (l === line ? null : l)), 5200);
  };
  const loaded = useRef(false);
  const lessonNow = useRef<LessonState>(null);
  const prefsNow = useRef<BoothPrefs>(DEFAULT_PREFS);
  useEffect(() => void (lessonNow.current = lesson), [lesson]);
  useEffect(() => void (prefsNow.current = prefs), [prefs]);
  const lessonRef = useRef<{ bSynced: boolean; lowB: number; hotBase: number; inPhaseFor: number; offered: boolean }>({ bSynced: false, lowB: 0, hotBase: 0, inPhaseFor: 0, offered: false });
  // client 2026-12-09 (for first timers, lib/dj/beginner.ts): 〔つなぐ〕, 「今！」, the crowd and its 盛り上がりメーター, challenges
  const [autoProg, setAutoProg] = useState<number | null>(null);
  const autoProgRef = useRef<number | null>(null);
  const autoRun = useRef(0);
  const [nowCue, setNowCue] = useState(false);
  const nowRef = useRef(false);
  const [hype, setHype] = useState(0);
  const hypeRef = useRef(0);
  const [cheer, setCheer] = useState<string | null>(null);
  const [beatSec, setBeatSec] = useState(0.5);
  const [crowd, setCrowd] = useState<{ id: string; pic: string; name: string }[]>([]);
  const [quantize, setQuantize] = useState(true);
  const [chal, setChal] = useState<{ c: Challenge; start: number; left: number } | null>(null);
  const [chalResult, setChalResult] = useState<{ c: Challenge; stars: number; unlocked: string | null } | null>(null);
  const [offer, setOffer] = useState<Challenge | null>(null);
  /** what the challenges and the crowd watch, besides the decks */
  const watch = useRef({ side: 0 as 0 | 1, mixed: false, mixedOnNow: false, usedSync: false, usedAuto: false, inPhaseFor: 0, wasInPhase: false, recording: false });
  const cheerUp = (e: HypeEvent) => {
    hypeRef.current = hypeAdd(hypeRef.current, e);
    setHype(hypeRef.current);
    if (e === 'mix' || e === 'mixNow' || e === 'inSync') {
      const line = e === 'mixNow' ? 'ナイスタイミング！' : e === 'inSync' ? 'そろった！' : 'わーっ！';
      setCheer(line);
      window.setTimeout(() => setCheer((c) => (c === line ? null : c)), 1600);
    }
  };

  useEffect(
    () => () => {
      show.current?.close();
    },
    [],
  );
  useEffect(() => () => engine?.close(), [engine]);

  // the member, their songs and their kororin voices
  useEffect(() => {
    let alive = true;
    void (async () => {
      const api = getApi();
      const me = await api.me().catch(() => null);
      if (!alive) return;
      setMediaOk(me?.mediaOk !== false);
      if (labMember === undefined) setOrderMember(!!me && isActiveMember(me));
      setMember(me?.id ?? '');
      // this device's copy merged with the server's (another device's lessons count here too); the merged result goes back up
      const local = readLocalPrefs(me?.id ?? '');
      const remote = me?.id ? await api.djBooth().then(parsePrefs).catch(() => null) : null;
      if (!alive) return;
      const stored = mergePrefs(local, remote);
      if (me?.id) {
        savePrefs(me.id, stored);
        if (!remote || !samePrefs(remote, stored)) void api.saveDjBooth(stored).catch(() => undefined);
      }
      const p: BoothPrefs = labMode ? { ...stored, mode: labMode, done: labNoLesson ? [1, 2] : stored.done } : stored;
      prefsNow.current = p;
      setPrefs(p);
      setBatiPic(me?.bati?.imageUrl ?? null);
      if (!tracks) {
        const listed = deckOrder(await api.radioDeck().catch(() => [] as RadioDeckSong[]));
        const deck = (listed.length ? listed : BOOTH_SAMPLES).map(deckTrack);
        if (!alive) return;
        setSongs(given ? [{ title: given.title, url: given.url, bpm: null }, ...deck] : deck);
      }
      const friends = await api.dachiThreads().catch(() => []);
      if (!alive) return;
      setCrowd(friends.flatMap((f) => (f.pic ? [{ id: f.id, pic: f.pic, name: f.name }] : [])).slice(0, 4));
      const voices = me?.id ? await api.saturnUserPosts(me.id).then((p) => p.items.filter((x) => x.voiceUrl).slice(0, 3)).catch(() => []) : [];
      if (!alive) return;
      setPads(voices.map((v, i) => ({ id: `v${i}`, label: (v.text || 'コロリン').slice(0, 6), url: v.voiceUrl as string })));
    })();
    return () => void (alive = false);
  }, [given, tracks]);

  // the card kept the take → 「放送できたよ」
  useEffect(() => {
    if (ready && phase === 'saving') {
      setPhase('done');
      say(COHOST_LINES.end[0], false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, phase]);

  /** the Venus DJ's start: iOS needs a tap before any sound */
  const begin = async () => {
    setStarting(true);
    setErr('');
    try {
      const e = await DjEngine.create();
      show.current = new EngineShow(e);
      // the lab page (its own tracks) exposes the engine for its capture scripts
      if (labTracks) (window as unknown as { __dj?: DjEngine }).__dj = e;
      setEngine(e);
      setPhase((p) => (p === 'cold' ? 'ready' : p));
    } catch (e) {
      setErr(String(e));
    } finally {
      setStarting(false);
    }
  };

  const say = (line: string, record = true, bubbleToo = true) => {
    if (bubbleToo) {
      setBubble(line);
      window.setTimeout(() => setBubble((b) => (b === line ? null : b)), 2600);
    }
    const s = show.current;
    if (!s) return;
    const { samples } = miniVoiceOf(line, BATI_SPEC);
    void s.playPcm(samples, MINI_RATE, record ? 0.85 : 0.75);
  };

  const firePad = async (p: VoicePad) => {
    const s = show.current;
    if (!s) return;
    setHit(p.id);
    window.setTimeout(() => setHit((h) => (h === p.id ? null : h)), 180);
    const buf = await s.decode(p.url);
    if (buf) void s.playBuffer(buf, 1);
  };

  const onAir = async () => {
    const s = show.current;
    if (!s || !engine) return;
    setErr('');
    if (phase === 'onair') {
      setPhase('saving');
      const { blob, seconds } = await s.stopRecording();
      setTaken(seconds);
      engine.decks.forEach((d) => d.pause());
      s.closeMic();
      if (seconds < 1) {
        setPhase('ready');
        return setErr('短すぎたみたい。もう一回');
      }
      // the story's first radio: a small 錬成陣 draws itself, then the take goes on
      if (story?.circle) return setCircleTake({ blob, seconds });
      onRecorded(blob, seconds);
      return;
    }
    if (mediaOk && !story) {
      try {
        await s.openMic();
      } catch (e) {
        return setErr(micFailText(e));
      }
    }
    s.startRecording();
    host.current = cohostStart();
    setSec(0);
    playingAtAir.current = engine.decks.map((d) => d.playing);
    setSongStarted(false);
    setPhase('onair');
    // the story's show says only the script's lines (the guide), no co-host chatter
    if (story) return;
    window.setTimeout(() => say(pickLine(COHOST_LINES.start, Date.now() / 1000).line), 420);
    // a member whose voice is not recorded: {bati} introduces the song (into the show)
    if (!mediaOk) window.setTimeout(() => say(radioIntroLine(title)), 2600);
  };

  /** the guide's 〔▶ 曲をかける〕: the member's song (deck A — the one brought in comes first) from its start, all the way up */
  const playingAtAir = useRef<boolean[]>([false, false]);
  const playSong = () => {
    if (!engine) return;
    const a = engine.decks[0];
    if (!a.buffer) return;
    engine.moveCrossfader(0);
    if (!a.playing) a.play();
    setSongStarted(true);
  };

  // ON AIR: the clock, the voice meter, the co-host
  useEffect(() => {
    if (phase !== 'onair') return;
    const t = window.setInterval(() => {
      const s = show.current;
      if (!s || !engine) return;
      setSec(s.elapsed());
      setLevel(s.micLevel);
      // a song started after ON AIR (by the guide or by hand) moves the guide on
      if (engine.decks.some((d, i) => d.playing && !playingAtAir.current[i])) setSongStarted(true);
      if (story) {
        const [a, b] = engine.decks;
        setSto((o) => {
          const n = { ...o };
          if (a.playing) n.aPlayed = true;
          if (b.playing) n.bPlayed = true;
          if (watch.current.mixed || (b.playing && engine.crossfader >= 0.85 && o.aPlayed)) n.mixed = true;
          return n.aPlayed === o.aPlayed && n.bPlayed === o.bPlayed && n.mixed === o.mixed ? o : n;
        });
        // HALF-S006: not pressed → it joins by itself near the end of A
        if (story.autoJoin && !watch.current.mixed && autoProgRef.current === null && a.playing && a.duration > 0) {
          const left = a.duration - a.position();
          if (left <= autoMixSeconds(a.bpm ?? a.meta?.bpm ?? null) + 0.6) void runAutoMix();
        }
        return;
      }
      const r = cohostStep(host.current, 0.25, s.speaking, engine.crossfader, Math.floor(Math.random() * 997));
      host.current = r.state;
      if (r.say) say(r.say);
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, engine]);

  // the decks come loaded: the first two songs on A and B (a first timer can press ▶II at once)
  useEffect(() => {
    if (!engine || loaded.current || songs.length === 0) return;
    loaded.current = true;
    void (async () => {
      for (const i of [0, 1] as const) {
        const t = songs[i] ?? songs[0];
        if (!t || engine.decks[i].buffer) continue;
        try {
          const data = await (await fetch(t.url)).arrayBuffer();
          await engine.load(i, data, { title: t.title, bpm: t.bpm, source: 'song', videoUrl: t.videoUrl ?? null, coverUrl: t.coverUrl ?? null });
        } catch {
          /* the member can still pick a song by its name */
        }
      }
      // HALF-S006: the first trip's song at 135 (the pitch kept), the crossfader on A
      if (story?.tempoA) {
        engine.decks[0].setTempo(halfTempoRatio(engine.decks[0].meta?.bpm ?? null, story.tempoA) - 1);
        engine.moveCrossfader(0);
      }
      // client 2026-12-09: the booth opens free — no lesson starts by itself (〔DJレッスン〕 starts one, with Order)
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, songs]);

  // kept on this device at once, and on the server (offline: the next open merges and sends it again)
  const keepPrefs = (p: BoothPrefs) => {
    savePrefs(member, p);
    if (member && !labMode) void getApi().saveDjBooth(p).catch(() => undefined);
  };
  const startLesson = (id: number) => {
    const l = LESSONS.find((x) => x.id === id);
    if (!l || !engine) return;
    lessonRef.current = { ...lessonRef.current, bSynced: false, lowB: 0, hotBase: engine.decks[0].hotCues.filter((x) => x !== null).length, inPhaseFor: 0 };
    lessonNow.current = { lesson: id, step: 0 };
    setLesson(lessonNow.current);
    setMenu(false);
    say(l.steps[0].line, false, false);
  };

  // the lesson: four checks a second against the booth
  useEffect(() => {
    if (!lesson || !engine) return;
    const t = window.setInterval(() => {
      const [a, b] = engine.decks;
      const r = lessonRef.current;
      const al = alignment({ bpm: a.buffer ? a.bpm : null, phase: a.phase() }, { bpm: b.buffer ? b.bpm : null, phase: b.phase() });
      r.inPhaseFor = a.playing && b.playing && al.inPhase ? r.inPhaseFor + 0.25 : 0;
      const snap: BoothSnapshot = {
        aPlaying: a.playing,
        bPlaying: b.playing,
        bLoaded: !!b.buffer,
        bSynced: r.bSynced,
        lowB: r.lowB,
        crossfader: engine.crossfader,
        hotCueSet: a.hotCues.filter((x) => x !== null).length > r.hotBase,
        loopOn: a.loop !== null,
        inPhaseFor: r.inPhaseFor,
      };
      const st = lessonNow.current;
      const res = lessonTick(st, snap);
      if (res.state === st) return;
      lessonNow.current = res.state;
      setLesson(res.state);
      if (res.state) lessonRef.current.bSynced = false;
      if (res.say) say(res.say, false, false);
      if (res.finished) showEnd(res.finished.end);
      if (res.finished) {
        const next = finishLesson(prefsNow.current, res.finished);
        prefsNow.current = next;
        setPrefs(next);
        keepPrefs(next);
      }
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson === null, engine, member]);

  /**
   * 〔つなぐ〕: from the deck the crossfader leans to into the other — SYNC, the incoming deck started on the next bar with
   * its bass cut, then 8 bars: the crossfader on an equal-power curve and the basses swapped halfway (autoMixAt).
   */
  const runAutoMix = async () => {
    if (!engine || autoProgRef.current !== null) return;
    const from = autoMixFrom(engine.crossfader);
    const to = (1 - from) as 0 | 1;
    const out = engine.decks[from];
    const inc = engine.decks[to];
    if (!inc.buffer) return say('反対のデッキに、曲を入れてね', false);
    const run = ++autoRun.current;
    watch.current.usedAuto = true;
    const startedOnNow = nowRef.current;
    const setProg = (v: number | null) => {
      autoProgRef.current = v;
      setAutoProg(v);
    };
    setProg(0);
    if (!out.playing || !out.meta?.bpm) {
      // nothing to mix out of: just start the other deck and slide over
      if (!inc.playing) inc.play();
    } else {
      engine.sync(to);
      engine.moveEq(to, 'low', LOW_CUT);
      if (!inc.playing) {
        const wait = waitToGrid(beatsAt(out.position(), out.meta.firstBeat, out.meta.bpm), 4, out.bpm ?? out.meta.bpm);
        await new Promise((r) => window.setTimeout(r, wait * 1000));
        if (run !== autoRun.current) return;
        inc.play();
        // both play now: SYNC lines the beats up too
        window.setTimeout(() => run === autoRun.current && engine.sync(to), 60);
      }
    }
    const seconds = autoMixSeconds(out.playing ? out.bpm : inc.bpm);
    const t0 = performance.now();
    await new Promise<void>((done) => {
      const frame = () => {
        if (run !== autoRun.current) return done();
        const t = Math.min(1, (performance.now() - t0) / 1000 / seconds);
        const m = autoMixAt(t, from);
        engine.moveCrossfader(m.xf);
        if (out.playing) engine.moveEq(from, 'low', m.lowOut);
        engine.moveEq(to, 'low', m.lowIn);
        setProg(t);
        if (t < 1) requestAnimationFrame(frame);
        else done();
      };
      requestAnimationFrame(frame);
    });
    if (run !== autoRun.current) return;
    // the old song rests, its bass back where it was for next time
    out.pause();
    engine.moveEq(from, 'low', 0);
    watch.current.side = to;
    setProg(null);
    const onNow = startedOnNow || nowRef.current;
    cheerUp(onNow ? 'mixNow' : 'mix');
    watch.current.mixed = true;
    if (onNow) watch.current.mixedOnNow = true;
  };

  // the beat's pulse: 「今！」 near a phrase boundary, the crowd's tempo, the meter settling, a hand-made mix noticed
  useEffect(() => {
    if (!engine) return;
    const t = window.setInterval(() => {
      const [a, b] = engine.decks;
      const playing = engine.decks.filter((d) => d.playing && d.buffer);
      const lead = playing.sort((x, y) => y.faderValue - x.faderValue)[0] ?? null;
      let now = false;
      if (lead?.meta?.bpm) {
        now = phraseAt(beatsAt(lead.position(), lead.meta.firstBeat, lead.meta.bpm)).now && !!(a.buffer && b.buffer);
        setBeatSec(lead.beat);
      }
      if (now !== nowRef.current) {
        nowRef.current = now;
        setNowCue(now);
      }
      hypeRef.current = hypeDecay(hypeRef.current, 0.15, !!lead);
      setHype(hypeRef.current);
      const w = watch.current;
      // a mix by hand: the crossfader from one side to the other while both play (〔つなぐ〕 counts itself)
      const xf = engine.crossfader;
      const side: 0 | 1 | null = xf <= 0.15 ? 0 : xf >= 0.85 ? 1 : null;
      if (side !== null && side !== w.side) {
        if (a.playing && b.playing && autoProgRef.current === null) {
          w.mixed = true;
          if (now) w.mixedOnNow = true;
          cheerUp(now ? 'mixNow' : 'mix');
        }
        w.side = side;
      }
      // the beats lined up by hand
      const al = alignment({ bpm: a.buffer ? a.bpm : null, phase: a.phase() }, { bpm: b.buffer ? b.bpm : null, phase: b.phase() });
      const inPhase = a.playing && b.playing && al.inPhase;
      w.inPhaseFor = inPhase ? w.inPhaseFor + 0.15 : 0;
      const held = inPhase && w.inPhaseFor >= 1;
      if (held && !w.wasInPhase && !w.usedSync) cheerUp('inSync');
      w.wasInPhase = held;
    }, 150);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  /** a challenge's take: the mix is recorded quietly (no mic) so a good one can be kept as the radio work */
  const chalTake = useRef<Blob | null>(null);
  const chalSeconds = useRef(0);
  const stopChallengeTake = async (keep: boolean) => {
    const s = show.current;
    if (!s || !watch.current.recording) return;
    watch.current.recording = false;
    const { blob, seconds } = await s.stopRecording();
    chalTake.current = keep && seconds >= 1 ? blob : null;
    chalSeconds.current = seconds;
  };

  // a challenge running: checked four times a second
  useEffect(() => {
    if (!chal || !engine) return;
    const t = window.setInterval(() => {
      const [a, b] = engine.decks;
      const w = watch.current;
      const r = challengeTick(chal.c, {
        t: (performance.now() - chal.start) / 1000,
        aPlaying: a.playing,
        bPlaying: b.playing,
        crossfader: engine.crossfader,
        mixed: w.mixed,
        mixedOnNow: w.mixedOnNow,
        inPhaseFor: w.inPhaseFor,
        usedSync: w.usedSync,
        usedAuto: w.usedAuto,
        hype: hypeRef.current,
      });
      if (r.kind === 'going') return setChal((c) => (c && c.left !== r.left ? { ...c, left: r.left } : c));
      window.clearInterval(t);
      setChal(null);
      if (r.kind === 'timeout') {
        void stopChallengeTake(false);
        setChalResult({ c: chal.c, stars: 0, unlocked: null });
        say('おしい！ もう一回やってみよう', false);
        return;
      }
      void stopChallengeTake(true);
      const before = unlockedPads(prefsNow.current.stars).length;
      const next = { ...prefsNow.current, stars: keepStars(prefsNow.current.stars, chal.c.id, r.stars) };
      prefsNow.current = next;
      setPrefs(next);
      keepPrefs(next);
      const opened = unlockedPads(next.stars);
      setChalResult({ c: chal.c, stars: r.stars, unlocked: opened.length > before ? opened[opened.length - 1].label : null });
      cheerUp('mixNow');
      say(`クリア！ ${'★'.repeat(r.stars)}`, false);
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chal?.c.id, chal?.start, engine]);

  const startChallenge = (c: Challenge) => {
    if (!engine || phase === 'onair' || phase === 'saving') return;
    setMenu(false);
    setOffer(null);
    setChalResult(null);
    setLesson(null);
    watch.current = { ...watch.current, mixed: false, mixedOnNow: false, usedSync: false, usedAuto: false, inPhaseFor: 0, wasInPhase: false, side: engine.crossfader <= 0.5 ? 0 : 1 };
    hypeRef.current = 0;
    setHype(0);
    chalTake.current = null;
    const s = show.current;
    if (s && !s.recording) {
      s.startRecording();
      watch.current.recording = true;
    }
    setChal({ c, start: performance.now(), left: c.seconds });
    say(`チャレンジ「${c.title}」スタート！`, false);
  };
  /** a cleared challenge's mix becomes the radio work (then 飛ばす / しまう, and from Bluena it can go to a ダチ) */
  const keepChallengeMix = () => {
    const blob = chalTake.current;
    if (!blob) return;
    setChalResult(null);
    setTaken(chalSeconds.current);
    setPhase('saving');
    engine?.decks.forEach((d) => d.pause());
    onRecorded(blob, chalSeconds.current);
  };

  // {bati} offers today's challenge at most once a day — after the first lesson, never over a lesson, a challenge or ON AIR
  useEffect(() => {
    if (labOffer && engine && !chal && !lesson) return void setOffer((o) => o ?? CHALLENGES[0]);
    if (!engine || !open || lesson || chal || phase !== 'ready' || !prefs.done.includes(1) || labMode) return;
    const today = dayOf(new Date());
    const c = todaysChallenge(prefs.stars, today);
    if (!c || !shouldOffer(prefs.asked, today, true)) return;
    const t = window.setTimeout(() => {
      setOffer(c);
      say('今日のチャレンジ、やってみる？', false, false);
      const next = { ...prefsNow.current, asked: today };
      prefsNow.current = next;
      setPrefs(next);
      keepPrefs(next);
    }, 6000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, open, lesson, chal, phase, prefs.done.join(), prefs.asked]);

  const step = lessonStep(lesson);
  const guide: RadioGuideStep | null = engine && !story ? radioGuideStep({ phase, songStarted, mediaOk, dismissed: guideOff, busy: !!lesson || !!chal }) : null;
  /** 〔つぎへ〕: the step counted as done */
  const skipStep = () => {
    const res = lessonSkip(lessonNow.current);
    lessonNow.current = res.state;
    setLesson(res.state);
    if (res.say) say(res.say, false, false);
    if (res.finished) {
      showEnd(res.finished.end);
      const next = finishLesson(prefsNow.current, res.finished);
      prefsNow.current = next;
      setPrefs(next);
      keepPrefs(next);
    }
  };
  const explain = (id: ControlId) => {
    setCard(EXPLAIN[id]);
    window.setTimeout(() => setCard((c) => (c === EXPLAIN[id] ? null : c)), 3200);
  };
  const moon: MoonConsole = {
    mode: FREE_MODE,
    highlight: step?.control ?? null,
    highlightDeck: step?.deck ?? null,
    voicePads: pads.map((p) => ({ id: p.id, label: p.label, fire: () => void firePad(p) })),
    onUse: (id, deck) => {
      if (story && (id === 'pads' || id === 'hotcue')) setSto((o) => (o.padsDone ? o : { ...o, padsDone: true }));
      if (id === 'sync' && deck === 1) lessonRef.current.bSynced = true;
      if (id === 'sync') watch.current.usedSync = true;
    },
    onExplain: explain,
    onLowB: (db) => void (lessonRef.current.lowB = db),
    quantize,
    autoMix: { run: () => void runAutoMix(), progress: autoProg },
    nowCue,
    onHype: cheerUp,
    extraPads: unlockedPads(prefs.stars),
  };

  const close = () => {
    if (phase === 'onair' || phase === 'saving') return;
    onClose();
  };
  const again = () => {
    setPhase(engine ? 'ready' : 'cold');
    setSec(0);
    onAgain?.();
  };

  const onAirNow = phase === 'onair';
  const storyAt = story && engine ? storyRadioAt(story.steps, { phase, ...sto }) : null;
  const storyTarget = storyAt !== null && story ? storyRadioTarget(story.steps[storyAt].id) : null;
  const storySel = storyTarget ? (storyTarget.ctl === 'onair' ? '[data-ctl="onair"]' : ctlSelector(storyTarget.ctl, storyTarget.deck ?? null)) : '';
  return (
    <div className="fixed inset-0 z-[300]" role="dialog" aria-label="DJブース" data-testid="moon-dj-booth" data-phase={phase}>
      {engine ? (
        <DjConsole engine={engine} songs={songs} moon={moon} />
      ) : (
        // the Venus DJ's start screen, as it was (the work's name in place of VENUS DJ's subtitle)
        <div
          className="fixed inset-0 z-[300] flex flex-col items-center justify-center gap-5 bg-[#05060a] px-6 text-white"
          style={{ fontFamily: FONT_UI, backgroundImage: `radial-gradient(ellipse at center, rgba(5,6,10,0.25) 0%, rgba(5,6,10,0.8) 75%), url(${ART.stage})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
        >
          <p
            className="text-3xl font-extrabold tracking-[0.3em]"
            style={{ fontFamily: FONT_NUM, background: `linear-gradient(90deg, ${NEON.blue}, ${NEON.violet}, ${NEON.orange})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: `drop-shadow(0 0 10px ${NEON.violet}aa)` }}
          >
            VENUS DJ
          </p>
          <p className="text-sm font-bold text-white/80">{title || '月の放送局'}</p>
          <button onClick={() => void begin()} disabled={starting} className="rounded-full px-10 py-3 text-lg disabled:opacity-50" style={{ ...neon(NEON.orange, true, 1.4), borderWidth: 2 }} data-testid="booth-start">
            {starting ? '準備中…' : 'はじめる'}
          </button>
          {err && <p className="max-w-sm text-center text-xs text-rose-300">{err}</p>}
          <p className="text-xs text-white/40">スマホは横向きにしてね</p>
        </div>
      )}

      {/* ✕ (top-left, where the Venus DJ had ← もどる) */}
      {phase !== 'done' && (
        <button type="button" onClick={close} disabled={onAirNow || phase === 'saving'} aria-label="ブースをとじる" className="fixed left-2 top-[calc(6px+env(safe-area-inset-top))] z-[320] rounded-full bg-black/50 px-2.5 py-1 text-[10px] text-white/70 disabled:opacity-30">
          × とじる
        </button>
      )}

      {/* the Moon's additions in the console's free corners (landscape only, like the console itself) */}
      {engine && phase !== 'done' && (
        <>
          {/* top-right: ON AIR — the lamp and clock, the button */}
          <div className="fixed right-[calc(8px+env(safe-area-inset-right))] top-[calc(6px+env(safe-area-inset-top))] z-[320] flex items-center gap-2 portrait:hidden">
            <div className="flex flex-col items-end">
              <span className="rounded px-1.5 py-[2px] text-[9px] font-black tracking-[.16em]" style={{ fontFamily: FONT_NUM, color: onAirNow ? '#fff' : 'rgba(255,170,170,.55)', background: onAirNow ? '#d9203a' : 'rgba(120,20,30,.45)', boxShadow: onAirNow ? '0 0 14px rgba(255,40,60,.8)' : undefined }} data-testid="onair-lamp" data-on={onAirNow ? '1' : '0'}>
                ON AIR
              </span>
              <span className="mt-0.5 text-[10px] tracking-[.14em] text-white/70" style={{ fontFamily: FONT_NUM }}>
                {onAirNow ? onAirClock(sec) : phase === 'saving' ? 'SAVING…' : 'STAND BY'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onAir()}
              disabled={phase === 'saving'}
              aria-label={onAirNow ? '放送をおわる' : 'オンエア'}
              aria-pressed={onAirNow}
              data-ctl="onair"
              data-testid="onair-button"
              className="grid h-[54px] w-[54px] place-items-center rounded-full transition-transform active:scale-95 disabled:opacity-50"
              style={{ ...neon(onAirNow ? '#ff3355' : NEON.orange, onAirNow, 1 + level * 0.6), background: onAirNow ? 'radial-gradient(circle at 40% 32%, #ff8b9a, #d9203a 60%, #6d0a17)' : 'rgba(10,10,18,.75)' }}
            >
              {onAirNow ? <span className="h-4 w-4 rounded-[4px] bg-white" /> : <span className="text-[9px] font-black tracking-[.1em]" style={{ fontFamily: FONT_NUM }}>ON AIR</span>}
            </button>
          </div>

          {/* top-left (under ✕): {bati} the co-host, his line, and the kororin pads */}
          <div className="fixed left-[calc(8px+env(safe-area-inset-left))] top-[calc(34px+env(safe-area-inset-top))] z-[320] flex flex-col items-start gap-1.5 portrait:hidden">
            <div className="flex items-start gap-1.5">
              <span className="grid h-[46px] w-[46px] place-items-center overflow-hidden rounded-full" style={{ ...neon(NEON.violet, !!bubble, 0.8), background: 'rgba(10,10,18,.75)', animation: bubble ? 'mdbTalk .32s ease-in-out infinite alternate' : undefined }} data-testid="cohost">
                {batiPic ? <img src={batiPic} alt="バティ" className="h-[42px] w-[42px] object-contain" /> : <span className="text-[10px] text-white/80">バティ</span>}
              </span>
              {bubble && (
                <span className="max-w-[150px] rounded-xl bg-white/90 px-2 py-1 text-[10.5px] font-bold leading-snug text-[#1a1030]" data-testid="cohost-line">
                  {bubble}
                </span>
              )}
            </div>
          </div>
          {/* the crowd: the member's ダチ dancing to the beat, and the 盛り上がりメーター (bottom-left, above the mode) */}
          <div className="pointer-events-none fixed bottom-[calc(40px+env(safe-area-inset-bottom))] left-[calc(8px+env(safe-area-inset-left))] z-[319] portrait:hidden">
            <Crowd crowd={crowd} hype={hype} beat={beatSec} cheer={cheer} />
          </div>
          {/* bottom-left: the mode (opens the menu: modes, {bati}'s lessons, くわしく) */}
          <div className="fixed bottom-[calc(8px+env(safe-area-inset-bottom))] left-[calc(8px+env(safe-area-inset-left))] z-[320] portrait:hidden">
            <button type="button" onClick={() => setMenu((m) => !m)} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold" style={{ ...neon(MOON_GOLD, menu, 0.8), background: menu ? undefined : 'rgba(8,10,30,.85)' }} data-testid="booth-mode">
              メニュー <span aria-hidden>▾</span>
            </button>
          </div>
          {/* bottom-right: 〔DJレッスン〕 — open with Obolo Order (before that: locked, with a short note) */}
          <div className="fixed bottom-[calc(8px+env(safe-area-inset-bottom))] right-[calc(8px+env(safe-area-inset-right))] z-[324] flex flex-col items-end gap-1 portrait:hidden">
            {lockNote && !open && (
              <span className="whitespace-nowrap rounded-xl px-2.5 py-1 text-[12px] font-bold text-[#fdf4dc]" style={{ background: "rgba(8,10,32,.95)", border: "1px solid rgba(242,198,109,.5)" }} data-testid="lesson-locked-note">
                {LESSON_LOCKED_NOTE}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                if (!open) {
                  setLockNote(true);
                  window.setTimeout(() => setLockNote(false), 2600);
                  return;
                }
                if (lesson) return setLesson(null);
                startLesson((nextLesson(prefs.done) ?? LESSONS[0]).id);
              }}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold"
              style={{ ...neon(MOON_GOLD, open && !lesson, 0.8), background: open && !lesson ? undefined : 'rgba(8,10,30,.85)', opacity: open ? 1 : 0.75 }}
              data-testid="booth-lesson"
              data-locked={open ? undefined : '1'}
            >
              {!open && <LockIcon />}
              {lesson ? 'レッスンをやめる' : 'DJレッスン'}
            </button>
          </div>
          {menu && <BoothMenu prefs={prefs} engine={engine} open={open} onLesson={startLesson} onChallenge={startChallenge} quantize={quantize} onQuantize={setQuantize} onClose={() => setMenu(false)} />}
          {/* {bati}'s lesson: a big card, his hand pointing at the control, the rest of the booth dimmed */}
          {step && lesson && !chal && (
            <>
              <Spotlight selector={ctlSelector(step.control, step.deck)} />
              <GuideCard
                pic={batiPic}
                tag={`LESSON ${lesson.lesson} · ${lesson.step + 1}/${LESSONS.find((l) => l.id === lesson.lesson)?.steps.length ?? 0}`}
                line={step.line}
                testId="lesson-card"
                actions={
                  <>
                    <button type="button" onClick={skipStep} className="rounded-full px-3 py-1 text-[12px] font-bold" style={{ ...neon(MOON_GOLD, false, 0.7), background: 'rgba(8,10,30,.85)' }} data-testid="lesson-skip">
                      つぎへ
                    </button>
                    <button type="button" onClick={() => setLesson(null)} className="rounded-full px-3 py-1 text-[12px] text-white/70" style={{ background: 'rgba(255,255,255,.08)' }}>
                      おわる
                    </button>
                  </>
                }
              />
            </>
          )}
          {endLine && !step && !chal && <GuideCard pic={batiPic} tag="CLEAR" line={endLine} testId="lesson-clear" />}
          {/* the radio magic's guide: talk → play the song → ON AIR to end (big text, {bati} pointing) */}
          {guide && !lesson && !chal && !chalResult && !endLine && (
            <>
              <Spotlight selector={RADIO_GUIDE[guide].point === 'onair' ? '[data-ctl="onair"]' : ctlSelector('play', 0)} soft />
              <GuideCard
                pic={batiPic}
                tag={guide === 'intro' ? 'STEP 1' : guide === 'finish' ? 'STEP 3' : 'STEP 2'}
                line={RADIO_GUIDE[guide].line}
                sub={RADIO_GUIDE[guide].sub}
                testId="radio-guide"
                step={guide}
                actions={
                  <>
                    {(guide === 'talk' || guide === 'song') && (
                      <button type="button" onClick={playSong} className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[14px] font-black" style={{ ...neon(MOON_GOLD, true, 1), color: '#1a1206' }} data-testid="guide-play">
                        ▶ 曲をかける
                      </button>
                    )}
                    <button type="button" onClick={() => setGuideOff(true)} className="rounded-full px-3 py-1 text-[12px] text-white/65" style={{ background: 'rgba(255,255,255,.08)' }} data-testid="guide-off">
                      自由にさわる
                    </button>
                  </>
                }
              />
            </>
          )}
          {/* the story's show: {bati} / {bati2} pointing at each step (the script's lines) */}
          {storyAt !== null && story && (
            <>
              <Spotlight selector={storySel} soft />
              <GuideCard pic={story.guidePic ?? batiPic} tag={`STEP ${storyAt + 1}`} line={story.steps[storyAt].line} sub={story.steps[storyAt].sub} testId="story-radio-guide" point={storySel} />
            </>
          )}
          {/* a challenge running: its name, goal and the seconds left (top centre) */}
          {chal && (
            <div className="pointer-events-none fixed bottom-[calc(8px+env(safe-area-inset-bottom))] left-1/2 z-[321] flex max-w-[56vw] -translate-x-1/2 items-center gap-2 rounded-2xl border px-3 py-1 portrait:hidden" style={{ borderColor: 'rgba(255,170,220,.6)', background: 'rgba(16,8,32,.92)', boxShadow: '0 0 16px rgba(255,140,210,.3)' }} data-testid="challenge-hud">
              <span className="shrink-0 text-[9px] font-black tracking-[.16em] text-[#ffb3e0]" style={{ fontFamily: FONT_NUM }}>
                CHALLENGE
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[11.5px] font-bold text-white">{chal.c.title}</span>
                <span className="block truncate text-[9.5px] text-white/65">{chal.c.goal}</span>
              </span>
              <span className="shrink-0 text-[15px] font-black tabular-nums" style={{ fontFamily: FONT_NUM, color: chal.left <= 10 ? '#ff8a9a' : MOON_GOLD }}>
                {chal.left}
              </span>
            </div>
          )}
          {/* the result: stars, a pad sound opened, keep the mix */}
          {chalResult && (
            <div className="fixed left-1/2 top-1/2 z-[331] w-[min(320px,80vw)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border p-4 text-center portrait:hidden" style={{ fontFamily: FONT_UI, borderColor: 'rgba(242,198,109,.6)', background: 'rgba(8,10,32,.96)', boxShadow: '0 0 40px rgba(242,198,109,.3)' }} data-testid="challenge-result">
              <p className="text-[11px] tracking-[.18em] text-white/55">{chalResult.c.title}</p>
              <p className="mt-1 text-[30px] leading-none" style={{ color: MOON_GOLD, textShadow: '0 0 14px rgba(242,198,109,.8)' }} aria-label={`${chalResult.stars}つぼし`}>
                {chalResult.stars > 0 ? '★'.repeat(chalResult.stars) + '☆'.repeat(3 - chalResult.stars) : '☆☆☆'}
              </p>
              <p className="mt-2 text-[14px] font-bold text-white">{chalResult.stars > 0 ? 'クリア！' : 'おしい！ もう一回'}</p>
              {chalResult.unlocked && <p className="mt-1 text-[12px] font-bold text-[#ffe08a]">新しいパッドの音「{chalResult.unlocked}」がひらいたよ</p>}
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {chalResult.stars > 0 && (
                  <button type="button" onClick={keepChallengeMix} className="rounded-full px-4 py-1.5 text-[12px] font-bold" style={neon(MOON_GOLD, true, 0.9)} data-testid="challenge-keep">
                    このミックスをのこす
                  </button>
                )}
                <button type="button" onClick={() => startChallenge(chalResult.c)} className="rounded-full px-4 py-1.5 text-[12px] font-bold" style={{ ...neon(NEON.violet, false, 0.9), background: 'rgba(8,10,30,.85)' }}>
                  もう一回
                </button>
                <button type="button" onClick={() => setChalResult(null)} className="rounded-full px-4 py-1.5 text-[12px] font-bold text-white/70" style={{ background: 'rgba(255,255,255,.06)' }}>
                  とじる
                </button>
              </div>
            </div>
          )}
          {/* {bati}'s offer, once a day */}
          {offer && !chal && !lesson && (
            <div className="fixed left-1/2 top-[calc(8px+env(safe-area-inset-top))] z-[322] flex max-w-[64vw] -translate-x-1/2 items-center gap-2 rounded-full border px-3 py-1.5 portrait:hidden" style={{ borderColor: 'rgba(242,198,109,.6)', background: 'rgba(8,10,32,.95)', boxShadow: '0 0 18px rgba(242,198,109,.3)' }} data-testid="challenge-offer">
              <span className="text-[11.5px] font-bold text-[#fdf4dc]">今日のチャレンジ「{offer.title}」、やってみる？</span>
              <button type="button" onClick={() => startChallenge(offer)} className="rounded-full px-3 py-0.5 text-[11px] font-bold" style={neon(MOON_GOLD, true, 0.8)}>
                やる
              </button>
              <button type="button" onClick={() => setOffer(null)} className="rounded-full px-2 py-0.5 text-[11px] text-white/60">
                あとで
              </button>
            </div>
          )}
          {card && (
            <div className="pointer-events-none fixed left-1/2 top-[calc(10px+env(safe-area-inset-top))] z-[330] max-w-[62vw] -translate-x-1/2 rounded-2xl border px-3 py-1.5 text-center text-[12px] font-bold leading-snug text-[#fdf4dc]" style={{ borderColor: 'rgba(242,198,109,.55)', background: 'rgba(8,10,32,.92)', boxShadow: '0 0 18px rgba(242,198,109,.25)' }} data-testid="booth-explain">
              {card}
            </div>
          )}
          <style>{'@keyframes mdbPulse{0%,100%{box-shadow:0 0 6px rgba(242,198,109,.4)}50%{box-shadow:0 0 18px rgba(242,198,109,.9)}}'}</style>
          {err && <p className="fixed bottom-[calc(6px+env(safe-area-inset-bottom))] left-1/2 z-[320] -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] text-rose-200">{err}</p>}
          <style>{'@keyframes mdbTalk{from{transform:translateY(0) scale(1)}to{transform:translateY(-2px) scale(1.05)}}'}</style>
        </>
      )}

      {phase === 'done' && <Done title={title} seconds={taken} onFly={onFly} onKeep={close} onAgain={story ? undefined : again} />}
      {/* the story's first radio: the small 錬成陣 draws itself on the stop, then the take goes on */}
      {circleTake && (
        <div className="fixed inset-0 z-[340]" data-testid="booth-circle">
          <RenseiCircle
            auto
            onDone={() => {
              const t = circleTake;
              setCircleTake(null);
              onRecorded(t.blob, t.seconds);
            }}
          />
        </div>
      )}
    </div>
  );
}

/** 「放送できたよ」 and the three actions, in the Venus DJ's neon over its club */
function Done({ title, seconds, onFly, onKeep, onAgain }: { title: string; seconds: number; onFly?: () => void; onKeep: () => void; onAgain?: () => void }) {
  const btn = (label: string, on: (() => void) | undefined, color: string, lit = false): ReactNode =>
    on && (
      <button type="button" onClick={on} className="h-11 min-w-[112px] rounded-full px-5 text-[14px] font-bold" style={neon(color, lit, 1.1)}>
        {label}
      </button>
    );
  return (
    <div
      className="fixed inset-0 z-[330] flex flex-col items-center justify-center gap-4 bg-[#05060a] px-6 text-center text-white"
      style={{ fontFamily: FONT_UI, backgroundImage: `radial-gradient(ellipse at center, rgba(5,6,10,0.3) 0%, rgba(5,6,10,0.85) 75%), url(${ART.club})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
      data-testid="booth-done"
    >
      <p className="text-[24px] font-extrabold tracking-[.18em]" style={{ fontFamily: FONT_UI, color: '#fff', textShadow: `0 0 14px ${NEON.violet}` }}>
        放送できたよ
      </p>
      <p className="text-[14px] font-bold text-white/85">{title || '月の放送局'}</p>
      <p className="text-[11px] tracking-[.16em] text-white/60" style={{ fontFamily: FONT_NUM }}>
        {seconds > 0 ? `ON AIR ${onAirClock(seconds)}` : 'ON AIR'}
      </p>
      <p className="text-[12px] text-white/70">ブルーナにしまってあるよ</p>
      <div className="flex flex-wrap justify-center gap-3">
        {btn('飛ばす', onFly, NEON.orange, true)}
        {btn('しまう', onKeep, NEON.blue)}
        {btn('もう一回', onAgain, NEON.violet)}
      </div>
    </div>
  );
}

/** the menu: the three modes (always switchable), {bati}'s lessons, くわしく (KEY, clearing hot cues) */
function BoothMenu({ prefs, engine, open, onLesson, onChallenge, quantize, onQuantize, onClose }: { prefs: BoothPrefs; engine: DjEngine; open: boolean; onLesson: (id: number) => void; onChallenge: (c: Challenge) => void; quantize: boolean; onQuantize: (on: boolean) => void; onClose: () => void }) {
  const [, force] = useState(0);
  const row = 'flex flex-wrap items-center gap-1.5';
  const chip = (on: boolean): CSSProperties => ({ ...neon(MOON_GOLD, on, 0.75), background: on ? undefined : 'rgba(8,10,30,.85)' });
  return (
    <>
      <div className="fixed inset-0 z-[325]" onPointerDown={onClose} />
      <div className="fixed bottom-[calc(44px+env(safe-area-inset-bottom))] left-[calc(8px+env(safe-area-inset-left))] z-[326] max-h-[calc(100dvh-60px)] w-[260px] overflow-y-auto rounded-2xl border p-3 text-[11px] text-white/85" style={{ fontFamily: FONT_UI, borderColor: 'rgba(242,198,109,.45)', background: 'rgba(8,10,32,.96)', boxShadow: '0 10px 30px rgba(0,0,0,.7)' }} data-testid="booth-menu">
        <p className="mb-1 text-[10px] tracking-[.2em] text-white/50">DJレッスン</p>
        {open ? (
          <div className={row}>
            {LESSONS.map((l) => (
              <button key={l.id} type="button" onClick={() => onLesson(l.id)} className="rounded-full px-3 py-1 font-bold" style={chip(false)}>
                {prefs.done.includes(l.id) ? '✓ ' : ''}
                {l.id}. {l.title}
              </button>
            ))}
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-[11px] text-white/60" data-testid="menu-lesson-locked">
            <LockIcon /> {LESSON_LOCKED_NOTE}
          </p>
        )}
        <p className="mb-1 mt-2.5 text-[10px] tracking-[.2em] text-white/50">
          チャレンジ <span className="tracking-normal text-[#f2c66d]">★{totalStars(prefs.stars)}</span>
        </p>
        {!open && (
          <p className="flex items-center gap-1.5 text-[11px] text-white/60">
            <LockIcon /> {LESSON_LOCKED_NOTE}
          </p>
        )}
        <div className={`flex flex-col gap-1 ${open ? '' : 'hidden'}`}>
          {CHALLENGES.map((c) => (
            <button key={c.id} type="button" onClick={() => onChallenge(c)} className="flex items-center justify-between rounded-full px-3 py-1 text-left font-bold" style={chip(false)} data-testid={`challenge-${c.id}`}>
              <span className="truncate">{c.title}</span>
              <span className="ml-2 shrink-0 text-[#f2c66d]">{'★'.repeat(prefs.stars[c.id] ?? 0) + '☆'.repeat(3 - (prefs.stars[c.id] ?? 0))}</span>
            </button>
          ))}
        </div>
        {(() => {
          const next = PAD_UNLOCKS.find((u) => totalStars(prefs.stars) < u.stars);
          return next ? <p className="mt-1 text-[10px] text-white/45">あと★{next.stars - totalStars(prefs.stars)}で、新しいパッドの音「{next.label}」</p> : null;
        })()}
        <p className="mb-1 mt-2.5 text-[10px] tracking-[.2em] text-white/50">くわしく</p>
        <div className={row}>
          {([0, 1] as const).map((i) => (
            <button key={`k${i}`} type="button" onClick={() => (engine.decks[i].setKeylock(!engine.decks[i].keylock), force((n) => n + 1))} className="rounded-full px-3 py-1 font-bold" style={chip(engine.decks[i].keylock)}>
              KEY {i === 0 ? 'A' : 'B'}
            </button>
          ))}
          {([0, 1] as const).map((i) => (
            <button key={`c${i}`} type="button" onClick={() => engine.decks[i].hotCues.forEach((_, n) => engine.decks[i].clearHotCue(n))} className="rounded-full px-3 py-1 font-bold" style={chip(false)}>
              HOT CUEを消す {i === 0 ? 'A' : 'B'}
            </button>
          ))}
        </div>
        {(
          <div className={`${row} mt-1.5`}>
            <button type="button" onClick={() => onQuantize(!quantize)} className="rounded-full px-3 py-1 font-bold" style={chip(quantize)} data-testid="quantize">
              拍に合わせる（QUANTIZE）{quantize ? 'ON' : 'OFF'}
            </button>
          </div>
        )}
        <p className="mt-2 text-[10px] leading-snug text-white/45">ボタンを長押しすると、説明が出るよ</p>
      </div>
    </>
  );
}

/**
 * The crowd in the booth's corner (client 2026-12-09): the member's ダチ (their faces) bouncing to the beat — calm, then
 * swaying, jumping, wild as the 盛り上がりメーター fills — and a cheer word on a good mix. No ダチ yet: little moon spirits.
 */
function Crowd({ crowd, hype, beat, cheer }: { crowd: { id: string; pic: string; name: string }[]; hype: number; beat: number; cheer: string | null }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const f = () => setWide(window.innerWidth >= 900 && window.innerHeight >= 600);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const face = wide ? 30 : 18;
  const mood = crowdMood(hype);
  const amp = mood === 'wild' ? 7 : mood === 'jump' ? 5 : mood === 'sway' ? 2.5 : 1;
  const period = Math.max(0.3, Math.min(1.2, beat || 0.5));
  const people = crowd.length ? crowd : [{ id: 's1', pic: '', name: '' }, { id: 's2', pic: '', name: '' }, { id: 's3', pic: '', name: '' }];
  return (
    <div className="relative mt-1 flex flex-col gap-1" data-testid="crowd" data-mood={mood}>
      <div className="flex items-end gap-1">
        {people.map((p, n) => (
          <span key={p.id} className="block overflow-hidden rounded-full border border-white/25 bg-[#1a1f4a]" style={{ width: face, height: face, animation: `mdbHop ${period}s ease-in-out ${(n * period) / 4}s infinite alternate`, ['--hop' as string]: `-${amp}px` }} aria-label={p.name || undefined}>
            {p.pic ? <img src={p.pic} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center text-[10px] text-[#cfe0ff]">✦</span>}
          </span>
        ))}
      </div>
      <div className="flex items-center gap-1.5" aria-label="盛り上がりメーター">
        <span className="text-[8px] font-black tracking-[.12em] text-white/55" style={{ fontFamily: FONT_NUM }}>
          HYPE
        </span>
        <span className="relative block h-[6px] overflow-hidden rounded-full bg-white/10" style={{ width: wide ? 120 : 66 }}>
          <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300" style={{ width: `${Math.round(hype * 100)}%`, background: 'linear-gradient(90deg,#7fb2ff,#f2c66d 60%,#ff6fae)', boxShadow: hype > 0.7 ? '0 0 10px rgba(255,150,190,.8)' : undefined }} />
        </span>
      </div>
      {cheer && (
        <span className="pointer-events-none absolute -top-6 left-0 whitespace-nowrap text-[13px] font-black text-[#ffe08a]" style={{ textShadow: '0 0 10px rgba(255,200,120,.9)', animation: 'mdbCheer 1.6s ease-out forwards' }} data-testid="crowd-cheer">
          {cheer}
        </span>
      )}
      <style>{'@keyframes mdbHop{from{transform:translateY(0)}to{transform:translateY(var(--hop))}}@keyframes mdbCheer{0%{opacity:0;transform:translateY(6px) scale(.8)}15%{opacity:1;transform:translateY(0) scale(1.1)}100%{opacity:0;transform:translateY(-14px) scale(1)}}@media (prefers-reduced-motion: reduce){[data-testid=crowd] span{animation:none!important}}'}</style>
    </div>
  );
}

/** the control a lesson / the guide points at (a deck's own when it has one) */
export const ctlSelector = (id: ControlId, deck?: 0 | 1 | null): string => (deck == null ? `[data-ctl="${id}"]` : `[data-ctl="${id}"][data-deck="${deck}"], [data-ctl="${id}"]:not([data-deck])`);

/** where an element is on screen, followed while it moves (the console scales and the decks turn) */
function useRect(selector: string | null): DOMRect | null {
  const [r, setR] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (!selector) return void setR(null);
    let last = '';
    const read = () => {
      const el = document.querySelector(selector);
      const b = el?.getBoundingClientRect() ?? null;
      const key = b ? `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)},${Math.round(b.height)}` : '';
      if (key !== last) {
        last = key;
        setR(b && b.width > 0 ? b : null);
      }
    };
    read();
    const t = window.setInterval(read, 250);
    window.addEventListener('resize', read);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('resize', read);
    };
  }, [selector]);
  return r;
}

/**
 * Client 2026-12-09: {bati} points — the rest of the booth dims, a big gold ring around the control, a hand bobbing at it.
 * Touches pass through (the member presses the real control).
 */
function Spotlight({ selector, soft = false }: { selector: string; soft?: boolean }) {
  const r = useRect(selector);
  if (!r) return null;
  const pad = 10;
  const x = r.left - pad;
  const y = r.top - pad;
  const w = r.width + pad * 2;
  const h = r.height + pad * 2;
  const round = Math.abs(r.width - r.height) < 12;
  const below = r.top + r.height / 2 < window.innerHeight / 2;
  const handX = r.left + r.width / 2 - 22;
  const handY = below ? r.bottom + pad + 4 : r.top - pad - 48;
  return (
    <div className="pointer-events-none fixed inset-0 z-[321] portrait:hidden" data-testid="spotlight" aria-hidden>
      <div
        className="absolute transition-all duration-300"
        style={{ left: x, top: y, width: w, height: h, borderRadius: round ? 9999 : 16, boxShadow: `0 0 0 200vmax rgba(3,4,16,${soft ? 0.5 : 0.64}), 0 0 0 3px ${MOON_GOLD}, 0 0 26px 6px rgba(242,198,109,.75)`, animation: 'mdbRing 1.1s ease-in-out infinite' }}
      />
      <svg
        className="absolute"
        style={{ left: handX, top: handY, width: 44, height: 44, transform: below ? 'rotate(180deg)' : undefined, animation: 'mdbPoint .8s ease-in-out infinite alternate', filter: 'drop-shadow(0 0 8px rgba(242,198,109,.9))' }}
        viewBox="0 0 24 24"
        fill={MOON_GOLD}
        stroke="#2b1b06"
        strokeWidth="0.8"
      >
        <path d="M10 2.5c.83 0 1.5.67 1.5 1.5v7.1l.6-.1V7.5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5v3.7l.5-.05V9c0-.83.67-1.5 1.5-1.5S19 8.17 19 9v6.2c0 3.7-2.6 6.3-6.2 6.3h-.9c-2 0-3.5-.9-4.6-2.6l-2.6-4c-.45-.7-.25-1.6.45-2.05.66-.42 1.52-.27 2 .33l1.35 1.7V4c0-.83.67-1.5 1.5-1.5z" />
      </svg>
      <style>{'@keyframes mdbRing{0%,100%{opacity:1}50%{opacity:.75}}@keyframes mdbPoint{from{translate:0 0}to{translate:0 8px}}@media (prefers-reduced-motion: reduce){[data-testid=spotlight] *{animation:none!important}}'}</style>
    </div>
  );
}

/** {bati}'s big instruction card (large type), placed away from what he points at */
function GuideCard({ pic, tag, line, sub, actions, testId, step, point }: { pic: string | null; tag: string; line: string; sub?: string; actions?: ReactNode; testId: string; step?: RadioGuideStep; point?: string }) {
  const target = useRect(point ?? (step ? (RADIO_GUIDE[step].point === 'onair' ? '[data-ctl="onair"]' : ctlSelector('play', 0)) : '[data-lit="1"]'));
  const top = !!target && target.top + target.height / 2 > (typeof window === 'undefined' ? 400 : window.innerHeight) * 0.5;
  return (
    <div
      className={`fixed left-1/2 z-[322] flex w-[min(520px,56vw)] -translate-x-1/2 items-start gap-3 rounded-3xl border px-4 py-3 portrait:hidden ${top ? 'top-[calc(8px+env(safe-area-inset-top))]' : 'bottom-[calc(44px+env(safe-area-inset-bottom))]'}`}
      style={{ fontFamily: FONT_UI, borderColor: 'rgba(242,198,109,.7)', background: 'rgba(8,10,32,.94)', boxShadow: '0 0 28px rgba(242,198,109,.35)' }}
      data-testid={testId}
      data-step={step}
      role="status"
    >
      <span className="grid h-[52px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-full" style={{ background: 'rgba(30,34,80,.9)', boxShadow: `0 0 0 2px ${MOON_GOLD}`, animation: 'mdbTalk .32s ease-in-out infinite alternate' }}>
        {pic ? <img src={pic} alt="バティ" className="h-[48px] w-[48px] object-contain" /> : <span className="text-[11px] text-white/80">バティ</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-black tracking-[.2em]" style={{ fontFamily: FONT_NUM, color: MOON_GOLD }}>
          {tag}
        </span>
        <span className="mt-0.5 block text-[19px] font-black leading-snug text-[#fdf4dc]">{line}</span>
        {sub && <span className="mt-1 block text-[13px] font-bold leading-snug text-white/75">{sub}</span>}
        {actions && <span className="mt-2 flex flex-wrap items-center gap-2">{actions}</span>}
      </span>
    </div>
  );
}

/** a small padlock (the lessons before Order) */
function LockIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3" y="7" width="10" height="7" rx="1.6" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}
