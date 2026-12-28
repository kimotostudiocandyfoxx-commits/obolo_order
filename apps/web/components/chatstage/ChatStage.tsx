'use client';
// The chat as a stage (design/spec/moon-core/CHAT-STAGE.md). Prototype build: scripted partners, mock song generation, no backend. The screen is a NEW view; the chat back end and logic are reused
// through the `host` seam (send / items), which the lab fills with a mock and production fills with the existing chat client.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Stage3d } from '@/lib/chatstage/stage3d';
import { stageBox, stagePlan, type Variant } from '@/lib/chatstage/layout';
import { COMMANDS, COMMAND_JA, ITEMS, ITEM_JA, START, flow } from '@/lib/chatstage/flow';
import { DANCE_JA, FAIL_JA, JOB_JA, SONG, beatAt, checkLyrics, dancePose, levelAt, lineIndexAt, planSong, songPriceTenths, LYRIC_PROBLEM_JA, type SongJob, type SongPlan } from '@/lib/chatstage/song';
import { planSpeech, shownAt, speechLevel, type SpeechPlan } from '@/lib/chatstage/speech';
import { StageSound } from '@/lib/chatstage/audio';
import { FIRST_LINES, GROUP_SCRIPT, MOCK_ITEMS, ME, PARTNERS, REPLIES, SONG_REPLY, SONG_REPLY_LYRICS, type LogEntry, type Person } from '@/lib/chatstage/script';
import { checkFile } from '@/lib/moonchat/attach';
import { useKeyboardInset } from '@/lib/moonchat/keyboard';
import { C, CmdButton, Crescent, FONT, Icon, MoonWindow } from './MoonWindow';
import { Backdrop, LogWindow, field, hdrBtn, itemBtn, roundBtn } from './StageParts';

export type MockOutcome = 'ok' | 'fail' | 'short' | 'flagged';
export type StageProps = { scene: 'one' | 'group'; variant?: Variant; reduced?: boolean; outcome?: MockOutcome; sound?: boolean; /** simulated keyboard height (tests; the real one comes from visualViewport) */ kbSim?: number; safe?: { top: number; bottom: number }; autoplay?: boolean; onBack?: () => void };
type Line = { who: string; name: string; text: string; mine: boolean; plan: SpeechPlan; t0: number; lyric?: boolean };
type SongRun = { plan: SongPlan; t0: number; singer: 'self' | number; preview: boolean; stop: () => void };
const BALANCE0 = 120; // tenths: 12 mana, mock

export function ChatStage(props: StageProps) {
  const { scene, variant = 'back', outcome = 'ok' } = props;
  const rootRef = useRef<HTMLDivElement>(null); const hostRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [reduced, setReduced] = useState(!!props.reduced);
  const kbReal = useKeyboardInset(); const kb = props.kbSim ?? kbReal.bottom;
  const safe = props.safe ?? { top: 0, bottom: 0 };
  const sound = useRef<StageSound>(null as unknown as StageSound); if (!sound.current) sound.current = new StageSound();
  const [soundOn, setSoundOn] = useState(props.sound !== false);

  // ---- viewport: the stage is sized once per width (the keyboard never resizes it) ----
  useEffect(() => { setReduced(!!props.reduced || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)); }, [props.reduced]);
  useEffect(() => {
    const el = rootRef.current!; let maxH = 0; let lastW = 0;
    const on = () => { const w = el.clientWidth, h = el.clientHeight; if (w !== lastW) { maxH = 0; lastW = w; } maxH = Math.max(maxH, h); setSize((o) => (o.w === w && o.h === maxH ? o : { w, h: maxH })); };
    on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect();
  }, []);
  const box = useMemo(() => stageBox({ w: size.w, h: size.h, safeTop: safe.top, safeBottom: safe.bottom }), [size.w, size.h, safe.top, safe.bottom]);

  const cast: Person[] = useMemo(() => (scene === 'group' ? PARTNERS : [PARTNERS[0]]), [scene]);
  const [flowS, dispatch] = useReducer(flow, START);
  const [log, setLog] = useState<LogEntry[]>([]); const [logOpen, setLogOpen] = useState(false);
  const [line, setLine] = useState<Line | null>(null); const [shown, setShown] = useState(0);
  const [lyricIdx, setLyricIdx] = useState(-1); const [songOn, setSongOn] = useState<SongRun | null>(null);
  const [ready, setReady] = useState(false); const [draft, setDraft] = useState(''); const [lyrics, setLyrics] = useState('');
  const [job, setJob] = useState<SongJob>({ state: 'idle' }); const [plan, setPlan] = useState<SongPlan | null>(null); const [note, setNote] = useState<string | null>(null);
  const [balance, setBalance] = useState(BALANCE0); const [attach, setAttach] = useState<{ kind: 'image' | 'video'; url: string; name: string } | null>(null);
  const [speaker, setSpeaker] = useState<number | null>(null); const [plates, setPlates] = useState<{ x: number; y: number }[]>([]);
  const st = useRef({ stage: null as Stage3d | null, line: null as Line | null, song: null as SongRun | null, skip: false, t0: 0, shownN: -1, lyricN: -2, stopVoice: null as null | (() => void), idSeq: 1, sendT0: 0, sendMs: -1, timers: [] as number[], raf: 0, last: 0, reduced: false, speaker: null as number | null });
  st.current.reduced = reduced;
  const clock = () => (performance.now() - st.current.t0) / 1000;
  const later = (ms: number, f: () => void) => { const id = window.setTimeout(f, ms); st.current.timers.push(id); };
  const pushLog = useCallback((who: string, kind: LogEntry['kind'], text: string, sub?: string) => setLog((l) => [...l, { id: st.current.idSeq++, who, kind, text, sub, at: Date.now() }]), []);

  // ---- say a line in the message window (typewriter, skippable; the mouth follows) ----
  const say = useCallback((who: string, name: string, text: string, mine: boolean, o: { lyric?: boolean; instant?: boolean } = {}) => {
    const s = st.current; s.stopVoice?.(); const p = planSpeech(text, o.instant ? 0 : undefined); const l: Line = { who, name, text, mine, plan: p, t0: clock(), lyric: o.lyric };
    s.line = l; s.skip = !!o.instant; s.shownN = -1; setLine(l); setShown(o.instant ? p.chars.length : 0);
    const idx = cast.findIndex((c) => c.id === who); s.speaker = idx >= 0 ? idx : null; setSpeaker(idx >= 0 ? idx : null);
    if (!mine && !o.instant && !reduced) s.stopVoice = sound.current.speak(p, 170 + (idx >= 0 ? idx : 0) * 55);
  }, [cast, reduced]);
  const skipLine = () => { const s = st.current; if (s.line && shownAt(s.line.plan, clock() - s.line.t0) < s.line.plan.chars.length) { s.skip = true; s.stopVoice?.(); setShown(s.line.plan.chars.length); } };

  // ---- the song: both avatars dance to it, the singer's mouth follows it, the lyrics run in the message window ----
  const startSong = useCallback((p: SongPlan, singer: 'self' | number, preview: boolean) => {
    const s = st.current; s.song?.stop(); s.stopVoice?.(); const stop = sound.current.sing(p, 0.02); const run: SongRun = { plan: p, t0: clock() + 0.02, singer, preview, stop }; s.song = run; s.lyricN = -2; setSongOn(run); setLyricIdx(-1); s.line = null; setLine(null);
  }, []);
  const stopSong = useCallback(() => { const s = st.current; if (!s.song) return; s.song.stop(); s.song = null; setSongOn(null); setLyricIdx(-1); const a = s.stage; if (a) { a.self && (a.self.extra = null); a.partners.forEach((x) => { x.extra = null; x.level = 0; }); } }, []);

  // ---- partner script ----
  const partnerReply = useCallback((delay = 650) => { const i = st.current.idSeq % cast.length; const who = cast[i]; later(delay, () => { sound.current.tick(660); say(who.id, who.name, REPLIES[st.current.idSeq % REPLIES.length], false); pushLog(who.id, 'text', REPLIES[st.current.idSeq % REPLIES.length]); }); }, [cast, pushLog, say]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 3D stage: load, plan, frame loop ----
  useEffect(() => {
    if (size.w < 10 || !hostRef.current) return; let dead = false; const s = st.current; const host = hostRef.current;
    const stage = new Stage3d({ w: size.w, h: box.height, dpr: window.devicePixelRatio || 1 }); host.innerHTML = ''; host.appendChild(stage.canvas); s.stage = stage;
    void stage.setCast(cast.map((c) => c.spec), ME.spec).then(() => { if (dead) return; stage.setPlan(stagePlan(box, cast.length, variant)); setReady(true); });
    return () => { dead = true; cancelAnimationFrame(s.raf); stage.dispose(); s.stage = null; setReady(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cast, size.w]);
  useEffect(() => { const s = st.current.stage; if (!s || !ready) return; s.resize(size.w, box.height, window.devicePixelRatio || 1); s.setPlan(stagePlan(box, cast.length, variant)); }, [ready, size.w, box, cast.length, variant]);
  useEffect(() => {
    if (!ready) return; const s = st.current; const stage = s.stage!; s.t0 = performance.now(); s.last = 0;
    const loop = () => {
      s.raf = requestAnimationFrame(loop); const t = clock(); const dt = Math.min(0.1, t - s.last); s.last = t; const song = s.song; const ln = s.line;
      stage.partners.forEach((a) => { a.level = 0; a.extra = null; a.forced = null; }); if (stage.self) { stage.self.extra = null; stage.self.level = 0; }
      if (song) {
        const ts = t - song.t0; const lv = ts < 0 ? 0 : levelAt(song.plan, ts); const rd = s.reduced;
        if (ts > song.plan.seconds) { if (!song.preview) pushLog('me', 'song', '', 'end'); song.stop(); s.song = null; setSongOn(null); setLyricIdx(-1); if (!song.preview) afterSong(song); }
        else {
          const li = lineIndexAt(song.plan, ts); if (li !== s.lyricN) { s.lyricN = li; setLyricIdx(li); }
          if (stage.self) stage.self.extra = dancePose(song.plan.dance, ts, song.plan, lv, rd, 1, 1.7);
          if (!song.preview) stage.partners.forEach((a, i) => { a.extra = dancePose(song.plan.dance, ts - 0.12 * (i + 1), song.plan, lv, rd, i % 2 ? -1 : 1); });
          if (typeof song.singer === 'number' && stage.partners[song.singer]) stage.partners[song.singer].level = lv;
        }
      } else if (ln) {
        const tt = t - ln.t0; const n = s.skip ? ln.plan.chars.length : shownAt(ln.plan, tt, s.reduced && !ln.mine);
        if (n !== s.shownN) { s.shownN = n; setShown(n); }
        if (!ln.mine && s.speaker !== null && stage.partners[s.speaker]) stage.partners[s.speaker].level = s.skip ? 0 : s.reduced ? 0 : (tt > ln.plan.seconds ? 0 : speechLevel(ln.plan, tt));
        if (tt > ln.plan.seconds + 0.2 && s.speaker !== null) { s.speaker = null; setSpeaker(null); }
      }
      stage.frame(t, dt);
      if (cast.length > 1) setPlates((o) => { const n = stage.partners.map((a) => stage.project(a, -0.02)); return o.length === n.length && o.every((p, i) => Math.abs(p.x - n[i].x) < 0.5 && Math.abs(p.y - n[i].y) < 0.5) ? o : n; });
    };
    s.raf = requestAnimationFrame(loop);
    (window as unknown as { __stage?: unknown }).__stage = { t: () => clock(), info: () => stage.info(), state: () => ({ sendMs: s.sendMs, mode: flowRef.current.mode, speaker: s.speaker, song: !!s.song, lines: log.length }), canvasRect: () => stage.canvas.getBoundingClientRect().toJSON(), beat: () => (s.song ? beatAt(s.song.plan, clock() - s.song.t0) : null), dance: () => s.song?.plan.dance ?? null };
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const flowRef = useRef(flowS); flowRef.current = flowS;
  useEffect(() => { const s = st.current; if (line?.mine && s.sendT0) { s.sendMs = Math.round(performance.now() - s.sendT0); s.sendT0 = 0; } }, [line]);
  const afterSongRef = useRef<(r: SongRun) => void>(() => undefined);
  const afterSong = (r: SongRun) => afterSongRef.current(r);
  afterSongRef.current = (r) => { if (r.singer === 'self') { later(900, () => { say(cast[0].id, cast[0].name, SONG_REPLY, false); pushLog(cast[0].id, 'text', SONG_REPLY); later(2200, () => { const p = planSong(SONG_REPLY_LYRICS); pushLog(cast[0].id, 'song', SONG_REPLY_LYRICS, `${Math.round(p.seconds)}びょう`); startSong(p, 0, false); }); }); } else { dispatch({ type: 'sent' }); } };

  // ---- opening: the partner(s) greet ----
  useEffect(() => {
    if (!ready || props.autoplay === false) return; const s = st.current;
    if (scene === 'one') later(500, () => { say(cast[0].id, cast[0].name, FIRST_LINES[cast[0].id], false); pushLog(cast[0].id, 'text', FIRST_LINES[cast[0].id]); });
    else GROUP_SCRIPT.forEach((g, i) => later(500 + i * 2900, () => { const p = cast.find((c) => c.id === g.who)!; say(p.id, p.name, g.text, false); pushLog(p.id, 'text', g.text); }));
    return () => { s.timers.splice(0).forEach(clearTimeout); sound.current.stopAll(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, scene]);
  useEffect(() => () => { sound.current.dispose(); }, []);
  useEffect(() => { sound.current.muted = !soundOn; if (!soundOn) sound.current.stopAll(); }, [soundOn]);

  // ---- actions ----
  const unlock = () => { sound.current.unlock(); };
  const sendText = () => {
    const text = draft.trim(); if (!text) return; st.current.sendT0 = performance.now(); unlock(); setDraft(''); sound.current.tick(990);
    pushLog('me', 'text', text); say('me', ME.name, text, true, { instant: true }); st.current.stage?.trigger('self', 'nod', clock()); partnerReply(750);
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
    pushLog('me', 'song', lyrics.trim(), `${Math.round(plan.seconds)}びょう ${DANCE_JA[plan.dance]}`); dispatch({ type: 'sent' }); setJob({ state: 'idle' }); const p = plan; setLyrics(''); setPlan(null); startSong(p, 'self', false);
  };
  const pickFile = (kind: 'image' | 'video', f: File | undefined) => {
    if (!f) return; const c = checkFile({ type: f.type, name: f.name, size: f.size }); if ('reject' in c) { setNote(c.reject === 'size' ? 'おおきすぎる よ' : 'この ファイルは おくれないよ'); return; } setNote(null); setAttach({ kind, url: URL.createObjectURL(f), name: f.name });
  };
  const sendAttach = (title: string, kind: LogEntry['kind'], sub?: string) => { sound.current.tick(990); pushLog('me', kind, title, sub); say('me', ME.name, kind === 'work' ? `${title}を おくったよ` : kind === 'image' ? 'がぞうを おくったよ' : 'どうがを おくったよ', true, { instant: true }); setAttach(null); dispatch({ type: 'sent' }); partnerReply(1000); };
  const cmd = (c: (typeof COMMANDS)[number]) => { unlock(); sound.current.tick(740); if (c === 'close') { props.onBack?.(); dispatch({ type: 'pick', command: c }); return; } dispatch({ type: 'pick', command: c }); };
  const back = () => { stopSong(); setNote(null); setAttach(null); if (flowS.mode === 'preview') setJob({ state: 'idle' }); dispatch({ type: 'back' }); };
  useEffect(() => { const w = window as unknown as { __stageApi?: unknown }; w.__stageApi = { cmd, setDraft, setLyrics, sendText, askSong, playPreview, sendSong, back, openLog: () => setLogOpen(true), closeLog: () => setLogOpen(false), dispatch }; });

  const mode = flowS.mode; const inKeys = mode === 'talk' || mode === 'sing' || mode === 'preview';
  const compact = kb > 0 && (mode === 'talk' || mode === 'sing');
  const panelBottom = kb > 0 ? kb : 0; const padB = kb > 0 ? 8 : Math.max(8, safe.bottom);
  const shownText = line ? [...line.text].slice(0, shown).join('') : '';
  const msgLabel = songOn ? (songOn.singer === 'self' ? ME.name : cast[songOn.singer as number]?.name) : line?.name;
  const lyricText = songOn && lyricIdx >= 0 ? songOn.plan.lines[lyricIdx]?.text : null;
  const msgH = compact ? 64 : box.panel.messageH;

  return (
    <div ref={rootRef} data-stage-root onPointerDown={() => unlock()} onKeyDown={(e) => { if (flowS.mode !== 'menu' || (e.target as HTMLElement).tagName === 'TEXTAREA') return; if (e.key === 'ArrowRight' || e.key === 'ArrowDown') dispatch({ type: 'cursor', to: flowS.cursor + 1 }); else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') dispatch({ type: 'cursor', to: flowS.cursor - 1 }); }} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: C.sky, fontFamily: FONT, color: C.cream, userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}>
      <Backdrop w={size.w} h={size.h} horizon={box.top + box.height * 0.64} />
      <div data-stage-canvas ref={hostRef} onClick={() => { skipLine(); if (songOn && !songOn.preview) stopSong(); }} style={{ position: 'absolute', left: 0, top: box.top, width: size.w, height: box.height, overflow: 'hidden' }}>
      </div>
      {cast.length > 1 && plates.map((p, i) => <div key={cast[i].id} data-plate style={{ position: 'absolute', left: p.x, top: box.top + p.y + 4, transform: 'translateX(-50%)', padding: '2px 9px', borderRadius: 10, background: speaker === i || songOn?.singer === i ? C.cream : C.plate, color: speaker === i || songOn?.singer === i ? C.night : C.lav, fontSize: 13, whiteSpace: 'nowrap', pointerEvents: 'none' }}>{cast[i].name}</div>)}
      {/* header */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: safe.top, height: 44, display: 'flex', alignItems: 'center', padding: '0 6px', gap: 4, pointerEvents: 'none' }}>
        <button aria-label="もどる" onClick={() => { if (mode === 'menu') props.onBack?.(); else back(); }} style={hdrBtn}>{Icon.back()}</button>
        <div style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: 700, color: C.cream, textShadow: 'none' }}>{scene === 'group' ? 'つきの なかま' : cast[0].name}</div>
        <button aria-label={soundOn ? 'おとを けす' : 'おとを だす'} onClick={() => { unlock(); setSoundOn((v) => !v); }} style={hdrBtn}>{Icon.sound(soundOn)}</button>
        <button aria-label="きろく" data-log-btn onClick={() => { unlock(); setLogOpen(true); }} style={hdrBtn}>{Icon.log()}</button>
      </div>
      {/* bottom panel */}
      <div data-panel style={{ position: 'absolute', left: 0, right: 0, margin: '0 auto', maxWidth: box.wide ? 620 : undefined, bottom: panelBottom, padding: `0 10px ${padB}px`, display: 'flex', flexDirection: 'column', gap: 8, transition: reduced ? 'none' : 'bottom .18s ease-out' }}>
        <MoonWindow seed={`msg-${cast.length}`} label={msgLabel} data-msg onClick={skipLine} style={{ minHeight: msgH, padding: '16px 14px 10px' }}>
          <div aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{line?.text ?? ''}</div>
          <div aria-hidden style={{ fontSize: box.wide ? 20 : 17, lineHeight: 1.55, minHeight: compact ? 26 : 52, color: line?.mine ? C.lav : C.cream, wordBreak: 'break-all', overflowWrap: 'anywhere' }}>
            {lyricText ? <span style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><span style={{ marginTop: 5 }}>{Icon.note()}</span><span>{lyricText}</span></span> : line ? <>{line.mine ? '「' : ''}{shownText}{line.mine ? '」' : ''}{shown < line.plan.chars.length && <Crescent size={11} style={{ display: 'inline-block', marginLeft: 3, opacity: .7 }} />}</> : <span style={{ color: C.dim }}>{songOn ? '' : '…'}</span>}
          </div>
        </MoonWindow>
        {songOn && !songOn.preview ? <MoonWindow seed="cmd-skip" style={{ padding: 6 }}><CmdButton text="とばす" onClick={stopSong} wide style={{ width: '100%' }} /></MoonWindow> : commandArea()}
      </div>
      {logOpen && <LogWindow h={size.h - safe.top - Math.max(8, safe.bottom) - 12} log={log} names={Object.fromEntries([...PARTNERS, ME].map((p) => [p.id, p.name]))} onClose={() => setLogOpen(false)} top={safe.top + 6} bottom={Math.max(8, safe.bottom)} />}
      {!ready && <div data-loading style={{ position: 'absolute', left: 0, right: 0, top: box.top + box.height * 0.4, textAlign: 'center', color: C.lav, fontSize: 15 }}>…</div>}
    </div>
  );

  function commandArea() {
    if (mode === 'menu' || mode === 'closed') return (
      <MoonWindow seed="cmd" style={{ padding: 6 }} data-cmd>
        <div role="menu" style={{ display: 'grid', gridTemplateColumns: size.w <= 340 ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 4 }}>
          {COMMANDS.map((c, i) => <CmdButton key={c} role="menuitem" data-cmd-btn={c} text={COMMAND_JA[c]} on={flowS.cursor === i && flowS.mode === 'menu'} onClick={() => cmd(c)} onPointerEnter={() => dispatch({ type: 'cursor', to: i })} />)}
        </div>
      </MoonWindow>
    );
    if (mode === 'talk') return (
      <MoonWindow seed="talk" style={{ padding: 8 }} data-composer>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <textarea data-input aria-label="ことば" rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sendText(); } }} placeholder="ことばを いれてね" maxLength={400}
            style={{ ...field, flex: 1, minHeight: 48, maxHeight: 96, resize: 'none' }} />
          <button aria-label="おくる" data-send onClick={sendText} disabled={!draft.trim()} style={{ ...roundBtn, opacity: draft.trim() ? 1 : 0.5 }}>{Icon.send()}</button>
          <button aria-label="とじる" data-close onClick={back} style={{ ...roundBtn, background: 'transparent', border: `2px solid ${C.lav}` }}>{Icon.back(C.lav)}</button>
        </div>
      </MoonWindow>
    );
    if (mode === 'sing') {
      const c = checkLyrics(lyrics); const chars = [...lyrics.replace(/\s/g, '')].length;
      return (
        <MoonWindow seed="sing" style={{ padding: 10 }} data-sing>
          <textarea data-lyrics aria-label="うたの ことば" rows={compact ? 2 : 3} value={lyrics} onChange={(e) => { setLyrics(e.target.value); setNote(null); }} placeholder="うたう ことばを いれてね" style={{ ...field, width: '100%', minHeight: compact ? 60 : 84, resize: 'none' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <div style={{ flex: 1, fontSize: 13, color: note || (!c.ok && chars > SONG.maxChars) ? C.rose : C.lav }}>{note ?? `${chars}/${SONG.maxChars}${c.ok ? ` ${Math.round(planSong(c.text).seconds)}びょう` : ''}`}</div>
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
            <div style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><div>{Math.round(plan.seconds)}びょう{size.w >= 380 ? ` ${DANCE_JA[plan.dance]}` : ''}</div><div style={{ color: C.lav, fontSize: 12 }}>マナ {(songPriceTenths(plan.seconds) / 10).toFixed(1)} / {(balance / 10).toFixed(1)}</div></div>
            <CmdButton text="なおす" onClick={() => { stopSong(); setJob({ state: 'idle' }); dispatch({ type: 'back' }); }} wide style={{ border: `2px solid ${C.lav}` }} />
            <CmdButton text="おくる" data-send-song onClick={sendSong} wide on />
          </>}
          {job.state === 'failed' && <><span style={{ flex: 1, fontSize: 15, color: C.rose }}>{FAIL_JA[job.why]}</span><CmdButton text="なおす" onClick={back} wide style={{ border: `2px solid ${C.lav}` }} />{job.why !== 'flagged' && <CmdButton text="もういちど" onClick={() => { setJob({ state: 'idle' }); askSong(); }} wide on />}</>}
          {job.state === 'short' && <><span style={{ flex: 1, fontSize: 14, lineHeight: 1.4, color: C.rose }}>{JOB_JA.short}<br /><span style={{ color: C.lav }}>いる {(job.needTenths / 10).toFixed(1)}　もってる {(job.haveTenths / 10).toFixed(1)}</span></span><CmdButton text="もどる" onClick={back} wide style={{ border: `2px solid ${C.lav}` }} /></>}
        </div>
      </MoonWindow>
    );
    if (mode === 'item') return (
      <MoonWindow seed="item" style={{ padding: 6 }} data-items>
        {attach ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 4 }}>
            <div style={{ width: 64, height: 64, borderRadius: 10, overflow: 'hidden', background: C.night, flex: 'none' }}>{attach.kind === 'image' ? <img src={attach.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <video src={attach.url} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</div>
            <div style={{ flex: 1, fontSize: 14 }}>{attach.kind === 'image' ? 'がぞう' : 'どうが'}を おくる？</div>
            <CmdButton text="やめる" onClick={() => setAttach(null)} wide style={{ border: `2px solid ${C.lav}` }} /><CmdButton text="おくる" data-send-attach onClick={() => sendAttach(attach.name, attach.kind)} wide on />
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: size.w <= 340 ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 4 }}>
            {ITEMS.map((k) => k === 'image' || k === 'video' ? (
              <label key={k} style={{ display: 'block' }}><input data-file={k} type="file" accept={k === 'image' ? 'image/*' : 'video/*'} style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} onChange={(e) => { pickFile(k, e.target.files?.[0]); e.target.value = ''; }} />
                <span role="button" tabIndex={0} data-item-btn={k} style={{ ...itemBtn }}>{ITEM_JA[k]}</span></label>
            ) : <CmdButton key={k} data-item-btn={k} text={ITEM_JA[k]} onClick={() => dispatch({ type: 'item', kind: k })} />)}
            {note && <div style={{ gridColumn: '1 / -1', fontSize: 13, color: C.rose, padding: '2px 8px' }}>{note}</div>}
          </div>
        )}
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
