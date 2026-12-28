'use client';
// The chat as a stage (design/spec/moon-core/CHAT-STAGE.md). Prototype build: scripted partners, mock song generation, fake / real browser mic, no backend. The conversation is a scroll area
// ABOVE the heads (like the old chat); the partner stands on the LEFT, you on the RIGHT seen from behind; the bottom UI is the old chat's (mic + swipeable stickers + phone / Bluena / sing / keyboard).
// When you speak or sing the camera swings round to the partner's side, so you see your own avatar from the front doing the sticker's reaction, then returns.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Stage3d } from '@/lib/chatstage/stage3d';
import { TURN_S, stageBox, stagePlan, turnK, type StagePlan } from '@/lib/chatstage/layout';
import { flow, START } from '@/lib/chatstage/flow';
import { DANCE_JA, FAIL_JA, JOB_JA, SONG, beatAt, checkLyrics, dancePose, levelAt, lineIndexAt, planSong, songPriceTenths, LYRIC_PROBLEM_JA, type SongJob, type SongPlan } from '@/lib/chatstage/song';
import { planSpeech, shownAt, speechLevel, type SpeechPlan } from '@/lib/chatstage/speech';
import { StageSound } from '@/lib/chatstage/audio';
import { FIRST_LINES, GROUP_SCRIPT, MIC_TAKES, MOCK_ITEMS, ME, PARTNERS, REPLIES, SONG_REPLY, SONG_REPLY_LYRICS, SONG_REPLY_PERF, seedHistory, type Msg, type Person, type Say } from '@/lib/chatstage/script';
import { lookOf, lookOfText, marksAt, mouthAt, reactionAt, type Look } from '@/lib/chatstage/sticker3d';
import { danceBonesAt } from '@/lib/chatstage/boneDance';
import { AUTO_DANCE, extraItem, resolveSticker } from '@/lib/chatstage/waza/catalog';
import { sampleWaza, sfxBetween } from '@/lib/chatstage/waza/sample';
import { performanceAt, perfSfx, planPerformance, type Performance } from '@/lib/chatstage/waza/perform';
import { NORMAL, STYLE_BY_ID, resolveStyle, type StyleParams } from '@/lib/chatstage/waza/style';
import { STYLE_ROW_H, stickerRow, styleRow } from '@/lib/chatstage/rows';
import { buildMeta, type StageMeta } from '@/lib/chatstage/waza/message';
import type { ExtraPose, WazaMarkKind, WazaScript } from '@/lib/chatstage/waza/types';
import { DANCES, type Dance } from '@/lib/chatstage/song';
import { stageStickers, stickerName } from '@/lib/chatstage/pack';
import { checkFile } from '@/lib/moonchat/attach';
import { useKeyboardInset } from '@/lib/moonchat/keyboard';
import { Dictation, currentMicEnv, fakeRecognizer, recognizerCtor, speechAvailability, type RecognizerCtor } from '@/lib/moonchat/speech';
import { micAdvice, type MicFault } from '@/lib/mic/core';
import { C, CmdButton, Crescent, FONT, Icon, MoonWindow } from './MoonWindow';
import { Backdrop, StageStyles, field, hdrBtn, roundBtn } from './StageParts';
import { Timeline, type Row } from './Timeline';
import { KbDock, LABEL_DEFAULT, LABEL_H, PerfRows, VoiceDock, KB_DOCK_H, type LabelVariant } from './StageComposer';
type MarkKind = WazaMarkKind;
import type { MarkKind as OldMark } from '@/lib/moonchat/adapter';

export type MockOutcome = 'ok' | 'fail' | 'short' | 'flagged';
export type StageProps = { scene: 'one' | 'group'; /** lab only: the animal kinds of the partners (and `me` as the 4th), e.g. ['koala','deer','sheep'] */ kinds?: string[]; reduced?: boolean; outcome?: MockOutcome; sound?: boolean; /** simulated keyboard height (tests; the real one comes from visualViewport) */ kbSim?: number; safe?: { top: number; bottom: number }; autoplay?: boolean; onBack?: () => void; /** older lines to start with (history scroll) */ hist?: number; /** how the sticker names are shown (v1 caption under each icon, v2 chosen name above, v3 chips); default v1 */ stickerLabel?: LabelVariant; /** lab: start with the camera at this state (0 listening, 1 speaking, 2 singing) */ cam?: number; /** lab: ?styles=test shows the test styles (7頭身, ちび ...); the product has only ふつう */ testStyles?: boolean; /** 'fake' (lab: a scripted recogniser), 'real' (the browser's), 'denied', 'unsupported' */ mic?: 'fake' | 'real' | 'denied' | 'unsupported' };
type Line = { id: number; who: string; mine: boolean; plan: SpeechPlan; /** the mouth's plan (a line of yours shows at once but is still "said") */ mouth: SpeechPlan; t0: number; speaker: 'self' | number };
type SongRun = { plan: SongPlan; t0: number; singer: 'self' | number; preview: boolean; stop: () => void; msgId: number | null; perf: Performance; lastTs: number };
/** what a sticker plays on a figure: an emotion look (default), a dance for a moment, or a わざ script */
type React3 = { look: Look; marks: MarkKind[]; t0: number; dur: number; waza?: WazaScript; dance?: Dance; last: number };
const BEAT_NOW = 60 / 110;
const easeS = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** a pose faded towards rest (k = 1 keeps it) */
const fadePose = (p: ExtraPose, k: number): ExtraPose => ({ ...p, x: p.x * k, y: p.y * k, rot: p.rot * k, sx: 1 + (p.sx - 1) * k, sy: 1 + (p.sy - 1) * k, pitch: p.pitch * k, yaw: p.yaw * k });
const BALANCE0 = 120; // tenths: 12 mana, mock

export function ChatStage(props: StageProps) {
  const { scene, outcome = 'ok' } = props;
  const rootRef = useRef<HTMLDivElement>(null); const hostRef = useRef<HTMLDivElement>(null); const dockRef = useRef<HTMLDivElement>(null); const inputRef = useRef<HTMLTextAreaElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [reduced, setReduced] = useState(!!props.reduced);
  const kbReal = useKeyboardInset(); const kb = props.kbSim ?? kbReal.bottom;
  const safe = props.safe ?? { top: 0, bottom: 0 };
  const sound = useRef<StageSound>(null as unknown as StageSound); if (!sound.current) sound.current = new StageSound();
  const [soundOn, setSoundOn] = useState(props.sound !== false);

  useEffect(() => { setReduced(!!props.reduced || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)); }, [props.reduced]);
  // the stage is sized once per width (the keyboard never resizes it)
  useEffect(() => {
    const el = rootRef.current!; let maxH = 0; let lastW = 0;
    const on = () => { const w = el.clientWidth, h = el.clientHeight; if (w !== lastW) { maxH = 0; lastW = w; } maxH = Math.max(maxH, h); setSize((o) => (o.w === w && o.h === maxH ? o : { w, h: maxH })); };
    on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect();
  }, []);
  const variant = props.stickerLabel ?? LABEL_DEFAULT;
  const box = useMemo(() => stageBox({ w: size.w, h: size.h, safeTop: safe.top, safeBottom: safe.bottom }, LABEL_H[variant], STYLE_ROW_H), [size.w, size.h, safe.top, safe.bottom, variant]);
  const stickers = useMemo(() => stickerRow(stageStickers(), false), []); const songStickers = useMemo(() => stickerRow(stageStickers(), true), []); const styles = useMemo(() => styleRow(!!props.testStyles), [props.testStyles]);
  const partnersAll: Person[] = useMemo(() => (props.kinds?.length ? PARTNERS.map((p, i) => ({ ...p, spec: { ...p.spec, kind: (props.kinds![i] ?? p.spec.kind) as Person['spec']['kind'] } })) : PARTNERS), [props.kinds]);
  const meP: Person = useMemo(() => (props.kinds?.[3] ? { ...ME, spec: { ...ME.spec, kind: props.kinds[3] as Person['spec']['kind'] } } : ME), [props.kinds]);
  const cast: Person[] = useMemo(() => (scene === 'group' ? partnersAll : [partnersAll[0]]), [scene, partnersAll]);
  const names = useMemo(() => Object.fromEntries([...PARTNERS, ME].map((p) => [p.id, p.name])), []);

  const [flowS, dispatch] = useReducer(flow, START); const mode = flowS.mode;
  const [msgs, setMsgs] = useState<Msg[]>(() => seedHistory(props.hist ?? 0, (scene === 'group' ? PARTNERS : [PARTNERS[0]]).map((p) => p.id)));
  const [liveId, setLiveId] = useState<number | null>(null); const [shown, setShown] = useState(0);
  const [lyricIdx, setLyricIdx] = useState(-1); const [songOn, setSongOn] = useState<SongRun | null>(null);
  const [ready, setReady] = useState(false); const [draft, setDraft] = useState(''); const [lyrics, setLyrics] = useState('');
  const [job, setJob] = useState<SongJob>({ state: 'idle' }); const [plan, setPlan] = useState<SongPlan | null>(null); const [note, setNote] = useState<string | null>(null);
  const [balance, setBalance] = useState(BALANCE0); const [attach, setAttach] = useState<{ kind: 'image' | 'video'; url: string; name: string } | null>(null);
  const [speaker, setSpeaker] = useState<number | null>(null); const [plates, setPlates] = useState<{ x: number; y: number }[]>([]);
  const [sel, setSel] = useState('talk'); const [styleSel, setStyleSel] = useState('futsuu'); const [songSel, setSongSel] = useState(AUTO_DANCE); const [talking, setTalking] = useState(false); const [liveText, setLiveText] = useState(''); const [turned, setTurned] = useState(false); const [fadeKey, setFadeKey] = useState(0);
  const [barExtra, setBarExtra] = useState(0); const [dockH, setDockH] = useState(0); const [kbHint, setKbHint] = useState(false);
  const st = useRef({ stage: null as Stage3d | null, plan: null as StagePlan | null, line: null as Line | null, song: null as SongRun | null, skip: false, t0: 0, shownN: -1, lyricN: -2, stopVoice: null as null | (() => void), idSeq: 1, sendT0: 0, sendMs: -1, timers: [] as number[], raf: 0, last: 0, reduced: false, speaker: null as number | null,
    react: new Map<'self' | number, React3>(), styles: new Map<'self' | number, { id: string; until: number }>(), style: 'futsuu', freeze: null as number | null, songSel: AUTO_DANCE as string, pickTimer: 0, hint: { follow: 0, zoom: 1, orbit: 0, who: 'self' as 'self' | number }, sfxLog: [] as string[], holds: new Set<string>(), cam: { from: 0, to: 0, t0: 0, k: 0 }, speakTimer: 0, dict: null as Dictation | null, take: 0, listenT: 0, lastHeard: -9, lyricsIdx: -1, sel: 'talk', micOk: true, talking: false });
  st.current.songSel = songSel; st.current.reduced = reduced; st.current.sel = sel; st.current.style = styleSel; st.current.talking = talking;
  const clock = () => (performance.now() - st.current.t0) / 1000;
  const later = (ms: number, f: () => void) => { const id = window.setTimeout(f, ms); st.current.timers.push(id); };
  const addMsg = useCallback((m: Omit<Msg, 'id' | 'at'>): number => { const id = st.current.idSeq++; setMsgs((l) => [...l, { ...m, id, at: Date.now() }]); return id; }, []);

  // ---- the camera: any reason to look at yourself holds it turned; the last reason leaving sends it back ----
  const hold = useCallback((reason: string, on: boolean) => {
    const s = st.current; if (on === s.holds.has(reason)) return; if (on) s.holds.add(reason); else s.holds.delete(reason);
    const want = s.holds.has('song') || s.holds.has('preview') ? 2 : s.holds.size > 0 ? 1 : 0; if (want === s.cam.to) return; // 0 listening, 1 speaking (dolly in), 2 singing (a little wider)
    s.cam = { from: s.cam.k, to: want, t0: clock(), k: s.cam.k }; setTurned(want >= 1); if (s.reduced) setFadeKey((k) => k + 1);
  }, []);
  const skipTurn = () => { const s = st.current; if (s.speakTimer) { clearTimeout(s.speakTimer); s.speakTimer = 0; } if (s.pickTimer) { clearTimeout(s.pickTimer); s.pickTimer = 0; } hold('speak', false); hold('pick', false); };

  /** a style is temporary: it comes in with the line / sticker and goes back `until` seconds from now */
  const setStyleFor = useCallback((who: 'self' | number, id: string | undefined, secs: number) => { const r = resolveStyle(id, !!props.testStyles); if (r.id === 'futsuu') { st.current.styles.delete(who); return; } st.current.styles.set(who, { id: r.id, until: clock() + secs }); }, [props.testStyles]);
  /** plays a sticker on a figure: an emotion look (the old way, the text's own feeling when there is no sticker), a dance for a moment, or a わざ. Returns how long it plays (s). */
  const startReact = useCallback((who: 'self' | number, slot: string | undefined, text: string): number => {
    const res = resolveSticker(slot); const t0 = clock(); const sound0 = sound.current; void sound0;
    if (res.kind === 'waza') { st.current.react.set(who, { look: res.look, marks: [], t0, dur: res.waza.dur, waza: res.waza, last: -0.01 }); return res.waza.dur; }
    if (res.kind === 'dance') { st.current.react.set(who, { look: lookOf('happy'), marks: [], t0, dur: 2.8, dance: res.dance, last: -0.01 }); return 2.8; }
    const r = lookOfText(text, slot); st.current.react.set(who, { look: r.look, marks: r.marks, t0, dur: r.look.dur, last: -0.01 }); st.current.stage?.rigEmote(who, r.look.move); return r.look.dur;
  }, []);

  // ---- a line: the partner's types out (skippable) while the mouth follows and the sticker's reaction plays; yours shows at once (sent <= 1 s) and your avatar "says" it with the camera turned ----
  const say = useCallback((whoId: string, text: string, slot: string | undefined, mine: boolean, style?: string) => {
    const s = st.current; s.stopVoice?.(); const idx = cast.findIndex((c) => c.id === whoId); const speakerIdx: 'self' | number = mine ? 'self' : idx;
    const p = planSpeech(text, mine ? 0 : undefined); const mp = planSpeech(text); const id = addMsg({ who: whoId, kind: 'text', text, slot, style });
    const l: Line = { id, who: whoId, mine, plan: p, mouth: mp, t0: clock(), speaker: speakerIdx }; s.line = l; s.skip = mine; s.shownN = -1; setLiveId(id); setShown(mine ? p.chars.length : 0);
    if (!mine) { s.speaker = idx >= 0 ? idx : null; setSpeaker(idx >= 0 ? idx : null); if (!reduced) s.stopVoice = sound.current.speak(p, 170 + (idx >= 0 ? idx : 0) * 55); }
    const rdur = startReact(speakerIdx, slot, text); setStyleFor(speakerIdx, style, Math.max(mp.seconds, p.seconds, rdur) + 0.9);
    if (mine) { const dur = Math.min(6, Math.max(1.4, Math.max(mp.seconds, rdur) + 0.4)); hold('speak', true); if (s.speakTimer) clearTimeout(s.speakTimer); s.speakTimer = window.setTimeout(() => { s.speakTimer = 0; hold('speak', false); }, dur * 1000); }
  }, [cast, addMsg, hold, reduced, startReact, setStyleFor]);
  const skipLine = () => { const s = st.current; if (s.line && !s.line.mine && shownAt(s.line.plan, clock() - s.line.t0) < s.line.plan.chars.length) { s.skip = true; s.stopVoice?.(); setShown(s.line.plan.chars.length); } };

  // ---- the song: both avatars dance to it, the singer's mouth follows it, the lyrics run in the conversation ----
  const startSong = useCallback((p: SongPlan, singer: 'self' | number, preview: boolean, lyricsText = '', choice?: { sticker: string; style: string }) => {
    const s = st.current; s.song?.stop(); s.stopVoice?.(); const stop = sound.current.sing(p, 0.02); s.lyricN = -2; setLyricIdx(-1); s.line = null; setLiveId(null);
    const ch = choice ?? { sticker: s.songSel, style: s.style }; const perf = planPerformance(p, { sticker: ch.sticker, style: resolveStyle(ch.style, !!props.testStyles).id });
    const label = perf.kind === 'auto' ? DANCE_JA[p.dance] : extraItem(perf.sticker)?.name ?? stickerName(perf.sticker);
    let msgId: number | null = null; if (!preview) msgId = addMsg({ who: singer === 'self' ? 'me' : cast[singer].id, kind: 'song', text: lyricsText || p.lines.map((x) => x.text).join('\n'), sub: `${Math.round(p.seconds)}びょう ${label}`, slot: perf.sticker, style: perf.style });
    s.styles.delete(singer); if (perf.style !== 'futsuu') s.styles.set(singer, { id: perf.style, until: Infinity });
    const run: SongRun = { plan: p, t0: clock() + 0.02, singer, preview, stop, msgId, perf, lastTs: -1 }; s.song = run; setSongOn(run); hold(preview ? 'preview' : 'song', singer === 'self');
  }, [addMsg, cast, hold, props.testStyles]); // eslint-disable-line react-hooks/exhaustive-deps
  const stopSong = useCallback(() => { const s = st.current; hold('preview', false); hold('song', false); if (!s.song) return; s.styles.delete(s.song.singer); s.song.stop(); s.song = null; setSongOn(null); setLyricIdx(-1); const a = s.stage; if (a) { a.self && (a.self.extra = null); a.partners.forEach((x) => { x.extra = null; x.level = 0; }); a.setHint({ follow: 0, zoom: 1, orbit: 0, who: 'self' }); } }, [hold]);

  // ---- partner script ----
  const partnerSay = useCallback((delay: number, who: Person, say1: Say) => { later(delay, () => { sound.current.tick(660); say(who.id, say1.text, say1.slot, false); }); }, [say]); // eslint-disable-line react-hooks/exhaustive-deps
  // the partner answers once the camera is back (they are off to the side of the turned shot): poll until no reason holds it turned
  const whenBack = useCallback((f: () => void) => { const s = st.current; const iv = window.setInterval(() => { if (s.holds.size === 0 && s.cam.k < 0.05) { clearInterval(iv); f(); } }, 100); s.timers.push(iv); }, []);
  const partnerReply = useCallback((delay = 650) => { const s = st.current; const who = cast[s.idSeq % cast.length]; const r = REPLIES[s.idSeq % REPLIES.length]; whenBack(() => partnerSay(delay, who, r)); }, [cast, partnerSay, whenBack]);

  // ---- 3D stage: load, plan, frame loop ----
  const stagePlanNow = useMemo(() => stagePlan(box, cast.length), [box, cast.length]);
  useEffect(() => {
    if (size.w < 10 || !hostRef.current) return; let dead = false; const s = st.current; const host = hostRef.current;
    const stage = new Stage3d({ w: size.w, h: box.height, dpr: window.devicePixelRatio || 1 }); host.innerHTML = ''; host.appendChild(stage.canvas); s.stage = stage;
    void stage.setCast(cast.map((c) => c.spec), meP.spec).then(() => { if (dead) return; stage.setPlan(stagePlanNow); s.plan = stagePlanNow; if (props.cam) { s.cam = { from: props.cam, to: props.cam, t0: 0, k: props.cam }; s.holds.add('lab'); setTurned(true); } setReady(true); });
    return () => { dead = true; cancelAnimationFrame(s.raf); stage.dispose(); s.stage = null; setReady(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cast, size.w]);
  useEffect(() => { const s = st.current.stage; if (!s || !ready) return; s.resize(size.w, box.height, window.devicePixelRatio || 1); s.setPlan(stagePlanNow); st.current.plan = stagePlanNow; }, [ready, size.w, box.height, stagePlanNow]);
  useEffect(() => {
    if (!ready) return; const s = st.current; const stage = s.stage!; s.t0 = performance.now(); s.last = 0;
    const loop = () => {
      s.raf = requestAnimationFrame(loop); const t = clock(); const dt = Math.min(0.1, t - s.last); s.last = t; const song = s.song; const ln = s.line; const rd = s.reduced;
      s.cam.k = turnK(s.cam.from, s.cam.to, t - s.cam.t0, rd); stage.setTurn(s.cam.k);
      stage.partners.forEach((a) => { a.level = 0; a.extra = null; a.bones = null; a.forced = null; }); if (stage.self) { stage.self.extra = null; stage.self.bones = null; stage.self.level = 0; stage.self.forced = null; }
      // the sticker's reaction (body, held mouth, loudness scale, marks) of whoever has one running: an emotion look, a dance for a moment, or a わざ script
      const marks: { who: 'self' | number; kind: MarkKind; k: number; i: number; side?: 1 | -1; size?: number }[] = []; const amp = new Map<'self' | number, number>(); let hint: { follow: number; zoom: number; orbit?: number; who: 'self' | number } = { follow: 0, zoom: 1, orbit: 0, who: 'self' };
      for (const [who, r] of s.react) {
        const tt = s.freeze ?? t - r.t0; const a = who === 'self' ? stage.self : stage.partners[who]; if (tt > r.dur + 0.1 || !a) { s.react.delete(who); continue; }
        if (r.waza) {
          const f = sampleWaza(r.waza, tt, { reduced: rd }); amp.set(who, 1);
          if (!song) { a.extra = f.pose; if (f.mouth) a.forced = f.mouth; if (f.cam.follow > 0 || f.cam.zoom !== 1 || f.cam.orbit !== 0) hint = { ...f.cam, who }; }
          for (const m of f.marks) marks.push({ who, kind: m.kind, k: m.k, i: m.i, side: m.side, size: m.size });
          for (const c of sfxBetween(r.waza, r.last, tt)) { sound.current.sfx(c.id, c.vol); s.sfxLog.push(c.id); } r.last = tt;
        } else if (r.dance) {
          amp.set(who, 1); if (!song) { a.extra = fadePose(dancePose(r.dance, tt + SONG.leadIn, { beat: BEAT_NOW }, 0.7, rd, 1, who === 'self' ? 1.5 : 1), 1 - easeS((tt - (r.dur - 0.4)) / 0.4)); a.bones = danceBonesAt(r.dance, tt + SONG.leadIn, { beat: BEAT_NOW }, 0.7, rd, 1, a.avatar.spec.kind); }
          if (tt < 0.1 && !s.sfxLog.includes('dance')) s.sfxLog.push('dance');
        } else {
          const mo = mouthAt(r.look, tt); amp.set(who, mo.amp); if (!song) { a.extra = reactionAt(r.look, tt, rd); if (mo.state) a.forced = mo.state; }
          for (const m of marksAt(r.marks as OldMark[], r.look.dur, tt)) marks.push({ who, kind: m.kind, k: rd ? Math.min(1, m.k) : m.k, i: m.i });
        }
      }
      // styles: temporary, they ease back to ふつう when their time is up
      const styleOf = (who: 'self' | number): StyleParams => { const q = s.styles.get(who); return q && t < q.until ? STYLE_BY_ID[q.id].params : NORMAL; };
      stage.setStyle('self', styleOf('self')); stage.partners.forEach((_, i) => stage.setStyle(i, styleOf(i)));
      if (song) {
        const ts = s.freeze ?? t - song.t0; const lv = ts < 0 ? 0 : levelAt(song.plan, ts);
        if (ts > song.plan.seconds) { const sg = song; sg.stop(); s.styles.delete(sg.singer); s.song = null; setSongOn(null); setLyricIdx(-1); hold('preview', false); hold('song', false); if (!sg.preview) afterSong(sg); }
        else {
          const li = lineIndexAt(song.plan, ts); if (li !== s.lyricN) { s.lyricN = li; setLyricIdx(li); }
          // the SINGER performs the chosen sticker + style (an intro / finish わざ, a dance, an emotion on the beat); everyone else dances the song's own dance, as before
          const sf = song.singer === 'self'; const mine = performanceAt(song.perf, ts, { level: lv, reduced: rd, side: 1, amp: 1.7 });
          if (stage.self) { stage.self.extra = sf ? mine.pose : dancePose(song.plan.dance, ts, song.plan, lv, rd, 1, 1.7); stage.self.bones = danceBonesAt(song.plan.dance, ts, song.plan, lv, rd, 1, stage.self.avatar.spec.kind); }
          if (!song.preview) stage.partners.forEach((a, i) => { a.bones = danceBonesAt(song.plan.dance, ts - 0.12 * (i + 1), song.plan, lv, rd, i % 2 ? -1 : 1, a.avatar.spec.kind); a.extra = song.singer === i ? performanceAt(song.perf, ts, { level: lv, reduced: rd, side: 1 }).pose : dancePose(song.plan.dance, ts - 0.12 * (i + 1), song.plan, lv, rd, i % 2 ? -1 : 1); });
          const fr = sf ? mine : typeof song.singer === 'number' ? performanceAt(song.perf, ts, { level: lv, reduced: rd, side: 1 }) : mine;
          for (const m of fr.marks) marks.push({ who: song.singer, kind: m.kind, k: m.k, i: m.i, side: m.side, size: m.size }); if (fr.cam.follow > 0 || fr.cam.zoom !== 1 || fr.cam.orbit !== 0) hint = { ...fr.cam, who: song.singer };
          for (const c of perfSfx(song.perf, song.lastTs, ts)) { sound.current.sfx(c.id, c.vol); s.sfxLog.push(c.id); } song.lastTs = ts;
          const sg = song.singer === 'self' ? stage.self : stage.partners[song.singer]; if (sg) { sg.level = lv; sg.forced = null; }
        }
      } else if (s.talking) {
        // listening: the mouth moves with the words as they arrive (a pulse after each change of the words)
        const since = t - s.lastHeard; if (stage.self && since < 0.9 && !rd) stage.self.level = Math.max(0, 0.55 + 0.45 * Math.sin(t * 17)) * Math.exp(-since / 0.55);
      } else if (ln) {
        const tt = t - ln.t0;
        if (!ln.mine) { const n = s.skip ? ln.plan.chars.length : shownAt(ln.plan, tt, rd); if (n !== s.shownN) { s.shownN = n; setShown(n); } }
        const a = ln.speaker === 'self' ? stage.self : typeof ln.speaker === 'number' ? stage.partners[ln.speaker] : null;
        if (a && !rd && !(s.skip && !ln.mine)) { const k = amp.get(ln.speaker) ?? 1; a.level = tt > ln.mouth.seconds ? 0 : Math.min(1, speechLevel(ln.mouth, tt) * k); }
        if (!ln.mine && tt > ln.plan.seconds + 0.2 && s.speaker !== null) { s.speaker = null; setSpeaker(null); }
      }
      stage.setMarks(marks); stage.setHint(hint); stage.reduced = rd; s.hint = hint as typeof s.hint;
      stage.frame(t, dt);
      if (cast.length > 1) setPlates((o) => { const n = stage.partners.map((a) => stage.project(a, -0.02)); return o.length === n.length && o.every((p, i) => Math.abs(p.x - n[i].x) < 0.5 && Math.abs(p.y - n[i].y) < 0.5) ? o : n; });
    };
    s.raf = requestAnimationFrame(loop);
    (window as unknown as { __stage?: unknown }).__stage = { t: () => clock(), info: () => stage.info(), skin: () => stage.skin(), state: () => ({ sendMs: s.sendMs, mode: flowRef.current.mode, speaker: s.speaker, song: !!s.song, turn: s.cam.k, turnTo: s.cam.to, holds: [...s.holds], react: [...s.react.keys()].map(String), reactAge: [...s.react.values()].map((r) => +(clock() - r.t0).toFixed(2)), songAge: s.song ? +(clock() - s.song.t0).toFixed(2) : null, reactKinds: [...s.react.values()].map((r) => (r.waza ? `waza:${r.waza.id}` : r.dance ? `dance:${r.dance}` : `look:${r.look.id}`)), styles: [...s.styles.entries()].map(([k, v]) => `${k}:${v.id}`), hint: s.hint, sfx: s.sfxLog.slice(-8), perf: s.song ? { kind: s.song.perf.kind, sticker: s.song.perf.sticker, style: s.song.perf.style, dance: s.song.perf.dance, segs: s.song.perf.segments.map((x) => ({ what: x.what, t0: +x.t0.toFixed(2), t1: +x.t1.toFixed(2) })), seconds: s.song.plan.seconds } : null }), canvasRect: () => stage.canvas.getBoundingClientRect().toJSON(), beat: () => (s.song ? beatAt(s.song.plan, clock() - s.song.t0) : null), dance: () => s.song?.plan.dance ?? null, headRects: () => ({ partners: stage.partners.map((a) => stage.project(a, 0.95)), self: stage.self ? stage.project(stage.self, 0.95) : null, feetSelf: stage.self ? stage.project(stage.self, 0) : null, feetPartner: stage.partners[0] ? stage.project(stage.partners[0], 0) : null }) };
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const flowRef = useRef(flowS); flowRef.current = flowS;
  useEffect(() => { const s = st.current; if (liveId !== null && s.sendT0 && s.line?.mine) { s.sendMs = Math.round(performance.now() - s.sendT0); s.sendT0 = 0; } }, [liveId]);
  const afterSongRef = useRef<(r: SongRun) => void>(() => undefined);
  const afterSong = (r: SongRun) => afterSongRef.current(r);
  afterSongRef.current = (r) => { if (r.singer === 'self') { later(900, () => { say(cast[0].id, SONG_REPLY.text, SONG_REPLY.slot, false); later(2400, () => { const p = planSong(SONG_REPLY_LYRICS); startSong(p, 0, false, SONG_REPLY_LYRICS, SONG_REPLY_PERF); }); }); } };

  // ---- opening: the partner(s) greet ----
  useEffect(() => {
    if (!ready || props.autoplay === false) return; const s = st.current;
    if (scene === 'one') partnerSay(500, cast[0], FIRST_LINES[cast[0].id]);
    else GROUP_SCRIPT.forEach((g, i) => { const p = cast.find((c) => c.id === g.who)!; partnerSay(500 + i * 2900, p, g); });
    return () => { s.timers.splice(0).forEach(clearTimeout); sound.current.stopAll(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, scene]);
  useEffect(() => () => { sound.current.dispose(); st.current.dict?.cancel(); }, []);
  useEffect(() => { sound.current.muted = !soundOn; if (!soundOn) sound.current.stopAll(); }, [soundOn]);

  // ---- the mic: the old chat's dictation (hold / tap), the lab's recogniser is scripted ----
  const micEnv = useMemo(() => currentMicEnv(), []);
  const ctorFor = useCallback((): RecognizerCtor | null => { const m = props.mic ?? 'fake'; if (m === 'real') return recognizerCtor(); if (m === 'unsupported') return null; if (m === 'denied') return fakeRecognizer('', { fail: 'not-allowed' }); return fakeRecognizer(MIC_TAKES[st.current.take % MIC_TAKES.length], { charMs: 90 }); }, [props.mic]);
  const micBlocked = useMemo(() => { const m = props.mic ?? 'fake'; return m === 'real' ? !speechAvailability(recognizerCtor(), micEnv).ok : m === 'unsupported'; }, [props.mic, micEnv]);
  const showNote = useCallback((text: string) => { setNote(text); later(5200, () => setNote((n) => (n === text ? null : n))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const micFault = useCallback((f: MicFault) => { setKbHint(true); showNote(micAdvice(f, micEnv).text); later(6000, () => setKbHint(false)); }, [micEnv, showNote]); // eslint-disable-line react-hooks/exhaustive-deps
  const onTalkStart = () => {
    const ctor = ctorFor(); sound.current.unlock(); if (!ctor) { micFault('unsupported'); return; }
    const s = st.current; skipTurn(); s.take++; setLiveText(''); setTalking(true); s.lastHeard = -9; hold('mic', true);
    const d = new Dictation(ctor); s.dict = d;
    d.start({
      onText: (t) => { setLiveText(t); s.lastHeard = clock(); },
      onFault: (f) => { setTalking(false); setLiveText(''); hold('mic', false); micFault(f); },
      onEnd: (t) => { setTalking(false); setLiveText(''); if (!t) { hold('mic', false); showNote('きこえなかったよ'); return; } s.sendT0 = performance.now(); sound.current.tick(990); say('me', t, s.sel, true, s.style); hold('mic', false); partnerReply(500); },
    });
  };
  const onTalkEnd = (cancel: boolean) => { const d = st.current.dict; if (!d?.running) { setTalking(false); hold('mic', false); return; } if (cancel) { d.cancel(); setTalking(false); setLiveText(''); hold('mic', false); } else d.stop(); };

  // ---- actions ----
  const unlock = () => { sound.current.unlock(); };
  /** the preview of a pick: your avatar plays the sticker with the style in the front camera (turned for the length of the reaction), then everything returns */
  const previewPick = (stickerId: string, styleId: string) => {
    const s = st.current; if (s.talking || s.song) return; const dur = startReact('self', stickerId, ''); setStyleFor('self', styleId, Math.max(1.4, dur) + 0.5);
    hold('pick', true); if (s.pickTimer) clearTimeout(s.pickTimer); s.pickTimer = window.setTimeout(() => { s.pickTimer = 0; hold('pick', false); }, (Math.max(1.4, dur) + 0.5) * 1000);
  };
  const pickSticker = (id: string, from: 'row' | 'slide') => { setSel(id); st.current.sel = id; if (from === 'slide') return; previewPick(id, st.current.style); };
  const pickStyle = (id: string) => { setStyleSel(id); st.current.style = id; if (mode === 'preview') { pickSongStyle(id); return; } previewPick(st.current.sel, id); };
  // the singing preview's two rows: any sticker (おまかせ, a dance, an emotion, a わざ) and a style; while it plays, a change restarts the preview with the new choice
  const songChoice = (sticker: string, style: string) => ({ sticker, style });
  const restartPreview = (sticker: string, style: string) => { if (!plan) return; if (st.current.song) { st.current.song.stop(); st.current.song = null; setSongOn(null); startSong(plan, 'self', true, '', songChoice(sticker, style)); } else previewPick(sticker === AUTO_DANCE ? `dance-${plan.dance}` : sticker, style); };
  const pickSongSticker = (id: string) => { setSongSel(id); st.current.songSel = id; restartPreview(id, st.current.style); };
  const pickSongStyle = (id: string) => { setStyleSel(id); st.current.style = id; restartPreview(st.current.songSel, id); };
  const sendText = () => {
    const text = draft.trim(); if (!text) return; const s = st.current; s.sendT0 = performance.now(); unlock(); setDraft(''); sound.current.tick(990); inputRef.current?.blur(); dispatch({ type: 'sent' });
    say('me', text, sel, true, styleSel); partnerReply(500);
  };
  const askSong = () => {
    unlock(); const c = checkLyrics(lyrics); if (!c.ok) { setNote(LYRIC_PROBLEM_JA[c.problem]); return; }
    setNote(null); const p = planSong(c.text); setPlan(p); dispatch({ type: 'preview' }); setJob({ state: 'checking' });
    later(450, () => { if (outcome === 'flagged') return setJob({ state: 'failed', why: 'flagged' }); setJob({ state: 'generating', since: Date.now() });
      later(1300, () => { if (outcome === 'fail') return setJob({ state: 'failed', why: 'busy' }); const price = songPriceTenths(p.seconds); if (outcome === 'short' || price > balance) return setJob({ state: 'short', needTenths: price, haveTenths: outcome === 'short' ? Math.max(0, price - 7) : balance }); setJob({ state: 'ready', seconds: p.seconds }); }); });
  };
  const playPreview = () => { if (!plan) return; unlock(); if (songOn) stopSong(); else startSong(plan, 'self', true); };
  const sendSong = () => {
    if (!plan || job.state !== 'ready') return; unlock(); stopSong(); setBalance((b) => b - songPriceTenths(plan.seconds)); sound.current.tick(990);
    dispatch({ type: 'sent' }); setJob({ state: 'idle' }); const p = plan; const text = lyrics.trim(); setLyrics(''); setPlan(null); inputRef.current?.blur(); startSong(p, 'self', false, text);
  };
  const pickFile = (kind: 'image' | 'video', f: File | undefined) => {
    if (!f) return; const c = checkFile({ type: f.type, name: f.name, size: f.size }); if ('reject' in c) { showNote(c.reject === 'size' ? 'おおきすぎる よ' : 'この ファイルは おくれないよ'); return; } setNote(null); setAttach({ kind, url: URL.createObjectURL(f), name: f.name }); dispatch({ type: 'attach' });
  };
  const sendAttach = (title: string, kind: Msg['kind'], sub?: string, src?: string) => { sound.current.tick(990); addMsg({ who: 'me', kind, text: title, sub, src }); setAttach(null); dispatch({ type: 'sent' }); partnerReply(1000); };
  const back = () => { stopSong(); setNote(null); setAttach(null); inputRef.current?.blur(); if (flowS.mode === 'preview') setJob({ state: 'idle' }); dispatch({ type: 'back' }); };
  useEffect(() => { const w = window as unknown as { __stageApi?: unknown }; w.__stageApi = { rigEmote: (who: 'self' | number, n: 'nod' | 'shake' | 'wave' | 'bounce') => { const a = who === 'self' ? st.current.stage?.self : st.current.stage?.partners[who as number]; a?.avatar.rigEmote(n); }, setDraft, setLyrics, sendText, askSong, playPreview, sendSong, back, dispatch, say, pick: (id: string) => pickSticker(id, 'row'), pickStyle, pickSong: pickSongSticker, pickSongStyle, freeze: (a: number | null) => { st.current.freeze = a; } }; });

  // ---- layout numbers ----
  const calm = reduced; const inKb = mode === 'kb' || mode === 'sing' || mode === 'preview';
  const padB = kb > 0 ? 6 : Math.max(8, safe.bottom);
  useEffect(() => { const el = dockRef.current; if (!el) return; const on = () => setDockH(el.offsetHeight); on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect(); }, [mode, job.state, attach]);
  // the conversation's height: the upper ~54 % normally; with the keyboard up, what is left above the dock
  const convH = kb > 0 && inKb ? Math.max(120, Math.min(box.convH, size.h - kb - dockH - box.top - 4)) : box.convH;
  const msgIdLive = songOn && songOn.msgId !== null ? songOn.msgId : liveId;
  const rows: Row[] = useMemo(() => {
    const out: Row[] = msgs.map((m) => {
      const mine = m.who === 'me'; const base: Row = { ...m, name: names[m.who] ?? m.who, mine };
      if (m.id === liveId && st.current.line?.id === m.id && !mine) { const l = st.current.line; return { ...base, shown: [...m.text].slice(0, Math.min(shown, l.plan.chars.length)).join(''), live: true }; }
      if (songOn && songOn.msgId === m.id) return { ...base, shown: lyricIdx >= 0 ? songOn.plan.lines.slice(0, lyricIdx + 1).map((x) => x.text).join('\n') : '', live: true };
      return base;
    });
    if (talking) out.push({ id: -999999, who: 'me', kind: 'text', text: liveText, at: 0, name: ME.name, mine: true, draft: true, shown: liveText || '…' });
    return out;
  }, [msgs, liveId, shown, songOn, lyricIdx, talking, liveText, names]);
  void msgIdLive; void barExtra; void KB_DOCK_H;

  return (
    <div ref={rootRef} data-stage-root onPointerDown={() => unlock()} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: C.sky, fontFamily: FONT, color: C.cream, userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}>
      <StageStyles />
      <Backdrop w={size.w} h={size.h} horizon={Math.round(box.convBottom + 8 + box.figH * 0.3)} />
      <div data-stage-canvas ref={hostRef} onClick={() => { skipLine(); skipTurn(); if (songOn && !songOn.preview) stopSong(); }} style={{ position: 'absolute', left: 0, top: box.top, width: size.w, height: box.height, overflow: 'hidden' }} />
      {reduced && fadeKey > 0 && <div key={fadeKey} data-cut-fade aria-hidden style={{ position: 'absolute', left: 0, top: box.top, width: size.w, height: box.height, background: C.sky, pointerEvents: 'none', animation: 'cs-cut .2s ease-out both' }} />}
      {cast.length > 1 && !turned && plates.map((p, i) => <div key={cast[i].id} data-plate style={{ position: 'absolute', left: p.x, top: box.top + p.y + 4, transform: 'translateX(-50%)', padding: '2px 9px', borderRadius: 10, background: speaker === i || songOn?.singer === i ? C.cream : C.plate, color: speaker === i || songOn?.singer === i ? C.night : C.lav, fontSize: 13, whiteSpace: 'nowrap', pointerEvents: 'none' }}>{cast[i].name}</div>)}
      {/* header */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: safe.top, height: 44, display: 'flex', alignItems: 'center', padding: '0 6px', gap: 4, pointerEvents: 'none', zIndex: 5 }}>
        <button aria-label="もどる" data-back onClick={() => { if (mode === 'voice') props.onBack?.(); else back(); }} style={hdrBtn}>{Icon.back()}</button>
        <div data-title style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: 700, color: C.cream }}>{scene === 'group' ? 'つきの なかま' : cast[0].name}</div>
        <button aria-label={soundOn ? 'おとを けす' : 'おとを だす'} onClick={() => { unlock(); setSoundOn((v) => !v); }} style={hdrBtn}>{Icon.sound(soundOn)}</button>
      </div>
      <Timeline rows={rows} top={box.top} height={convH} w={size.w} group={cast.length > 1} reduced={reduced} onTap={() => { skipLine(); skipTurn(); if (songOn && !songOn.preview) stopSong(); }} />
      {note && <div data-note role="status" style={{ position: 'absolute', left: 16, right: 16, bottom: (kb > 0 ? kb : 0) + dockH + 8, margin: '0 auto', maxWidth: 360, padding: '6px 12px', borderRadius: 12, background: C.plate, border: `2px solid ${C.cream}55`, fontSize: 14, textAlign: 'center', color: C.cream, zIndex: 8 }}>{note}</div>}
      {/* bottom UI */}
      <div ref={dockRef} data-dockwrap style={{ position: 'absolute', left: 0, right: 0, margin: '0 auto', maxWidth: box.wide ? 620 : undefined, bottom: kb > 0 && inKb ? kb : 0, zIndex: 6, pointerEvents: 'none', transition: reduced ? 'none' : 'bottom .18s ease-out' }}>
        {mode === 'voice' && <div style={{ height: box.ui.h, position: 'relative' }}><VoiceDock variant={variant} ui={box.ui} w={Math.min(size.w, box.wide ? 620 : size.w)} h={size.h} list={stickers} sel={sel} onSel={pickSticker} styles={styles} styleSel={styleSel} onStyle={pickStyle} talking={talking} micBlocked={micBlocked} liveText={liveText} kbHighlight={kbHint} calm={calm} onTalkStart={onTalkStart} onTalkEnd={onTalkEnd} onBlocked={() => showNote('おして はなしてね')} onSing={() => { unlock(); dispatch({ type: 'sing' }); }} onKb={() => { unlock(); setKbHint(false); dispatch({ type: 'kb' }); }} onBluena={() => { unlock(); dispatch({ type: 'bluena' }); }} onFile={(f) => { if (!f) return; pickFile(f.type.startsWith('video') ? 'video' : 'image', f); }} /></div>}
        {mode === 'kb' && <div style={{ paddingBottom: padB, position: 'relative' }}><KbDock variant={variant} ui={box.ui} w={Math.min(size.w, box.wide ? 620 : size.w)} h={size.h} list={stickers} sel={sel} onSel={pickSticker} styles={styles} styleSel={styleSel} onStyle={pickStyle} text={draft} setText={setDraft} inputRef={inputRef} onSend={sendText} onVoice={() => { inputRef.current?.blur(); dispatch({ type: 'voice' }); }} calm={calm} visibleH={size.h - kb} onExtra={setBarExtra} /></div>}
        {mode === 'preview' && job.state === 'ready' && <PerfRows styles={styles} styleSel={styleSel} onStyle={pickSongStyle} list={songStickers} sel={songSel} onSel={pickSongSticker} w={Math.min(size.w, box.wide ? 620 : size.w)} variant={variant} />}
        {mode !== 'voice' && mode !== 'kb' && <div style={{ padding: `0 10px ${padB}px`, pointerEvents: 'auto' }}>{plate()}</div>}
      </div>
      {!ready && <div data-loading style={{ position: 'absolute', left: 0, right: 0, top: box.convBottom + 60, textAlign: 'center', color: C.lav, fontSize: 15 }}>…</div>}
    </div>
  );

  function plate() {
    if (mode === 'sing') {
      const c = checkLyrics(lyrics); const chars = [...lyrics.replace(/\s/g, '')].length; const compact = kb > 0;
      return (
        <MoonWindow seed="sing" style={{ padding: 10 }} data-sing>
          <textarea ref={inputRef} data-lyrics aria-label="うたの ことば" rows={compact ? 2 : 3} value={lyrics} onChange={(e) => { setLyrics(e.target.value); setNote(null); }} placeholder="うたう ことばを いれてね" style={{ ...field, width: '100%', minHeight: compact ? 60 : 84, resize: 'none' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <div style={{ flex: 1, fontSize: 13, color: !c.ok && chars > SONG.maxChars ? C.rose : C.lav }}>{`${chars}/${SONG.maxChars}${c.ok ? ` ${Math.round(planSong(c.text).seconds)}びょう` : ''}`}</div>
            <CmdButton text="やめる" onClick={back} wide style={{ border: `2px solid ${C.lav}` }} />
            <CmdButton text="きいてみる" data-preview onClick={askSong} wide on />
          </div>
        </MoonWindow>
      );
    }
    if (mode === 'preview') return (
      <MoonWindow seed="prev" style={{ padding: 10 }} data-preview-win>
        <div data-job={job.state} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 48 }}>
          {(job.state === 'checking' || job.state === 'generating') && <><span className="cs-spin"><Crescent size={20} /></span><span style={{ flex: 1, fontSize: 16 }}>{JOB_JA[job.state]}</span><CmdButton text="やめる" onClick={back} wide style={{ border: `2px solid ${C.lav}` }} /></>}
          {job.state === 'ready' && plan && <>
            <button aria-label={songOn ? 'ていし' : 'さいせい'} data-play onClick={playPreview} style={roundBtn}>{songOn ? <svg width="20" height="20" viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" rx="2" fill={C.night} /></svg> : <svg width="20" height="20" viewBox="0 0 20 20"><path d="M6 3.5v13l11-6.5z" fill={C.night} /></svg>}</button>
            <div style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><div>{Math.round(plan.seconds)}びょう{size.w >= 380 ? ` ${songSel === AUTO_DANCE ? DANCE_JA[plan.dance] : extraItem(songSel)?.name ?? stickerName(songSel)}` : ''}</div><div style={{ color: C.lav, fontSize: 12 }}>マナ {(songPriceTenths(plan.seconds) / 10).toFixed(1)} / {(balance / 10).toFixed(1)}</div></div>
            <CmdButton text="なおす" onClick={() => { stopSong(); setJob({ state: 'idle' }); dispatch({ type: 'back' }); }} wide style={{ border: `2px solid ${C.lav}` }} />
            <CmdButton text="おくる" data-send-song onClick={sendSong} wide on />
          </>}
          {job.state === 'failed' && <><span style={{ flex: 1, fontSize: 15, color: C.rose }}>{FAIL_JA[job.why]}</span><CmdButton text="なおす" onClick={back} wide style={{ border: `2px solid ${C.lav}` }} />{job.why !== 'flagged' && <CmdButton text="もういちど" onClick={() => { setJob({ state: 'idle' }); askSong(); }} wide on />}</>}
          {job.state === 'short' && <><span style={{ flex: 1, fontSize: 14, lineHeight: 1.4, color: C.rose }}>{JOB_JA.short}<br /><span style={{ color: C.lav }}>いる {(job.needTenths / 10).toFixed(1)}　もってる {(job.haveTenths / 10).toFixed(1)}</span></span><CmdButton text="もどる" onClick={back} wide style={{ border: `2px solid ${C.lav}` }} /></>}
        </div>
      </MoonWindow>
    );
    if (mode === 'attach' && attach) return (
      <MoonWindow seed="attach" style={{ padding: 8 }} data-items>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 4 }}>
          <div style={{ width: 64, height: 64, borderRadius: 10, overflow: 'hidden', background: C.night, flex: 'none' }}>{attach.kind === 'image' ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={attach.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <video src={attach.url} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</div>
          <div style={{ flex: 1, fontSize: 14 }}>{attach.kind === 'image' ? 'がぞう' : 'どうが'}を おくる？</div>
          <CmdButton text="やめる" onClick={back} wide style={{ border: `2px solid ${C.lav}` }} /><CmdButton text="おくる" data-send-attach onClick={() => sendAttach(attach.name, attach.kind, undefined, attach.url)} wide on />
        </div>
      </MoonWindow>
    );
    if (mode === 'bluena') return (
      <MoonWindow seed="bluena" style={{ padding: 8 }} data-bluena>
        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          {MOCK_ITEMS.map((w) => (
            <button key={w.id} data-work={w.id} onClick={() => sendAttach(w.title, 'work', w.kind === 'song' ? 'うた' : 'さくひん')} style={{ flex: 1, minHeight: 92, border: 'none', borderRadius: 12, background: `hsl(${w.hue} 38% 78%)`, color: C.night, fontFamily: FONT, fontSize: 13, fontWeight: 700, padding: 6, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 4, cursor: 'pointer', touchAction: 'manipulation' }}>
              <span style={{ width: 40, height: 40, borderRadius: '50%', background: C.night, opacity: .85 }} /><span>{w.title}</span></button>
          ))}
          <CmdButton text="もどる" onClick={back} style={{ flex: 'none', width: 64, border: `2px solid ${C.lav}` }} />
        </div>
      </MoonWindow>
    );
    return null;
  }
}
void TURN_S;
