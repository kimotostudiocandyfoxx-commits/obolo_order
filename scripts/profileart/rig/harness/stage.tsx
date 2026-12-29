// The REAL chat stage scene without React / Next: Stage3d (one canvas, partner in front, your avatar from behind) on the iPhone layout of ChatStage, driven from the page.  Query: w, h, dsf, sb (safe bottom), st (safe top), n (partners)
// window.__s: load(partnerSpec[], meSpec) -> sets the cast + plan;  set(who, {bones, extra}) ; emote(who, move) ; turn(k) ; frame(t, dt) ; ready
import { Stage3d } from '@/lib/chatstage/stage3d';
import { stageBox, stagePlan } from '@/lib/chatstage/layout';
import { danceBonesAt } from '@/lib/chatstage/boneDance';
import { dancePose, SONG } from '@/lib/chatstage/song';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844), DSF = +(q.get('dsf') ?? 3);
const box = stageBox({ w: W, h: H, safeTop: +(q.get('st') ?? 47), safeBottom: +(q.get('sb') ?? 34) }, 0, 0);
document.body.style.margin = '0'; document.body.style.background = '#2b2142'; const host = document.createElement('div'); host.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden`; document.body.appendChild(host);
const stage = new Stage3d({ w: W, h: box.height, dpr: DSF }); host.appendChild(stage.canvas); stage.canvas.style.top = `${box.top}px`;
(window as any).__s = {
  ready: true, box, stage,
  async load(partners: any[], me: any) { await stage.setCast(partners, me); const p = stagePlan(box, partners.length); stage.setPlan(p); (window as any).__plan = p; return { skinned: stage.skin() }; },
  /** QA framing: both cams = `cam`, the partner / you at the given slots (x, z, yaw, scale, y) */
  layout(cam: any, partner: any, me: any) { const p = (window as any).__plan; const np = { ...p, cam, turn: cam, sing: cam, partners: [partner], self: me, turnYaw: me.yaw }; stage.setPlan(np); (window as any).__plan = np; },
  set(who: 'self' | number, o: { bones?: any; extra?: any; level?: number }) { const a = who === 'self' ? stage.self : stage.partners[who]; if (!a) return; if (o.bones !== undefined) a.bones = o.bones; if (o.extra !== undefined) a.extra = o.extra; if (o.level !== undefined) a.level = o.level; },
  /** the dance exactly as ChatStage drives it: bone layer + body pose at song time t (s since the start of the song) */
  dance(who: 'self' | number, kind: string, t: number, beat = 60 / 112, level = 0.9, side = 1) { const a = who === 'self' ? stage.self : stage.partners[who]; if (!a) return; a.bones = danceBonesAt(kind as never, t + SONG.leadIn, { beat }, level, false, side, a.avatar.spec.kind); a.extra = dancePose(kind as never, t + SONG.leadIn, { beat }, 0.7, false, side, who === 'self' ? 1.5 : 1); a.level = 0.5; },
  emote(who: 'self' | number, move: string) { stage.rigEmote(who, move as never); },
  trigger(who: 'self' | number, e: string, t: number) { stage.trigger(who, e as never, t); },
  turn(k: number) { stage.setTurn(k); },
  frame(t: number, dt: number) { stage.frame(t, dt); },
  run(t0: number, t1: number, dt = 1 / 30) { for (let t = t0; t < t1; t += dt) stage.frame(t, dt); },
  info: () => stage.info(),
};
