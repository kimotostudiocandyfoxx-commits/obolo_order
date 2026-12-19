/**
 * The visit ESCORT (owner 12/19; design/spec/visit-plaza.md §1): instead of inking the whole screen, the friend you tapped hops out of the
 * card to the hero's side, and the pair takes off together through a tunnel of paint streaks; at the streaks' short peak the next plaza is
 * swapped in underneath (it builds while the pair keeps flying, up to the usual 2.6 s cap); then the streaks clear and the pair lands in
 * front of the host's My-○○ door. Light: one 2D canvas + two pictures in the DOM (the hero picture and the friend's bust, both baked once
 * by MeadowCanvas), nothing new in WebGL. A tap speeds it up (x3). Reduced motion: a short cross fade, no travel.
 * `?visitfx=wipe` keeps the old full-screen Van Gogh wipe.
 */
export type Box = { x: number; y: number; w: number; h: number };
export type EscortOpts = {
  hero: { src: string; fill: number; box: Box; /** the hero from behind (as the game camera sees it): shown at take-off and landing, turning into the front picture in flight */ back?: string | null };
  friend?: { src: string; box: Box } | null;
  palette: readonly string[];
  reduced?: boolean;
  /** the streaks cover the screen: swap the scene now */
  onPeak: () => void;
  /** the next scene is drawn (polled after the peak, at most READY_CAP_S) */
  ready: () => boolean;
  /** lab: slow motion factor (?escortslow=) */
  slow?: number;
  /** the scene's element: it leans in a little as the pair takes off (the camera following; CSS only) */
  stage?: HTMLElement | null;
};
/** where the pair lands and who shows the 3D hero again: the plaza registers its view here (MeadowLab onView) */
type Target = { heroBox?: () => Box | null; setHero?: (v: boolean) => void };
let target: Target | null = null;
let running = false;
export const setEscortTarget = (t: Target | null) => void (target = t);
export const escortActive = () => running;
export const visitFxOf = (search: string): 'escort' | 'wipe' => (new URLSearchParams(search).get('visitfx') === 'wipe' ? 'wipe' : 'escort');

const READY_CAP_S = 2.6;
/** the timeline (s, at speed 1) */
export const ESCORT_T = { hop: 0.38, rise0: 0.22, peak: 1.0, minHold: 0.16, land: 0.62, out: 0.3 };
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** a paint streak flying out of the vanishing point (the way the pair flies): its angle, its distance, its own speed / width / colour */
type Streak = { a: number; r: number; v: number; w: number; c: string; hi: boolean; k: number };

export function runEscort(o: EscortOpts): { skip: () => void } {
  running = true;
  const W = window.innerWidth, H = window.innerHeight;
  const root = document.createElement('div');
  root.setAttribute('data-testid', 'visit-escort');
  root.style.cssText = 'position:fixed;inset:0;z-index:9000;pointer-events:auto;touch-action:none;overflow:hidden';
  const cv = document.createElement('canvas');
  const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(1.6e6 / (W * H)));
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  root.appendChild(cv);
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const pic = (src: string) => {
    const im = document.createElement('img');
    im.src = src;
    im.alt = '';
    im.draggable = false;
    im.style.cssText = 'position:absolute;left:0;top:0;width:100px;height:100px;transform-origin:50% 50%;will-change:transform,opacity;pointer-events:none';
    root.appendChild(im);
    return im;
  };
  const heroEl = o.reduced ? null : pic(o.hero.src);
  const heroBack = o.reduced || !o.hero.back ? null : pic(o.hero.back);
  const friendEl = o.reduced || !o.friend ? null : pic(o.friend.src);
  document.body.appendChild(root);

  let speed = 1 / Math.max(1, o.slow ?? 1);
  root.addEventListener('pointerdown', (e) => (e.stopPropagation(), (speed = Math.max(speed, 3))));
  // the hero picture's side so its figure matches the 3D hero on screen; the start and the hovering spot
  const hb = o.hero.box;
  const side0 = Math.max(60, hb.h / Math.max(0.3, o.hero.fill));
  const h0 = { x: hb.x + hb.w / 2, y: hb.y + hb.h / 2, s: side0 };
  const hover = { x: W * 0.5, y: H * 0.44, s: Math.min(side0 * 1.18, Math.min(W, H) * 0.55) };
  const fb = o.friend?.box;
  const f0 = fb ? { x: fb.x + fb.w / 2, y: fb.y + fb.h / 2, s: fb.w } : null;
  // the friend flies at the hero's right shoulder, a little smaller (a bust)
  const beside = (p: { x: number; y: number; s: number }) => ({ x: p.x + p.s * 0.5, y: p.y - p.s * 0.12, s: p.s * 0.6 });

  const streaks: Streak[] = [];
  const pal = o.palette.length ? o.palette : ['#d9a94b', '#fff1d0', '#8fb8e8'];
  // the vanishing point: a little above the pair's hovering spot (they fly up and forward into it)
  const vp = { x: W * 0.5, y: H * 0.3 };
  const rMax = Math.hypot(Math.max(vp.x, W - vp.x), Math.max(vp.y, H - vp.y)) + 60;
  const spawn = (anywhere: boolean): Streak => ({
    a: Math.random() * Math.PI * 2,
    r: anywhere ? 30 + Math.random() * rMax : 20 + Math.random() * 60,
    v: 0.9 + Math.random() * 0.9,
    w: 0.6 + Math.random() * 1.1,
    c: pal[(Math.random() * pal.length) | 0],
    hi: Math.random() < 0.3,
    k: Math.random(),
  });
  let t = 0, last = performance.now(), peakAt = -1, landAt = -1, doneAt = -1, raf = 0;
  let landTo: { x: number; y: number; s: number } | null = null;
  const place = (el: HTMLImageElement | null, p: { x: number; y: number; s: number }, rot = 0, op = 1) => {
    if (!el) return;
    el.style.transform = `translate(${p.x - 50}px, ${p.y - 50}px) scale(${p.s / 100}) rotate(${rot}deg)`;
    el.style.opacity = String(op);
  };
  const stage = o.reduced ? null : o.stage ?? null;
  const stage0 = stage ? { t: stage.style.transform, o: stage.style.transformOrigin } : null;
  if (stage) stage.style.transformOrigin = `${h0.x}px ${h0.y}px`;
  const finish = () => {
    if (stage && stage0 && stage.isConnected) (stage.style.transform = stage0.t), (stage.style.transformOrigin = stage0.o);
    cancelAnimationFrame(raf);
    root.remove();
    running = false;
  };
  const frame = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000) * speed;
    last = now;
    t += dt;
    const T = ESCORT_T;
    // --- phases -------------------------------------------------------------------------------------------------------------------
    if (peakAt < 0 && t >= (o.reduced ? 0.25 : T.peak)) {
      peakAt = t;
      try { o.onPeak(); } catch { /* the swap failed: still land */ }
    }
    let rdy = false;
    if (peakAt >= 0 && landAt < 0) {
      try { rdy = o.ready(); } catch { rdy = true; }
      const hb2 = rdy ? target?.heroBox?.() ?? null : null;
      if ((rdy && hb2 && t - peakAt >= T.minHold) || t - peakAt > READY_CAP_S + 1) {
        landAt = t;
        const b = hb2 ?? { x: W / 2 - 40, y: H * 0.62, w: 80, h: 90 };
        landTo = { x: b.x + b.w / 2, y: b.y + b.h / 2, s: Math.max(60, b.h / Math.max(0.3, o.hero.fill)) };
        target?.setHero?.(false);
      }
    }
    if (landAt >= 0 && doneAt < 0 && t - landAt >= (o.reduced ? 0.25 : T.land)) {
      doneAt = t;
      target?.setHero?.(true);
    }
    if (doneAt >= 0 && t - doneAt >= (o.reduced ? 0 : T.out)) return finish();

    // --- the cover: a soft wash behind the streaks (full only at the peak) and the streak tunnel -----------------------------------
    const cover = o.reduced
      ? (peakAt < 0 ? ease(t / 0.25) : landAt < 0 ? 1 : 1 - ease((t - landAt) / 0.25))
      : peakAt < 0 ? ease((t - 0.42) / (T.peak - 0.42)) : landAt < 0 ? 1 : 1 - ease((t - landAt) / (T.land * 0.8));
    const dens = o.reduced ? 0 : peakAt < 0 ? ease((t - 0.12) / (T.peak - 0.12)) : landAt < 0 ? 1 : 1 - easeOut((t - landAt) / (T.land * 0.9));
    g.clearRect(0, 0, W, H);
    if (cover > 0.001) {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, pal[2 % pal.length]);
      gr.addColorStop(0.55, pal[1 % pal.length]);
      gr.addColorStop(1, pal[0]);
      g.globalAlpha = cover;
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
    // the pair (where it is now)
    let hp = h0, rot = 0;
    if (!o.reduced) {
      const rk = ease((t - T.rise0) / (T.peak - T.rise0 + 0.25));
      const bob = Math.sin(t * 6.3) * 4 * Math.min(1, rk * 2);
      hp = { x: lerp(h0.x, hover.x, rk), y: lerp(h0.y, hover.y, rk) + bob - Math.sin(rk * Math.PI) * H * 0.05, s: lerp(h0.s, hover.s, rk) };
      rot = Math.sin(rk * Math.PI) * -6 + Math.sin(t * 3.1) * 1.5 * rk;
      if (landAt >= 0 && landTo) {
        const lk = easeOut((t - landAt) / T.land);
        hp = { x: lerp(hover.x, landTo.x, lk), y: lerp(hover.y, landTo.y, lk) - Math.sin(lk * Math.PI) * 18, s: lerp(hover.s, landTo.s, lk) };
        rot *= 1 - lk;
      }
    }
    // the camera follows the take-off: the scene leans in and drops away a little until the peak hides it
    if (stage && peakAt < 0) {
      const ck = ease((t - 0.15) / (T.peak - 0.15));
      stage.style.transform = `translateY(${ck * H * 0.06}px) scale(${1 + ck * 0.12})`;
    }
    const want = Math.round(dens * (W * H > 9e5 ? 340 : 230));
    while (streaks.length < want) streaks.push(spawn(streaks.length < want * 0.5));
    if (streaks.length > want) streaks.length = want;
    g.lineCap = 'round';
    // perspective: a streak speeds up and grows as it leaves the vanishing point; before the peak the middle stays open (a tunnel)
    const open = (1 - dens) * Math.min(W, H) * 0.32 + 40;
    for (const s of streaks) {
      s.r += s.r * (2.2 + dens * 2.4) * s.v * dt + 40 * dt;
      if (s.r > rMax) Object.assign(s, spawn(false));
      if (s.r < open) continue;
      const len = s.r * (0.16 + 0.22 * dens) * (0.6 + s.k * 0.8);
      const ca = Math.cos(s.a), sa = Math.sin(s.a);
      const x1 = vp.x + ca * s.r, y1 = vp.y + sa * s.r, x0 = vp.x + ca * Math.max(open, s.r - len), y0 = vp.y + sa * Math.max(open, s.r - len);
      const w = (3 + s.r * 0.035) * s.w;
      // a tapered dry-brush streak: a thin tail, a full head, a lighter core
      g.globalAlpha = 0.9;
      g.strokeStyle = s.c;
      g.lineWidth = w * 0.45;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo((x0 + x1) / 2, (y0 + y1) / 2);
      g.stroke();
      g.lineWidth = w;
      g.beginPath();
      g.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
      g.lineTo(x1, y1);
      g.stroke();
      if (s.hi) {
        g.strokeStyle = '#fffaf0';
        g.globalAlpha = 0.6;
        g.lineWidth = w * 0.28;
        g.beginPath();
        g.moveTo(x0 + (x1 - x0) * 0.45, y0 + (y1 - y0) * 0.45);
        g.lineTo(x1 - ca * w * 0.4, y1 - sa * w * 0.4);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    // --- the pictures -------------------------------------------------------------------------------------------------------------
    // the turn: from behind (as in the game) to facing the friend / the viewer during the climb, and back to behind for the landing
    const fade = doneAt >= 0 ? 1 - ease((t - doneAt) / 0.12) : 1;
    const front = heroBack ? (landAt >= 0 ? 1 - ease((t - landAt) / (T.land * 0.7)) : ease((t - 0.1) / 0.35)) : 1;
    if (heroBack) place(heroBack, hp, rot, fade * (1 - front));
    if (heroEl) place(heroEl, hp, rot, fade * front);
    if (friendEl && f0) {
      const hk = easeOut(t / T.hop);
      const side = beside(hp);
      // the hop: an arc out of the card to the hero's shoulder
      let fp = { x: lerp(f0.x, side.x, hk), y: lerp(f0.y, side.y, hk) - Math.sin(hk * Math.PI) * 60, s: lerp(f0.s, side.s, hk) };
      if (hk >= 1) fp = { ...side, y: side.y + Math.sin(t * 6.3 + 1.2) * 3 };
      // landed: a little goodbye hop, then the friend fades
      if (doneAt >= 0) fp = { ...fp, y: fp.y - Math.sin(Math.min(1, (t - doneAt) / T.out) * Math.PI) * 14 };
      const fo = doneAt >= 0 ? 1 - ease((t - doneAt) / T.out) : 1;
      place(friendEl, fp, rot * 0.6 + Math.sin(t * 4) * 2, fo);
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { skip: () => (speed = Math.max(speed, 3)) };
}
